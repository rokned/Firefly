---
slug: reactor-java-getting-started
title: Project Reactor 入门教程｜从 Mono 和 Flux 到背压与 Vert.x 集成
description: 面向熟悉 Java 和 Maven 的开发者，用库存查询理解 Project Reactor 的 Mono、Flux、线程调度、超时与重试、背压和热流，并用 StepVerifier 测试信号、与 Vert.x Future 互转。
published: 2026-12-10
updated: 2026-12-11
tags:
  - Java
  - Reactor
  - Vert.x
  - 响应式编程
category: Java
draft: false
series: vertx
seriesOrder: 2
---

一条库存查询会返回一个数字，也可能查无记录或执行失败。Project Reactor 用 `Mono` 表达单条查询的结果，用 `Flux` 表达一批查询结果。

## 用 Maven 引入 Reactor

示例使用 JDK 21 和 Maven。下面的 `pom.xml` 通过 Reactor BOM `2026.0.0` 管理 `reactor-core` 的版本，解析为 `3.9.0`。`reactor-core` 提供 `Mono` 和 `Flux`。[Reactor 的 Maven 安装说明](https://projectreactor.io/docs/core/release/reference/gettingStarted.html)

```xml
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
    <modelVersion>4.0.0</modelVersion>
    <groupId>example.reactor</groupId>
    <artifactId>reactor-inventory</artifactId>
    <version>1.0.0</version>
    <properties>
        <maven.compiler.release>21</maven.compiler.release>
        <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
    </properties>
    <dependencyManagement>
        <dependencies>
            <dependency>
                <groupId>io.projectreactor</groupId>
                <artifactId>reactor-bom</artifactId>
                <version>2026.0.0</version>
                <type>pom</type>
                <scope>import</scope>
            </dependency>
        </dependencies>
    </dependencyManagement>
    <dependencies>
        <dependency>
            <groupId>io.projectreactor</groupId>
            <artifactId>reactor-core</artifactId>
        </dependency>
    </dependencies>
    <build>
        <plugins>
            <plugin>
                <groupId>org.apache.maven.plugins</groupId>
                <artifactId>maven-compiler-plugin</artifactId>
                <version>3.14.1</version>
            </plugin>
        </plugins>
    </build>
</project>
```

## Mono、Flux 与订阅信号

### 运行第一个序列

`Mono<T>` 最多发出一个值，例如某个 SKU 的库存。`Flux<T>` 可以发出零到多个值，例如一批 SKU。先用 `just` 包装手头已有的值，再用 `subscribe` 注册接收结果的代码。这个例子会依次打印库存 `12`、库存查询完成，以及两个 SKU。[Reactor 响应式编程入门](https://projectreactor.io/docs/core/release/reference/reactiveProgramming.html)

```java
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

class FirstSignalsExample {
    public static void main(String[] args) {
        Mono<Integer> stock = Mono.just(12);
        stock.subscribe(
                quantity -> System.out.println("库存 " + quantity),
                error -> System.err.println("查询失败 " + error.getMessage()),
                () -> System.out.println("库存查询完成"));

        Flux<String> skus = Flux.just("BOOK-001", "PEN-002");
        skus.subscribe(System.out::println, Throwable::printStackTrace);
    }
}
```

### 读懂订阅后的信号

发布者（`Publisher`）提供数据，订阅者（`Subscriber`）接收信号。调用 `subscribe` 建立订阅后，发布者先通过 `onSubscribe` 把 `Subscription` 交给订阅者，再按订阅者的请求发送数据。

| 信号               | 含义      | `FirstSignalsExample` 中的表现        |
| ---------------- | ------- | --------------------------------- |
| `onNext(value)`  | 收到一个值   | `stock` 发出 `12`，`skus` 依次发出两个 SKU |
| `onComplete()`   | 序列正常结束  | `stock` 的完成回调打印 `库存查询完成`          |
| `onError(error)` | 序列以错误结束 | 两个序列都成功，错误回调不会执行                  |

`onComplete` 和 `onError` 都会终止序列。空完成不会发出 `onNext`，`onNext` 的值也不能为 `null`。`stock.subscribe` 依次传入了数据、错误和完成回调，`skus.subscribe` 只传入数据和错误回调。两个 `subscribe` 重载都会自动请求 `Long.MAX_VALUE`，表示不限接收额度。[Reactor 的订阅方式](https://projectreactor.io/docs/core/release/reference/coreFeatures/simple-ways-to-create-a-flux-or-mono-and-subscribe-to-it.html)

### 在命令行限时取得结果

命令行也可以让 `main` 等到结果再退出。下面几个方法都会**发起一次订阅**，并等待各自关心的信号。命令行可以给出 `Duration` 上限，空完成和错误分别按表中约定处理。[Mono API](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/Mono.html) [Flux API](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/Flux.html)

| 调用                          | 返回什么             | 空完成时               |
| --------------------------- | ---------------- | ------------------ |
| `mono.block(limit)`         | 单个结果             | `null`             |
| `mono.blockOptional(limit)` | 装有结果的 `Optional` | `Optional.empty()` |
| `flux.blockFirst(limit)`    | 第一条结果            | `null`             |
| `flux.blockLast(limit)`     | 正常完成前发出的最后一条结果   | `null`             |

等待期间收到错误或超过时限会抛出异常。例如，命令行程序可以在 `main` 中用 `Mono.just(12).block(Duration.ofSeconds(2))` 取得库存值 `12`。

## 创建序列与延迟执行

### 根据手头的数据选择创建方式

| 已有的数据或行为          | 常用方法                                    | 例子                                                              |
| ----------------- | --------------------------------------- | --------------------------------------------------------------- |
| 一个值或若干已知值         | `Mono.just`、`Flux.just`                 | `Mono.just(12)`、`Flux.just("BOOK-001", "PEN-002")`              |
| 可空的单值或 `Optional` | `Mono.justOrEmpty`                      | 有值时发出这个值，否则空完成                                                  |
| 集合或整数范围           | `Flux.fromIterable`、`Flux.range`        | `Flux.fromIterable(skus)` 逐个读集合，`Flux.range(1, 5)` 从 1 起发出 5 个数 |
| 空完成或失败            | `Mono.empty`、`Mono.error`，`Flux` 也有同名方法 | 用空完成表示查无记录，用错误表示查询失败                                            |

### 区分组装时求值和订阅后求值

创建发布者并连接操作符叫**组装**。Java 会先求出方法实参，所以 `Mono.just(readStock())` 会立即调用 `readStock()`。将查询写成 `Mono.fromSupplier(() -> readStock())` 则只在组装时保存函数。

| 写法                                     | 传入的内容                | 查询何时执行                         |
| -------------------------------------- | -------------------- | ------------------------------ |
| `Mono.just(readStock())`               | Java 已经算出的库存数字       | 组装时调用 `readStock()`，以后发出保存的结果  |
| `Mono.fromSupplier(() -> readStock())` | 返回普通值的函数             | 订阅并请求结果时调用函数                   |
| `Mono.fromCallable(() -> readStock())` | 可以声明受检异常的 `Callable` | 订阅并请求结果时调用，受检异常通过 `onError` 传递 |
| `Mono.defer(() -> lookupStock())`      | 返回 `Mono` 的工厂        | 每次订阅时先调用工厂，再订阅它返回的 `Mono`      |

如果工厂返回的是多值序列，可以使用 `Flux.defer`。下面的时序图以直接订阅 `fromSupplier` 为例，把组装、请求一个值和实际查询的位置画在一起。

```mermaid
sequenceDiagram
    participant S as 订阅者
    participant P as Mono
    Note over S,P: 组装时，Mono 保存查询函数
    S->>P: subscribe
    P->>S: onSubscribe
    S->>P: request(1)
    Note over P: 调用 readStock()，得到 12
    P->>S: onNext(12)
    P->>S: onComplete
```

换成 `just` 时，图中的信号顺序相同，查询会移到组装阶段。下面用计数器观察函数执行了几次。输出 `1、1、1、2、3`，前两次订阅读取的是组装时保存的 `1`，最后两次订阅各执行一次计算。

```java
import java.util.concurrent.atomic.AtomicInteger;
import reactor.core.publisher.Mono;

class SubscriptionExample {
    public static void main(String[] args) {
        AtomicInteger calls = new AtomicInteger();
        Mono<Integer> captured = Mono.just(calls.incrementAndGet());
        Mono<Integer> deferred = Mono.fromSupplier(calls::incrementAndGet);

        System.out.println(calls.get());             // 1，组装阶段执行了 just 的参数表达式
        captured.subscribe(System.out::println);    // 1，复用组装时取得的值
        captured.subscribe(System.out::println);    // 1
        deferred.subscribe(System.out::println);    // 2，为这次订阅执行计算
        deferred.subscribe(System.out::println);    // 3，再执行一次
    }
}
```

### 用 fromCallable 和 defer 延后调用

`readStock()` 返回普通的库存数字，并声明可能抛出 `IOException`。`Mono.fromCallable` 保存这次调用，订阅并请求结果后才执行。读到库存时发出 `onNext`，读取失败时由订阅者的错误回调收到 `IOException`。[Mono 创建方法](https://projectreactor.io/docs/core/release/api/reactor/core/publisher/Mono.html)

`lookupStock()` 则返回一个 `Mono<Integer>`。直接调用会立刻执行它的方法体，输出一条日志。用 `Mono.defer` 包装后，每次订阅才调用这个方法，再订阅它返回的 `Mono`。

```java
import reactor.core.publisher.Mono;

import java.io.IOException;

/** 观察返回普通值的方法和返回 Mono 的方法分别在什么时候执行。 */
public final class DeferredSourcesDemo {
    public static void main(String[] args) {
        System.out.println("Assembling publishers");

        // Callable.call() 允许抛出受检异常。这里只保存调用，订阅并请求结果时才执行 readStock。
        Mono<Integer> available = Mono.fromCallable(() -> readStock(true));
        Mono<Integer> unavailable = Mono.fromCallable(() -> readStock(false));

        // 直接调用 lookupStock 会立刻执行其方法体。它返回的 Mono 此时仍未订阅。
        Mono<Integer> direct = lookupStock();
        // defer 保存返回 Mono 的工厂。每次订阅先调用工厂，再订阅那次返回的 Mono。
        Mono<Integer> deferred = Mono.defer(DeferredSourcesDemo::lookupStock);
        System.out.println("Assembly complete");

        available.subscribe(
                quantity -> System.out.println("fromCallable value: " + quantity),
                Throwable::printStackTrace);
        unavailable.subscribe(
                quantity -> System.out.println("fromCallable value: " + quantity),
                error -> System.out.println("fromCallable error: "
                        + error.getClass().getSimpleName() + ": " + error.getMessage()));

        // direct 复用组装时取得的 Mono。deferred 的两次订阅各执行一次 lookupStock。
        direct.subscribe(quantity -> System.out.println("direct: " + quantity), Throwable::printStackTrace);
        deferred.subscribe(quantity -> System.out.println("defer #1: " + quantity), Throwable::printStackTrace);
        deferred.subscribe(quantity -> System.out.println("defer #2: " + quantity), Throwable::printStackTrace);
    }

    private static int readStock(boolean available) throws IOException {
        // 用参数模拟同步数据源的读取成功和失败，让两条路径每次运行都可复现。
        System.out.println("readStock(" + available + ")");
        if (!available) {
            throw new IOException("stock source unavailable");
        }
        return 12;
    }

    private static Mono<Integer> lookupStock() {
        // 这条日志在 Java 方法被调用时打印，专门用于观察 Mono 工厂的执行时机。
        System.out.println("lookupStock() creates a Mono");
        return Mono.just(12);
    }
}
```

运行后，`Assembly complete` 之前只有直接调用 `lookupStock()` 的那条日志。订阅 `fromCallable` 后才出现两次 `readStock` 调用，两次订阅 `defer` 又各打印一次 `lookupStock` 的日志。

```text
Assembling publishers
lookupStock() creates a Mono
Assembly complete
readStock(true)
fromCallable value: 12
readStock(false)
fromCallable error: IOException: stock source unavailable
direct: 12
lookupStock() creates a Mono
defer #1: 12
lookupStock() creates a Mono
defer #2: 12
```

### 用定时信号模拟异步等待

在 `main` 中运行 `Mono.delay(Duration.ofMillis(50)).block(Duration.ofSeconds(2))`，大约 50 ms 后会得到定时信号 `0L`。如果手上已经有库存值，可以用 `Mono.just(12).delayElement(Duration.ofMillis(50))` 延迟发出 `12`。需要周期信号时，`Flux.interval(Duration.ofMillis(50))` 每隔 50 ms 发出一个从 `0L` 开始递增的值。[Mono 的定时方法](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/Mono.html#delay(java.time.Duration)) [Flux.interval](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/Flux.html#interval(java.time.Duration))
```java
Flux.interval(Duration.ofMillis(50))
    .subscribe(i -> System.out.println(i));
```
## 用 doOn 系列观察信号

`doOnNext`、`doOnSuccess` 和 `doOnEach` 都可以在链中添加日志或计数。它们返回原类型的发布者供后续操作符继续组合。观察回调应及时返回，正常执行时会让原信号继续传播。举例来说，`doOnNext(System.out::println)` 会打印库存，接下来的订阅者仍会收到同一个库存值。回调是否会执行取决于实际订阅和经过该位置的信号。[Mono 观察操作符](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/Mono.html#doOnNext(java.util.function.Consumer)) [Flux 观察操作符](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/Flux.html#doOnEach(java.util.function.Consumer))

### 值、成功和错误回调

| 方法                  | 何时调用                             | 回调拿到什么                                                               |
| ------------------- | -------------------------------- | -------------------------------------------------------------------- |
| `doOnNext`          | 每收到一个实际的 `onNext`                | 这个值。空完成时没有回调                                                         |
| `Mono.doOnSuccess`  | `Mono` 成功。有值时在值向下游传递前调用，空完成时也会调用 | 有值时是库存值，空完成时是 `null`                                                 |
| `doOnEach`          | 每个数据、完成或错误信号                     | 一个 `Signal<T>`。用 `getType()` 判断类型，有值时用 `get()`，错误时用 `getThrowable()` |
| `Flux.doOnComplete` | `Flux` 正常完成                      | 无参数。空的 `Flux` 正常完成也会调用                                               |
| `doOnError`         | 上游发出错误时                          | 异常。记录结束后错误继续向下游传播                                                    |

空完成时，`doOnSuccess` 的回调接到 `null`，订阅者收到的是 `onComplete`。一次带值的 `Mono` 订阅通常能在 `doOnEach` 内看到值和完成两条日志。只关心库存值时用 `doOnNext`，需要一起记录三类信号时用 `doOnEach`。[Mono.doOnSuccess](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/Mono.html#doOnSuccess(java.util.function.Consumer)) [Mono.doOnEach](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/Mono.html#doOnEach(java.util.function.Consumer))

### 订阅、需求、取消和终止回调

| 方法                                      | 用途                                             |
| --------------------------------------- | ---------------------------------------------- |
| `doFirst`                               | 在向上游建立订阅前执行，例如记录一次订阅即将开始                       |
| `doOnSubscribe`                         | 上游产生 `Subscription` 时执行，适合记录订阅已经建立             |
| `doOnRequest`                           | 观察当前位置收到的 `request(n)`，参数是请求数量                 |
| `doOnCancel`                            | 下游取消时执行，可以记录取消事件                               |
| `doOnTerminate`、`Flux.doAfterTerminate` | 在正常或错误终止时执行。对于 `Flux`，前者在终止信号向下游传递前执行，后者在传递后执行 |
| `doFinally`                             | 完成、错误或取消之后执行，收到 `SignalType`，适合按结束原因计数         |

`doOnEach` 观察向下游传递的值、完成和错误。要观察订阅、请求或取消，使用上表对应的回调。对于有值的 `Mono`，`doOnTerminate` 会在值向下游传递之前执行。需要同时覆盖错误、正常完成和取消时，用能区分 `ON_COMPLETE`、`ON_ERROR` 和 `CANCEL` 的 doFinally)。[Mono 生命周期 API](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/Mono.html#doFinally(java.util.function.Consumer)) [Flux 生命周期 API](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/Flux.html#doAfterTerminate(java.lang.Runnable))

### 对照五种运行结果

下面依次订阅有值、空完成和失败的 `Mono`，再看正常完成的 `Flux`，最后用 `dispose()` 取消一个仍在等待的 `Mono.never()`。在链上记录信号的日志以 `do...` 开头，实际订阅者打印的日志以 `subscriber` 开头。

```java
import reactor.core.Disposable;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import reactor.core.publisher.Signal;

/** 对照有值、空完成、错误和取消时，观察型操作符会收到什么。 */
public final class SignalHooksDemo {
    public static void main(String[] args) {
        inspectMono("valued Mono", Mono.just(12));
        inspectMono("empty Mono", Mono.empty());
        inspectMono("failed Mono", Mono.error(new IllegalStateException("stock service unavailable")));

        System.out.println("== completed Flux ==");
        Flux.just(12, 5)
                .doOnNext(value -> System.out.println("doOnNext: " + value))
                .doOnComplete(() -> System.out.println("doOnComplete"))
                // doOnTerminate 在终止信号传给下游之前执行。doAfterTerminate 在传递之后执行。
                .doOnTerminate(() -> System.out.println("doOnTerminate"))
                .doAfterTerminate(() -> System.out.println("doAfterTerminate"))
                .subscribe(value -> System.out.println("subscriber value: " + value),
                        error -> System.out.println("subscriber error: " + error.getMessage()),
                        () -> System.out.println("subscriber complete"));

        System.out.println("== cancelled Mono ==");
        // never 保持订阅打开，主动 dispose 才能在这里观察到取消。
        Disposable pending = Mono.never()
                .doOnCancel(() -> System.out.println("doOnCancel"))
                .doFinally(type -> System.out.println("doFinally: " + type))
                .subscribe(value -> System.out.println("subscriber value: " + value),
                        error -> System.out.println("subscriber error: " + error.getMessage()),
                        () -> System.out.println("subscriber complete"));
        pending.dispose();
    }

    private static void inspectMono(String label, Mono<Integer> source) {
        System.out.println("== " + label + " ==");
        source.doFirst(() -> System.out.println("doFirst"))
                .doOnSubscribe(subscription -> System.out.println("doOnSubscribe"))
                // 这个 lambda 版 subscribe 默认请求 Long.MAX_VALUE，表示需求无上限。
                .doOnRequest(count -> System.out.println("doOnRequest: " + count))
                // 有值成功时拿到库存，空成功时拿到 null。null 只是这个回调的参数。
                .doOnSuccess(value -> System.out.println("doOnSuccess: " + value))
                .doOnNext(value -> System.out.println("doOnNext: " + value))
                .doOnEach(SignalHooksDemo::printSignal)
                // 错误仍会传给实际订阅者，下面的 subscriber error 会再次打印它。
                .doOnError(error -> System.out.println("doOnError: " + error.getMessage()))
                .doFinally(type -> System.out.println("doFinally: " + type))
                .subscribe(value -> System.out.println("subscriber value: " + value),
                        error -> System.out.println("subscriber error: " + error.getMessage()),
                        () -> System.out.println("subscriber complete"));
    }

    private static void printSignal(Signal<Integer> signal) {
        // doOnEach 统一收到值、错误和完成这三种 Signal。按类型读取相应的数据。
        switch (signal.getType()) {
            case ON_NEXT -> System.out.println("doOnEach: onNext(" + signal.get() + ")");
            case ON_ERROR -> System.out.println("doOnEach: onError(" + signal.getThrowable().getMessage() + ")");
            case ON_COMPLETE -> System.out.println("doOnEach: onComplete");
            default -> throw new IllegalStateException("unexpected signal " + signal.getType());
        }
    }
}
```

```text
== valued Mono ==
doFirst
doOnSubscribe
doOnRequest: 9223372036854775807
doOnSuccess: 12
doOnNext: 12
doOnEach: onNext(12)
doOnEach: onComplete
subscriber value: 12
subscriber complete
doFinally: onComplete
== empty Mono ==
doFirst
doOnSubscribe
doOnRequest: 9223372036854775807
doOnSuccess: null
doOnEach: onComplete
subscriber complete
doFinally: onComplete
== failed Mono ==
doFirst
doOnSubscribe
doOnRequest: 9223372036854775807
doOnEach: onError(stock service unavailable)
doOnError: stock service unavailable
subscriber error: stock service unavailable
doFinally: onError
== completed Flux ==
doOnNext: 12
subscriber value: 12
doOnNext: 5
subscriber value: 5
doOnComplete
doOnTerminate
subscriber complete
doAfterTerminate
== cancelled Mono ==
doOnCancel
doFinally: cancel
```

`9223372036854775807` 是 `Long.MAX_VALUE`。有值的 `Mono` 中，`doOnEach: onComplete` 是观察回调的日志，实际订阅者仍然先打印 `subscriber value: 12`，再打印 `subscriber complete`。空完成时 `doOnSuccess` 收到 `null`，失败时同一个异常先经过观察回调，后进入订阅者的错误回调。取消那组打印的是 `doOnCancel` 和 `doFinally: cancel`。

## 用操作符组合库存查询

### 先转换、筛选或汇总数据

操作符会返回组装了新步骤的发布者。把新步骤接在后续链中，订阅时它才会处理信号。例如先用 `map(String::strip)` 清理 SKU，再用 `filter(sku -> !sku.isEmpty())` 去掉空白项。[Flux 操作符 API](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/Flux.html)

| 方法                                             | 作用                                        | 库存查询中的用法                                          |
| ---------------------------------------------- | ----------------------------------------- | ------------------------------------------------- |
| `map`、`filter`                                 | `map` 把每个值转换成另一个值。 `filter` 只留下通过条件的值     | 清理 SKU，再去掉空白                                      |
| `take(n)`                                      | 只取前 `n` 条，数量足够后取消上游并完成                    | 查看前几条库存                                           |
| `count()`、`collectList()`                      | 等序列结束，分别得到 `Mono<Long>` 和 `Mono<List<T>>` | 统计查询条数，或将有限批次汇总为列表                                |
| `then()`、`then(next)`、`Mono.thenReturn(value)` | 丢弃前面发出的值，前面成功完成后分别空完成、接着订阅 `next` 或发出给定值  | 用 `Mono.delay(wait).thenReturn(12)` 把定时器的完成接到库存值上 |

空序列经过 `count()` 会得到 `0`，经过 `collectList()` 会得到空列表。`then()` 返回 `Mono<Void>`，适合只关心是否完成的操作。

### 当转换函数本身返回 Mono 或 Flux

`lookupStock(sku)` 返回 `Mono<Stock>`。直接 `map(lookupStock)` 会得到 `Flux<Mono<Stock>>`，外层每条数据都是一个查询发布者。扁平化操作符会订阅这些内部发布者，再把真正的库存值汇入外层。[Flux.flatMapSequential](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/Flux.html#flatMapSequential(java.util.function.Function,int,int)) [Mono.flatMap 与 flatMapMany](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/Mono.html#flatMap(java.util.function.Function))

| 操作符                                             | 启动和输出顺序                              | 适用场景               |
| ----------------------------------------------- | ------------------------------------ | ------------------ |
| `Mono.flatMap(fn)`                              | 给上游的单个值连接一个新的 `Mono`                 | 拿到一个 SKU，再查单个库存结果  |
| `Mono.flatMapMany(fn)`                          | 给上游的单个值连接一个可发出多条数据的发布者，结果为 `Flux`    | 拿到仓库编号，再查询多条库存     |
| `Flux.flatMap(lookup, 2)`                       | 最多同时订阅两个查询，结果可以交错输出                  | 谁先查完就先交付谁          |
| `Flux.concatMap(lookup)`                        | 一个查询结束后再订阅下一个                        | 后一步依赖前一步完成，按输入顺序交付 |
| `Flux.flatMapSequential(lookup, 2, 1)`          | 最多同时订阅两个查询，按输入顺序输出。最后一个参数是每个内部查询的预取量 | 并发查询，保持结果顺序        |
| `Mono.zip(stock, price)`、`stock.zipWith(price)` | 两个来源各发出一个值后合并。任一来源空完成时，组合也空完成        | 同一 SKU 同时需要库存和价格   |

如果已经有多个发布者，`Flux.concat(a, b)` 顺序订阅并拼接，`Flux.merge(a, b)` 可以订阅多个来源，按信号到达的时机合并。

下面用同一批输入 `" BOOK-001 "`、`"   "` 和 `"PEN-002"` 运行这些操作符。清理后只剩 BOOK 和 PEN，模拟查询分别等待 150 ms 和 30 ms。`start` 表示查询被订阅，`ready` 表示查询有了结果，`out` 表示外层订阅者收到了结果。

```java
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.time.Duration;

/** 用一批相同的 SKU 对照查询启动顺序、完成顺序和结果输出顺序。 */
public final class InventoryOperatorsDemo {
    private static final Duration WAIT_LIMIT = Duration.ofSeconds(5);

    public static void main(String[] args) {
        Flux<String> skus = Flux.just(" BOOK-001 ", "   ", "PEN-002")
                .map(String::strip)             // 逐个清理 SKU 的首尾空白。
                .filter(sku -> !sku.isEmpty()); // 空白项不会进入查询。

        // map 的结果仍是 Mono。count 只消费外层元素，所以看不到内部查询的 start 日志。
        Flux<Mono<Stock>> queries = skus.map(InventoryOperatorsDemo::lookupStock);
        System.out.println("map(lookupStock): " + queries.count().block(WAIT_LIMIT) + " inner publishers");

        // 每次调用 printBatch 都会重新订阅 SKU 序列，三种操作符收到相同的输入。
        printBatch("flatMap", skus.flatMap(InventoryOperatorsDemo::lookupStock, 2));
        printBatch("concatMap", skus.concatMap(InventoryOperatorsDemo::lookupStock));
        // 最多订阅两个内部查询，每个内部 Mono 预取一个值，按原有的 SKU 顺序输出。
        printBatch("flatMapSequential", skus.flatMapSequential(InventoryOperatorsDemo::lookupStock, 2, 1));

        System.out.println("== zip ==");
        printQuote("BOOK-001"); // 有库存和价格，得到报价。
        printQuote("PEN-002");  // 价格源空完成，zip 没有可组合的值。
    }

    private static Mono<Stock> lookupStock(String sku) {
        return switch (sku) {
            // 先提交的 BOOK 模拟较慢的查询，方便观察并发和输出顺序的区别。
            case "BOOK-001" -> delayedStock(sku, 12, 150);
            case "PEN-002" -> delayedStock(sku, 5, 30);
            default -> Mono.error(new IllegalArgumentException("unknown SKU " + sku));
        };
    }

    private static Mono<Stock> delayedStock(String sku, int quantity, long delayMs) {
        // 定时器模拟异步查询。start 表示内部查询被订阅，ready 表示它已有结果。
        return Mono.delay(Duration.ofMillis(delayMs))
                .map(tick -> new Stock(sku, quantity))
                .doOnSubscribe(subscription -> System.out.println("start " + sku))
                .doOnNext(stock -> System.out.println("ready " + stock.sku()));
    }

    private static void printBatch(String operator, Flux<Stock> stocks) {
        System.out.println("== " + operator + " ==");
        // out 表示外层订阅者实际收到的值。ready 与 out 可以隔着其他查询的日志。
        stocks.doOnNext(stock -> System.out.printf("out %s %d%n", stock.sku(), stock.quantity()))
                .blockLast(WAIT_LIMIT); // 由命令行入口等待这批演示结束，再开始下一批。
    }

    private static void printQuote(String sku) {
        // 用整数分表示价格。PEN 的价格源只发出完成信号。
        Mono<Integer> priceInCents = "BOOK-001".equals(sku) ? Mono.just(1990) : Mono.empty();
        String quote = Mono.zip(lookupStock(sku), priceInCents, (stock, cents) ->
                        "quote %s: %d in stock, %d cents".formatted(stock.sku(), stock.quantity(), cents))
                .blockOptional(WAIT_LIMIT)
                .orElse("quote " + sku + ": no price");
        System.out.println(quote);
    }

    private record Stock(String sku, int quantity) {}
}
```

一次运行的输出如下。

```text
map(lookupStock): 2 inner publishers
== flatMap ==
start BOOK-001
start PEN-002
ready PEN-002
out PEN-002 5
ready BOOK-001
out BOOK-001 12
== concatMap ==
start BOOK-001
ready BOOK-001
out BOOK-001 12
start PEN-002
ready PEN-002
out PEN-002 5
== flatMapSequential ==
start BOOK-001
start PEN-002
ready PEN-002
ready BOOK-001
out BOOK-001 12
out PEN-002 5
== zip ==
start BOOK-001
ready BOOK-001
quote BOOK-001: 12 in stock, 1990 cents
start PEN-002
quote PEN-002: no price
```

- `map` 只把两个 SKU 变成两个 `Mono<Stock>`。`count()` 统计外层元素，因此这一段只有计数日志。
- `flatMap` 启动两个查询，PEN 先查完也先输出。`concatMap` 等 BOOK 的查询结束才启动 PEN。
- `flatMapSequential` 也启动两个查询。PEN 先 `ready`，结果暂存，等 BOOK 先 `out` 后才输出。并发上限只约束这一层的内部订阅。[Flux.flatMapSequential](https://projectreactor.io/docs/core/release/api/reactor/core/publisher/Flux.html#flatMapSequential(java.util.function.Function,int,int))
- `zip` 收到 BOOK 的库存和价格后生成报价。PEN 的价格源空完成，`zip` 不产生报价，`printQuote` 从 `blockOptional` 得到空的 `Optional`，因此打印 `no price`。[Mono.zip 与空序列](https://projectreactor.io/docs/core/release/reference/faq.html)

## 处理空结果与查询错误

空完成表示查询成功但没有数据，例如查无记录。错误表示这次查询失败，例如未知 SKU 在当前示例里被建模为 `UnknownSkuException`。先确定业务希望收到哪一种信号，再选择处理方法。[Reactor 错误处理](https://projectreactor.io/docs/core/release/reference/coreFeatures/error-handling.html)

| 想处理的情况      | 方法                                    | 例子                       |
| ----------- | ------------------------------------- | ------------------------ |
| 空完成，给固定值    | `defaultIfEmpty(value)`               | 查无库存记录时输出 `未找到`          |
| 空完成，切换发布者   | `switchIfEmpty(alternative)`          | 主库查不到时，订阅负责查询备用库的 `Mono` |
| 错误，保留原错误并记录 | `doOnError(callback)`                 | 统计查询失败次数                 |
| 错误，给固定值     | `onErrorReturn(value)`                | 业务明确允许时，错误后发出默认结果        |
| 错误，切换发布者    | `onErrorResume(error -> alternative)` | 未知 SKU 改为空完成，或改走备用查询     |
| 错误，换成业务异常   | `onErrorMap(fn)`                      | 把底层连接异常转换为仓库服务异常         |

备用库的查询要等空完成后再调用，可以写成 `primary.switchIfEmpty(Mono.defer(() -> lookupBackup(sku)))`。如果要记录被恢复的错误，把 `doOnError` 放在 `onErrorResume` 前面，这样日志会看到原始异常。`doOnError(Type.class, callback)` 可以只记录指定类型的异常。错误终止了出错的上游，恢复操作符接下来会订阅一个替代序列。批量查询想只恢复当前 SKU 时，就在内部查询上设置恢复逻辑。

### 由调用入口发起订阅

`lookupStock` 返回单个查询的 `Mono`，`lookupBatch` 把多次查询组合成 `Flux`。这两个方法只返回发布者，由调用入口决定如何订阅和处理结果。[Reactor 的订阅方式](https://projectreactor.io/docs/core/release/reference/coreFeatures/simple-ways-to-create-a-flux-or-mono-and-subscribe-to-it.html)

下面的 `onStockRequested` 用 `subscribe` 接收信号，分别打印查询结果和未知 SKU 的错误。`main` 用 `block(Duration)` 限时等待单条结果，用 `blockLast(Duration)` 限时等待批次结束并取得最后一条结果。两者都会发起订阅并阻塞调用线程。[Mono.block](https://projectreactor.io/docs/core/release/api/reactor/core/publisher/Mono.html#block(java.time.Duration)) [Flux.blockLast](https://projectreactor.io/docs/core/release/api/reactor/core/publisher/Flux.html#blockLast(java.time.Duration))

| 批次                        | 订阅者收到的库存                 | `blockLast` 的结果          |
| ------------------------- | ------------------------ | ------------------------ |
| 全部已知，依次查询 BOOK、PEN        | BOOK、PEN                 | PEN 的库存记录                |
| 依次查询 BOOK、未知 SKU、PEN，遇错终止 | 先收到 BOOK，随后收到错误，PEN 未被查询 | 抛出 `UnknownSkuException` |
| 同一批次跳过未知 SKU              | BOOK、PEN                 | PEN 的库存记录                |
| 两个 SKU 都未知，全部跳过           | 空完成                      | `null`                   |

`lookupBatchSkippingUnknown` 把 `onErrorResume` 放在 `concatMap` 的内部查询上。遇到 `UnknownSkuException` 时，当前查询改为空完成，`concatMap` 就能继续订阅后面的 SKU。其他异常仍会传给批次订阅者。[Reactor 错误处理](https://projectreactor.io/docs/core/release/reference/coreFeatures/error-handling.html)

```java
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.time.Duration;
import java.util.List;

/** 用同一组库存方法演示入口订阅、错误回调和命令行限时等待。 */
public final class SubscriptionBoundaryDemo {
    private static final Duration WAIT_LIMIT = Duration.ofSeconds(2);

    public static void main(String[] args) {
        // 模拟由应用入口接到的两个事件，覆盖查询成功和失败。
        onStockRequested("BOOK-001");
        onStockRequested("UNKNOWN-001");

        // main 是可以等待结果的命令行入口。限时等待留在这里，业务方法只返回发布者。
        Integer quantity = lookupStock("BOOK-001")
                .delayElement(Duration.ofSeconds(1)) // 模拟结果稍后到达，让 main 实际等待。
                .block(WAIT_LIMIT);
        System.out.println("main block: " + quantity);

        // 用同一个混合批次对照失败和跳过两种策略，未知 SKU 后还保留一条已知 SKU。
        List<String> mixed = List.of("BOOK-001", "UNKNOWN-001", "PEN-002");
        printBatch("all known", lookupBatch(List.of("BOOK-001", "PEN-002")));
        printBatch("unknown fails batch", lookupBatch(mixed));
        printBatch("skip unknown", lookupBatchSkippingUnknown(mixed));
        printBatch("all skipped", lookupBatchSkippingUnknown(List.of("UNKNOWN-001", "UNKNOWN-002")));
    }

    private static void printBatch(String label, Flux<Stock> batch) {
        System.out.println("== " + label + " ==");
        try {
            // doOnNext 逐条观察已发出的库存。批次正常结束后，blockLast 返回最后一条。
            // 全部 SKU 都被跳过时，Flux 空完成，返回值是 null。
            Stock last = batch.doOnNext(stock -> System.out.println("batch item: " + stock))
                    .blockLast(WAIT_LIMIT);
            System.out.println("main blockLast: " + last);
        } catch (UnknownSkuException error) {
            // 批次已经失败，blockLast 会向调用者抛出异常。捕获后继续运行下一组演示。
            System.out.println("batch error: " + error.getMessage());
        }
    }

    private static void onStockRequested(String sku) {
        // 这个入口拥有订阅，分别决定收到库存和收到错误时如何响应。
        lookupStock(sku).subscribe(
                quantity -> System.out.println("event value: " + sku + " = " + quantity),
                error -> System.out.println("event error: " + error.getMessage()));
    }

    private static Mono<Integer> lookupStock(String sku) {
        // 单条查询只返回 Mono，把实际读取和错误交给订阅后的信号处理。
        return Mono.defer(() -> switch (sku) {
            case "BOOK-001" -> Mono.just(12);
            case "PEN-002" -> Mono.just(5);
            default -> Mono.error(new UnknownSkuException(sku));
        });
    }

    private static Flux<Stock> lookupBatch(List<String> skus) {
        // concatMap 依次订阅。单条查询发出错误时，批次终止，后续查询不会被订阅。
        return Flux.fromIterable(skus)
                .concatMap(sku -> lookupStock(sku).map(quantity -> new Stock(sku, quantity)));
    }

    private static Flux<Stock> lookupBatchSkippingUnknown(List<String> skus) {
        return Flux.fromIterable(skus)
                .concatMap(sku -> lookupStock(sku)
                        // 在每条查询内部处理未知 SKU，空完成后 concatMap 会继续下一条。
                        // 按异常类型匹配，其他查询故障会继续传给批次的订阅者。
                        .onErrorResume(UnknownSkuException.class, error -> {
                            System.out.println("skip " + sku);
                            return Mono.empty();
                        })
                        .map(quantity -> new Stock(sku, quantity)));
    }

    record Stock(String sku, int quantity) {}

    private static final class UnknownSkuException extends IllegalArgumentException {
        private UnknownSkuException(String sku) {
            super("unknown SKU " + sku);
        }
    }
}
```

```text
event value: BOOK-001 = 12
event error: unknown SKU UNKNOWN-001
main block: 12
== all known ==
batch item: Stock[sku=BOOK-001, quantity=12]
batch item: Stock[sku=PEN-002, quantity=5]
main blockLast: Stock[sku=PEN-002, quantity=5]
== unknown fails batch ==
batch item: Stock[sku=BOOK-001, quantity=12]
batch error: unknown SKU UNKNOWN-001
== skip unknown ==
batch item: Stock[sku=BOOK-001, quantity=12]
skip UNKNOWN-001
batch item: Stock[sku=PEN-002, quantity=5]
main blockLast: Stock[sku=PEN-002, quantity=5]
== all skipped ==
skip UNKNOWN-001
skip UNKNOWN-002
main blockLast: null
```

遇错终止的批次已经打印了 BOOK 的结果，但 `blockLast` 会抛出异常，命令行入口在 `catch` 中打印 `batch error`。全部跳过时，`null` 表示这个批次正常结束但一条库存记录也没发出。

## 把阻塞调用交给合适的线程

### 根据任务性质选 Scheduler

`Scheduler` 决定任务在哪个线程上执行，也能调度定时任务。普通的 `Mono.just(12).map(i -> i + 1)` 可以在订阅线程上同步运行。调用某些自带异步调度的操作符，例如 `Mono.delay` 或 `Flux.interval`，则会使用相应的定时调度器，常见默认值是 `parallel()`。[Reactor 线程与调度器](https://projectreactor.io/docs/core/release/reference/coreFeatures/schedulers.html)

| 工厂方法                                                           | 执行方式                                        | 适合的任务                     |
| -------------------------------------------------------------- | ------------------------------------------- | ------------------------- |
| `Schedulers.immediate()`                                       | 在提交任务的当前线程立即执行                              | 已在合适的线程上，想沿用当前执行位置        |
| `Schedulers.single()`                                          | 共享的单个工作线程                                   | 短小的非阻塞任务需要串行执行            |
| `Schedulers.parallel()`                                        | 共享的固定大小线程池，默认大小与可用的处理器数相关                   | 数据转换等短小的 CPU 工作，以及非阻塞任务   |
| `Schedulers.boundedElastic()`                                  | 共享调度器，工作线程和排队任务有上限                          | 同步 JDBC、文件读取、只提供阻塞接口的 SDK |
| `Schedulers.newSingle(name)`、`newParallel(name, n)`            | 创建独立的单线程或固定大小调度器                            | 多个组件需要独立的执行资源或线程名         |
| `Schedulers.newBoundedElastic(threadCap, queuedTaskCap, name)` | 创建独立弹性调度器，指定线程上限和每个后备线程的排队上限                | 一个阻塞依赖需要独立的容量限制           |
| `Schedulers.fromExecutorService(executor)`                     | 将已有的 Java `ExecutorService` 包装为 Reactor 调度器 | 应用已经管理专用线程池               |

`boundedElastic()` 隔离的是阻塞等待所占用的线程。线程和队列达到上限时，新的调度任务可能被拒绝。批量查询的并发度仍可按数据库连接池等实际容量设置。通过 `new...` 创建的调度器由创建者在停用时调用 `dispose()`。共享的调度器可在多个流程中使用。[Schedulers API](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/scheduler/Schedulers.html)

### 用 subscribeOn 或 publishOn 指定切换位置

| 操作符                      | 影响的位置                               | 示例                                                      |
| ------------------------ | ----------------------------------- | ------------------------------------------------------- |
| `subscribeOn(scheduler)` | 调度对上游的订阅。对同步源，源调用随之在该调度器执行          | 紧接在 `Mono.fromCallable` 后面，把同步库存查询交给 `boundedElastic()` |
| `publishOn(scheduler)`   | 从链中这一处开始，后续信号回调由指定的调度器执行，直到遇到新的异步边界 | 库存查到后，把后续的 `map` 和日志交给 `parallel()`                     |
```
        向上：subscribe / request / cancel
源 ◄──────────────────────────────── 下游
  ─────────────────────────────────►
        向下：onNext / onError / onComplete
```
- `subscribeOn(S)`：让"订阅源、向上游要数据"这件事跑在 `S` 上。
- `publishOn(S)`：让"它之后的操作符收到数据"跑在 `S` 上。

|          | `subscribeOn`   | `publishOn`   |
| -------- | --------------- | ------------- |
| 影响方向     | 订阅/请求（向上）       | 数据（向下）        |
| 影响范围     | **整条链**（从源到该点）  | **仅该点之后**的操作符 |
| 放的位置     | 放哪都行，效果一样       | 位置很关键，决定分界线   |
| 多个时      | **只有最靠近源的那个生效** | 每个都生效，分段切换    |
| 是否改变数据线程 | 间接（若源同步执行）      | 直接            |

下面用 `Thread.sleep` 模拟一次阻塞查询，再用纯计算生成库存文本。`main` 只负责等待结果。如果查询本身返回非阻塞的发布者，可以直接组合它返回的序列。[封装阻塞调用](https://projectreactor.io/docs/core/release/reference/faq.html)

```java
import java.time.Duration;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;

class SchedulingExample {
    public static void main(String[] args) {
        Mono.fromCallable(() -> {
                    Thread.sleep(30); // 模拟同步 JDBC 或旧 SDK 的阻塞等待
                    System.out.println("查询 " + Thread.currentThread().getName());
                    return 12;
                })
                .subscribeOn(Schedulers.boundedElastic())
                .publishOn(Schedulers.parallel())
                .map(quantity -> {
                    System.out.println("映射 " + Thread.currentThread().getName());
                    return "库存 " + quantity;
                })
                .doOnNext(System.out::println)
                .block(Duration.ofSeconds(5)); // 只由 main 等待，便于观察线程名
    }
}
```

这个例子通常先打印以 `boundedElastic-` 开头的查询线程，再打印以 `parallel-` 开头的映射线程，最后输出 `库存 12`。换了线程的是查询和映射这两个步骤，`main` 仍只负责等待结果。

## 超时、重试与降级

### 区分一次尝试和整个批次的时限

| 方法 | 作用 |
| --- | --- |
| `Mono.timeout(duration)` | 在时限内等单个查询的结果或终止信号，到期则发出 `TimeoutException` |
| `Flux.timeout(duration)` | 限制等首个值和等下一个值的间隔 |
| `retry(n)` | 收到错误后重新订阅，最多额外尝试 `n` 次 |
| `retryWhen(Retry.backoff(n, delay))` | 错误后按 `Retry` 策略重新订阅。这里使用指数退避，`delay` 是最短退避时间 |

`retryWhen` 上游的 `timeout` 会给每次重新订阅一份独立时限。要给整个单条查询设置总时限，可以把 `timeout` 放在 `retryWhen` 后面、降级处理之前。如果业务已经把有限批次用 `collectList()` 汇总成一个 `Mono`，在这个列表结果上设置 `timeout` 就能限制等待整批列表的时间。[Flux.timeout](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/Flux.html#timeout(java.time.Duration)) [Mono.timeout](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/Mono.html#timeout(java.time.Duration))

### 将超时和重试接入库存查询

下面把时间和恢复策略放进 `flatMapSequential` 的内部查询。每个 SKU 享有 500 ms 的单次时限。`Retry.filter` 只选择临时故障，`jitter(0)` 关闭随机抖动，方便重现 50 ms 和 100 ms 的退避时序。`onRetryExhaustedThrow` 指定重试耗尽后抛出的异常，这里用 `signal.failure()` 保留最后一次失败的原因。[Reactor 错误处理与重试](https://projectreactor.io/docs/core/release/reference/coreFeatures/error-handling.html)

临时故障最多重试两次，加上首次调用最多三次。用 `Mono.defer` 包住查询工厂，每次重新订阅都会重新查询。涉及写入时，先确认重复执行的业务语义，再设置重试。

```java
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import reactor.util.retry.Retry;

import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.TimeoutException;
import java.util.function.Function;

/** 将一批 SKU 转成有序的库存结果，分别处理查到、查无数据和超时三种情况。 */
public final class InventoryDemo {
    public static void main(String[] args) {
        List<String> skus = List.of(" BOOK-001 ", "", "PEN-002", "MISSING-001", "SLOW-003");

        // 命令行入口需要等到结果打印完再退出。业务方法返回 Flux，由调用者决定如何订阅。
        findStock(skus, InventoryDemo::sampleLookup)
                .doOnNext(stock -> System.out.printf("%s %s %s%n",
                        stock.sku(), stock.status(), stock.quantity().map(String::valueOf).orElse("-")))
                .blockLast(Duration.ofSeconds(5));
    }

    static Flux<Stock> findStock(Iterable<String> skus, Function<String, Mono<Integer>> lookup) {
        return Flux.fromIterable(skus)
                .map(String::strip)
                .filter(sku -> !sku.isEmpty())
                // 同时订阅最多两个单 SKU 查询。先完成的结果可能暂存，向下游按输入顺序输出。
                // 第三个参数是每个内部 Publisher 的预取量。这里每个 Mono 最多提供一个值。
                .flatMapSequential(sku -> Mono.defer(() -> lookup.apply(sku))
                        // 每次订阅重新调用查询方法，重试会真正发起下一次查询。
                        // timeout 放在 retryWhen 上游，因此每次尝试都有独立的 500 ms 时限。
                        .timeout(Duration.ofMillis(500))
                        .retryWhen(Retry.backoff(2, Duration.ofMillis(50))
                                .jitter(0)
                                .filter(TransientInventoryException.class::isInstance)
                                .onRetryExhaustedThrow((spec, signal) -> signal.failure()))
                        .map(quantity -> new Stock(sku, Optional.of(quantity), Status.FOUND))
                        // 正常结束且没有 onNext 表示查无记录。库存数量为 0 仍属于 FOUND。
                        .switchIfEmpty(Mono.fromSupplier(
                                () -> new Stock(sku, Optional.empty(), Status.MISSING)))
                        // 只转换当前 SKU 的超时。其余错误继续交给批次订阅者。
                        .onErrorResume(TimeoutException.class,
                                error -> Mono.just(new Stock(sku, Optional.empty(), Status.TIMEOUT))),
                        2, 1);
    }

    static Mono<Integer> sampleLookup(String sku) {
        // 定时器到期才产生值，等待期间无需占用线程。PEN 比先提交的 BOOK 更早完成。
        return switch (sku) {
            case "BOOK-001" -> Mono.delay(Duration.ofMillis(150)).thenReturn(12);
            case "PEN-002" -> Mono.delay(Duration.ofMillis(30)).thenReturn(5);
            // 模拟一直未响应的查询。外层 timeout 到期后会取消这次订阅。
            case "SLOW-003" -> Mono.never();
            default -> Mono.empty();
        };
    }

    enum Status { FOUND, MISSING, TIMEOUT }

    record Stock(String sku, Optional<Integer> quantity, Status status) {}

    /** 用独立的异常类型标记允许重新执行的临时故障。 */
    static final class TransientInventoryException extends RuntimeException {
        TransientInventoryException(String message) {
            super(message);
        }
    }
}
```

用 IDE 运行 `InventoryDemo` 的 `main`，预期输出如下。

```text
BOOK-001 FOUND 12
PEN-002 FOUND 5
MISSING-001 MISSING -
SLOW-003 TIMEOUT -
```

查到数据用 `FOUND`，包括库存数量为零的情况。`switchIfEmpty` 把查无记录转换为 `MISSING`。只针对 `TimeoutException` 的 `onErrorResume` 把当前 SKU 超时转换成 `TIMEOUT`，其他 SKU 仍可继续查询。其余未恢复的错误交给批次订阅者处理。

## 背压、取消和热流

### 用 BaseSubscriber 控制接收数量

背压以 `request(n)` 表达需求。下游把接收额度增加 `n`，上游在额度内发出 `onNext`。用 `BaseSubscriber` 可以在 `hookOnSubscribe` 中给出初始额度，在 `hookOnNext` 中决定下一次要多少。`requestUnbounded()` 将额度设为无上限，`cancel()` 主动结束这次订阅。[Reactor 背压与请求转换](https://projectreactor.io/docs/core/release/reference/coreFeatures/simple-ways-to-create-a-flux-or-mono-and-subscribe-to-it.html)

```java
import org.reactivestreams.Subscription;  
import reactor.core.publisher.BaseSubscriber;  
import reactor.core.publisher.Flux;  
  
class DemandExample {  
    private static int count = 0;  
    public static void main(String[] args) {  
        Flux.range(1, 10)  
                .doOnRequest(n -> System.out.println("request(" + n + ")"))  
                .doFinally(signal -> System.out.println("结束信号 " + signal))  
                .subscribe(new BaseSubscriber<Integer>() {  
                    @Override  
                    protected void hookOnSubscribe(Subscription subscription) {  
                        request(2);  
                    }  
                      
                    @Override  
                    protected void hookOnNext(Integer value) {  
                        System.out.println(value);  
                        if (++count % 2 == 0) {  
                            request(2);          // 每处理 5 个，再要 5 个  
                        }  
                        if (value == 5) {  
                            cancel();  
                        }  
                    }  
                });  
    }  
}
```

这段代码每次请求2个，打印 12、34、5 后取消订阅。上游的 `doFinally` 收到 `CANCEL`。观测 `doOnRequest` 时，可以结合它所在的位置判断这些数字的含义。

### 用 Sinks 发布库存变更

**冷流每次订阅都从头重新生产数据；热流只有一个数据源在跑，订阅者只收到订阅之后发出的数据。**

| 维度   | 冷流（Cold）                                            | 热流（Hot）                                                      |
| ---- | --------------------------------------------------- | ------------------------------------------------------------ |
| 数据源  | 每个订阅者独立创建                                           | 全局共享一个                                                       |
| 订阅时机 | 订阅才开始生产                                             | 可能订阅前就在生产                                                    |
| 元素接收 | 从第一个元素开始，完整                                         | 只收到订阅之后的元素                                                   |
| 多次订阅 | 重复执行（可能重复查库/调接口）                                    | 共享同一份数据                                                      |
| 背压   | 每个订阅者可独立请求                                          | 难做，需 `buffer`/`drop`/`latest`                                |
| 典型来源 | `just`、`range`、`interval`、`fromCallable`、`Mono` 返回值 | `Sinks`、`publish().connect()`、`share()`、`replay()`、`cache()` |

库存变更可以用热流广播。在这个示例里，生产者主动发送库存变更，订阅者只接收订阅后发出的事件。`Sinks.Many<String>` 是发送端，`asFlux()` 是供消费者订阅的视图。[Reactor Sinks](https://projectreactor.io/docs/core/release/reference/coreFeatures/sinks.html)

| 方法                                        | 含义                        |
| ----------------------------------------- | ------------------------- |
| `multicast().directBestEffort()`          | 只向当前有需求的订阅者交付新事件，允许慢订阅者漏收 |
| `tryEmitNext(value)`                      | 尝试发送数据，返回发送结果             |
| `tryEmitComplete()`、`tryEmitError(error)` | 尝试发送完成或错误信号，结束这条流         |
| `EmitResult.orThrow()`                    | 发送失败时抛出异常，适合让示例直接暴露失败     |

下面 A 收到 BOOK 和 PEN，晚加入的 B 只收到 PEN。第一个发送发生在无人订阅时，日志会显示 `FAIL_ZERO_SUBSCRIBER`。

```java
import reactor.core.publisher.Sinks;

class HotEventsExample {
    public static void main(String[] args) {
        Sinks.Many<String> events = Sinks.many().multicast().directBestEffort();

        System.out.println(events.tryEmitNext("before-subscribe")); // FAIL_ZERO_SUBSCRIBER
        events.asFlux().subscribe(event -> System.out.println("A " + event));
        events.tryEmitNext("BOOK-001 changed").orThrow();
        events.asFlux().subscribe(event -> System.out.println("B " + event));
        events.tryEmitNext("PEN-002 changed").orThrow();
        events.tryEmitComplete().orThrow();
    }
}
```

生产端可以根据 `tryEmitNext` 的结果处理无人订阅、发送冲突或需求不足。如果需要让新订阅者回看最近几条事件，可以选 `replay().limit(n)`。如果每条更新都要可靠交付，可以先写入支持按序重读的存储，让消费者在漏收时回补。

## 用 StepVerifier 验证信号

`StepVerifier` 会订阅发布者，按顺序验证各个信号。本节的两个测试分别检查按请求数量接收哪些值，以及定时信号是否在指定时刻发出。[Reactor 测试指南](https://projectreactor.io/docs/core/release/reference/testing.html)

在 `pom.xml` 的 `<dependencies>` 中加入测试依赖。`reactor-test` 的版本由 Reactor BOM 管理，JUnit Jupiter 负责运行测试。

```xml
<dependency>
    <groupId>io.projectreactor</groupId>
    <artifactId>reactor-test</artifactId>
    <scope>test</scope>
</dependency>
<dependency>
    <groupId>org.junit.jupiter</groupId>
    <artifactId>junit-jupiter</artifactId>
    <version>5.14.2</version>
    <scope>test</scope>
</dependency>
```

在 `<build><plugins>` 中加入 Surefire 插件：

```xml
<plugin>
    <groupId>org.apache.maven.plugins</groupId>
    <artifactId>maven-surefire-plugin</artifactId>
    <version>3.5.4</version>
</plugin>
```

| 方法                                               | 用途                                               |
| ------------------------------------------------ | ------------------------------------------------ |
| `StepVerifier.create(publisher, initialRequest)` | 测试普通序列，可指定初始需求，例如从 0 开始                          |
| `StepVerifier.withVirtualTime(() -> publisher)`  | 测试使用 Reactor 默认定时调度器的序列，在 Supplier 中创建序列以使用虚拟调度器 |
| `expectSubscription()`、`expectNext(...)`         | 验证收到订阅或指定的下一组值                                   |
| `expectNoEvent(duration)`、`thenAwait(duration)`  | 前者检查这段时间没有信号，后者让指定时间经过。使用虚拟时间时，两者都直接推进时钟         |
| `thenRequest(n)`、`thenCancel()`                  | 主动请求数据或取消，验证背压与资源释放                              |
| `expectComplete()`、`expectError(Type.class)`     | 分别断言正常完成或收到某种错误                                  |
| `verify(duration)`                               | 开始验证，并限制实际等待时间                                   |

下面的第一个测试先请求一条，再请求两条，然后取消。第二个测试先确认前九分钟没有数据，再把虚拟时间推进一分钟。使用 `expectNoEvent` 前先用 `expectSubscription` 消费订阅信号。

```java
import java.time.Duration;
import org.junit.jupiter.api.Test;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import reactor.test.StepVerifier;

class ReactorSignalsTest {
    @Test
    void requestsOnlyWhatItNeeds() {
        StepVerifier.create(Flux.range(1, 5), 0)
                .thenRequest(1)
                .expectNext(1)
                .thenRequest(2)
                .expectNext(2, 3)
                .thenCancel()
                .verify(Duration.ofSeconds(2));
    }

    @Test
    void advancesTheClockWithoutWaitingTenMinutes() {
        StepVerifier.withVirtualTime(() -> Mono.delay(Duration.ofMinutes(10)))
                .expectSubscription()
                .expectNoEvent(Duration.ofMinutes(9))
                .thenAwait(Duration.ofMinutes(1))
                .expectNext(0L)
                .expectComplete()
                .verify(Duration.ofSeconds(2));
    }
}
```

将测试放在 `src/test/java/ReactorSignalsTest.java`，运行 `mvn test`。第二个测试推进的是虚拟时钟，不需要实际等待十分钟。

## 和 Vert.x Future 一起使用

Vert.x 的 `Future<T>` 和 Reactor 的 `Mono<T>` 可以通过 JDK 的 `CompletionStage` 互转。这个边界同时要决定两件事：谁启动订阅，结果回调在哪个上下文执行。[Vert.x CompletionStage 互操作](https://vertx.io/docs/5.0.0/vertx-core/java/#_completionstage_interoperability) [Mono API](https://projectreactor.io/docs/core/3.9.0/api/reactor/core/publisher/Mono.html)

在 `pom.xml` 的 `<dependencies>` 中加入 Vert.x Core：

```xml
<dependency>
    <groupId>io.vertx</groupId>
    <artifactId>vertx-core</artifactId>
    <version>5.2.3</version>
</dependency>
```

| 方法 | 方向与时机 |
| --- | --- |
| `vertxFuture.toCompletionStage()` | 将 Vert.x 的查询结果接到 JDK 的 `CompletionStage` |
| `Mono.fromCompletionStage(() -> stage)`、`Mono.fromFuture(() -> future)` | 借助 Supplier 在订阅时获取结果对象。前者接受任意 `CompletionStage`，后者面向 `CompletableFuture` |
| `mono.toFuture()` | 订阅一次 `Mono`，用 `CompletableFuture` 表达这次订阅的结果 |
| `Future.fromCompletionStage(stage, context)` | 将结果转回 Vert.x，并将结果处理器调度到指定的 Vert.x `Context` |

如果异步客户端要等订阅后才发起请求，把客户端方法调用放进 Supplier。例如下面的 `fromVertx` 就会在订阅时调用 `start.get()`。

```java
import java.util.function.Supplier;
import io.vertx.core.Context;
import io.vertx.core.Future;
import reactor.core.publisher.Mono;

class VertxBridge {
    static <T> Mono<T> fromVertx(Supplier<Future<T>> start) {
        return Mono.fromCompletionStage(() -> start.get().toCompletionStage());
    }

    static <T> Future<T> toVertx(Mono<T> source, Context context) {
        return Future.fromCompletionStage(source.toFuture(), context);
    }
}
```

在 `VertxBridge` 中，`fromVertx` 在 `Mono` 被订阅时才调用 `start.get()`，而 `toVertx` 会立刻通过 `source.toFuture()` 发起订阅。传给 `toVertx` 的 `context` 决定 Vert.x 结果处理器在哪个上下文运行，不会改变 `source.toFuture()` 的调用位置。
完整demo：
```java
import io.vertx.core.Context;  
import io.vertx.core.Future;  
import io.vertx.core.Promise;  
import io.vertx.core.Vertx;  
import reactor.core.publisher.Mono;  
import reactor.core.scheduler.Schedulers;  
  
import java.util.concurrent.TimeUnit;  
import java.util.function.Supplier;  
  
/** 在 Vert.x 和 Reactor 之间转换一次异步库存查询，打印每段代码的执行线程。 */  
public final class VertxFutureDemo {  
    public static void main(String[] args) throws Exception {  
        Vertx vertx = Vertx.vertx();  
        try {  
            Context context = vertx.getOrCreateContext();  
            Promise<Integer> finished = Promise.promise();  
  
            // 从 Vert.x 上下文启动订阅，保证需要上下文的查询入口在 Event Loop 上调用。  
            context.runOnContext(ignored -> {  
                Mono<Integer> stock = fromVertx(() -> lookupOnVertx(vertx))  
                        .publishOn(Schedulers.parallel())  
                        .map(quantity -> {  
                            System.out.println("Reactor 映射 " + Thread.currentThread().getName());  
                            return quantity + 1;  
                        });  
  
                // Reactor 最后的信号由 parallel 发出。显式传入原 Context，让结果回调回到 Vert.x。  
                toVertx(stock, context).onComplete(result -> {  
                    if (result.succeeded()) {  
                        System.out.println("Vert.x 回调 " + Thread.currentThread().getName());  
                        finished.complete(result.result());  
                    } else {  
                        finished.fail(result.cause());  
                    }  
                });  
            });  
  
            // 只在 main 等待。本例的 Event Loop 可继续运行定时器和结果回调。  
            int quantity = finished.future().toCompletionStage().toCompletableFuture().get(5, TimeUnit.SECONDS);  
            System.out.println("库存 " + quantity);  
        } finally {  
            vertx.close().toCompletionStage().toCompletableFuture().get(5, TimeUnit.SECONDS);  
        }  
    }  
  
    static <T> Mono<T> fromVertx(Supplier<Future<T>> start) {  
        // 由订阅触发 Supplier。传入已经创建的 Future 时，底层操作可能早已启动。  
        // 转换提供结果与错误的桥接，底层 Vert.x 操作的取消由其具体 API 决定。  
        return Mono.fromCompletionStage(() -> start.get().toCompletionStage());  
    }  
  
    static <T> Future<T> toVertx(Mono<T> source, Context context) {  
        // toFuture 会订阅 Mono。传给 fromCompletionStage 的 Context 决定 Vert.x 回调的位置。  
        return Future.fromCompletionStage(source.toFuture(), context);  
    }  
  
    private static Future<Integer> lookupOnVertx(Vertx vertx) {  
        System.out.println("Vert.x 查询 " + Thread.currentThread().getName());  
        Promise<Integer> result = Promise.promise();  
        vertx.setTimer(30, ignored -> result.complete(12));  
        return result.future();  
    }  
}
```