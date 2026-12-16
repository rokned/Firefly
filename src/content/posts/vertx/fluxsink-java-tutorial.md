---
slug: fluxsink-java-tutorial
title: FluxSink 入门教程｜把 Java 回调转成 Flux，处理背压与取消
description: 用同一商品的三次库存更新学会 Reactor FluxSink。通过可运行的 Java 示例对比五种溢出策略，观察监听器何时注销，再用 Vert.x 按需读取历史记录，用 StepVerifier 验证结果。
published: 2026-12-16
updated: 2026-12-16
tags:
  - Java
  - Reactor
  - FluxSink
  - Vert.x
  - 背压
category: Java
draft: false
series: vertx
seriesOrder: 3
---

库存系统连续推送了三次，商品余量从 `12` 变成 `9`，又变成 `15`。看板接收了 `12` 就暂停刷新。等它恢复时，应该先看到 `9` 还是直接看到 `15`？如果用户已经关掉看板，谁来通知库存系统停止推送？

`FluxSink<T>` 是 Reactor 为单次订阅提供的信号发送接口。用它把库存回调接到 `Flux<T>` 后，可以分别控制数据怎么发、下游来不及接收时怎么办，以及订阅何时释放资源。

## 第一个 FluxSink 怎样发送数据？

准备一个使用 JDK 21 的 Maven 项目，在 `dependencies` 中加入 Reactor Core。下文各个类使用同一个 Java 包。先运行 `FirstSignals.main`，观察前两次库存更新。需要复习订阅和信号的读者可以先看 [Project Reactor 入门教程](/posts/reactor-java-getting-started/)。

```xml
<dependency>
    <groupId>io.projectreactor</groupId>
    <artifactId>reactor-core</artifactId>
    <version>3.9.0</version>
</dependency>
```

```java
import reactor.core.publisher.Flux;

public class FirstSignals {
    public static void main(String[] args) {
        Flux.<Integer>create(sink -> {
            sink.next(12);
            sink.next(9);
            sink.complete();
        }).subscribe(System.out::println, Throwable::printStackTrace,
                () -> System.out.println("完成"));
    }
}
```

