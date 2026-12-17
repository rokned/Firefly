---
slug: fluxsink-vertx-sse
title: FluxSink 桥接 Vert.x SSE｜从异步回调到 HTTP 响应流
description: 用一个 Java 文件运行 Vert.x SSE 服务，验证正常完成、业务失败和客户端断连，再通过流程图理解 FluxSink 的订阅、背压和资源释放。
published: 2026-12-17
updated: 2026-12-17
tags:
  - Java
  - Vert.x
  - Reactor
  - SSE
  - 背压
category: Java
draft: false
series: vertx
seriesOrder: 4
---

## 完整示例

使用 JDK 21 和 Maven。在 `example.gateway.sse` 包下新建 `GatewayFluxSinkSseDemo.java`。**复制下面整个代码块，替换文件的全部内容。** 包声明、导入和四个类型都已包含在内，只有启动类是 `public`。

```java
package example.gateway.sse;

import io.vertx.core.Context;
import io.vertx.core.Vertx;
import io.vertx.core.http.HttpClosedException;
import io.vertx.core.http.HttpMethod;
import io.vertx.core.http.HttpServerRequest;
import io.vertx.core.http.HttpServerResponse;
import io.vertx.core.json.JsonObject;
import org.reactivestreams.Subscription;
import reactor.core.publisher.BaseSubscriber;
import reactor.core.publisher.Flux;
import reactor.core.publisher.FluxSink;
import reactor.core.scheduler.Scheduler;
import reactor.core.scheduler.Schedulers;

import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;
import java.util.function.LongConsumer;

//region 1. HTTP 入口与请求分发
/** 一个 HTTP 服务共享一个回调调度器，每个请求单独创建会话和订阅。 */
public final class GatewayFluxSinkSseDemo {

    private GatewayFluxSinkSseDemo() {
    }

    public static void main(String[] args) {
        // 通过 Maven 启动时 args[0] 来自 demo.port。直接运行 main 也有默认端口。
        int port = args.length == 0 ? 18080 : Integer.parseInt(args[0]);
        Vertx vertx = Vertx.vertx();

        // 模拟 SDK 从自己的线程回调。后面可以通过日志对比业务线程和 HTTP 写线程。
        Scheduler callbacks = Schedulers.newSingle("mcp-callback");

        // 关闭时先等 Vert.x 释放连接，再停用共享调度器。
        // join 只在 JVM 的关闭钩子线程执行，不阻塞处理请求的 Event Loop。
        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            vertx.close().toCompletionStage().toCompletableFuture().join();
            callbacks.dispose();
        }, "demo-shutdown"));

        // 仅监听本机。actualPort() 返回成功绑定的端口。
        vertx.createHttpServer()
                .requestHandler(request -> handleRequest(request, callbacks))
                .listen(port, "127.0.0.1")
                .onSuccess(server -> System.out.printf(
                        "Demo listening on http://127.0.0.1:%d%n", server.actualPort()))
                .onFailure(error -> {
                    System.err.println("Unable to start the demo: " + error.getMessage());
                    System.exit(1);
                });
    }

    private static void handleRequest(HttpServerRequest request, Scheduler callbacks) {
        // path() 只匹配路径，查询参数 ?fail=true 仍会进入同一个处理器。
        if (!"/demo/mcp".equals(request.path())) {
            request.response().setStatusCode(404).end("Use GET or POST /demo/mcp");
            return;
        }

        if (request.method() == HttpMethod.GET) {
            // GET 建立持续的通知流。把响应和当前 Context 一起交给适配器，
            // 即使消息从别的线程到达，也能回到本次请求的 Event Loop 写出。
            var session = new SimulatedMcpSession(callbacks);
            new VertxSseAdapter(request.response(), Vertx.currentContext())
                    .create(session::listen);
        } else if (request.method() == HttpMethod.POST) {
            // POST 的进度和结果都写回这次 POST 的响应，不借用 GET 的连接。
            // 等请求体读完再启动固定工具。这里不解析 body，空请求体也能运行。
            request.body().onSuccess(body -> {
                // 仅当 fail 的值为 true 时，模拟工具才会在第二次回调时失败。
                boolean simulateFailure = "true".equals(request.getParam("fail"));
                var session = new SimulatedMcpSession(callbacks);
                new VertxSseAdapter(request.response(), Vertx.currentContext())
                        .create(sink -> session.callTool(sink, simulateFailure));
            }).onFailure(error -> {
                // 读取请求体失败时还没有订阅事件流。连接可用时直接返回 HTTP 400。
                if (!request.response().closed()) {
                    request.response().setStatusCode(400).end("Unable to read request body");
                }
            });
        } else {
            // 路径匹配但方法不支持，告诉调用方允许使用哪些方法。
            request.response().putHeader("Allow", "GET, POST").setStatusCode(405).end();
        }
    }
}
//endregion

//region 2. 模拟会话与按需生产
/** 模拟 MCP 会话。只向 sink 交付消息和终止信号，HTTP 写入交给订阅者。 */
final class SimulatedMcpSession {

    private final Scheduler callbacks;

    // 每次请求的序号独立，从 1 开始。只有本会话的 Worker 会递增它。
    private long sequence;

    SimulatedMcpSession(Scheduler callbacks) {
        this.callbacks = callbacks;
    }

    void listen(FluxSink<SseEvent> sink) {
        // GET 每获得一次额度就发送一条通知，不主动调用 complete。
        // 客户端断开时，适配器会取消订阅并触发下方的资源清理。
        start(sink, "GET", number -> sendMessage(sink, number,
                notification("demo/tick", new JsonObject().put("sequence", number))));
    }

    void callTool(FluxSink<SseEvent> sink, boolean simulateFailure) {
        start(sink, "POST", number -> {
            // 开启失败模拟时，第二次回调发生在首条进度写出之后。调用 error 跳过剩余步骤。
            // 由适配器决定客户端看到的 HTTP 状态和错误正文。
            if (simulateFailure && number == 2) {
                sink.error(new IllegalStateException("Simulated tool failure"));
                return;
            }

            // 前两次回调发送进度通知。两条通知共用同一个 progressToken，
            // progress 表示当前步骤，total 包括最后返回结果的步骤。
            if (number < 3) {
                sendMessage(sink, number,
                        notification("notifications/progress", new JsonObject()
                                .put("progressToken", "demo-call")
                                .put("progress", number)
                                .put("total", 3)));
                return;
            }

            // 第三次回调返回工具结果。外层 SSE 序号为 3，正文中的 RPC 请求 ID 固定为 1。
            sendMessage(sink, number, new JsonObject()
                    .put("jsonrpc", "2.0")
                    .put("id", 1)
                    .put("result", new JsonObject().put("summary", "Tool completed")));

            // next 只把结果交给 Reactor，此时 HTTP 写入可能还没开始。
            // complete 告知订阅者没有下一条消息，何时结束响应由写端判断。
            sink.complete();
        });
    }

    private void start(FluxSink<SseEvent> sink, String stream, LongConsumer produceOneMessage) {
        // Worker 只管理本次请求的任务。释放它不会关闭其他请求共用的 Scheduler。
        Scheduler.Worker worker = callbacks.createWorker();

        // onRequest 注册时可能立即收到订阅者预先申请的额度，先安装清理回调。
        // onCancel 专门记录下游取消。正常完成和业务失败不会触发这条日志。
        sink.onCancel(() -> System.out.printf("[%s] producer: onCancel%n", stream));
        // onDispose 覆盖完成、失败和取消。统一撤销仍在等待的回调。
        sink.onDispose(() -> {
            worker.dispose();
            System.out.printf("[%s] producer: onDispose%n", stream);
        });

        // 适配器每次只调用 request(1)，因此每次通知只安排一个任务。
        // 如果改为批量申请，必须按实际额度安排生产，不能继续忽略参数。
        sink.onRequest(ignored -> {
            try {
                // 用延迟任务模拟异步回调，等待期间 Event Loop 可以继续处理其他请求。
                worker.schedule(() -> {
                    // 任务等待期间客户端可能已经断开，执行前再检查一次取消状态。
                    if (!sink.isCancelled()) {
                        try {
                            produceOneMessage.accept(++sequence);
                        } catch (RuntimeException error) {
                            // 把异步回调中抛出的异常交给订阅者，以免写端一直等下一帧。
                            sink.error(error);
                        }
                    }
                }, 450, TimeUnit.MILLISECONDS);
            } catch (RejectedExecutionException error) {
                // 提交任务和释放 Worker 可能同时发生。若 Worker 已释放，流已在收尾。
                // 否则将调度失败作为本次请求的错误交给写端。
                if (!worker.isDisposed()) {
                    sink.error(error);
                }
            }
        });
    }

    private static JsonObject notification(String method, JsonObject params) {
        // 通知没有请求 ID，用 method 和 params 表达发生了什么。
        return new JsonObject().put("jsonrpc", "2.0").put("method", method).put("params", params);
    }

    private static void sendMessage(FluxSink<SseEvent> sink, long eventId, JsonObject message) {
        // 先记录回调线程和序号，方便与同一帧的 response.write 日志对照。
        System.out.printf("[%s] sink.next id=%d%n", Thread.currentThread().getName(), eventId);
        // 这里只序列化 JSON 正文。写端稍后调用 SseEvent.encode() 补齐 SSE 字段和空行。
        sink.next(new SseEvent(Long.toString(eventId), "message", message.encode()));
    }
}
//endregion

//region 3. SSE 帧编码
/** id 是事件序号，event 是事件类型，data 是已序列化的正文。 */
record SseEvent(String id, String event, String data) {

    String encode() {
        var frame = new StringBuilder();

        // 普通消息用数字序号，末尾的错误事件传入 null，省略整行 id。
        // 此处 id 和 event 由服务端生成，字段值中不会出现换行。
        if (id != null) {
            frame.append("id: ").append(id).append('\n');
        }
        frame.append("event: ").append(event).append('\n');

        // 先匹配 CRLF，再匹配单独的 CR 或 LF，避免把一次换行拆成两次。
        // split 的 -1 保留末尾空字符串，这样以换行结尾的正文也能原样还原。
        for (String line : data.split("\\r\\n|\\r|\\n", -1)) {
            // 每一行都需要 data 前缀，否则客户端可能把后续行当成其他字段。
            frame.append("data: ").append(line).append('\n');
        }

        // 最后一行 data 已经带有换行。再补一个换行，产生分隔事件的空行。
        return frame.append('\n').toString();
    }
}
//endregion

//region 4. 逐帧写入与响应收尾
/** 一个订阅者只写一条 HTTP 响应。下面的状态都在请求的 Context 上读写。 */
final class VertxSseAdapter extends BaseSubscriber<SseEvent> {

    private final HttpServerResponse response;
    private final Context requestContext;

    // 申请前置为 true，直到 writeEvent 接手。若等来的是终止或取消，可能一直为 true。
    private boolean demandOutstanding;
    // 从准备编码到写回调或 catch 之间为 true。end(finalFrame) 不使用这个标记。
    private boolean writing;
    // 已处理 complete 或 error。上游不再产生新消息，最后一次写入仍可能在进行。
    private boolean sourceDone;
    // 仅在上游报错时保存异常。网络写入失败走 handleResponseFailure。
    private Throwable sourceError;
    // 在调用 end 或 cancel 之前置为 true，防止重复收尾。它不代表 end 已经成功。
    private boolean finished;

    VertxSseAdapter(HttpServerResponse response, Context requestContext) {
        this.response = response;
        this.requestContext = requestContext;
    }

    void create(Consumer<FluxSink<SseEvent>> producer) {
        // 在请求的 Event Loop 上先配置流式响应，再开始订阅。
        // Cache-Control 控制缓存，X-Accel-Buffering 用于提示支持它的代理关闭缓冲。
        // HTTP/1.1 分块传输允许响应长度未知，事件边界由 SSE 的空行决定。
        response.putHeader("Content-Type", "text/event-stream; charset=utf-8")
                .putHeader("Cache-Control", "no-cache")
                .putHeader("X-Accel-Buffering", "no")
                .setChunked(true);

        // 写队列从满变为可写时重新检查额度。这里不能直接再申请一帧。
        response.drainHandler(ignored -> requestNextIfWritable());
        // 先监听断连和异常，确保即使首帧尚未生成，也有机会停止上游任务。
        response.closeHandler(ignored -> cancelUpstream("connection closed"));
        response.exceptionHandler(this::handleResponseFailure);

        // 订阅时 Reactor 将 sink 交给 producer。会话按需生产，
        // 若没有剩余额度仍调用 next，则以溢出错误结束流，避免不断积压事件。
        Flux.<SseEvent>create(producer, FluxSink.OverflowStrategy.ERROR).subscribe(this);
    }

    @Override
    protected void hookOnSubscribe(Subscription subscription) {
        // 覆盖 BaseSubscriber 默认的无界请求行为，从申请第一帧开始。
        requestNextIfWritable();
    }

    private void requestNextIfWritable() {
        // 首次订阅、写成功和队列恢复可写都从这里进入。
        // 只要还有未到达的事件或未完成的写入，就不能申请下一帧。
        // 队列已满时先返回，等 drainHandler 通知后再试。
        if (finished || sourceDone || writing || demandOutstanding || response.writeQueueFull()) {
            return;
        }
        // 先记录额度，再调用 request。上游可能在 request 返回之前就响应。
        demandOutstanding = true;
        request(1);
    }

    @Override
    protected void hookOnNext(SseEvent event) {
        // 此处可能运行在 mcp-callback 线程，只提交任务，不在这里修改写入状态。
        // 任务执行前仍保留 demandOutstanding，避免这段间隙内重复申请。
        requestContext.runOnContext(ignored -> writeEvent(event));
    }

    private void writeEvent(SseEvent event) {
        // 事件排队期间可能发生断连。取消订阅无法撤回已经提交到 Context 的任务。
        if (finished) {
            return;
        }
        // 在同一次 Event Loop 回调中，把“等消息”切换成“等写入完成”。
        demandOutstanding = false;
        writing = true;

        try {
            System.out.printf("[%s] response.write id=%s%n",
                    Thread.currentThread().getName(), event.id());
            // encode() 生成完整的一帧。write 返回 Future，完成后才能决定下一步。
            response.write(event.encode()).onComplete(result -> {
                writing = false;
                if (result.failed()) {
                    // 异步写失败说明传输通道出了问题，停止生产，不再尝试追加业务错误帧。
                    handleResponseFailure(result.cause());
                } else if (sourceDone) {
                    // 终止信号先到了，现在最后一帧也写完了，可以结束响应。
                    endIfReady();
                } else {
                    // 写入成功后还要检查写队列，不能直接调用 request(1)。
                    requestNextIfWritable();
                }
            });
        } catch (RuntimeException error) {
            // 编码或发起写入也可能同步抛出异常，此时没有完成回调负责清理状态。
            writing = false;
            handleResponseFailure(error);
        }
    }

    @Override
    protected void hookOnComplete() {
        // 与 onNext 一样排到原 Context，避免在业务线程提前结束 HTTP 响应。
        requestContext.runOnContext(ignored -> {
            sourceDone = true;
            endIfReady();
        });
    }

    @Override
    protected void hookOnError(Throwable error) {
        requestContext.runOnContext(ignored -> {
            // 保留业务异常，等在途写入结束后再决定状态码和最后一帧。
            sourceDone = true;
            sourceError = error;
            endIfReady();
        });
    }

    private void endIfReady() {
        // 终止信号先到就等写完，写回调先到就等终止。
        // 上游终止时可能还有未兑现的额度，不能把 demandOutstanding 当作结束条件。
        // finished 保证两条路径最终只调用一次 end。
        if (finished || writing || !sourceDone) {
            return;
        }
        // 发起异步 end 前先标记，避免随后到达的 closeHandler 再次取消订阅。
        finished = true;

        // 正常完成时结果已经写出，传空串即可结束响应，无需额外的 SSE 事件。
        String finalFrame = "";
        if (sourceError != null) {
            // 只有尚未发送响应头时才能改为 500。已发送进度时保留原来的 200。
            if (!response.headWritten()) {
                response.setStatusCode(500);
            }
            // 详细异常只记入服务端日志，客户端收到固定文案，避免暴露内部信息。
            System.err.println("[adapter] Source failed: " + sourceError);
            finalFrame = new SseEvent(null, "error",
                    new JsonObject().put("message", "Tool stream failed").encode()).encode();
        }

        // 若存在错误帧，end 会把它作为最后一段响应正文写出，再结束本次响应。
        response.end(finalFrame)
                .onSuccess(ignored -> System.out.println("[adapter] response.end succeeded"))
                .onFailure(error -> System.err.println("[adapter] response.end failed: " + error));
    }

    private void handleResponseFailure(Throwable error) {
        // 同一次断连可能先触发 exceptionHandler，再触发 closeHandler。
        // 两处都调用 cancelUpstream，由 finished 去重。
        if (error instanceof HttpClosedException) {
            cancelUpstream("connection closed");
            return;
        }
        if (!finished) {
            cancelUpstream("response failed: " + error);
            // 其他传输错误也先停止上游。连接仍开着时，重置出错的响应。
            if (!response.closed()) {
                response.reset();
            }
        }
    }

    private void cancelUpstream(String reason) {
        if (!finished) {
            // 先拦住排队中的写任务，再通知上游。仍活跃的订阅会触发 onCancel 和 onDispose。
            finished = true;
            System.out.println("[adapter] cancel subscription: " + reason);
            cancel();
        }
    }
}
//endregion
```

