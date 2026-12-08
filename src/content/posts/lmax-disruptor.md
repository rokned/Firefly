---
slug: lmax-disruptor
title: LMAX Disruptor ｜从一条网关日志看懂 RingBuffer
description: 用一条网关访问日志和四个格子的例子，讲清 LMAX Disruptor 怎样在线程之间交接任务、格子满了怎么办，再用带注释的 Java 示例演示。
published: 2026-10-25
tags:
  - Java
  - Disruptor
  - 并发编程
  - 网关
category: Java
draft: false
---

你在网页上点开一笔订单，网关收到查询请求。它既要把查询结果返回给你，也要留下一条记录，方便以后查到这次请求。假如保存记录的服务突然变慢，查订单的人要跟着等吗？

网关可以把这条记录先放进内存，由后台线程负责后续处理。**LMAX Disruptor 是一个帮同一个 Java 程序里的线程交接数据的工具。** 这条记录能不能放进去、后台什么时候拿到它，都与一种叫 RingBuffer 的结构有关。 [LMAX Disruptor 官方指南](https://lmax-exchange.github.io/disruptor/user-guide/)

## 让后台线程接手访问日志

**网关**是接收请求的入口。**访问日志**是网关为一次请求保存的记录，例如“查询了订单 1，返回状态码 200”。`200` 表示请求成功。这条日志还可以有一个编号，用来把与同一次请求有关的记录串起来。

**线程**可以看作程序里的一条执行路线。同一个程序中，请求线程负责处理查询和返回结果，另一个线程在后台负责处理日志，两条路线可以同时工作。

| 谁来做  | 这次查询订单时做什么                    |
| ---- | ----------------------------- |
| 请求线程 | 得到业务结果，把访问日志放进内存，然后返回查询结果     |
| 日志线程 | 从内存里读出记录，把它转换成能保存或发送的格式，再交给下游 |

日志交接成功后，请求线程就能返回，保存或发送日志由后台线程继续做。这就叫**异步处理**。在 Disruptor 的术语里，放入记录的线程叫**生产者**，处理记录的线程叫**消费者**，交给消费者处理的一条数据叫**事件**。 [LMAX Disruptor 官方指南](https://lmax-exchange.github.io/disruptor/user-guide/)

## RingBuffer 像一排可以反复用的格子

想象桌上有 4 个格子，编号依次是 0、1、2、3。第 4 个格子用完，下一次又从第 1 个格子开始，所以把这种结构叫作**环形缓冲区**，英文是 RingBuffer。程序启动时就会准备好这些格子和里面可反复填写的对象。

| 第几条日志 | 日志的排队号（代码里叫 `sequence`） | 放入哪个格子 |
| --- | ---: | ---: |
| 第 1 条 | 0 | 0 |
| 第 2 条 | 1 | 1 |
| 第 3 条 | 2 | 2 |
| 第 4 条 | 3 | 3 |
| 第 5 条 | 4 | 0 |

排队号会继续增加，格子编号循环使用。第 1 条和第 5 条日志虽然共用格子 0，却属于两次不同的使用。第 5 条要等到消费者处理完第 1 条、消费进度已经更新，才能复用这个格子。Disruptor 要求格子数是 2 的幂，例如 4、8、16 或 4,096。 [槽位复用与消费进度](https://lmax-exchange.github.io/disruptor/user-guide/)

写入一条事件分三步，和在纸上写完才交给别人读是一个道理。

1. **申请**一个排队号，找到对应的空格子。
2. **填写**这个格子中的数据，例如日志编号、请求路径和状态码。
3. **发布**这个排队号，通知 Disruptor 这条数据可以读了。

申请成功只代表格子已被占用。消费者要等到发布后才会读取数据。 [事件发布过程](https://lmax-exchange.github.io/disruptor/user-guide/)

## 格子全满时，第 5 条怎么办？

假设前 4 条日志都还占着格子，第 5 条有两种常见处理方式。

| 选择  | 会发生什么                    | 对应的 Java 方法                                  |
| --- | ------------------------ | -------------------------------------------- |
| 等空位 | 等消费者释放格子，再放入第 5 条        | `publishEvent(...)`                          |
| 试一次 | 有位置就放入，满了就由调用方决定如何处理这条数据 | `tryPublishEvent(...)`，也可以用 `tryNext()` 手动申请 |

消费跟不上带来的压力传回发布方，叫作**背压**。订单示例选择等待空位，以便继续发布全部 8 笔订单。网关选择在环满时丢弃当前访问日志并计数，让请求线程继续返回结果。 [RingBuffer API 源码](https://github.com/LMAX-Exchange/disruptor/blob/4.0.0/src/main/java/com/lmax/disruptor/RingBuffer.java)

环空和环满是两种情况。**环空**时，日志线程需要等下一条日志，代码里用 `WaitStrategy` 决定怎么等。**环满**时，请求线程需要决定等空位还是直接返回，取决于它用了哪种发布方法。

## 网关里一条访问日志怎么走

```mermaid
flowchart TD
    A["请求线程得到查询结果"] --> B["填写访问日志并尝试找空格子"]
    B -->|有空位| C["把日志放入格子并发布"]
    B -->|环已满| D["丢弃这条日志并计数"]
    C --> E["请求线程返回查询结果"]
    D --> E
    C --> F["后台日志线程读取并处理"]
```

多个请求线程可能同时拿到业务结果，所以网关在创建 RingBuffer 时选择 `ProducerType.MULTI`，表示可能有多个线程向同一个环写入。读取端只有一个线程。`MULTI` 描述的是写入方有几个线程。

### 请求线程如何把日志交给后台

请求线程先把日志需要的字段放进 `AccessLog`，包括请求编号、HTTP 方法、请求路径、状态码和线程名。`GatewayAccessLogger.publish()` 里接着做三件事。

1. 用 `tryNext()` 申请排队号。如果环满了，捕获容量不足异常，把丢弃次数加一。
2. 有空位时，用 `get(sequence)` 找到格子，把这条 `AccessLog` 放进去。
3. 用 `publish(sequence)` 发布。这里写在 `finally` 中，保证申请成功的排队号都会发布。 [申请和发布事件](https://lmax-exchange.github.io/disruptor/user-guide/)

无论刚才的日志有没有入环，请求都按已经确定的业务状态返回。例如查询成功就仍返回 `200`。

### 日志线程为什么会一批一批地处理

后台收到一条日志时，把它放进自己的列表，再清除格子中指向旧日志的引用。列表保留了这条记录。满足下面任意一个条件时，后台就把这份列表交给下一步处理。

| 条件                         | 举个例子                                                                  |
| -------------------------- | --------------------------------------------------------------------- |
| 读到了本轮可读的最后一条（`endOfBatch`） | 这次只读到 3 条，读到第 3 条就交出去。`endOfBatch` 在**消费线程读到本轮可读范围的最后一条事件**时是 `true`。 |
| 列表已经有 32 条                 | 即使这一轮还有更多日志，也先交出这 32 条                                                |
| 处理新日志时发现离上次提交已过至少 50 毫秒    | 刚收到新日志，检查时间后发现已经到达阈值，就提交当前列表                                          |

这个实现里还有一个独立的 50 毫秒。消费线程发现暂无可读事件时，`SleepingWaitStrategy` 会让它尝试短暂停下来后再检查，配置的暂停时长也是 50 毫秒。上表的 50 毫秒是在处理新日志时检查的批次条件。 [SleepingWaitStrategy 3.4.4 源码](https://github.com/LMAX-Exchange/disruptor/blob/3.4.4/src/main/java/com/lmax/disruptor/SleepingWaitStrategy.java)

### 为什么 17 次成功请求只有 8 条日志

在正常流量模拟里，两个线程各发起 24 次请求，4,096 个格子足以容纳 48 条日志，所以 48 条日志都在本地处理完成，48 次请求也都返回 `200`。

过载模拟把格子缩到 8 个，再把日志线程暂停一小会儿。

1. 第 1 个请求成功，日志进入第一个格子。后台刚开始处理它就暂停，这个格子仍被占用。
2. 两个请求线程又各处理 8 次，一共 16 次。只剩 7 个格子，所以 7 条入环，剩下 `16 - 7 = 9` 条被丢弃。
3. 暂停解除后，后台处理完 `1 + 7 = 8` 条日志。业务一共成功 `1 + 16 = 17` 次。

因此验证结果是 **17 次模拟 HTTP 200，8 条日志本地交付，9 条环满丢弃**。日志是否留下，和这次查询是否成功，分别属于两条处理链。

### 网关示例代码

`GatewayAccessLogger.java` 负责创建 RingBuffer、接收请求线程发布的日志，并在后台按批处理。想知道消费线程怎样工作，可以从构造方法里的 `handleEventsWith(this::onEvent)` 跟到 `onEvent()`。`GatewayDisruptorDemo.java` 是程序入口，`main()` 依次模拟正常流量和环满过载，并验证交付与丢弃数量。

要运行这段代码，在使用 **JDK 17** 的 Maven 项目中加入以下依赖，把编译版本设置为 17。将两个类放在同一个 `example.gateway.disruptor` 包中，运行 `GatewayDisruptorDemo.main()`。HTTP 请求由 Java 方法模拟，运行结果会打印到本地控制台。

```xml
<dependency>
    <groupId>com.lmax</groupId>
    <artifactId>disruptor</artifactId>
    <version>3.4.4</version>
</dependency>
```

<details>
<summary>展开 GatewayAccessLogger.java（日志交接与批量消费）</summary>

```java
package example.gateway.disruptor;

import com.lmax.disruptor.InsufficientCapacityException;
import com.lmax.disruptor.RingBuffer;
import com.lmax.disruptor.SleepingWaitStrategy;
import com.lmax.disruptor.TimeoutException;
import com.lmax.disruptor.dsl.Disruptor;
import com.lmax.disruptor.dsl.ProducerType;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.LongAdder;
import java.util.function.Consumer;

/**
 * 把请求线程生成的访问日志交给一个后台线程。调用方通过 batchSink 指定怎样交付一批日志。
 * 环满时丢弃当前日志并计数，请求线程可以继续执行。
 */
final class GatewayAccessLogger implements AutoCloseable {
    // 一批最多积攒 32 条。50 毫秒阈值只在收到新事件时检查。
    private static final int BATCH_SIZE = 32;
    private static final long BATCH_INTERVAL_NANOS = TimeUnit.MILLISECONDS.toNanos(50);

    private final Disruptor<LogEvent> disruptor;
    private final RingBuffer<LogEvent> ringBuffer;
    // 多个请求线程都可能发现环已满，LongAdder 支持跨线程累加计数。
    private final LongAdder dropped = new LongAdder();

    // 批次列表和上次提交时间由同一个后台线程修改，请求线程只负责入环。
    private final List<AccessLog> batch = new ArrayList<>(BATCH_SIZE);
    private final Consumer<List<AccessLog>> batchSink;
    private long lastSubmitNanos = System.nanoTime();

    GatewayAccessLogger(int bufferSize, Consumer<List<AccessLog>> batchSink) {
        this.batchSink = batchSink;
        // 每个槽位预先创建一个 LogEvent。多个请求线程共享这个环，因此选 MULTI。
        // 等不到下一条事件时，SleepingWaitStrategy 的 0 次重试让消费线程直接尝试休眠 50 毫秒。
        disruptor = new Disruptor<>(LogEvent::new, bufferSize, task -> {
            Thread thread = new Thread(task, "disruptor-log-business");
            // 守护线程随进程退出，正常结束前由调用方通过 close 等待日志排空。
            thread.setDaemon(true);
            return thread;
        }, ProducerType.MULTI, new SleepingWaitStrategy(0, TimeUnit.MILLISECONDS.toNanos(50)));
        // 只注册一个处理方法，所有入环日志都由同一线程调用 onEvent。
        disruptor.handleEventsWith(this::onEvent);
        ringBuffer = disruptor.start();
    }

    void publish(AccessLog log) {
        try {
            // 先申请一个序号。环满时立刻抛出容量异常，当前请求不用等空位。
            long sequence = ringBuffer.tryNext();
            try {
                // 根据序号找到现成的槽位，把本次请求的日志引用写进去。
                ringBuffer.get(sequence).log = log;
            } finally {
                // 申请了序号就要发布。发布后消费者才能读，否则后续事件可能卡在这个缺口后面。
                ringBuffer.publish(sequence);
            }
        } catch (InsufficientCapacityException e) {
            // 环满时丢日志并计数，请求线程继续处理。
            dropped.increment();
        }
    }

    long droppedCount() {
        return dropped.sum();
    }

    private void onEvent(LogEvent event, long sequence, boolean endOfBatch) {
        batch.add(event.log);
        // 列表已保存不可变的日志对象，可以清空槽位引用。槽位要等消费进度更新后才能复用。
        event.log = null;

        // 消费到本轮最后一条、凑满 32 条或到达时间阈值，任一条件满足就提交。
        // endOfBatch 只描述现在可读的一批，发布者随后还可以继续写入。
        if (endOfBatch || batch.size() >= BATCH_SIZE
                || System.nanoTime() - lastSubmitNanos >= BATCH_INTERVAL_NANOS) {
            // 交出一份独立的列表，清理自己的 batch 时，已交给下游的内容仍然有效。
            batchSink.accept(List.copyOf(batch));
            batch.clear();
            lastSubmitNanos = System.nanoTime();
        }
    }

    @Override
    public void close() {
        // 调用方先停止投递，再等待消费者处理完已入环的事件。
        try {
            disruptor.shutdown(5, TimeUnit.SECONDS);
        } catch (TimeoutException e) {
            // 5 秒内仍未排空时通知消费者停止，并让调用方知道这次关闭超时。
            disruptor.halt();
            throw new IllegalStateException("Timed out draining the log ring buffer", e);
        }
    }

    // 外层 LogEvent 随槽位复用，里面的 AccessLog 记录一次请求。
    private static final class LogEvent {
        private AccessLog log;
    }

    // 请求结束时取出的固定字段。traceId 用于把这条日志和同一次请求关联起来。
    record AccessLog(String traceId, String method, String path, int status, String requestThread) {
    }
}
```

</details>

<details>
<summary>展开 GatewayDisruptorDemo.java（流量模拟与结果验证）</summary>

```java
package example.gateway.disruptor;

import example.gateway.disruptor.GatewayAccessLogger.AccessLog;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * 通过 Java 方法模拟请求并返回状态码，用本地控制台接收日志。
 * 先测试消费者能跟上，再暂停消费者制造环满，比较两种场景的结果。
 */
public final class GatewayDisruptorDemo {
    private static final int OK = 200;

    public static void main(String[] args) throws Exception {
        // 两条请求线程同时使用同一个日志发布入口，模拟并发请求。
        AtomicInteger threadNumber = new AtomicInteger();
        ExecutorService requestThreads = Executors.newFixedThreadPool(2, task ->
                new Thread(task, "gateway-request-" + threadNumber.incrementAndGet()));
        try {
            runNormalTraffic(requestThreads);
            runOverload(requestThreads);
        } finally {
            requestThreads.shutdownNow();
        }
    }

    private static void runNormalTraffic(ExecutorService requestThreads) throws Exception {
        // 消费线程累计交付数量，主线程在 logger 自动关闭并排空后读取。
        AtomicInteger delivered = new AtomicInteger();
        int responses;
        long dropped;
        // 容量 4,096 足以容纳这 48 条日志，即使消费线程稍后才处理，也有空位可写。
        try (var logger = new GatewayAccessLogger(4096, batch -> writeLocally(batch, delivered))) {
            responses = runConcurrentRequests(requestThreads, logger, 1, 24);
            dropped = logger.droppedCount();
        }
        verifyResult("normal", responses, delivered.get(), dropped, 48, 0);
    }

    private static void runOverload(ExecutorService requestThreads) throws Exception {
        int bufferSize = 8;
        // 两个闩锁像一次性信号。第一个告诉主线程消费已暂停，第二个允许消费继续。
        CountDownLatch consumerPaused = new CountDownLatch(1);
        CountDownLatch resumeConsumer = new CountDownLatch(1);
        AtomicInteger delivered = new AtomicInteger();

        int responses;
        long dropped;
        try (var logger = new GatewayAccessLogger(bufferSize, batch -> {
            consumerPaused.countDown();
            await(resumeConsumer, "consumer resume");
            writeLocally(batch, delivered);
        })) {
            try {
                // 首条日志进入回调后暂停，消费者的完成进度尚未更新，所以第一个槽位仍被占用。
                responses = runRequests(logger, 101, 1);
                await(consumerPaused, "consumer to reach the first log");
                // 剩下 7 个空位。两条线程各发布 8 条，能入环 7 条，其余 9 条按约定丢弃。
                responses += runConcurrentRequests(requestThreads, logger, 102, bufferSize);
                dropped = logger.droppedCount();
                System.out.printf("[paused consumer] http_200=%d dropped=%d%n", responses, dropped);
            } finally {
                // 即使验证途中发生异常，也先让消费者继续，再由 close 等待环排空。
                resumeConsumer.countDown();
            }
        }
        verifyResult("overload", responses, delivered.get(), dropped, 17, 9);
    }

    private static int runConcurrentRequests(ExecutorService requestThreads, GatewayAccessLogger logger,
                                             int firstId, int requestsPerThread) throws Exception {
        // submit 启动两批请求。Future.get 等到两批都结束，再把各自的 HTTP 200 数量相加。
        Future<Integer> first = requestThreads.submit(() -> runRequests(logger, firstId, requestsPerThread));
        Future<Integer> second = requestThreads.submit(() ->
                runRequests(logger, firstId + requestsPerThread, requestsPerThread));
        return first.get(5, TimeUnit.SECONDS) + second.get(5, TimeUnit.SECONDS);
    }

    private static int runRequests(GatewayAccessLogger logger, int firstId, int count) {
        int okResponses = 0;
        for (int id = firstId; id < firstId + count; id++) {
            if (handleRequest(logger, id) == OK) {
                okResponses++;
            }
        }
        return okResponses;
    }

    private static int handleRequest(GatewayAccessLogger logger, int id) {
        // 先确定本次请求的响应，再尝试交接用于记录的字段。日志环满时仍返回原状态。
        int responseStatus = OK;
        logger.publish(new AccessLog("trace-" + id, "GET", "/api/orders/" + id, responseStatus,
                Thread.currentThread().getName()));
        return responseStatus;
    }

    /*
     * 远程 Kafka 接入示例（仅注释）。实际接入时在网关启动时创建一个共享 Producer，
     * broker 地址和认证参数由部署配置提供。
     *
     * Properties config = new Properties();
     * config.put("bootstrap.servers", "<broker-host>:9092");
     * config.put("key.serializer", StringSerializer.class.getName());
     * config.put("value.serializer", ByteArraySerializer.class.getName());
     * KafkaProducer<String, byte[]> producer = new KafkaProducer<>(config);
     * LongAdder logPublishFailures = new LongAdder();
     *
     * 网关停机时先排空 Disruptor，再调用 producer.close(Duration.ofSeconds(5))。
     */
    private static void writeLocally(List<AccessLog> batch, AtomicInteger delivered) {
        // 本地交付用制表符分隔字段并转成 UTF-8 字节，借此观察编码工作确实发生在消费线程。
        int bytes = 0;
        for (AccessLog log : batch) {
            byte[] payload = "%s\t%s\t%s\t%d".formatted(log.traceId(), log.method(), log.path(), log.status())
                    .getBytes(StandardCharsets.UTF_8);
            // 远程 Kafka 发送位置（仅注释）。生产网关在这里使用 Protobuf 字节。
            // producer.send(new ProducerRecord<>("gateway-access-log", log.traceId(), payload), (metadata, error) -> {
            //     if (error != null) {
            //         logPublishFailures.increment(); // 发送失败计数
            //     }
            // });
            bytes += payload.length;
        }
        AccessLog sample = batch.get(0);
        System.out.printf("[local] consumer=%s batch=%d bytes=%d sample=%s producer=%s%n",
                Thread.currentThread().getName(), batch.size(), bytes, sample.traceId(), sample.requestThread());
        // delivered 统计这批在本地处理完成的日志。
        delivered.addAndGet(batch.size());
    }

    private static void await(CountDownLatch latch, String description) {
        // 给模拟用的线程协调设置超时。收到中断时保留中断状态，方便上层退出。
        try {
            if (!latch.await(5, TimeUnit.SECONDS)) {
                throw new IllegalStateException("Timed out waiting for " + description);
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted while waiting for " + description, e);
        }
    }

    private static void verifyResult(String scenario, int responses, int delivered, long dropped,
                                     int expectedResponses, int expectedDropped) {
        // 每个模拟请求都应对应一条已交付日志或一次环满丢弃，两边之和应等于请求总数。
        System.out.printf("[%s] http_200=%d delivered=%d dropped=%d%n", scenario, responses, delivered, dropped);
        if (responses != expectedResponses || dropped != expectedDropped || delivered + dropped != responses) {
            throw new IllegalStateException("Unexpected result for " + scenario);
        }
    }
}
```

</details>

## 从第 1 笔订单读 Java 示例

这个例子用订单作为事件。主线程放入第 1 笔订单，金额为 100 分。两个后台线程分别算出手续费 10 分、生成追踪标识 `order-1`。汇总线程等两份结果都齐了，生成一张金额 110 分的回执。后面的订单做同样的事。

| 代码里看到什么                                    | 对应刚才哪一步                       |
| ------------------------------------------ | ----------------------------- |
| `new Disruptor<>(OrderEvent::new, 4, ...)` | 先准备 4 个格子，每个格子里有一个可反复填写的订单对象  |
| `ProducerType.SINGLE`                      | 只有主线程发布订单                     |
| `handleEventsWith(...)`                    | 为每笔订单分别计算手续费和生成追踪标识，两份工作可以同时做 |
| `.then(...)`                               | 等前两份结果都完成，再生成回执               |
| `start()` 和 `publishEvent(...)`            | 启动后台线程，向环中发布订单                |
| `shutdown(...)`                            | 停止发布后，等已经写进去的订单处理完            |

读到 `->` 时，可以把箭头右边理解成“轮到我时要做的事”。例如下面这段会申请格子，把订单编号和金额填到里面，然后由 `publishEvent` 发布。`id` 是传入的订单编号，`sequence` 是 Disruptor 自己给这次写入分配的排队号。

```java
ringBuffer.publishEvent((event, sequence, id) -> {
    event.orderId = id;
    event.amountCents = id * 100L;
}, orderId);
```

程序向 4 个格子发布 8 笔订单，正好演示格子怎样被反复使用。第一笔是 100 分，第二笔是 200 分，以此类推，加上 10% 的手续费后，8 张回执共 3,960 分。程序还会逐张核对订单顺序、金额和追踪标识。

```text
orders=8 totalCents=3960
```

要动手运行，可以在用 **JDK 17** 的 Maven 项目中加入下面的依赖，把 Java 编译版本设为 17，再从 IDE 运行 `OrderPipeline` 的 `main()`。`main()` 是 Java 程序开始执行的入口。这里用 4.0.0，前面的网关用 3.4.4。 [Disruptor 4.0.0 发布说明](https://github.com/LMAX-Exchange/disruptor/releases/tag/4.0.0)

```xml
<dependency>
    <groupId>com.lmax</groupId>
    <artifactId>disruptor</artifactId>
    <version>4.0.0</version>
</dependency>
```

<details>
<summary>展开完整 Java 示例</summary>

```java
package example.disruptor;

import com.lmax.disruptor.BlockingWaitStrategy;
import com.lmax.disruptor.RingBuffer;
import com.lmax.disruptor.TimeoutException;
import com.lmax.disruptor.dsl.Disruptor;
import com.lmax.disruptor.dsl.ProducerType;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * 用订单演示一次完整的线程间交接。主线程发布 8 笔订单，后台线程生成 8 份回执。
 * RingBuffer 只有 4 个槽位，处理后会循环使用这些槽位。
 */
public final class OrderPipeline {
    // 一个槽位里放一个可反复填写的 OrderEvent。金额统一用整数分表示。
    private static final class OrderEvent {
        // 这两个字段由发布者填写，消费线程读取。
        private long orderId;
        private long amountCents;
        // 两个并行处理器各写一个字段，最后的处理器读取两份结果。
        private long feeCents;
        private String auditKey;
    }

    // 回执是独立的不可变对象。槽位用于下一笔订单时，已有回执仍保留自己的值。
    private record Receipt(long orderId, long totalCents, String auditKey) {
    }

    public static void main(String[] args) throws TimeoutException {
        // 只有生成回执的线程写这个列表。主线程等消费结束后再读取。
        List<Receipt> receipts = new ArrayList<>();
        // 给后台线程编号，方便在线程日志或调试器中辨认。
        AtomicInteger threadNumber = new AtomicInteger();
        // OrderEvent::new 告诉 Disruptor 怎样创建槽位对象，启动前会创建 4 个。
        // 只有 main 线程写入，所以选 SINGLE。BlockingWaitStrategy 让空闲消费者等待新事件。
        Disruptor<OrderEvent> disruptor = new Disruptor<>(OrderEvent::new, 4,
                task -> new Thread(task, "order-consumer-" + threadNumber.incrementAndGet()),
                ProducerType.SINGLE, new BlockingWaitStrategy());

        // 前两个处理器都会收到同一笔订单，可以同时工作。手续费按金额的 10% 计算。
        // sequence 是事件的顺序号。endOfBatch 表示本轮可读范围的末尾，本例只用 event。
        disruptor.handleEventsWith(
                (event, sequence, endOfBatch) -> event.feeCents = event.amountCents / 10,
                (event, sequence, endOfBatch) -> event.auditKey = "order-" + event.orderId
        ).then((event, sequence, endOfBatch) -> {
            // then 里的回调会等这笔订单的手续费和审计标识都准备好，再生成回执。
            receipts.add(new Receipt(event.orderId, event.amountCents + event.feeCents, event.auditKey));
            // 字符串已随回执保存。清掉槽位中对它的引用，下次复用时填入新值。
            event.auditKey = null;
        });

        // 先注册处理器，再启动后台线程。start 返回发布端用来写入事件的环。
        RingBuffer<OrderEvent> ringBuffer = disruptor.start();
        try {
            for (long orderId = 1; orderId <= 8; orderId++) {
                // publishEvent 先等空位，再调用箭头后的代码填值，最后把事件标为可读。
                // id 来自最后传入的 orderId。订单 1 的金额为 100 分，订单 2 为 200 分。
                ringBuffer.publishEvent((event, sequence, id) -> {
                    event.orderId = id;
                    event.amountCents = id * 100L;
                }, orderId);
            }
        } finally {
            // 发布循环结束后，最多等 5 秒，让所有已发布的订单完成处理。
            try {
                disruptor.shutdown(5, TimeUnit.SECONDS);
            } catch (TimeoutException e) {
                // 排空超时时通知消费者停止，并向调用方报告异常。
                disruptor.halt();
                throw e;
            }
        }

        // 先核对数量，再按订单编号逐张核对回执。错序、漏单或计算错误都会让程序报错。
        if (receipts.size() != 8) {
            throw new IllegalStateException("Expected 8 receipts, got " + receipts.size());
        }
        long totalCents = 0;
        for (int index = 0; index < receipts.size(); index++) {
            long orderId = index + 1L;
            Receipt expected = new Receipt(orderId, orderId * 110, "order-" + orderId);
            Receipt actual = receipts.get(index);
            if (!expected.equals(actual)) {
                throw new IllegalStateException("Unexpected receipt " + actual);
            }
            totalCents += actual.totalCents();
        }
        System.out.printf("orders=%d totalCents=%d%n", receipts.size(), totalCents);
    }
}
```

</details>
