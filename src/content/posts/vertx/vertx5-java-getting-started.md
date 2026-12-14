---
slug: vertx5-java-getting-started
title: Vert.x 5 入门｜从第一个 HTTP 服务到异步库存查询
description: 面向熟悉 Java 和 Maven、第一次接触 Vert.x 的开发者。用五个可运行示例理解 Event Loop、Future、Worker 线程池、Event Bus 和 Verticle。
published: 2026-11-21
updated: 2026-11-21
tags:
  - Java
  - Vert.x
  - 异步编程
  - HTTP
category: Java
draft: false
series: vertx
seriesOrder: 1
---

在 Vert.x 里，如果库存查询需要等一秒，发起查询的 HTTP Handler 可以先结束这次执行，让线程去处理其他请求。库存结果准备好后，Vert.x 再调度回调写回响应。本教程面向熟悉 Java 和 Maven、第一次接触 Vert.x 的开发者，从一个最小 HTTP 服务开始，用五个可独立运行的例子观察这套执行模型。[Vert.x Core 5.2.3 官方文档](https://vertx.io/docs/5.2.3/vertx-core/java/)

## Maven 依赖与运行方式

示例使用 JDK 21、Maven 和 Vert.x 5.2.3。`vertx-core` 提供 Vert.x 运行时、HTTP Server、Future 和 Event Bus，`vertx-web` 提供 Router。本教程的代码使用 `example.vertx` 包，将各 Java 文件保存到 `src/main/java/example/vertx/` 即可独立运行。[Vert.x Core](https://vertx.io/docs/5.2.3/vertx-core/java/) · [Vert.x Web](https://vertx.io/docs/5.2.3/vertx-web/java/)

```xml
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
    <modelVersion>4.0.0</modelVersion>
    <groupId>example.vertx</groupId>
    <artifactId>vertx-first-steps</artifactId>
    <version>1.0.0</version>
    <properties>
        <maven.compiler.release>21</maven.compiler.release>
        <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
        <vertx.version>5.2.3</vertx.version>
        <exec.mainClass>example.vertx.HelloVertx</exec.mainClass>
    </properties>
    <dependencies>
        <!-- Core 提供 HTTP 服务、定时器和消息传递。 -->
        <dependency>
            <groupId>io.vertx</groupId>
            <artifactId>vertx-core</artifactId>
            <version>${vertx.version}</version>
        </dependency>
        <!-- Web 提供按路径处理 HTTP 请求的 Router。 -->
        <dependency>
            <groupId>io.vertx</groupId>
            <artifactId>vertx-web</artifactId>
            <version>${vertx.version}</version>
        </dependency>
    </dependencies>
    <build>
        <plugins>
            <plugin>
                <groupId>org.apache.maven.plugins</groupId>
                <artifactId>maven-compiler-plugin</artifactId>
                <version>3.13.0</version>
            </plugin>
            <plugin>
                <groupId>org.codehaus.mojo</groupId>
                <artifactId>exec-maven-plugin</artifactId>
                <version>3.5.0</version>
            </plugin>
        </plugins>
    </build>
</project>
```

## 启动第一个 Vert.x HTTP 服务

`Vertx.vertx()` 创建运行时，可由应用中的多个组件复用。同一个实例可以管理多个 Event Loop，以及处理阻塞任务的 Worker 线程池。`HelloVertx.java` 用 Core 的 `requestHandler` 处理 HTTP 请求，并通过 `listen` 发起异步端口绑定。

```java
package example.vertx;

import io.vertx.core.Vertx;

public class HelloVertx {
    public static void main(String[] args) {
        // Vertx 实例管理 Event Loop、Worker 线程池和 HTTP 服务。同一个应用可以复用这个实例。
        Vertx vertx = Vertx.vertx();
        int port = 8080;

        vertx.createHttpServer()
                // 注册请求 Handler。服务器收到请求后，由 Event Loop 调用它。
                .requestHandler(request -> {
                    // end 结束当前响应。Event Loop 可以继续分派其他请求。
                    request.response()
                            .putHeader("Content-Type", "text/plain; charset=utf-8")
                            .end("Hello, Vert.x!");
                })
                // listen 返回 Future<HttpServer>。端口绑定成功后才执行 onSuccess。
                .listen(port, "127.0.0.1")
                .onSuccess(server -> System.out.println("Open http://127.0.0.1:" + port + "/"))
                .onFailure(error -> {
                    // 绑定失败时关闭这个 Vertx 实例，释放已经创建的资源。
                    System.err.println("HTTP server could not start: " + error.getMessage());
                    vertx.close();
                });
    }
}
```

运行 `pom.xml` 中配置的默认入口。

```powershell
mvn compile exec:java
```

看到 `Open http://127.0.0.1:8080/` 后，访问该地址应得到 `200 OK` 和以下正文。

```text
Hello, Vert.x!
```

`requestHandler` 注册的是每个请求到达后要执行的处理器。`listen` 返回的 `Future<HttpServer>` 只表示这一次启动的结果。回调中的启动日志能确认监听已就绪。按 `Ctrl+C` 停止服务，释放端口给后续示例。[Vert.x HTTP 服务](https://vertx.io/docs/5.2.3/vertx-core/java/)

## 用定时器观察 Event Loop 和 Context

**Event Loop** 是 Vert.x 用来分派事件的线程，一个 Event Loop 可以处理许多请求和回调。**Context** 是 Vert.x 保存任务执行环境的对象。在本例的事件循环上下文中，Vert.x 将该上下文关联的 Handler 调度到同一 Event Loop。`TimerDemo.java` 中，`runOnContext` 先把任务交给 Vert.x，然后在该 Context 中注册定时器。[Vert.x 事件循环与 Context](https://vertx.io/docs/5.2.3/vertx-core/java/)

```java
package example.vertx;

import io.vertx.core.Vertx;

public class TimerDemo {
    public static void main(String[] args) {
        Vertx vertx = Vertx.vertx();

        // 从 main 进入 Vert.x 的事件循环上下文。这个回调和它注册的定时器共用一个上下文。
        vertx.runOnContext(ignored -> {
            System.out.println("1. Set a timer on " + Thread.currentThread().getName());

            // setTimer 登记一次性定时器并立即返回。到期后，事件循环在当前回调结束后分派它。
            vertx.setTimer(1_000, timerId -> {
                System.out.println("3. Timer finished on " + Thread.currentThread().getName());
                // close 发起异步关闭。示例没有后续任务，关闭完成后进程可退出。
                vertx.close();
            });

            System.out.println("2. Keep going on " + Thread.currentThread().getName());
        });
    }
}
```

```powershell
mvn compile exec:java '-Dexec.mainClass=example.vertx.TimerDemo'
```

```text
1. Set a timer on vert.x-eventloop-thread-0
2. Keep going on vert.x-eventloop-thread-0
3. Timer finished on vert.x-eventloop-thread-0
```

关注两点。先出现 2，说明 `setTimer` 登记任务后立即返回。三行线程名相同，说明定时器回调在原来的 Event Loop 上执行。线程编号可因运行环境而异，定时器到期后仍要等当前处理器返回才能执行。把 JDBC、`Thread.sleep` 或等待未完成结果的 `join()` 放在 Event Loop 上，会拖住分配给该线程的其他事件。[Vert.x 定时器与避免阻塞 Event Loop](https://vertx.io/docs/5.2.3/vertx-core/java/)

## 用 Router 暴露接口，将阻塞查询交给 Worker

在 `StockHttpDemo.java` 中，Core 的 HTTP Server 把请求交给 `Router`。Router 按 HTTP 方法和路径匹配 Handler。每次请求的 `RoutingContext` 提供路径参数和响应对象，例如用 `pathParam("sku")` 读取 `/api/inventory/:sku` 的动态部分。[Vert.x Web 路由](https://vertx.io/docs/5.2.3/vertx-web/java/)

| 请求                               | 状态码 | 响应                              |
| -------------------------------- | --- | ------------------------------- |
| `GET /health`                    | 200 | `{"status":"UP"}`               |
| `GET /api/inventory/BOOK-001`    | 200 | `{"sku":"BOOK-001","stock":12}` |
| `GET /api/inventory/MISSING-001` | 404 | `{"error":"SKU_NOT_FOUND"}`     |

两个接口共用一个 Event Loop。库存查询用一秒的阻塞等待模拟同步 JDBC 或 SDK，方便观察 `/health` 是否受影响。

```java
package example.vertx;

import io.vertx.core.Future;
import io.vertx.core.Vertx;
import io.vertx.core.VertxOptions;
import io.vertx.core.json.JsonObject;
import io.vertx.ext.web.Router;
import io.vertx.ext.web.RoutingContext;

import java.util.Map;

public class StockHttpDemo {
    // ordered=false 允许查询并发执行，因此示例只从不可变库存表读取。
    private static final Map<String, Integer> STOCK = Map.of("BOOK-001", 12, "PEN-002", 3);

    public static void main(String[] args) {
        int port = 8080;
        // 两条路由共用唯一的 Event Loop，便于验证慢查询已经移到 Worker 线程。
        Vertx vertx = Vertx.vertx(new VertxOptions().setEventLoopPoolSize(1));
        Router router = Router.router(vertx);

        // Router 负责匹配路由。每个请求的 RoutingContext 保存路径参数和响应对象。
        router.get("/health").handler(ctx -> {
            ctx.json(new JsonObject().put("status", "UP"));
        });

        router.get("/api/inventory/:sku").handler(ctx -> {
            String sku = ctx.pathParam("sku");

            // 只有传入的 Callable 在 Worker 线程池中运行。false 允许同一上下文提交的查询并行。
            Future<Integer> lookup = vertx.executeBlocking(() -> readStock(sku), false);
            // 结果交回调用 executeBlocking 的 Vert.x 上下文。这里在 Event Loop 上写响应。
            lookup.onSuccess(stock -> sendStock(ctx, sku, stock));
            lookup.onFailure(error -> {
                System.err.println("Inventory lookup failed: " + error.getMessage());
                ctx.response().setStatusCode(500);
                ctx.json(new JsonObject().put("error", "LOOKUP_FAILED"));
            });
        });

        vertx.createHttpServer()
                .requestHandler(router)
                .listen(port, "127.0.0.1")
                .onSuccess(server -> System.out.println("Open http://127.0.0.1:" + port + "/health"))
                .onFailure(error -> {
                    System.err.println("HTTP server could not start: " + error.getMessage());
                    vertx.close();
                });
    }

    private static Integer readStock(String sku) throws InterruptedException {
        // 模拟阻塞式 JDBC 或 SDK 调用。线程名可以确认这段代码由 Worker 执行。
        System.out.println("readStock on " + Thread.currentThread().getName());
        Thread.sleep(1_000);
        return STOCK.get(sku);
    }

    private static void sendStock(RoutingContext ctx, String sku, Integer stock) {
        System.out.println("sendStock on " + Thread.currentThread().getName());
        // null 是一次正常完成的查询结果。把它映射为 HTTP 404。
        if (stock == null) {
            ctx.response().setStatusCode(404);
            ctx.json(new JsonObject().put("error", "SKU_NOT_FOUND"));
            return;
        }

        // ctx.json 设置 JSON 响应类型并结束当前响应。
        ctx.json(new JsonObject().put("sku", sku).put("stock", stock));
    }
}
```

```powershell
mvn compile exec:java '-Dexec.mainClass=example.vertx.StockHttpDemo'
```

### Future 完成后在哪个线程写响应？

`executeBlocking` 把传入的任务交给 Worker，立即向 Handler 返回一个 Vert.x `Future`。任务返回的值或抛出的异常会完成这个 Future，注册的结果回调回到发起调用的 Context。本例的 `readStock` 日志会显示 Worker 线程，`sendStock` 则显示 Event Loop 线程。等待期间 Event Loop 可以继续响应 `/health`。[Vert.x Future 与阻塞任务](https://vertx.io/docs/5.2.3/vertx-core/java/)

```mermaid
flowchart LR
    A["浏览器查询库存"] --> B["事件循环收到请求"]
    B --> C["Worker 执行慢查询"]
    B --> D["事件循环可以继续响应 /health"]
    C --> E["查询完成，事件循环写回库存"]
```

`executeBlocking` 的 `ordered` 参数控制同一个 Context 提交的任务如何执行。默认情况下同一 Context 的有序任务串行执行。本例每次查询都只读同一份不可变数据，因此传入 `false`，让多个查询可以在 Worker 池里并行。已有异步 API 的客户端可以直接组合它的 Future，把 Worker 留给同步调用。[Vert.x 执行阻塞代码](https://vertx.io/docs/5.2.3/vertx-core/java/)

服务启动后，在另一个终端并发请求两个接口。健康检查通常先返回，库存请求约一秒后返回。对照服务端的线程名，就能看到执行查询和写响应的线程。试完按 `Ctrl+C`。

```powershell
curl.exe --parallel -sS -w '\n%{url_effective} %{time_total}s\n' 'http://127.0.0.1:8080/api/inventory/BOOK-001' 'http://127.0.0.1:8080/health'
```

## 用 Event Bus 请求库存并组合 Future

**Event Bus** 通过逻辑地址把消息交给已注册的消费者。`EventBusDemo.java` 在同一个 Vert.x 实例内向 `inventory.lookup` 发送商品编号，消费者用 `reply` 返回库存。这里用固定值，便于单独验证请求和回复的链路。

```java
package example.vertx;

import io.vertx.core.Vertx;
import io.vertx.core.eventbus.DeliveryOptions;
import io.vertx.core.eventbus.EventBus;
import io.vertx.core.eventbus.Message;
import io.vertx.core.eventbus.MessageConsumer;

public class EventBusDemo {
    public static void main(String[] args) {
        Vertx vertx = Vertx.vertx();
        EventBus bus = vertx.eventBus();
        String address = "inventory.lookup";

        // 在 Event Bus 上注册请求处理器。这里约定消息体是商品编号。
        MessageConsumer<String> receiver = bus.consumer(address, message -> {
            String sku = message.body();
            System.out.println("2. Received " + sku);
            // 模拟库存结果，reply 完成发送方这次 request 的 Future。
            message.reply(12);
        });

        // completion 是注册结果。compose 等上一个 Future 成功，再发起下一步异步操作。
        receiver.completion()
                .compose(ignored -> {
                    System.out.println("1. Send BOOK-001");
                    // 等待回复超过两秒时，request 返回的 Future 以失败结束。
                    DeliveryOptions options = new DeliveryOptions().setSendTimeout(2_000);
                    return bus.<Integer>request(address, "BOOK-001", options);
                })
                // 回复到达后，只需同步取消息体，用 map 把 Future<Message<Integer>> 转为 Future<Integer>。
                .map(Message::body)
                .onSuccess(stock -> {
                    System.out.println("3. Stock = " + stock);
                    vertx.close();
                })
                .onFailure(error -> {
                    System.err.println("Message failed: " + error.getMessage());
                    vertx.close();
                });
    }
}
```

```powershell
mvn compile exec:java '-Dexec.mainClass=example.vertx.EventBusDemo'
```

```text
1. Send BOOK-001
2. Received BOOK-001
3. Stock = 12
```

示例中的 `request` 发给地址上的一个消费者，并返回等待回复的 Future。`send` 也只选一个消费者，适合单向消息。`publish` 会把消息交给该地址上的所有消费者。[Vert.x Event Bus](https://vertx.io/docs/5.2.3/vertx-core/java/)

| Future 操作                 | 本例中的用法                              |
| ------------------------- | ----------------------------------- |
| `compose`                 | 消费者注册成功后，发起一个返回新 Future 的 `request` |
| `map`                     | 收到回复后，同步提取 `Message` 的正文            |
| `onSuccess` / `onFailure` | 在链路末尾输出库存或错误，并关闭实例                  |

可以只把 `request` 里的地址改成 `inventory.missing`，观察没有消费者时的错误。也可以保留正确地址并临时注释掉 `reply`，观察两秒后的回复超时。超时结束的是发送方对回复的等待，接收方已经开始的工作可以继续运行。[Vert.x Future 组合与消息回复](https://vertx.io/docs/5.2.3/vertx-core/java/)

## 用 Verticle 管理服务的启动顺序

**Verticle** 是由 Vert.x 管理生命周期的组件。用 `VerticleBase` 实现时，`start()` 返回的 Future 成功后，Vert.x 才认为部署完成。库存组件可以返回消费者的注册 Future，HTTP 组件可以返回 `listen()` 的 Future。在应用入口用 `compose` 串联两次 `deployVerticle`，HTTP 端口开始接收请求时，库存消费者已经就绪。[Vert.x Verticle 生命周期](https://vertx.io/docs/5.2.3/vertx-core/java/)

将下面的代码保存为 `VerticleStartupDemo.java`。示例复用前文的 Maven 配置，只暴露一个固定商品的查询接口，方便观察启动顺序和跨 Verticle 的请求回复。

```java
package example.vertx;

import io.vertx.core.Future;
import io.vertx.core.VerticleBase;
import io.vertx.core.Vertx;
import io.vertx.core.eventbus.DeliveryOptions;
import io.vertx.core.eventbus.Message;
import io.vertx.core.json.JsonObject;
import io.vertx.ext.web.Router;

public class VerticleStartupDemo {
    private static final String INVENTORY_ADDRESS = "inventory.lookup";
    private static final String SKU = "BOOK-001";
    private static final int PORT = 8080;

    public static void main(String[] args) {
        Vertx vertx = Vertx.vertx();
        // deployVerticle 的 Future 成功表示该 Verticle 的 start() 已成功完成。
        vertx.deployVerticle(new InventoryVerticle())
                .compose(inventoryId -> {
                    // 库存消费者注册成功后，才部署对外提供接口的 HTTP Verticle。
                    System.out.println("1. Inventory consumer ready");
                    return vertx.deployVerticle(new HttpVerticle());
                })
                .onSuccess(httpId -> System.out.println("2. HTTP ready at http://127.0.0.1:" + PORT))
                .onFailure(error -> {
                    // 任一步启动失败都会到这里。关闭已部署的组件和 Vert.x 资源。
                    System.err.println("Startup failed: " + error.getMessage());
                    vertx.close();
                });
    }

    private static class InventoryVerticle extends VerticleBase {
        @Override
        public Future<?> start() {
            // 固定回复便于专注观察部署顺序。completion() 表示消费者注册结果。
            return vertx.eventBus().<String>consumer(INVENTORY_ADDRESS, message -> message.reply(12))
                    .completion();
        }
    }

    private static class HttpVerticle extends VerticleBase {
        @Override
        public Future<?> start() {
            Router router = Router.router(vertx);
            router.get("/api/inventory/" + SKU).handler(ctx -> {
                // 请求已经注册好的消费者。收到回复后，将消息正文写入 JSON 响应。
                DeliveryOptions options = new DeliveryOptions().setSendTimeout(2_000);
                vertx.eventBus().<Integer>request(INVENTORY_ADDRESS, SKU, options)
                        .map(Message::body)
                        .onSuccess(stock -> ctx.json(new JsonObject().put("sku", SKU).put("stock", stock)))
                        .onFailure(ctx::fail);
            });

            // 返回端口绑定的 Future。listen 成功后，HTTP Verticle 的部署才算完成。
            return vertx.createHttpServer().requestHandler(router).listen(PORT, "127.0.0.1");
        }
    }
}
```

停止之前运行的 HTTP 服务，然后运行这个示例。

```powershell
mvn compile exec:java '-Dexec.mainClass=example.vertx.VerticleStartupDemo'
```

启动日志应按以下顺序出现。第一行表示 Event Bus 消费者注册完成，第二行表示 HTTP 端口绑定成功。

```text
1. Inventory consumer ready
2. HTTP ready at http://127.0.0.1:8080
```

访问 `http://127.0.0.1:8080/api/inventory/BOOK-001`，应得到 `200 OK` 和 `{"sku":"BOOK-001","stock":12}`。按 `Ctrl+C` 停止服务后，可以把 `InventoryVerticle.start()` 的方法体临时改成 `return Future.failedFuture("Inventory not ready");`。再次运行时，启动流程会在部署库存 Verticle 时结束，并打印 `Startup failed: Inventory not ready`。

扩展成报价接口时，可以在 HTTP Verticle 中用 `BodyHandler` 读取并限制请求体大小。校验 `POST /api/quotes` 收到的 `{"sku":"BOOK-001","quantity":2}` 后，通过 Event Bus 查询库存，再用 `map` 根据回复计算报价。单价为 3,900 分、库存为 12 件时，报价的 `totalCents` 为 7,800，`available` 为 `true`。[Vert.x Web 请求体处理](https://vertx.io/docs/5.2.3/vertx-web/java/)

## 常见现象与定位方法

| 看到的情况 | 可以怎么查 |
| --- | --- |
| `Address already in use` | 看 `listen` 返回的失败原因，停止前一个 HTTP 示例或改用其他端口 |
| Event Loop 阻塞告警，多个请求一起变慢 | 查告警中的线程堆栈，定位同步 I/O、长计算或等待操作 |
| Event Bus 返回 `NO_HANDLERS` | 检查发送方和消费者的地址，以及消费者是否已经注册成功 |
| Event Bus 返回 `TIMEOUT` | 检查消费者处理耗时，以及成功和失败分支是否都回复了消息 |