输出依次为 `12`、`9`、`完成`。这里有两个容易混淆的对象。`Flux<Integer>` 交给消费方订阅。`FluxSink<Integer>` 由 `Flux.create` 在订阅时交给生产方，例子中的 `sink` 就是它。每次重新订阅，Reactor 都会再执行一次创建回调，提供一个新的 sink。[Flux.create 的订阅语义](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/Flux.html#create(java.util.function.Consumer))

| 生产方调用 | 订阅者收到 | 约束 |
| --- | --- | --- |
| `sink.next(12)` | `onNext(12)` | 可发零到多次，值不能为 `null` |
| `sink.complete()` | `onComplete()` | 正常结束，后面没有新值 |
| `sink.error(cause)` | `onError(cause)` | 以异常结束，随后无需再调用 `complete()` |

从 `create` 的 lambda 返回，只表示这段 Java 代码执行完毕。要让有限序列正常结束，生产方还得调用 `complete()`。正因为这两件事可以分开发生，我们才能先注册监听器，过一段时间再从回调里发出数据。若数据在创建时已经全部确定，直接写 `Flux.just(12, 9)` 就能得到相同的输出。[FluxSink 信号约定](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/FluxSink.html)

## 怎样把库存监听器接到 Flux？

假设库存 SDK 只暴露一个 `listen` 方法。注册时传入库存变化、连接失败和本批结束三个回调，返回一个用于注销的 `Runnable`。下面用 `StockFeed` 模拟它。测试时主动触发事件，就能精确控制每次推送的时机。

```java
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.Consumer;
import java.util.function.IntConsumer;

final class StockFeed {
    private record Listener(IntConsumer stock, Consumer<Throwable> failure, Runnable end) {}

    private final CopyOnWriteArrayList<Listener> listeners = new CopyOnWriteArrayList<>();

    Runnable listen(IntConsumer stock, Consumer<Throwable> failure, Runnable end) {
        var listener = new Listener(stock, failure, end);
        listeners.add(listener);
        // 每次注册都返回独立的注销操作。
        return () -> listeners.remove(listener);
    }

    void publish(int quantity) {
        listeners.forEach(listener -> listener.stock().accept(quantity));
    }

    void fail(Throwable error) {
        listeners.forEach(listener -> listener.failure().accept(error));
    }

    void finish() {
        listeners.forEach(listener -> listener.end().run());
    }

    int listenerCount() {
        return listeners.size();
    }
}
```

`StockFeed` 只向当前监听者广播，晚订阅看不到过去的值。`CopyOnWriteArrayList` 允许监听器在收到通知的过程中移除自己。这里顺序触发各次通知，实际系统若有多个线程同时回调，还要根据业务序号处理先后顺序。

`StockExample.watch` 完成两件事。它通过方法引用把三个回调连到 `sink`，再把注销操作交给 `onDispose`。运行下面的 `main`，让看板收到两条就退出。

```java
import reactor.core.publisher.Flux;
import reactor.core.publisher.FluxSink;

public final class StockExample {
    static Flux<Integer> watch(StockFeed feed, FluxSink.OverflowStrategy strategy) {
        return Flux.create(sink -> {
            // 每次订阅在这里注册一次，三个回调分别对应三个信号。
            Runnable remove = feed.listen(sink::next, sink::error, sink::complete);

            sink.onCancel(() -> System.out.println("onCancel"));
            // 取消、失败、正常结束都要解除监听。
            sink.onDispose(() -> {
                remove.run();
                System.out.println("onDispose，剩余监听器 " + feed.listenerCount());
            });
        }, strategy);
    }

    public static void main(String[] args) {
        var feed = new StockFeed();
        var stocks = watch(feed, FluxSink.OverflowStrategy.LATEST);
        System.out.println("订阅前 " + feed.listenerCount());

        stocks.take(2).subscribe(
                value -> System.out.println("库存 " + value),
                error -> System.out.println("失败 " + error.getMessage()),
                () -> System.out.println("看板完成"));

        System.out.println("订阅后 " + feed.listenerCount());
        feed.publish(12);
        feed.publish(9);
        feed.publish(15); // 此时监听器已注销，第三个值没有接收者。
    }
}
```

```text
订阅前 0
订阅后 1
库存 12
库存 9
onCancel
onDispose，剩余监听器 0
看板完成
```

第三次 `publish(15)` 发生前，监听器数量已经归零。因此这次看不到 `15` 的原因是 `take(2)` 提前结束了订阅。后面的溢出实验会去掉这个限制，单独观察背压。

## 为什么同时出现 onCancel 和“看板完成”？

在这条链上，`take(2)` 同时面对两个方向。它从上游拿到第二个值后，向上游取消订阅，向下游报告目标已完成。把两个方向分开，就能读懂这组日志。

```mermaid
flowchart LR
    A["库存 SDK"] -->|"回调 12、9"| B["Flux.create"]
    B -->|"onNext"| C["take(2)"]
    C -->|"12、9、onComplete"| D["看板"]
    C -->|"cancel"| B
    B -->|"onDispose 注销"| A
```

保持 `watch` 不变，分别试下面三种操作。测试正常结束和失败时，先去掉 `.take(2)`，只保留第一次 `feed.publish(12)`，然后执行表中的操作。

| 操作 | 看板收到的信号 | 生产方的清理回调 |
| --- | --- | --- |
| `feed.finish()` | 收到 `12`，然后完成 | `onDispose` |
| `feed.fail(new IllegalStateException("库存连接中断"))` | 收到 `12`，然后进入错误处理 | `onDispose` |
| 保留原来的 `take(2)` 和三次推送 | 收到 `12、9`，然后完成 | `onCancel` → `onDispose` |

如果用户手动关闭看板，可以保存 `subscribe(...)` 返回的 `Disposable`，在关闭时调用它的 `dispose()`。这也会取消上游。主动取消本身不会给当前订阅者补发 `onComplete`，上例中的完成信号来自 `take(2)`。

**把所有退出方式都需要的清理写在 `onDispose` 里。** `onCancel` 适合只在提前退出时执行的动作，例如撤销进行中的远程请求。两种回调各自最多注册一个，重复注册会立即处置多出来的回调。要释放多个资源，可以在一个清理函数中统一处理。[Reactor 的清理顺序](https://projectreactor.io/docs/core/release/reference/producing.html) · [FluxSink 回调约束](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/FluxSink.html#onDispose(reactor.core.Disposable))

## 下游只申请一条，五种溢出策略各会怎样？

下游可以用 `request(n)` 告诉上游自己还能再接收多少个元素，这就是 Reactor 实现背压的方式。一次 `request(1)` 让看板有一个名额，交付 `12` 后就用完了。库存 SDK 仍然推送 `9` 和 `15`，这时 `Flux.create` 的第二个参数 `OverflowStrategy` 决定如何处理。

常见的 `subscribe(value -> ...)` 一开始就请求 `Long.MAX_VALUE`，表示不限制数量。即使在回调里睡一秒，也可能只是把推送线程一起阻塞了。要稳定复现需求为零的瞬间，直接用 `BaseSubscriber` 控制请求量。[Reactor 对订阅和需求的说明](https://projectreactor.io/docs/core/release/reference/coreFeatures/simple-ways-to-create-a-flux-or-mono-and-subscribe-to-it.html)

运行 `OverflowExample.main`。每轮都先请求一条，连续推送三次，再给仍然活跃的订阅追加两个名额。观察哪些数字出现在 `追加 request(2)` 之前，哪些在它之后。

```java
import org.reactivestreams.Subscription;
import reactor.core.publisher.BaseSubscriber;
import reactor.core.publisher.FluxSink.OverflowStrategy;

public final class OverflowExample {
    public static void main(String[] args) {
        for (var strategy : OverflowStrategy.values()) {
            // 每轮实验都重新建立数据源和订阅者，避免上一次的需求或终止信号干扰结果。
            var feed = new StockFeed();
            var screen = new BaseSubscriber<Integer>() {
                @Override
                protected void hookOnSubscribe(Subscription subscription) {
                    // BaseSubscriber 默认请求无限量。覆盖它，故意只留一个名额。
                    request(1);
                }

                @Override
                protected void hookOnNext(Integer value) {
                    System.out.println("收到 " + value);
                    // 暂不追加请求，让 9 和 15 都在需求为零的时候到来。
                }

                @Override
                protected void hookOnError(Throwable error) {
                    // ERROR 策略会走这里。记录错误，继续演示其他策略。
                    System.out.println("失败 " + error.getClass().getSimpleName());
                }

                @Override
                protected void hookOnComplete() {
                    System.out.println("完成");
                }
            };

            System.out.println("--- " + strategy + " ---");
            StockExample.watch(feed, strategy).subscribe(screen);
            feed.publish(12);
            feed.publish(9);
            feed.publish(15);

            // ERROR 已经终止。其余策略在同一时刻获得两个额外名额。
            if (!screen.isDisposed()) {
                System.out.println("追加 request(2)");
                screen.request(2);
                feed.finish();
            }
        }
    }
}
```

| 策略 | 追加请求前收到 | 追加请求后再收到 | 对本次推送的处理 |
| --- | --- | --- | --- |
| `BUFFER`（默认） | `12` | `9、15` | 依次缓存，队列没有固定上限 |
| `LATEST` | `12` | `15` | `9` 等待交付时被 `15` 覆盖 |
| `DROP` | `12` | 无 | `9` 和 `15` 到达时没有需求，直接丢弃 |
| `ERROR` | `12`，随后报错 | 已终止 | `9` 到达时发出溢出错误，监听器被注销 |
| `IGNORE` | `12、9、15` | 无 | 忽略需求，三个值都已送出 |

`ERROR` 在这里打印 `OverflowException`，属于 `IllegalStateException`。`IGNORE` 在这个直接打印的订阅者上能看到全部值，但下游若有容量有限的队列，超发可能导致队列溢出。`BUFFER` 在生产速度长期高于消费速度时可能耗尽内存。[五种 OverflowStrategy 的定义](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/FluxSink.OverflowStrategy.html)

**选择策略前，先看一条数据代表什么。** 同一商品的库存快照可以直接用 `15` 刷新看板。若消息是扣减 `3` 件、补入 `6` 件两笔流水，只保留最后一笔就会漏掉扣减，算出 `12 + 6 = 18`。正确结果应为 `12 - 3 + 6 = 15`。这类数据需要逐条处理，优先让上游按需读取，必要时使用可重放的持久化记录。

还有一个容易忽略的边界。`LATEST` 在一个订阅里只保留一个待交付的值。如果 A、B 两件商品共用这条流，B 的更新可能覆盖 A 的更新。想保留每件商品的最新状态，可以先按商品维护库存，再发布整个看板的快照。

## Flux.push 和 Flux.generate 怎样处理同一组库存变化？

前面看到的 `12、9、15` 是三次库存快照。假如 SDK 在一个线程里逐条通知余量，可以用 `Flux.push` 接收。假如手头只有三笔出入库流水 `+12、-3、+6`，需要等下游请求时再逐笔计算余量，可以用 `Flux.generate`。两种写法都只依赖 Reactor Core。

### 用 Flux.push 接收单线程回调

复用前面的 `StockFeed`。运行 `PushExample.main` 时，留意两个数字。看板每次只申请 `1` 条，生产方注册的 `onRequest` 又会打印多少？

```java
import org.reactivestreams.Subscription;
import reactor.core.publisher.BaseSubscriber;
import reactor.core.publisher.Flux;
import reactor.core.publisher.FluxSink;

import java.util.function.LongConsumer;

public final class PushExample {
    static Flux<Integer> watch(StockFeed feed, LongConsumer logRequest) {
        return Flux.push(sink -> {
            // SDK 保证同一生产线程调用这三个回调。push 本身不会安排线程。
            Runnable remove = feed.listen(sink::next, sink::error, sink::complete);
            sink.onDispose(remove::run); // 完成、失败或取消时注销本次监听。

            // push 在注册时通知一次 Long.MAX_VALUE，后续 request 不会再传到这里。
            sink.onRequest(logRequest);
        }, FluxSink.OverflowStrategy.LATEST);
    }

    public static void main(String[] args) {
        var feed = new StockFeed();
        var screen = new BaseSubscriber<Integer>() {
            @Override
            protected void hookOnSubscribe(Subscription subscription) {
                request(1); // 只允许先交付一个值。
            }

            @Override
            protected void hookOnNext(Integer quantity) {
                System.out.println("看板收到 " + quantity);
            }
        };

        watch(feed, n -> System.out.println("push.onRequest " + n)).subscribe(screen);
        // 三次推送都在主线程。12 用完初始需求，随后 15 覆盖待交付的 9。
        feed.publish(12);
        feed.publish(9);
        feed.publish(15);

        System.out.println("看板追加 request(1)");
        screen.request(1); // 此时才交付 15。
        feed.finish();
        System.out.println("剩余监听器 " + feed.listenerCount());
    }
}
```

运行结果如下。

```text
push.onRequest 9223372036854775807
看板收到 12
看板追加 request(1)
看板收到 15
剩余监听器 0
```

第一行的 `9223372036854775807` 就是 `Long.MAX_VALUE`。`Flux.push` 在注册 `onRequest` 时只通知这一次。看板第二次调用 `request(1)` 后，生产方不会再收到一条请求通知。实际交付仍受下游需求和溢出策略约束，所以看板收到 `12` 后停了下来，追加请求才收到 `15`。[FluxSink.onRequest 对 push 和 create 的不同约定](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/FluxSink.html#onRequest(java.util.function.LongConsumer))

这里可以做一个对照实验。只把 `return Flux.push(` 改成 `return Flux.create(`，保留其他代码。两次请求就会分别触发一次参数为 `1` 的通知，收到的库存仍然是 `12、15`。如果需要把每批需求转交给 SDK，或多个线程可能并发调用 `next`、`error`、`complete`，应使用 `Flux.create`。[Reactor 对单生产线程的要求](https://projectreactor.io/docs/core/release/reference/producing.html)

### 两个线程同时向 Flux.push 发送数据会怎样？

看板先收到库存 `12`，写入还没结束，另一个线程又推送了更新的库存 `9`。如果两次 `onNext` 重叠执行，第二次写入可能先完成。这样即使两条消息都收到了，看板最后也可能显示旧值 `12`。

下面复用 `StockFeed`，让两个线程向**同一个订阅的同一个 sink** 发送数据。两轮实验只切换 `Flux.push` 和 `Flux.create`。订阅者请求了无限量数据，两轮都选 `ERROR`，以便单独观察并发写入。

```java
import reactor.core.publisher.Flux;
import reactor.core.publisher.FluxSink;

import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;

public final class PushConcurrencyExample {
    static List<Integer> writeOrder(boolean useCreate) {
        var feed = new StockFeed();
        Consumer<FluxSink<Integer>> register = sink -> {
            Runnable remove = feed.listen(sink::next, sink::error, sink::complete);
            sink.onDispose(remove::run);
        };

        // 唯一的变量是创建方式。两边都有充足需求，ERROR 用来排除缓存和丢弃的影响。
        Flux<Integer> stocks = useCreate
                ? Flux.create(register, FluxSink.OverflowStrategy.ERROR)
                : Flux.push(register, FluxSink.OverflowStrategy.ERROR); // 故意违反单生产者约定

        // 线程安全的列表只记录写入顺序，避免普通 ArrayList 的并发修改干扰结论。
        var writes = new CopyOnWriteArrayList<Integer>();
        var done = stocks.doOnNext(quantity -> {
            if (quantity == 12) {
                // 仅用于复现实验。让另一线程在第一条 onNext 尚未结束时推送 9。
                // 等的是 publish(9) 返回，不要求看板已经写完 9。
                CompletableFuture.runAsync(() -> feed.publish(9))
                        .orTimeout(5, TimeUnit.SECONDS).join();
            }
            writes.add(quantity); // 模拟把当前快照写入看板，最后一个值留在屏幕上。
        }).then().toFuture(); // 建立订阅，保存完成或出错的结果。

        feed.publish(12);
        feed.finish();
        done.orTimeout(5, TimeUnit.SECONDS).join();
        return List.copyOf(writes);
    }

    public static void main(String[] args) {
        System.out.println("push 写入顺序 " + writeOrder(false));
        System.out.println("create 写入顺序 " + writeOrder(true));
    }
}
```

运行 `PushConcurrencyExample.main`，在 Reactor Core 3.9.0 中可以观察到下面的顺序。

```text
push 写入顺序 [9, 12]
create 写入顺序 [12, 9]
```

| 时刻 | 使用 `Flux.push` 的反例 | 换成 `Flux.create` |
| --- | --- | --- |
| 主线程开始处理 `12` | 写入前暂时等待第二次推送 | 写入前同样等待 |
| 另一个线程调用 `publish(9)` | 进入同一订阅者的 `onNext`，先写入 `9` | `9` 暂时排队，推送方法返回 |
| 主线程继续处理 `12` | 写入 `12`，覆盖了更新的 `9` | 先写入 `12`，本次回调返回后再交付 `9` |

`join()` 只为这次实验固定先后顺序，等待的是第二次推送方法返回。如果改为等待看板写完 `9`，串行交付时就会互相等待。实际业务里不要在回调或 Vert.x Event Loop 中这样阻塞。

**线程安全的集合能保护记录本身，无法决定两次回调谁先写完。** `Flux.push` 要求生产方避免并发调用 `next`、`error` 和 `complete`。违反这个前提后，具体表现取决于时序、版本和溢出策略。这里的乱序是一种可复现的后果，其他写法也可能看起来正常。[Reactor 对 push 的约束](https://projectreactor.io/docs/core/release/reference/producing.html) · [Flux.create 对多线程发送的支持](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/Flux.html#create(java.util.function.Consumer,reactor.core.publisher.FluxSink.OverflowStrategy))

当 SDK 可能并发回调时，可以像上面那样使用 `Flux.create`，让同一订阅收到的信号串行交付。也可以先把所有生产回调调度到同一个串行执行上下文，再调用 `Flux.push` 的 sink。如果旧版本的数据比新版本更晚到达，适配器不会自动按业务版本排序。看板仍应根据版本号拒绝过期更新。

### 默认使用 BUFFER，为什么 10 个数字可能只打印 9 个？

上个实验中，两条库存都到达了看板，问题出在写入顺序。换成 `Flux.push` 默认的 `BUFFER` 策略，两个线程并发写入同一个 sink 还可能让某个值根本到不了 `println`。把数据换成不重复的数字 `1` 到 `10`，就能区分**顺序交错**和**元素缺失**。

```java
import reactor.core.publisher.Flux;

import java.util.List;
import java.util.function.Consumer;

public class FluxPushRaceConditionDemo {
    // 只做一次订阅。consumer 捕获这次订阅的 sink，两个线程都会调用它。
    public Consumer<List<Integer>> consumer;

    public Flux<Integer> createNumberSequence() {
        // 反例。省略溢出策略时默认使用 BUFFER，但 push 仍要求单个生产者。
        return Flux.push(sink -> consumer = items -> items.forEach(sink::next));
    }

    public Flux<Integer> createSafeNumberSequence() {
        // 对照组。保持两份输入和发送逻辑不变，只换成支持并发发送的 create。
        return Flux.create(sink -> consumer = items -> items.forEach(sink::next));
    }

    public static void main(String[] args) throws InterruptedException {
        var demo = new FluxPushRaceConditionDemo();
        List<Integer> sequence1 = List.of(1, 2, 3, 4, 5);
        List<Integer> sequence2 = List.of(6, 7, 8, 9, 10);

        // 订阅时给 consumer 赋值。对照实验只需改为调用 createSafeNumberSequence()。
        demo.createNumberSequence().subscribe(System.out::println);

        // 两个列表独立，但两个线程共享同一个 consumer 和同一个 sink。
        Thread t1 = new Thread(() -> demo.consumer.accept(sequence1));
        Thread t2 = new Thread(() -> demo.consumer.accept(sequence2));
        t1.start();
        t2.start();

        // 主线程等两次发送结束。两个生产线程之间仍可能同时调用 sink.next。
        t1.join();
        t2.join();
    }
}
```

#### 怎样判断有没有丢数据？

运行 `FluxPushRaceConditionDemo.main`，检查 `1` 到 `10` 是否各出现一次。例如 `1、6、2、7、3、8、4、9、5、10` 只是两组数据交错。下面这组输出中，数字 `6` 缺失了。

> 1、2、3、4、7、8、9、10、5

订阅时只创建了一个 sink。`t1` 和 `t2` 各自遍历不同的列表，但两次 `consumer.accept(...)` 最终都在调用同一个 `sink.next(...)`。`Flux.push` 要求单生产者，两个线程同时进入 `next` 就打破了这个前提。[Flux.push 的生产者约束](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/Flux.html#push(java.util.function.Consumer))

#### BUFFER 为什么没能保住所有数字？

`BUFFER` 能暂存下游来不及接收的数据，但 `Flux.push` 要求生产方串行发送。Reactor Core 3.9.0 的 `BufferAsyncSink.next` 先调用 `queue.offer(value)` 入队，再调用 `drain()` 取出数据交给下游。默认队列 `SpscLinkedArrayQueue` 按单生产者、单消费者设计。两个线程如果同时读到同一个写入位置，就可能覆盖彼此的值。[Reactor 队列 API](https://projectreactor.io/docs/core/3.9.0/api/reactor/util/concurrent/Queues.html#unbounded(int))

下面的时序图从上往下读，展示 `6` 可能在哪里消失。假设两个线程都读到写入位置 `0`，两次写入之间还没有人取走数据。

```mermaid
sequenceDiagram
    participant A as 线程 t1
    participant Q as BUFFER 队列
    participant B as 线程 t2
    A->>Q: 读到写入位置 0
    B->>Q: 也读到写入位置 0
    B->>Q: 把 6 写入槽位 0
    A->>Q: 把 1 写入槽位 0
    Note over Q: 1 覆盖了 6
    Note over A,B: 两个线程都把写入位置更新为 1
    Q-->>A: 取出 1，交给下游
```

两次写入只留下一个可读取的值。`drain()` 的并发控制发生在入队之后，等它开始取值，`6` 已经丢失了。给 `println` 加锁也无法恢复它。

#### LATEST 怎样替换等待交付的旧值？

把 `Flux.push` 的第二个参数设为 `FluxSink.OverflowStrategy.LATEST`，仍有可能少打印。`LatestAsyncSink` 只用一个 `AtomicReference` 暂存待交付的值。如果 t1 还在执行 `onNext(1)`，t2 又连续推送了 `6` 和 `7`，就会出现下面的情形。

```mermaid
sequenceDiagram
    participant A as 线程 t1
    participant S as LATEST 暂存位
    participant B as 线程 t2
    Note over A: 开始处理 1
    activate A
    B->>S: 放入 6
    Note over S: 6 等待交付
    B->>S: 放入 7
    Note over S: 7 替换了 6
    deactivate A
    Note over A: 处理完 1
    S-->>A: 取出 7，交给下游
```

`getAndSet(7)` 可以原子地完成替换，但暂存位只能容纳一个值。上图中，即使没有两个线程同时写入，`7` 也会替换尚未交付的 `6`。这与 `BUFFER` 中两个线程争用同一写入位置的情况不同。

#### DROP、ERROR 和 IGNORE 为什么会出现回调重叠？

这里的 `subscribe(System.out::println)` 默认请求 `Long.MAX_VALUE`，额度足够接收十个数字。`DROP` 和 `ERROR` 通过额度检查后都会直接调用下游的 `onNext`，`IGNORE` 则跳过额度检查。如果两个线程并发发送，第一个线程还没退出回调，第二个线程就可能进入同一订阅者的回调。

把打印换成更新共享字段 `total += number`，就能看出回调重叠的后果。图中两侧的竖条表示各次回调正在执行的区间。

```mermaid
sequenceDiagram
    participant A as t1 的 onNext(1)
    participant V as 共享字段 total
    participant B as t2 的 onNext(6)
    activate A
    A->>V: 读取 total，得到 0
    activate B
    B->>V: 读取 total，也得到 0
    Note over A,B: 两次回调都在使用旧值 0
    A->>V: 写回 0 + 1 = 1
    deactivate A
    B->>V: 写回 0 + 6 = 6
    deactivate B
    Note over V: 结果为 6，应为 7
```

**两个数字都到了，第一笔更新却被覆盖了。** 如果只检查有没有少打印，就会漏掉这种错误。

把初始需求改成 `request(1)`，`DROP` 和 `ERROR` 还可能超额交付。它们先检查额度，调用 `onNext` 后再扣减。若两个线程都在扣减前读到剩余的一个名额，就可能各交付一条。这些时序展示了违反 `Flux.push` 单生产者约定后可能出现的结果。[Reactor 对生产线程的要求](https://projectreactor.io/docs/core/release/reference/producing.html) · [五种溢出策略的定义](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/FluxSink.OverflowStrategy.html)

#### 换成 Flux.create，第二次回调什么时候开始？

把订阅改成 `demo.createSafeNumberSequence().subscribe(System.out::println);`。`Flux.create` 使用 `SerializedFluxSink` 协调并发发送。假设 `1` 先到，处理期间另一个线程又发来了 `6`，这次 `6` 会先排队。[多生产者队列](https://projectreactor.io/docs/core/3.9.0/api/reactor/util/concurrent/Queues.html#unboundedMultiproducer())

```mermaid
sequenceDiagram
    participant P as 上游回调
    participant S as 串行发送器
    participant D as 订阅者
    P->>S: t1 调用 next(1)
    S->>+D: onNext(1)
    P->>S: t2 调用 next(6)
    Note over S: 6 暂时排队
    D-->>-S: 写回 1，返回
    S->>+D: onNext(6)
    D-->>-S: 写回 1 + 6 = 7
```

这次 `onNext(6)` 开始时，`onNext(1)` 已经返回，所以第二次回调读到的是 `1`。两个生产线程仍然可以同时发送，先后到达的顺序也可能变化，`create` 保证同一订阅的信号串行交付。

**并发发送和下游需求要分开处理。** SDK 可能并发回调时，优先使用 `Flux.create`。如果下游没有额度，`DROP` 仍会丢弃新值，`LATEST` 仍会替换待交付的旧值，`ERROR` 仍会报错。选择溢出策略时，还要看业务能否接受这些结果。

### 用 Flux.generate 逐笔计算库存

现在从库存 `0` 开始，依次入库 `12` 件、发货 `3` 件、补货 `6` 件。每次生成都要记住两件事，下一笔流水的下标和当前库存。`Flux.generate` 的三个参数依次负责创建初始状态、根据状态生成一条数据、在终止或取消后清理最后的状态。

```java
import reactor.core.publisher.Flux;
import reactor.core.publisher.SynchronousSink;

import java.util.List;
import java.util.function.Consumer;

public final class GenerateExample {
    // 三笔流水分别为首次入库、发货和补货。下标指向下一笔尚未处理的流水。
    private static final List<Integer> CHANGES = List.of(12, -3, 6);
    record State(int index, int quantity) {}

    static Flux<Integer> balances(Consumer<State> cleanup) {
        return Flux.generate(
                () -> new State(0, 0), // 每次订阅都从第 0 笔、库存 0 开始。
                (State state, SynchronousSink<Integer> sink) -> {
                    // 一轮只读一笔。先计算新库存，再把它和下一笔下标一起保存。
                    int quantity = state.quantity() + CHANGES.get(state.index());
                    var next = new State(state.index() + 1, quantity);
                    sink.next(quantity);

                    // 最后一轮可以在 next 后立即完成，不需要第四次请求。
                    if (next.index() == CHANGES.size()) {
                        sink.complete();
                    }
                    return next; // 交给下一轮生成函数，结束时交给清理函数。
                },
                cleanup);
    }

    public static void main(String[] args) {
        var stocks = balances(last -> System.out.println("已处理 " + last.index() + " 笔"));
        // 第一次订阅处理两笔后取消，第二次订阅从初始状态重新计算。
        stocks.take(2).subscribe(q -> System.out.println("预览 " + q));
        stocks.subscribe(q -> System.out.println("完整回放 " + q));
    }
}
```

运行 `GenerateExample.main`，对照两次订阅的输出。

```text
预览 12
预览 9
已处理 2 笔
完整回放 12
完整回放 9
完整回放 15
已处理 3 笔
```

第一次订阅中，`take(2)` 收到 `9` 就取消上游。清理函数拿到的状态是 `State(2, 9)`，第三笔补货还没参与计算。第二次订阅会重新调用状态工厂，从 `State(0, 0)` 开始，最终得到 `State(3, 15)`。这里的清理函数只打印笔数，状态里如果持有可关闭的游标，也可以在这里释放它。[Flux.generate 的状态与清理回调](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/Flux.html#generate(java.util.concurrent.Callable,java.util.function.BiFunction,java.util.function.Consumer))

注意生成函数拿到的是 `SynchronousSink<Integer>`。**每轮最多调用一次 `next`**，最后一轮可以接着调用 `complete()`。即使下游一次申请三条，Reactor 也会分三轮调用生成函数。不能把这个 sink 保存下来交给异步回调使用。等待外部通知的场景应使用前面的 `Flux.push` 或 `Flux.create`。[SynchronousSink 使用约束](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/SynchronousSink.html)

### 为什么 Flux.generate 会不停打印 Hello？

前面的生成器在最后一笔流水处理完时调用了 `sink.complete()`。如果每轮只调用一次 `sink.next("Hello")`，不写结束条件，控制台会打印几次 `Hello`？

看下面的 `infinite()`。它会一直打印 `Hello`，后面的 `This will never print!` 没有机会执行。**直接运行 `main` 可以先观察两种能停下来的写法。** 如果要复现无限输出，给程序传入 `--infinite`，观察几行后按 `Ctrl+C` 停止。

```java
import reactor.core.publisher.Flux;

public final class GenerateHelloExample {
    static void infinite() {
        // 反例。每轮发一个值，但没有任何一轮告诉 Reactor 停止生成。
        Flux.generate(sink -> sink.next("Hello"))
              .subscribe(System.out::println);
        System.out.println("This will never print!");
    }

    static Flux<String> greetings() {
        // 同样的无限数据源，把订阅和停止条件交给调用方。
        return Flux.generate(sink -> sink.next("Hello"));
    }

    static Flux<String> once() {
        return Flux.generate(sink -> {
            sink.next("Hello");
            sink.complete(); // 发完第一条就在本轮正常结束。
        });
    }

    public static void main(String[] args) {
        // 只有显式传入 --infinite 才运行反例，默认运行下面两个有限示例。
        if (args.length > 0 && "--infinite".equals(args[0])) {
            infinite();
            return;
        }

        greetings().take(3).subscribe(System.out::println);
        System.out.println("take(3) 之后");

        once().subscribe(System.out::println);
        System.out.println("complete() 之后");
    }
}
```

#### 每轮只发一个值，为什么还能无限输出？

**“每轮最多一次 `next`”限制的是一次生成函数调用，整个订阅可以执行很多轮。** 这三行代码的执行过程如下。

1. `subscribe(System.out::println)` 建立订阅。这个重载默认请求 `Long.MAX_VALUE`，表示下游愿意持续接收数据。
2. `Flux.generate` 在当前线程同步调用生成函数。第一轮发出 `Hello`，订阅者立即打印它。
3. 这一轮返回后，需求仍然存在，数据源也没有完成或失败，订阅者没有取消。Reactor 随即开始下一轮，重复第 2 步。

这里没有切换线程，主线程一直在 `subscribe(...)` 内部生成和打印数据，执行不到下一行。把 `subscribe` 的返回值保存为 `Disposable`，再打算在下一行调用 `dispose()`，同样来不及。若在 Vert.x Event Loop 上运行这段无限循环，其他等待该线程处理的任务也会被拖住。[Reactor 的同步生成规则](https://projectreactor.io/docs/core/release/reference/producing.html) · [订阅时的默认请求量](https://projectreactor.io/docs/core/release/reference/coreFeatures/simple-ways-to-create-a-flux-or-mono-and-subscribe-to-it.html)

#### 在哪里决定停止？

不带参数运行 `GenerateHelloExample.main`，可以看到两个 `subscribe` 后面的语句都执行了。

```text
Hello
Hello
Hello
take(3) 之后
Hello
complete() 之后
```

- **消费方只需要三条**时，`take(3)` 收到第三条后取消上游，同时向下游发送完成信号。生成器无需知道看板想取多少条。
- **生产方知道已经发完**时，可以在最后一次 `next` 后调用 `sink.complete()`。这里的 `once()` 只发一条固定消息，实际开发中直接用 `Flux.just("Hello")` 即可。

只改变调度线程并不会给序列增加结束条件。遇到这类问题，先检查谁负责结束生产或取消订阅。

### 为什么把异步查询放进 Flux.generate 会报错？

假设库存来自一个返回 `CompletableFuture<Integer>` 的接口。很容易把 `pending.thenAccept(sink::next)` 写进生成函数。注册成功时，查询可能还没结束，但 Reactor 已经开始检查本轮有没有发出信号。

下面的反例使用一个尚未完成的 Future，让生成函数先返回。修正版仍然用 `generate` 产生查询下标，把等待结果的工作交给 `Mono.fromFuture`。

```java
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.time.Duration;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.function.IntFunction;

public final class GenerateAsyncExample {
    static Flux<Integer> wrong(CompletableFuture<Integer> pending) {
        return Flux.<Integer>generate(sink -> {
            // 反例。注册回调后本轮就返回了，尚未调用 next、complete 或 error。
            // 回调也不能在本轮结束后继续使用这个 SynchronousSink。
            pending.thenAccept(sink::next);
        }).take(1);
    }

    static Flux<Integer> history(IntFunction<CompletableFuture<Integer>> query) {
        // 正例。生成器只负责同步产生 0、1、2 三个查询下标。
        // concatMap 按顺序订阅。上一笔结束后，才通过 Supplier 发起下一笔查询。
        return Flux.<Integer, Integer>generate(() -> 0, (index, sink) -> {
            sink.next(index);
            if (index == 2) {
                sink.complete();
            }
            return index + 1;
        }).concatMap(index -> Mono.fromFuture(() -> query.apply(index)));
    }

    public static void main(String[] args) {
        // 手工创建一个未完成的 Future，排除查询恰好提前完成的情况。
        var pending = new CompletableFuture<Integer>();
        wrong(pending).subscribe(
                value -> System.out.println("意外收到 " + value),
                error -> System.out.println(error.getClass().getSimpleName()
                        + " " + error.getMessage()));
        pending.cancel(false); // 反例已经报错，取消模拟查询，避免再触发过期回调。

        var snapshots = List.of(12, 9, 15);
        var result = history(index -> CompletableFuture.supplyAsync(() -> snapshots.get(index)))
                .collectList()
                .block(Duration.ofSeconds(5)); // 只在命令行主线程等待整个实验结束。
        System.out.println("异步回放 " + result);
    }
}
```

运行 `GenerateAsyncExample.main`。反例的错误回调会打印第一行异常，程序随后继续运行修正版，输出查询结果。

```text
IllegalStateException The generator didn't call any of the SynchronousSink method
异步回放 [12, 9, 15]
```

反例的执行顺序如下。

1. `take(1)` 向上游申请一条数据，Reactor 调用一次生成函数。
2. `pending` 还没有结果，`thenAccept` 只注册了回调。生成函数返回时，`next`、`complete`、`error` 都没有执行。
3. Reactor 在本轮结束时发出 `IllegalStateException`。此时查询仍未完成。即使结果稍后到达，原来的 `SynchronousSink` 也已经失效。[SynchronousSink 的调用范围](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/SynchronousSink.html)

如果测试用的是 `CompletableFuture.completedFuture(12)`，`thenAccept` 可能在生成函数返回前就执行，看起来一切正常。换成真正需要等待的查询，问题就会暴露。给整个流加 `subscribeOn` 或 `publishOn` 也无法延长这一轮的有效期。直接在生成函数里 `join()` 会阻塞执行线程，尤其要避免在 Event Loop 上这么做。

**一次异步查询**可以直接使用 `Mono.fromFuture(() -> query.apply(0))`。**连续查询多条记录**时，示例让 `generate` 每轮同步发出一个下标。`concatMap` 按顺序订阅每个 `Mono`，订阅时才调用 `query.apply(index)`，因此前一次查询完成后才会发起下一次。查询失败会通过 `onError` 传给下游。这里的下标固定为 `0、1、2`，实际项目也可以直接用 `Flux.range(0, 3)` 来产生它们。[Mono.fromFuture 的延迟创建](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/Mono.html#fromFuture(java.util.function.Supplier)) · [concatMap 的顺序保证](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/Flux.html#concatMap(java.util.function.Function))

## 上游能按需读取时，怎样用 onRequest？

实时监听器只会推送，给它加一个 `onRequest` 回调也不会让 SDK 自动暂停。历史库存接口则可以等到下游申请数据后再读。下面用 Vert.x 的 Event Loop 模拟一次异步读取，每次最多取 `n` 条。

在 Maven 依赖中加入 Vert.x Core。这里用到的 `Context.runOnContext` 会将任务安排到指定的 Context 上异步执行。关于 Event Loop 的线程模型，可以参考 [Vert.x 5 入门](/posts/vertx5-java-getting-started/) 和 [Vert.x Context API](https://vertx.io/docs/apidocs/io/vertx/core/Context.html#runOnContext(io.vertx.core.Handler))。

```xml
<dependency>
    <groupId>io.vertx</groupId>
    <artifactId>vertx-core</artifactId>
    <version>5.2.3</version>
</dependency>
```

```java
import io.vertx.core.Context;
import io.vertx.core.Vertx;
import reactor.core.publisher.Flux;
import reactor.core.publisher.FluxSink;

import java.time.Duration;
import java.util.List;

public final class HistoryExample {
    static Flux<Integer> replay(Context context) {
        return Flux.create(sink -> {
            // 每个订阅都从第一条开始，只有指定的 Context 能推进游标。
            var rows = List.of(12, 9, 15).iterator();

            sink.onRequest(n -> context.runOnContext(ignored -> {
                if (sink.isCancelled() || !rows.hasNext()) {
                    return;
                }
                System.out.println("onRequest(" + n + ")");
                // 同时受请求量、剩余数据量和取消状态约束。
                for (long sent = 0; sent < n && rows.hasNext() && !sink.isCancelled(); sent++) {
                    sink.next(rows.next());
                }
                if (!rows.hasNext() && !sink.isCancelled()) {
                    sink.complete();
                }
            }));
        }, FluxSink.OverflowStrategy.ERROR); // 超额发送时暴露实现错误，便于测试发现。
    }

    public static void main(String[] args) {
        Vertx vertx = Vertx.vertx();
        try {
            // 只在 main 线程等待结果。
            replay(vertx.getOrCreateContext())
                    .limitRate(2, 0)
                    .doOnNext(value -> System.out.println("历史库存 " + value))
                    .blockLast(Duration.ofSeconds(5));
        } finally {
            vertx.close().toCompletionStage().toCompletableFuture().join();
        }
    }
}
```

运行 `HistoryExample.main` 会得到下面的输出。

```text
onRequest(2)
历史库存 12
历史库存 9
onRequest(2)
历史库存 15
```

`limitRate(2, 0)` 把下游的大请求拆成每批两条，当前批次消耗完再申请下一批。第一批读取 `12、9`。第二批只剩 `15`，发完就可以调用 `complete()`，无需凑满两条。请求量限制的是数据条数，完成信号不占名额。[limitRate 的批次规则](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/Flux.html#limitRate(int,int))

将这个例子换成真实异步接口时，有三个细节会直接影响结果。

1. **先准备游标和清理动作，再注册 `onRequest`。** 订阅者可能已经请求过数据，注册时就会收到累计需求。`n` 可能大于一，也可能是 `Long.MAX_VALUE`。远程接口通常要限制单次读取的页大小，并保留剩余需求。
2. **让同一个执行上下文推进游标。** `onNext` 里可以立刻追加请求。把读取排回同一个 Event Loop，可避免在当前循环中递归操作游标。这里每次最多遍历三条内存记录，实际调用数据库应使用异步接口，避免阻塞 Event Loop。异步失败时在失败回调中调用 `sink.error(cause)`。
3. **取消后停止后续工作。** `isCancelled()` 能跳过还没执行的任务。已经发出的远程请求，需要通过接口提供的取消句柄中止。`requestedFromDownstream()` 可以查看当前剩余需求，它只提供瞬时读数，多个生产线程不能靠它各自预留名额。[FluxSink 的请求与取消 API](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/FluxSink.html#onRequest(java.util.function.LongConsumer))

## 如何用 StepVerifier 验证背压和清理？

日志能帮助理解执行顺序。要防止以后改动代码时悄悄丢数据或泄漏监听器，可以用测试明确写出请求量、预期值和最终监听器数量。在 Maven 依赖中加入与 Reactor Core 同版本的 `reactor-test` 和 JUnit Jupiter，使用支持 JUnit 5 的测试运行器。[Reactor 测试指南](https://projectreactor.io/docs/core/release/reference/testing.html)

```xml
<dependency>
    <groupId>io.projectreactor</groupId>
    <artifactId>reactor-test</artifactId>
    <version>3.9.0</version>
    <scope>test</scope>
</dependency>
<dependency>
    <groupId>org.junit.jupiter</groupId>
    <artifactId>junit-jupiter</artifactId>
    <version>5.14.2</version>
    <scope>test</scope>
</dependency>
```

```java
import org.junit.jupiter.api.Test;
import reactor.core.publisher.FluxSink.OverflowStrategy;
import reactor.test.StepVerifier;

import java.time.Duration;

import static org.junit.jupiter.api.Assertions.assertEquals;

class StockExampleTest {
    private static final Duration TIMEOUT = Duration.ofSeconds(3);

    @Test
    void latestKeepsOnlyTheNewestPendingSnapshot() {
        var feed = new StockFeed();
        StepVerifier.create(StockExample.watch(feed, OverflowStrategy.LATEST), 1)
                .then(() -> feed.publish(12))
                .expectNext(12)
                // 两次回调发生在追加请求之前，15 会替换尚未交付的 9。
                .then(() -> feed.publish(9))
                .then(() -> feed.publish(15))
                .thenRequest(2)
                .expectNext(15)
                .then(feed::finish)
                .expectComplete()
                .verify(TIMEOUT);

        assertEquals(0, feed.listenerCount());
    }

    @Test
    void cancelsBeforeAnyDemandAndDiscardsPendingValue() {
        var feed = new StockFeed();
        StepVerifier.create(StockExample.watch(feed, OverflowStrategy.LATEST), 0)
                .then(() -> feed.publish(12))
                .thenCancel()
                .verify(TIMEOUT);

        assertEquals(0, feed.listenerCount());
    }
}
```

用 JUnit 运行 `StockExampleTest`。第一个测试给出一个初始名额，先收到 `12`，再让 `9` 和 `15` 在没有需求时先后到达。如果把策略改成 `BUFFER`，追加请求后就会先收到 `9`，`expectNext(15)` 会失败。这能验证测试确实区分了两种策略。

第二个测试从零需求开始，在已有待交付数据时取消订阅。最后的断言检查 SDK 上还剩几个监听器。这里只检查下游没有收到值还不够，忘记注销的监听器仍然会占用资源。

## 什么时候选择 Flux.create、Flux.push、Flux.generate 或 Sinks.Many？

| 数据来源 | 建议的入口 | 选择依据 |
| --- | --- | --- |
| 已经有一组内存数据 | `Flux.fromIterable` | 直接遍历即可，省去手工维护游标 |
| 同步逐个生成下一项 | `Flux.generate` | 每次生成回调最多发一个值 |
| 单个生产线程主动推送 | `Flux.push` | 支持溢出策略，`onRequest` 只在注册时收到一次 `Long.MAX_VALUE` |
| 多线程回调，或需要把请求量转交给上游 | `Flux.create` | 每个订阅独立注册，支持按需读取 |
| 应用主动维护共享的事件源 | `Sinks.Many` | 可以选择多播或回放，再通过 `asFlux()` 提供给订阅者 |

`Flux.create` 自身不会创建线程。库存推送实验的回调在主线程执行，历史回放的异步执行来自 `runOnContext`。若多个订阅者需要共同消费一条外部连接，应先明确连接由谁创建和关闭，避免每次订阅都新建一条连接。[Reactor 的序列创建方式](https://projectreactor.io/docs/core/release/reference/producing.html) · [共享事件与回放](https://projectreactor.io/docs/core/release/reference/coreFeatures/sinks.html)

回到最初的库存看板，单个商品只显示当前余量时，`LATEST` 让看板恢复后直接显示 `15`。需要还原每笔变化时，先把需求传给支持按批读取的上游。若消费方换成 HTTP 客户端，还可以在每次写入成功后再请求下一条，具体做法见 [FluxSink 桥接 Vert.x SSE](/posts/fluxsink-vertx-sse/)。