### Maven 配置

新建项目时，将下面的内容保存为 `pom.xml`，然后在 IDE 中重新加载 Maven 项目。已有项目只需引入 Vert.x Core 4.5.22 和 Reactor Core 3.7.13，即可在 IDE 中运行 `main` 方法。

```xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
    <modelVersion>4.0.0</modelVersion>
    <groupId>example.gateway</groupId>
    <artifactId>fluxsink-vertx-sse</artifactId>
    <version>1.0.0</version>

    <properties>
        <!-- 用 JDK 21 编译，统一用 UTF-8 读取含中文注释的源文件。 -->
        <maven.compiler.release>21</maven.compiler.release>
        <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
        <vertx.version>4.5.22</vertx.version>
        <reactor.version>3.7.13</reactor.version>
        <!-- 命令行可用 -Ddemo.port=18081 覆盖，插件将端口作为第一个参数传给 main。 -->
        <demo.port>18080</demo.port>
    </properties>

    <dependencies>
        <!-- Vert.x 负责 HTTP 服务、事件循环、异步写入和 JSON 编码。 -->
        <dependency>
            <groupId>io.vertx</groupId>
            <artifactId>vertx-core</artifactId>
            <version>${vertx.version}</version>
        </dependency>
        <!-- Reactor 提供 FluxSink、按需订阅的 BaseSubscriber 和模拟回调的调度器。 -->
        <dependency>
            <groupId>io.projectreactor</groupId>
            <artifactId>reactor-core</artifactId>
            <version>${reactor.version}</version>
        </dependency>
    </dependencies>

    <build>
        <plugins>
            <plugin>
                <groupId>org.apache.maven.plugins</groupId>
                <artifactId>maven-compiler-plugin</artifactId>
                <version>3.14.1</version>
            </plugin>
            <plugin>
                <groupId>org.codehaus.mojo</groupId>
                <artifactId>exec-maven-plugin</artifactId>
                <version>3.5.0</version>
                <configuration>
                    <!-- exec:exec 启动独立的 Java 进程，使用运行 Maven 的 JDK。 -->
                    <executable>${java.home}/bin/java</executable>
                    <arguments>
                        <!-- 把编译结果和依赖加入类路径，再指定启动类及其参数。 -->
                        <argument>-classpath</argument>
                        <classpath/>
                        <argument>example.gateway.sse.GatewayFluxSinkSseDemo</argument>
                        <argument>${demo.port}</argument>
                    </arguments>
                </configuration>
            </plugin>
        </plugins>
    </build>
</project>
```

