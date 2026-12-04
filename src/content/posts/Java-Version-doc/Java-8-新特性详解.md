---
slug: java-version-8
title: Java 8 新特性详解
description: Lambda 与 Stream 革命：接口默认方法、Optional、java.time、CompletableFuture、Nashorn 与 Metaspace
published: 2026-03-28
updated: 2026-03-28
tags:
  - Java
  - JDK
  - 版本特性
category: Java
draft: false
series: Java 版本特性详解
seriesOrder: 1
---

> 信息获取：[OpenJDK JDK 8 项目页](https://openjdk.org/projects/jdk8/)、[OpenJDK JEP 索引](https://openjdk.org/jeps/0)、[Oracle Java SE 支持路线图](https://www.oracle.com/java/technologies/java-se-support-roadmap.html)。

## 一、版本概览

| 项目     | 内容                                                                       |
| ------ | ------------------------------------------------------------------------ |
| 发布时间   | 2014 年 3 月 18 日（代号 March 2014）                                           |
| 是否 LTS | 是（Java 历史上第一个 LTS 概念版本，长期支持至今）                                           |
| 规范     | JSR 337（Java SE 8 Specification）                                         |
| 历史地位 | Lambda、Stream 与 `java.time` 奠定现代 Java 的基础 |

Java 8 是 Java 语言与类库演进的分水岭：语言层面由 **JSR 335（Lambda Expressions for the Java Programming Language）** 带来 Lambda、方法引用与接口默认方法；类库层面随之获得 Stream API、Optional、CompletableFuture 与新的日期时间 API（JSR 310）。同时 JVM 层面完成 PermGen 的移除，改为 Metaspace。

---

## 二、核心新增功能

### 2.1 Lambda 表达式（JEP 126）

**JEP**：JEP 126 "Lambda Expressions and Virtual Extension Methods"（JSR 335 的语言部分）。

**详细说明**：Lambda 表达式允许把行为作为值传递，替代冗长的匿名内部类。语法 `(参数) -> 表达式或语句块`，目标类型必须是**函数式接口**（有且仅有一个抽象方法，可用 `@FunctionalInterface` 标注校验）。编译器把 Lambda 编译为 `invokedynamic` 指令（JEP 起即采用该实现策略），而非匿名类。

```java
// Java 7 匿名内部类
Runnable r1 = new Runnable() { public void run() { System.out.println("run"); } };

// Java 8 Lambda
Runnable r2 = () -> System.out.println("run");

// 带参数与返回值（类型可推断，单表达式可省略 return）
Comparator<String> byLen = (a, b) -> a.length() - b.length();
```

**适用场景**：集合遍历/排序回调、事件监听、异步任务、与 Stream API 配合的声明式数据处理。

### 2.2 方法引用（JSR 335）

**详细说明**：当 Lambda 体只是调用一个已有方法时，可以直接引用该方法，四种形式：

```java
// 1. 静态方法引用
Function<String, Integer> parse = Integer::parseInt;
// 2. 特定对象的实例方法引用
String prefix = "log>";
Function<String, String> concat = prefix::concat;
// 3. 某类型任意对象的实例方法引用（第一个参数成为接收者）
Function<String, String> upper = String::toUpperCase;
// 4. 构造器引用
Supplier<ArrayList<String>> maker = ArrayList::new;
```

### 2.3 Stream API（JSR 335 / JEP 107 Bulk Data Operations for Collections）

**JEP**：JEP 107 "Bulk Data Operations for Collections"（JSR 335 的库部分）。

**详细说明**：Stream 是对数据源（集合、数组、I/O 等）的声明式处理管道：数据源 → 中间操作（`filter`/`map`/`sorted`/`distinct`/`flatMap`/`limit`…）→ 终止操作（`collect`/`forEach`/`reduce`/`count`/`anyMatch`…）。特点：惰性求值（中间操作不执行）、可短路（`limit`/`findFirst`）、不修改数据源、只可消费一次；`parallelStream()` 可并行化。

```java
List<String> result = words.stream()
        .distinct()
        .filter(w -> w.length() >= 5)
        .map(String::toUpperCase)
        .collect(Collectors.toList());

// 分组统计
Map<Integer, List<String>> byLen =
        words.stream().collect(Collectors.groupingBy(String::length));
```

**适用场景**：集合过滤/映射/分组/统计替代手写循环；多步数据加工管道；大数据量 CPU 密集计算的并行化。

### 2.4 接口默认方法与静态方法（JEP 126）

**详细说明**：JEP 126 名字中的 "Virtual Extension Methods" 即接口 `default` 方法。接口可提供带实现的默认方法与静态方法，这是 `Collection.stream()` 等新方法能加入旧接口而不破坏已有实现类的关键。

```java
interface Greeter {
    String getName();

    default String greet() { return "你好，" + getName(); }  // 默认方法，实现类可覆盖

    static String host() { return "Java 8"; }               // 接口静态方法
}
```

**适用场景**：库演进中给接口增加方法且保持二进制兼容；接口级工具方法组织。

### 2.5 Optional（JSR 335）

**详细说明**：`Optional<T>` 表示一个可能不存在的非 null 值。`ofNullable(null)` 得到空 `Optional`，`of(null)` 抛出 `NullPointerException`。`map`、`flatMap`、`filter` 用于组合操作，`orElse` 和 `orElseGet` 提供默认值。`Optional` 主要用于方法返回值，变量本身应始终引用一个 `Optional` 实例。

```java
Optional<User> user = findUser(id);
String city = user.map(User::getAddress)
                  .map(Address::getCity)
                  .orElse("未知");
```

### 2.6 新日期时间 API java.time（JSR 310）

**JEP/JSR**：JSR 310 "Date and Time API"（主要作者 Stephen Colebourne，与 Joda-Time 一脉相承）。

**详细说明**：为日期、时间、时区和时间量提供现代 API。与旧接口交互时可通过 `Date.toInstant()`、`Date.from(Instant)` 等方法转换。核心类型如下。

| 类型 | 语义 |
|------|------|
| `LocalDate` / `LocalTime` / `LocalDateTime` | 无时区的日期 / 时间 / 日期时间 |
| `ZonedDateTime` / `OffsetDateTime` | 带时区 / 带偏移的日期时间 |
| `Instant` | 机器视角的 UTC 时间戳（纳秒精度） |
| `Duration` / `Period` | 时间量（时分秒） / 日期量（年月日） |
| `ZoneId` / `ZoneOffset` | 时区 / 时区偏移 |
| `DateTimeFormatter` | 不可变、线程安全的格式化器 |

全部类型不可变、线程安全；工厂方法 + 流式 `with`/`plus`/`minus`；月份从 1 开始。

```java
LocalDate date = LocalDate.of(1990, Month.JUNE, 15);
LocalDate nextMonth = date.plusMonths(1);
Period age = Period.between(date, LocalDate.now());

DateTimeFormatter fmt = DateTimeFormatter.ofPattern("yyyy年MM月dd日");
String text = LocalDateTime.now().format(fmt);
```

### 2.7 CompletableFuture（java.util.concurrent）

**详细说明**：`CompletableFuture` 实现 `CompletionStage` 与 `Future`。`thenApply` 转换结果，`thenCompose` 串联返回 `CompletionStage` 的操作，`thenCombine` 合并两个阶段的结果。未指定执行器的异步方法通常使用 `ForkJoinPool.commonPool()`，非 `Async` 方法可能在完成当前阶段的线程执行。

```java
CompletableFuture<String> page = priceFuture
        .thenCombine(stockFuture, (p, s) -> render(p, s))
        .exceptionally(ex -> "降级页面");
```

**适用场景**：并行调用多个远程服务再汇总（商品页聚合价格/库存/评论）、非阻塞任务编排、超时降级。

### 2.8 Metaspace 取代 PermGen（JEP 122）

**JEP**：JEP 122 "Remove the Permanent Generation"。

**详细说明**：移除 HotSpot 的永久代（PermGen），类元数据移至本地内存的 **Metaspace**（受 `-XX:MetaspaceSize` / `-XX:MaxMetaspaceSize` 控制，默认不设上限），字符串常量池早在 JDK 7 已移入堆。收益：再也见不到 `java.lang.OutOfMemoryError: PermGen space`；`-XX:PermSize`/`-XX:MaxPermSize` 参数被忽略并告警。

### 2.9 Nashorn JavaScript 引擎（JEP 174）

**JEP**：JEP 174 "Nashorn JavaScript Engine"。

**详细说明**：随 JDK 8 引入的新 JavaScript 引擎（`javax.script` API 可用，脚本名 `nashorn`/`js`），基于 JSR 292（`invokedynamic`），性能远超旧的 Rhino，且提供命令行工具 `jjs`。

```java
ScriptEngine engine = new ScriptEngineManager().getEngineByName("js");
Object result = engine.eval("40 + 2"); // 42
```

（后续：JEP 335 在 Java 11 将其废弃，Java 15 正式移除。）

### 2.10 重复注解与类型注解（JSR 308 / JEP 120）

**JEP**：JEP 120 "Repeating Annotations"；类型注解来自 JSR 308 "Annotations on Java Types"（其 JEP 为 JEP 104）。

**详细说明**：
- 重复注解：配合 `@Repeatable` 容器注解，同一注解可在同一位置标注多次；
- 类型注解：注解可标注在泛型类型参数、类型强制转换、`extends`/`implements` 子句、`new` 表达式等**任何使用类型的地方**，配合 `ElementType.TYPE_USE`，为静态检查工具（如 Checker Framework）铺路。

```java
@Repeatable(Roles.class)
@interface Role { String value(); }
@interface Roles { Role[] value(); }

@Role("admin") @Role("developer")   // Java 8 起合法
class Staff { }

// 类型注解：注解用在「类型」上
List<@NonNull String> names = (@NonNull List<String>) obj;
String @NonNull [] array;
```

### 2.11 其他值得知道的改进

| 特性                           | 说明                                                                |
| ---------------------------- | ----------------------------------------------------------------- |
| Base64 编解码                   | `java.util.Base64`（JDK-4681595，终于进入标准库，替代 `sun.misc.BASE64*`）     |
| 并行数组排序                       | `Arrays.parallelSort()`（利用 ForkJoinPool）                          |
| 无符号算术支持                      | `Integer.compareUnsigned` / `divideUnsigned` / `toUnsignedLong` 等 |
| 类型注解可用的反射                    | `AnnotatedType` 及相关反射 API                                         |
| 长期循环冗余的Annotation JSR 250 更新 | `@PostConstruct` 等注解迁至 `java.annotation`                          |

---

## 三、API 增强（新增类与方法明细）

### java.util.function（全新包，约 43 个函数式接口）

| 接口 | 签名 | 典型用途 |
|------|------|---------|
| `Predicate<T>` | `T -> boolean` | 条件过滤 |
| `BiPredicate<T,U>` | `(T,U) -> boolean` | 双参条件 |
| `Function<T,R>` | `T -> R` | 转换 |
| `BiFunction<T,U,R>` | `(T,U) -> R` | 双参转换 |
| `Supplier<T>` | `() -> T` | 惰性产出/工厂 |
| `Consumer<T>` / `BiConsumer<T,U>` | `T -> void` / `(T,U) -> void` | 消费副作用 |
| `UnaryOperator<T>` / `BinaryOperator<T>` | `T -> T` / `(T,T) -> T` | 同型运算 |
| `Int/Long/Double` 系列特化 | 避免装箱 | 数值流 |
| 组合默认方法 | `andThen`/`compose`/`negate`/`and`/`or`/`identity` | 函数组合 |

### java.util.stream（全新包）

| 类别              | 代表 API                                                                                                                                                                                       |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 流创建             | `Collection.stream()`/`parallelStream()`、`Stream.of`、`Arrays.stream`、`Stream.iterate`/`generate`、`IntStream.range`/`rangeClosed`、`BufferedReader.lines()`                                    |
| 中间操作            | `filter`、`map`/`mapToInt/Long/Double`、`flatMap`、`distinct`、`sorted`、`peek`、`limit`、`skip`                                                                                                    |
| 终止操作            | `forEach`/`forEachOrdered`、`collect`、`reduce`、`count`、`min`/`max`、`anyMatch`/`allMatch`/`noneMatch`、`findFirst`/`findAny`、`toArray`                                                          |
| `IntStream` 等特化 | `sum`、`average`、`summaryStatistics`、`boxed`                                                                                                                                                  |
| `Collectors` 工厂 | `toList`、`toSet`、`toMap`、`joining`、`groupingBy`（含下游 collector 重载）、`partitioningBy`、`counting`、`summingInt/Long/Double`、`averaging*`、`minBy`/`maxBy`、`mapping`、`collectingAndThen`、`reducing` |

### java.util（其他）

| 新增                                                                                                                                                   | 说明                                                                                                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `Optional<T>` / `OptionalInt` / `OptionalLong` / `OptionalDouble` | 泛型版支持 `ofNullable`、`map` 和 `flatMap`，基本类型版用 `getAsInt`、`getAsLong` 和 `getAsDouble` 等方法避免装箱 |
| `Map.Entry.comparingByKey()` / `comparingByValue()`                                                                                                  | Map 排序比较器                                                                                                                             |
| `Map.forEach(BiConsumer)` / `getOrDefault` / `putIfAbsent` / `replace` / `replaceAll` / `compute` / `computeIfAbsent` / `computeIfPresent` / `merge` | Map 批量操作（重要！）                                                                                                                         |
| `Iterable.forEach` | 对每个元素执行操作 |
| `Collection.removeIf` / `stream` / `parallelStream`                                                                                                  | 默认方法                                                                                                                                  |
| `Comparator.comparing` / `thenComparing` / `reversed` / `naturalOrder` / `reverseOrder` / `nullsFirst` / `nullsLast`                                 | 比较器构建器                                                                                                                                |
| `String.join`                                                                                                                                        | 静态拼接方法                                                                                                                                |
| `Base64`                                                                                                                                             | 编解码工具（`getEncoder`/`getDecoder`/`getUrlEncoder`/`getMimeEncoder` 等）                                                                   |
| `String.chars()` / `codePoints()`                                                                                                                    | 返回 `IntStream`（按代码单元/码点遍历）                                                                                                            |

### java.util.concurrent

| 新增 | 说明 |
|------|------|
| `CompletableFuture` | 50+ 方法：`supplyAsync`/`runAsync`/`completedFuture`/`thenApply`/`thenAccept`/`thenRun`/`thenCompose`/`thenCombine`/`applyToEither`/`acceptEither`/`runAfterEither`/`exceptionally`/`handle`/`whenComplete`/`allOf`/`anyOf` 及各 Async 重载 |
| `ForkJoinPool.commonPool()` | 公共并行池 |
| `ConcurrentHashMap` 增强 | `keySet`/`reduce`/`search`/`forEach`/`compute`/`merge`/`getOrDefault` 等批量与单键方法 |
| `StampedLock` | 乐观读锁（`tryOptimisticRead`/`validate`） |
| `ConcurrentHashMap.KeySetView` | `ConcurrentHashMap.newKeySet()` |

### java.time（全新包，JSR 310）

| 类 | 关键方法 |
|------|---------|
| `LocalDate` | `now`/`of`/`parse`/`plusDays`/`plusMonths`/`withDayOfMonth`/`isLeapYear`/`until`/`format` |
| `LocalTime` | `now`/`of`/`plusMinutes`/`truncatedTo` |
| `LocalDateTime` | `of`/`toLocalDate`/`toLocalTime`/`atZone` |
| `ZonedDateTime` | `now(ZoneId)`/`withZoneSameInstant`/`plus*` |
| `Instant` | `now`/`ofEpochSecond`/`toEpochMilli`/`truncatedTo` |
| `Duration` / `Period` | `between`/`ofDays`/`ofMinutes`/`toMillis`/`toDays`/`getYears` |
| `DateTimeFormatter` | `ofPattern`/`ISO_LOCAL_DATE` 等常量/`format`/`parse` |
| `ZoneId` / `ZoneOffset` | `of`/`systemDefault`/`getAvailableZoneIds`/`ofHours` |
| `TemporalAdjusters` | `firstDayOfMonth`/`lastDayOfYear`/`next(DayOfWeek)`/`nextOrSame` 等 |

### 其他

| 位置 | 新增 |
|------|------|
| `java.util.Arrays` | `parallelSort` 系列、`setAll`、`parallelSetAll`、`spliterator` |
| `javax.script` | Nashorn 引擎与 `jjs` 工具 |
| `AnnotatedType` 反射族 | `Class.getAnnotatedSuperclass` 等类型注解反射 |
| `FunctionalInterface` | `java.lang` 标注注解 |

---

## 四、性能优化（JVM/GC/编译器）

| 优化                        | 说明                                                                                        |
| ------------------------- | ----------------------------------------------------------------------------------------- |
| Metaspace（JEP 122）        | 类元数据从堆内 PermGen 移到本地内存，按需增长，消除 PermGen OOM                                                |
| Lambda 的 invokedynamic 实现 | 首次调用时引导生成调用点，避免匿名类的类加载与内存开销                                                               |
| Stream 并行化 | 并行流通常使用 `ForkJoinPool.commonPool()`，公共池并行度可通过 `java.util.concurrent.ForkJoinPool.common.parallelism` 配置 |
| 并行数组排序                    | `Arrays.parallelSort` 大数组排序提速明显                                                           |
| HashMap 改进（JEP 180） | 哈希冲突较多且表足够大时，将桶中的链表转换为红黑树，改善碰撞场景下的查找性能 |
| 移除 HotSpot 永久代相关的 GC 复杂度  | Full GC 不再需要压缩 PermGen                                                                    |
| 字符串 `join`/`concat` 内在化   | `String.join` 等利用 `StringJoiner` 减少中间对象                                                   |

**默认 GC**：HotSpot 在服务端配置下仍默认使用 Parallel GC。G1 自 [Java 7u4](https://www.oracle.com/java/technologies/javase/7u4-relnotes.html) 起已正式支持，Java 8 可用 `-XX:+UseG1GC` 显式开启。

---

## 五、安全更新

- **默认禁用弱算法**：JDK 8 起 TLS/SSL 客户端默认禁用 SSL 3.0 的握手协商逐步收紧（后续 8u 更新完全禁用），`jdk.tls.disabledAlgorithms` 可控。
- **JCE 策略**：从 8u161 起默认使用无限强度策略。具体更新版本见 [Oracle JCE 说明](https://www.oracle.com/java/technologies/javase-jce-all-downloads.html)。
- **SHA-1 证书逐步受限**：后续 8u 更新按行业趋势限制仅签名 SHA-1 的证书链。
- **改进 `SecureRandom`**：Linux 上默认使用 `NativePRNG`/`NativePRNGBlocking`，Windows `SHA1PRNG` 行为明确化。
- **JSR 308 类型注解 + 检查工具**：为可插拔类型系统（空指针/污点分析）提供语言基础，属「编译期安全」。
- Java 8 更新的可用性与使用条款取决于发行版和用途。Oracle JDK 的支持范围见 [Oracle Java SE 支持路线图](https://www.oracle.com/java/technologies/java-se-support-roadmap.html)。

---

## 六、重要废弃与移除特性

| 变化                                  | 说明                                              |
| ----------------------------------- | ----------------------------------------------- |
| **移除 PermGen**                      | `-XX:PermSize` / `-XX:MaxPermSize` 被忽略（JEP 122） |
| 废弃 `Thread.stop/suspend/resume` 等   | 继续保留但强烈不建议（后续版本彻底移除/报错）                         |
| `java.util.Date` / `Calendar` | 继续可用。新代码可按需要使用 `java.time`，与旧代码交互时做显式转换 |
| Security Manager | 在 Java 17 标记待移除，Java 24 永久禁用（JEP 411、486） |
| `sun.misc.BASE64*` 内部类              | 由 `java.util.Base64` 替代（内部 API 本就无兼容承诺）         |

---

## 七、版本间关系与升级建议

**向下承接**：Java 8 是对 Java 7 的纯增量更新，旧代码基本无需修改即可编译运行。

**向上升级到 Java 8 的价值**：
1. 函数式风格使集合处理代码减少 50% 以上；
2. `java.time` 消除 `SimpleDateFormat` 线程安全与 `Calendar` 的月份从 0 开始等历史坑；
3. `Map.computeIfAbsent`/`merge` 大幅简化缓存类代码；
4. Metaspace 消除 PermGen 调参负担。

**从 Java 8 向上升级的注意事项**：
- **Java 9 起**：JDK 模块化并开始封装内部 API，服务端默认 GC 改为 G1。
- **Java 11**：移除 Java EE/CORBA 模块（`javax.xml.bind` 等需换依赖）、废弃 Nashorn；
- **到 Java 11/17/21 LTS 的迁移**：重点检查内部 API 依赖（`sun.misc.Unsafe`、`com.sun.*`）、被移除的 JVM 选项（PermSize 等）、默认字符集（Java 18 起为 UTF-8）。

**建议**：新项目不应再选 Java 8；仍在 Java 8 的存量系统建议直接规划到 Java 17 或 21 LTS，一步跨过 Java 11。Java 8 → 11 → 17 的官方长期支持截止时间见 Oracle 与各发行版（如 Temurin、Corretto）的支持矩阵。