### 启动服务

在 IntelliJ IDEA 中，点击 `main` 方法左侧的运行按钮。使用下方命令启动时，需要 `pom.xml` 中的 `exec-maven-plugin` 配置。两种启动方式任选一种。

```powershell
mvn compile exec:exec
```

控制台出现 `Demo listening on http://127.0.0.1:18080` 后，保持服务运行。若端口已占用，可在 IDE 的程序参数中填入 `18081`，或执行 `mvn compile exec:exec "-Ddemo.port=18081"`。验证时把请求地址中的端口改成相同的值。

## 验证三种响应

另开一个 PowerShell 终端，可以一次复制下面三条命令，按顺序观察正常完成、业务失败和客户端断开。`-i` 显示响应头，`-N` 关闭 curl 输出缓冲。macOS 和 Linux 用户可将 `curl.exe` 换成 `curl`。

```powershell
curl.exe -i -N -X POST -H 'Accept: text/event-stream' 'http://127.0.0.1:18080/demo/mcp'

# 工具在发出第一条进度后失败。
curl.exe -i -N -X POST -H 'Accept: text/event-stream' 'http://127.0.0.1:18080/demo/mcp?fail=true'

# 持续接收通知，再由 curl 主动断开连接。
curl.exe -i -N --max-time 2 -H 'Accept: text/event-stream' 'http://127.0.0.1:18080/demo/mcp'
```

| 请求 | 客户端收到的事件 | 服务端的关键日志 |
| --- | --- | --- |
| `POST /demo/mcp` | 两条 `notifications/progress` 和一条工具结果 | `[POST] producer: onDispose`、`response.end succeeded` |
| `POST /demo/mcp?fail=true` | 一条进度和一条 `error` 事件，HTTP 状态仍为 `200` | `Source failed`、`response.end succeeded` |
| `GET /demo/mcp` | 持续收到 `demo/tick`，curl 超时退出，退出码 `28` 符合预期 | `cancel subscription: connection closed`、`onCancel`、`onDispose` |

### 正常完成，核对结果帧

第一条命令返回的两条进度通知中，`progress` 分别为 `1` 和 `2`。最后一帧携带工具结果，随后响应结束。

```text
id: 3
event: message
data: {"jsonrpc":"2.0","id":1,"result":{"summary":"Tool completed"}}

```

`id: 3` 是本次响应的第三个 SSE 事件。`data` 中的 `"id":1` 是 JSON-RPC 请求 ID，示例将它固定为 `1`。`SseEvent.encode()` 给正文的每一行加上 `data:` 前缀，再补一个空行。客户端据此识别一帧的结束，并把多行正文拼回去。[HTML 标准的 SSE 解析规则](https://html.spec.whatwg.org/multipage/server-sent-events.html#parsing-an-event-stream)

### 业务失败，核对错误帧

第二条命令的第一帧已经提交了 HTTP 响应头，后续工具失败时状态码仍为 `200`。客户端可以从末尾这个事件识别失败。

```text
event: error
data: {"message":"Tool stream failed"}

```

`event: error` 是本例约定的业务错误事件。若在响应头发出之前失败，适配器还可以把 HTTP 状态改成 `500`。

### 客户端断开，核对取消日志

第三条命令通过 `--max-time` 模拟用户关闭页面。服务端检测到断连后，会依次输出以下日志。

```text
[adapter] cancel subscription: connection closed
[GET] producer: onCancel
[GET] producer: onDispose
```

第一行表示写端取消了订阅，第二行说明取消已传回会话，第三行表示本次请求的 Worker 已释放。这次请求的 `sink.next` 日志应停止出现。验证完毕后，可在 IDE 中停止程序，或在服务端终端按 `Ctrl+C`。

## 一次 POST 请求怎样写出三帧 SSE？

`GatewayFluxSinkSseDemo.handleRequest` 为每个请求创建独立的会话和适配器。POST 读完请求体后调用 `callTool`，进度和结果直接写回这次 POST 的响应，无需先建立 GET 连接。GET 则通过 `listen` 建立独立的通知流。

下图按正常 POST 的执行顺序展开。虚线箭头表示从业务线程向请求的 Event Loop 提交任务。

```mermaid
sequenceDiagram
    participant C as 客户端
    participant L as Vert.x 事件循环
    participant W as 会话 Worker
    C->>L: POST /demo/mcp
    L->>L: 读完请求体，创建会话和适配器
    L->>L: subscribe → hookOnSubscribe
    loop 第 1、2 帧
        L->>W: request(1) 触发任务调度
        W-->>L: sink.next 提交进度写入任务
        L->>C: write 发送进度
        L->>L: 写成功后检查队列
    end
    L->>W: 申请第 3 帧
    W-->>L: sink.next 提交结果写入任务
    W-->>L: sink.complete 提交完成任务
    L->>C: write 发送结果
    Note over L: 完成信号已处理且写入已结束
    L->>C: response.end()
```

对照同一事件序号的两行日志，就能看到线程切换。线程名末尾的数字可能不同。

```text
[mcp-callback-1] sink.next id=1
[vert.x-eventloop-thread-0] response.write id=1
```

`SimulatedMcpSession.sendMessage` 在业务线程调用 `sink.next`。`VertxSseAdapter.hookOnNext` 用 `runOnContext` 提交任务，等 Event Loop 执行 `writeEvent` 才会编码并写出这一帧。适配器使用的 Context 由 HTTP 处理器通过 `Vertx.currentContext()` 保存。[Vert.x Context](https://vertx.io/docs/vertx-core/java/#_the_context_object)

## FluxSink 的生命周期

业务线程和写端通过同一次订阅交换信号。`SimulatedMcpSession` 拿到 `FluxSink<SseEvent>` 后负责发送消息。`Flux.create` 把这些调用转成订阅信号。`VertxSseAdapter` 继承 `BaseSubscriber<SseEvent>`，负责申请数据、接收信号和取消订阅。

**数据从会话流向订阅者，申请和取消从订阅者传回会话。** 图中左侧的两条回路可以重复。订阅者用 `request(1)` 申请一条消息，会话收到额度且有数据时用 `sink.next(e)` 交付。右侧是三种结束路径，最终都执行 `onDispose`。

```mermaid
flowchart TD
    A["subscribe()"] --> B["onSubscribe"]
    B --> C["订阅活跃"]
    C -->|"request(1)"| R["onRequest"]
    R --> C
    C -->|"sink.next(e)"| N["onNext"]
    N --> C
    C --> T["三种结束路径"]
    T -->|"sink.complete()"| F["onComplete"]
    T -->|"sink.error(e)"| E["onError"]
    T -->|"cancel()"| X["onCancel"]
    F --> D["onDispose"]
    E --> D
    X --> D
```

**订阅者先收到一次 `onSubscribe`，随后可以收到零次或多次 `onNext`。** 上游用 `onComplete` 或 `onError` 结束流，二者互斥，都不消耗数据额度。下游可以在订阅仍活跃时主动取消，无需等下一条消息。

| 阶段   | 谁发起                                        | 本例如何处理                                                  |
| ---- | ------------------------------------------ | ------------------------------------------------------- |
| 建立订阅 | `Flux` 调用订阅者的 `onSubscribe(subscription)`  | `hookOnSubscribe` 检查写端，允许写入时调用 `request(1)`             |
| 申请数据 | 订阅者调用 `request(1)`                         | 会话通过 `sink.onRequest` 收到额度，安排一次异步回调                     |
| 交付数据 | 会话调用 `sink.next(event)`，触发 `onNext(event)` | `hookOnNext` 把 `writeEvent` 提交到 Event Loop，写成功后检查能否继续申请 |
| 正常完成 | 会话调用 `sink.complete()`，触发 `onComplete()`   | `hookOnComplete` 提交完成任务，等最后一帧写完再结束响应                    |
| 上游失败 | 会话调用 `sink.error(e)`，触发 `onError(e)`       | `hookOnError` 提交错误处理任务，记录异常并准备错误帧                       |
| 下游取消 | 适配器调用 `cancel()`                           | 会话收到 `onCancel`，取消本身不会触发 `onComplete` 或 `onError`       |
| 释放资源 | 正常完成、上游失败或下游取消                             | 会话注册的 `onDispose` 释放本次请求的 Worker                        |


## 写端怎样控制背压？

### 五个字段如何随回调变化？

每个请求都有一个独立的 `VertxSseAdapter`，从“待申请”开始。四个布尔字段初始值均为 `false`，`sourceError` 初始值为 `null`。所有状态变化都发生在请求的 Event Loop 上。

图中 **D** 表示等帧（`demandOutstanding`），**W** 表示写帧（`writing`），**S** 表示上游终止（`sourceDone`），**F** 表示开始收尾（`finished`）。状态名后的括号列出该状态下必定为 `true` 的标记。**E** 是上游异常（`sourceError`），菱形分支根据它是否为空决定如何结束响应。

```mermaid
stateDiagram-v2
    state "尚未收尾（F 为假）" as Active {
        [*] --> Idle
        state "待申请" as Idle
        state "等帧（D）" as Wait
        state "写帧（W）" as Write
        state "等写完（W、S）" as Drain
        Idle --> Wait : 申请一帧
        Wait --> Write : 执行写任务
        Write --> Idle : 写成功且未终止
        Write --> Drain : 完成或报错
    }
    state "正常结束（S、F）" as End
    state "错误收尾（S、F）" as Err
    state "取消订阅（F）" as Cancel
    state Result <<choice>>
    Idle --> Result : 完成或报错
    Wait --> Result : 完成或报错
    Drain --> Result : 写成功
    Result --> End : E 为空
    Result --> Err : E 有值
    Active --> Cancel : 断连或写失败
```

沿着 **待申请 → 等帧 → 写帧 → 待申请** 读一轮。申请一帧后 D 变为真。等 `writeEvent` 执行时，D 清零，W 变为真。写成功回调清除 W，如果上游仍活跃，就回到待申请状态。

- **上游完成或报错**。处理 `hookOnComplete` 或 `hookOnError` 提交的任务时，S 变为真，报错时还会保存 E。若 W 为真，进入“等写完”，此时 F 仍为假。若没有正在写入的帧，或最后一帧已写成功，`endIfReady()` 将 F 设为真，再按 E 决定是否追加错误帧。
- **客户端断开或写入失败**。从“尚未收尾”框直接进入取消路径，`cancelUpstream()` 将 F 设为真并取消订阅。取消本身不会设置 S 或 E，也不会强制清除 D 和 W。

下表列出了每个字段在代码中的赋值位置。

| 字段                      | 何时设置                                                                                         | 何时清除                                                          |
| ----------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `demandOutstanding`（等帧） | `requestNextIfWritable()` 通过全部检查后，先设为 `true`，再调用 `request(1)`                                | `writeEvent` 通过 `finished` 检查后设为 `false`。`hookOnNext` 只排队，不清除 |
| `writing`（写帧）           | `writeEvent` 清除等帧标记后立即设为 `true`，此时还没调用 `event.encode()`                                      | 写回调的第一行设为 `false`，随后才判断成功或失败。同步抛异常时由 `catch` 清除               |
| `sourceDone`（源终止）       | `hookOnComplete` 或 `hookOnError` 提交的任务开始执行时设为 `true`                                         | 不清除。单独调用 `cancel()` 不会设置它                                     |
| `sourceError`（源异常）      | `hookOnError` 的任务先设 `sourceDone = true`，紧接着保存原始异常                                            | 不清除。正常完成、断连和 HTTP 写失败都不会给它赋值                                  |
| `finished`（开始收尾）        | `endIfReady()` 通过检查后、调用 `response.end` 前设为 `true`。取消路径在 `cancelUpstream()` 调用 `cancel()` 前设置 | 不清除。即使 `end` 失败也不重试收尾                                         |

**`sourceDone` 表示写端已处理上游的终止信号，`finished` 表示写端已经决定结束响应或取消订阅。** 最后一帧还在写时，前者可以为 `true`、后者为 `false`。客户端提前断开时，这两个值可以恰好相反。

### 为什么一次只能申请一帧？

首次订阅、写成功和 `drainHandler` 都会进入 `requestNextIfWritable()`。只要 `finished`、`sourceDone`、`writing` 或 `demandOutstanding` 中有一个为 `true`，方法就直接返回。四个字段全为 `false` 时，才检查写队列是否已满。

```mermaid
flowchart TD
    A["检查申请条件"] -->|"已终止或有在途帧"| B["直接返回"]
    A -->|"队列已满"| P["等待队列可写"]
    P -->|"drainHandler"| A
    A -->|"允许申请"| D["设置等帧标记"]
    D -->|"request(1)"| E["等待消息"]
    E -->|"执行 writeEvent"| W["清除等帧标记<br/>设置写帧标记"]
    W -->|"写成功"| K["清除写帧标记"]
    K -->|"上游仍活跃"| A
```

例如，`sink.next` 已经返回，`writeEvent` 还在排队。此时 `demandOutstanding` 仍为 `true`，即使 `drainHandler` 通知队列可写，也不会多申请一条。等 `writeEvent` 执行，它在同一个回调中先清除 `demandOutstanding`，再设置 `writing`。两个赋值之间不会插入另一个 Event Loop 任务。

若上一帧写完时队列已满，两个标记都为 `false`，适配器仍会暂停。等队列恢复可写，`drainHandler` 从头检查所有条件。

本例能逐帧控制生产速度，关键在于会话等到 `onRequest` 才安排回调。`OverflowStrategy.ERROR` 负责在没有额度却继续发送时报告溢出。接入持续推送的 SDK 时，还需要确认 SDK 能否暂停或按需拉取，并选择业务能接受的溢出处理方式。[Reactor 的生产方式与溢出策略](https://projectreactor.io/docs/core/release/reference/producing.html)

## 写端如何结束响应？

### 正常完成，等最后一帧写完

第三次业务回调先调用 `sink.next(event)` 交付结果，再调用 `sink.complete()`。`hookOnNext` 和 `hookOnComplete` 依次提交写任务和完成任务。由于 `response.write` 是异步操作，写成功回调和完成任务可能按两种顺序执行。图中假设写入成功且队列可写。

```mermaid
flowchart TD
    T["正在写第 3 帧"] --> A["完成信号先到"]
    T --> B["写回调先到"]
    A --> A1["sourceDone<br/>设为 true"]
    A1 --> A2["还在写，先返回"]
    A2 --> A3["writing<br/>设为 false"]
    B --> B1["writing<br/>设为 false"]
    B1 --> B2["队列可写<br/>再申请一帧"]
    B2 --> B3["sourceDone<br/>设为 true"]
    A3 -->|"等帧 = false"| J["finished<br/>设为 true"]
    B3 -->|"等帧 = true"| J
    J --> K["response.end()"]
```

- **完成任务先执行**，`sourceDone` 变为 `true`。`endIfReady()` 看到 `writing` 仍为 `true`，先返回。写回调清除 `writing` 后再次调用 `endIfReady()`。
- **写成功回调先执行**，`writing` 变为 `false`。此时 `sourceDone` 仍为 `false`，如果队列可写，适配器可能再调用一次 `request(1)`。会话已经发完结果，不会产生第四帧。随后完成任务设置 `sourceDone` 并调用 `endIfReady()`。

两条路径都在 `!finished && sourceDone && !writing` 成立时结束响应。**`endIfReady()` 不等待 `demandOutstanding` 归零**。如果最后又申请过一次数据，上游终止后就不会再有 `writeEvent` 来清除这个标记。

`finished` 在调用 `response.end()` 前就设为 `true`，用来防止重复收尾。判断响应是否成功结束要看 `end` 返回的 Future。`response.write` 成功只表示 Vert.x 完成了这次写操作，客户端是否已处理消息还需要单独确认。[Vert.x WriteStream](https://vertx.io/docs/vertx-core/java/#_writestream)

### 业务失败和客户端断开，分别走哪条路径？

当适配器正在等下一帧时，工具失败和连接断开会触发不同的回调。工具失败时仍能通过 HTTP 响应写出错误，客户端断开时则直接取消订阅。

```mermaid
flowchart TD
    S["等待下一帧"] --> E["POST 工具失败"]
    S --> C["GET 断连"]
    E -->|"sink.error"| H["hookOnError"]
    H --> T["标记源终止<br/>保存源异常"]
    T --> F["endIfReady<br/>设置 finished"]
    F --> R["response.end<br/>写出错误帧"]
    C -->|"检测到关闭"| X["cancelUpstream"]
    X --> U["设置 finished"]
    U --> V["取消订阅<br/>触发 onCancel"]
    V --> D["onDispose<br/>释放 Worker"]
```

**POST 工具失败时**，适配器已经写完第一条进度并申请了下一帧。会话调用 `sink.error(...)`，没有调用第二次 `sink.next`，所以 `demandOutstanding` 仍为 `true`。`hookOnError` 提交的任务先设置 `sourceDone`，再把异常保存到 `sourceError`，最后调用 `endIfReady()`。

错误事件由 `response.end(finalFrame)` 写出，不经过 `writeEvent`，因此不再设置 `writing`。若上游报错时仍有一帧在写，适配器会等该帧写成功再发送错误事件。会话的 `onDispose` 独立释放 Worker。

**GET 客户端断开时**，`closeHandler` 或报告 `HttpClosedException` 的异常处理器调用 `cancelUpstream`。它先设置 `finished`，再调用 `cancel()`。会话依次执行 `onCancel` 和 `onDispose`。单纯取消不会设置 `sourceDone` 或 `sourceError`，两个值分别保持 `false` 和 `null`。

`onCancel` 只在下游取消时执行，`onDispose` 同时覆盖正常完成、失败和取消。把 `worker.dispose()` 放在 `onDispose` 中，三条路径都能释放本次请求的任务。[Reactor 的取消与清理回调](https://projectreactor.io/docs/core/3.7.13/api/reactor/core/publisher/FluxSink.html#onDispose-reactor.core.Disposable-)

### 断连时，已经提交的任务怎么办？

| 断连或失败发生在哪一步                          | 后续回调怎样处理                                                                                                              |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `hookOnNext` 已提交任务，`writeEvent` 尚未执行 | 如果关闭处理先执行，排队的 `writeEvent` 读到 `finished = true` 就返回，`demandOutstanding` 仍为 `true`                                     |
| `response.write` 已发起，关闭通知先到          | `cancelUpstream` 只设置 `finished`。`writing` 暂时仍为 `true`，直到写回调执行才清除。此后不会再申请或重复结束响应                                       |
| 写回调先报告失败，或编码、写入同步抛异常                 | 先由写回调或 `catch` 清除 `writing`，再进入 `handleResponseFailure`。仍活跃的订阅会被取消，普通传输异常还会在响应未关闭时触发 `reset()`。`sourceError` 不会记录这些异常 |

如果连接关闭时完成或错误任务已经排队，任务随后执行时仍会设置 `sourceDone`，错误任务还会保存 `sourceError`。此时 `endIfReady()` 会因为 `finished` 已为 `true` 而返回。因此 `finished` 能防止重复收尾，其他字段仍可能被迟到的回调更新。
