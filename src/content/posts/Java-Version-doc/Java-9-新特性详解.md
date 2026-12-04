---
slug: java-version-9
title: Java 9 新特性详解
description: 模块化系统 JPMS 落地、JShell、集合工厂方法、私有接口方法、G1 成为默认 GC
published: 2026-03-29
updated: 2026-03-29
tags:
  - Java
  - JDK
  - 版本特性
category: Java
draft: false
series: Java 版本特性详解
seriesOrder: 2
---

> 信息获取：[OpenJDK JDK 9 项目页](https://openjdk.org/projects/jdk9/)、[OpenJDK JEP 索引](https://openjdk.org/jeps/0)、[Oracle Java SE 支持路线图](https://www.oracle.com/java/technologies/java-se-support-roadmap.html)。

## 一、版本概览

| 项目     | 内容                                                           |
| ------ | ------------------------------------------------------------ |
| 发布时间   | 2017 年 9 月 21 日（多次延期：原计划 2016 年）                             |
| 是否 LTS | 否（这是最后一个「特性驱动」发布；此后改为每 6 个月固定发版，LTS 为 8 → 11 → 17 → 21 → 25） |
| 规模     | 约 90+ 个 JEP，JDK 历史上最大的模块化改造                                  |
| 历史地位 | Project Jigsaw 落地，JDK 模块化并引入孵化模块，为后续半年一版的节奏建立基线 |

Java 9 对运行环境的主要影响是 JDK 模块化、内部 API 分阶段封装以及服务端默认 GC 改为 G1。语言层面交付了私有接口方法和改进的 try-with-resources。

---

## 二、核心新增功能

### 2.1 模块系统 JPMS（JEP 261）

**JEP**：JEP 261 "Module System"（Project Jigsaw 的核心交付，规范为 JSR 376）。

**详细说明**：Java 平台模块系统（JPMS，Java Platform Module System）用 `module-info.java` 显式声明模块的依赖（`requires`）与导出（`exports`）：

```java
module com.example.app {
    requires java.sql;                  // 依赖 java.sql 模块
    requires transitive java.logging;   // 传递依赖：依赖本模块者自动可见
    exports com.example.app.api;        // 只导出 api 包，其他包对模块外不可见
    opens com.example.app.model;        // 运行时开放反射访问（给 Jackson 等框架）
    uses com.example.spi.Plugin;        // 声明消费 ServiceLoader 服务
    provides com.example.spi.Plugin     // 提供服务实现
        with com.example.app.MyPlugin;
}
```

关键收益：
- **强封装**：未 `exports` 的包，模块外编译期与运行期均不可访问（反射也不行，除非 `opens`）；
- **可靠配置**：启动期解析模块依赖图，缺依赖立即失败而非运行时 `NoClassDefFoundError`；
- **JDK 自身模块化**：每个模块隐式依赖 `java.base`，`java.sql`、`java.xml` 和 `java.logging` 等 API 位于各自模块。类路径上的代码属于未命名模块，访问范围仍受模块解析和导出规则约束。

**常用兼容选项**：`--add-exports`/`--add-opens`/`--add-reads`/`--illegal-access`（Java 9–15 期间过渡，`permit` 为默认，Java 16 起默认 deny）。

**适用场景**：大型应用/库做显式边界治理、减少类路径地狱、追求启动加速与 jlink 定制运行时。

### 2.2 JShell（JEP 222）

**JEP**：JEP 222 "jshell: The Java Shell (Read-Eval-Print Loop)"。

**详细说明**：JDK 自带的官方 REPL。免建类、免写 main，逐条求值表达式，支持补全（Tab）、历史、`/vars`、`/methods`、`/list`、`/save` 等斜杠命令。

```
$ jshell
jshell> 1 + 2
$1 ==> 3
jshell> List.of("a", "b")
$2 ==> [a, b]
jshell> /exit
```

**适用场景**：学习语言/API、快速验证单个表达式、教学演示。

### 2.3 集合工厂方法（JEP 269）

**JEP**：JEP 269 "Convenience Factory Methods for Collections"。

**详细说明**：`List.of`、`Set.of`、`Map.of`、`Map.ofEntries` + `Map.entry` 一行创建**不可变**集合：不允许 null 元素（创建即抛 NPE）、`Set.of` 不允许重复元素、结构不可变（修改抛 `UnsupportedOperationException`）、存储紧凑。

```java
List<String> colors = List.of("红", "绿", "蓝");
Set<Integer> primes = Set.of(2, 3, 5, 7);
Map<String, Integer> scores = Map.of("语文", 90, "数学", 95);
Map<String, Integer> big = Map.ofEntries(
        Map.entry("k1", 1), Map.entry("k2", 2), /* ... */ Map.entry("k11", 11));
```

**适用场景**：小型只读常量集合（Java 8 时代要 `Collections.unmodifiableList(Arrays.asList(...))` 两层包装）。

### 2.4 私有接口方法（JEP 213）

**JEP**：JEP 213 "Milling Project Coin"（打磨 Project Coin，Java 7 语言小改进的续篇）。

**详细说明**：接口可定义 `private` 与 `private static` 方法，供多个 `default`/`static` 方法共享逻辑，消除 Java 8 时代 default 方法之间的重复代码。同属 JEP 213 的还有：try-with-resources 可用 effectively final 变量、匿名类的钻石操作符改进（`new Foo<>() {}` 可推断）、`_` 不再允许作为标识符。

```java
interface RewardService {
    private void validate(int points) { /* 共享校验 */ }
    default int redeemNormal(int p) { validate(p); return p / 10; }
    default int redeemVip(int p)    { validate(p); return (int) (p * 0.15); }
}
```

### 2.5 改进的 try-with-resources（JEP 213）

**详细说明**：try 的资源括号里可以直接引用**已存在的 effectively final 变量**，无需在括号里重新声明。

```java
Resource resource = acquire();      // Java 8：try (Resource r = resource) {...}
try (resource) {                    // Java 9：直接引用，离开块自动 close
    resource.use();
}
```

### 2.6 进程 API ProcessHandle（JEP 102）

**JEP**：JEP 102 "Process API Updates"。

**详细说明**：新增 `java.lang.ProcessHandle`（及 `ProcessHandle.Info`）：
- `ProcessHandle.current()`：当前进程句柄；
- `pid()` / `isAlive()` / `parent()` / `children()` / `descendants()`；
- `info()`：命令、参数、启动时间 `startInstant`、累计 CPU 时间 `totalCpuDuration`（多为 `Optional`）；
- `onExit()`：返回 `CompletableFuture<ProcessHandle>`，异步等进程退出；
- `allProcesses()`：系统进程流。

```java
ProcessHandle.current().pid();
Process child = new ProcessBuilder("java", "-version").start();
child.toHandle().onExit().thenAccept(h -> System.out.println(h.pid() + " 退出"));
```

**适用场景**：进程监控与编排、运维型工具、子进程生命周期管理（老 API 只能轮询 `isAlive`）。

### 2.7 Stack-Walking API（JEP 259）

**JEP**：JEP 259 "Stack-Walker API"。

**详细说明**：`java.lang.StackWalker` 惰性按需遍历调用栈，支持选项（`RETAIN_CLASS_REFERENCE`、`SHOW_REFLECT_FRAMES`、`SHOW_HIDDEN_FRAMES`）与 `walk(Function<Stream<StackFrame>, T>)` 里的流式过滤（`limit`/`filter`），替代昂贵且难以裁剪的 `new Throwable().getStackTrace()`。

```java
StackWalker.getInstance().walk(frames -> frames
        .limit(3)
        .map(f -> f.getClassName() + "." + f.getMethodName())
        .collect(Collectors.toList()));
```

**适用场景**：框架定位调用方（日志上下文、依赖注入判断）、低开销诊断。

### 2.8 CompletableFuture 增强

**详细说明**（无独立 JEP，属核心库更新）：
- `orTimeout(long, TimeUnit)`：超时以 `TimeoutException` 异常完成；
- `completeOnTimeout(T, long, TimeUnit)`：超时以默认值正常完成（降级）；
- `delayedExecutor(long, TimeUnit[, Executor])`：延迟调度执行器；
- `copy()`：行为等价副本，外部可完成而不影响原 future；
- `minimalCompletionStage()`：只读 `CompletionStage` 视图，隐藏可变方法；
- `completeAsync(Supplier[, Executor])`：异步补全；
- `failedFuture(Throwable)` / `failedStage(...)`：直接构造失败 future。

### 2.9 紧凑字符串（JEP 254）

**JEP**：JEP 254 "Compact Strings"。

**详细说明**：`String` 内部改为 `byte[]` 加编码标志。Latin-1 字符串的内容数组由每个字符 2 字节降到 1 字节，非 Latin-1 字符串仍用 UTF-16 表示。应用整体堆占用的变化取决于数据分布。可用 `-XX:-CompactStrings` 关闭。

### 2.10 G1 成为默认 GC（JEP 248）

**JEP**：JEP 248 "Make G1 the Default Garbage Collector"。

**详细说明**：G1 取代 Parallel GC，成为 32 位和 64 位服务端配置的默认收集器。G1 将堆划分为多个 region，按回收收益等因素选择回收区域，以 `-XX:MaxGCPauseMillis` 作为停顿目标。仍可通过 `-XX:+UseParallelGC` 选择 Parallel GC。

### 2.11 其他值得知道的特性

| 特性 | JEP | 说明 |
|------|-----|------|
| 多版本 JAR | JEP 238 | 同一 JAR 内为不同 JDK 版本提供不同 class 实现 |
| 统一日志 | JEP 158 | `-Xlog` 统一 JVM 日志框架 |
| 自定义运行时 | JEP 282 | `jlink` 按模块依赖构建定制运行时映像 |
| 统一 ARM 端口 | JEP 297 | 统一 ARM 32 位和 64 位端口的实现 |
| HotSpot 构建系统 | JEP 284 | 将 HotSpot 纳入统一的 JDK 构建系统 |
| HTTP/2 客户端（孵化） | JEP 110 | 模块 `jdk.incubator.httpclient`，API 包 `jdk.incubator.http`，Java 11 以 `java.net.http` 转正 |
| 集合工厂的顺序 | JEP 269 | `List.of` 保留参数顺序，`Set.of`、`Map.of` 的迭代顺序未规定 |
| 下载 JDK 源码 | — | `java.base` 等模块源码可直接浏览 |

---

## 三、API 增强（新增类与方法明细）

### java.util（集合工厂与增强）

| 新增 | 说明 |
|------|------|
| `List.of(...)`（11 个重载，含可变参数版） | 不可变列表 |
| `Set.of(...)`（同上） | 不可变集合，禁重复 |
| `Map.of(...)`（10 对以内重载） | 不可变映射 |
| `Map.ofEntries(Map.Entry...)` / `Map.entry(K,V)` | 超过 10 对的不可变映射 |
| `List.copyOf` / `Set.copyOf` / `Map.copyOf` | 由既有集合拷贝出不可变版本 |
| `Optional.stream()` | Optional 转 Stream（空则空流） |
| `Optional.ifPresentOrElse(Consumer, Runnable)` | 存在/不存在分别处理 |
| `Optional.or(Supplier<Optional>)` | 为空时的备选 Optional |

### java.util.concurrent

| 新增 | 说明 |
|------|------|
| `CompletableFuture.orTimeout` / `completeOnTimeout` / `delayedExecutor` / `copy` / `minimalCompletionStage` / `completeAsync` / `failedFuture` | 见 2.8 |
| `SubmissionPublisher<T>` | 发布-订阅（Flow）的简单实现 |
| `java.util.concurrent.Flow` | 响应式流规范的四接口：`Publisher`/`Subscriber`/`Subscription`/`Processor`（Java 9 内置 Reactive Streams） |

### java.lang / java.lang.reflect

| 新增 | 说明 |
|------|------|
| `ProcessHandle` / `ProcessHandle.Info` | 进程 API（JEP 102） |
| `StackWalker` / `StackWalker.StackFrame` / `Option` | 栈遍历（JEP 259） |
| `Runtime.version()` | 结构化的 `Runtime.Version`（解析版本号组件） |
| `ClassLoader.getPlatformClassLoader()` | 平台类加载器概念（取代扩展类加载器，JEP 260 相关） |
| `Class.getModule()` / `Module` API | 反射读取模块信息 |
| `VarHandle`（java.lang.invoke） | 字段的原子/内存序操作（替代部分 Unsafe 用法） |
| `StackFrame`（内部） | 通过 `StackWalker` 获取 |

### java.time

| 新增 | 说明 |
|------|------|
| `Duration` | `toDaysPart()`、`toHoursPart()` 等方法可读取时长的各组成部分 |
| `LocalDate.datesUntil(...)` | 日期区间流 |
| `LocalDate.ofInstant` / `LocalTime.ofInstant` 等 | 由 Instant 直接转换（此前需经 ZonedDateTime） |
| `Duration.divideBy` / `Duration.subtractFrom` 等 | 补充运算 |

### java.io / java.nio

| 新增 | 说明 |
|------|------|
| `InputStream.transferTo(OutputStream)` | 将剩余字节复制到输出流并返回写入量 |
| `InputStream.readAllBytes()` / `readNBytes(byte[], int, int)` | 读到流末尾，或者将有限字节数读入给定缓冲区 |
| `Files.list` / `walk` / `lines` 等已有 | — |

### 其他

| 位置 | 新增 |
|------|------|
| `String` | 内部存储改 byte[]（JEP 254，行为不变）；`chars()`/`codePoints()` 继续可用 |
| `javax.tools` / `java.util.spi` | 编译器/工具 SPI 模块化适配 |
| `Objects.requireNonNullElse` / `requireNonNullElseGet` | 为空时使用默认值或通过 `Supplier` 计算默认值 |
| ` Arrays.mismatch(...)` | 首个差异位置（注意：`Files.mismatch` 是 Java 12 的 API） |
| `Math` | `Math.fma` / `multiplyHigh`（融合乘加等） |
| `Reader.transferTo(Writer)` | 字符流一行复制 |
| `Stream.iterate(Predicate)` 重载 | 带终止条件的无限流 |
| `Stream.takeWhile` / `dropWhile` / `ofNullable` | （实为 Java 9 的 `Stream` 增强，JDK-8072777 等） |

> 勘误提示：`Stream.takeWhile`/`dropWhile`/`ofNullable` 与 `Collectors.flatMapping`/`filtering` 均为 Java 9 新增（JDK-8072726 等核心库更新），文档列表将其归入 Java 9 是准确的；网上不少资料误标为 Java 8。

---

## 四、性能优化（JVM/GC/编译器）

| 优化                                   | JEP/说明                                                            |
| ------------------------------------ | ----------------------------------------------------------------- |
| 紧凑字符串（JEP 254）                       | 堆内存大幅下降（纯 Latin-1 字符串减半），GC 压力随之减小                                |
| G1 默认化（JEP 248）                      | 大堆场景暂停可控；`-XX:MaxGCPauseMillis` 目标驱动                              |
| 分代收集合并日志与 `jcmd` G1 支持               | 诊断便利                                                              |
| 字符串拼接使用 `invokedynamic`（JEP 280） | `javac` 将字符串 `+` 编译为由 `StringConcatFactory` 引导的调用点 |
| jlink 裁剪运行时（JEP 282 相关）              | 模块化应用可产出几十 MB 的定制 JRE，启动更快                                        |
| JIT/编译器                              | Compact strings、改进的字符串连接内联、`invokedynamic` 引导优化                   |
| 短周期字符串/数组内建优化                        | —                                                                 |
| CDS 归档                               | `-Xshare` 改进，AppCDS 在 Java 10 转正                                  |
| 诊断命令统一                               | JEP 158 统一日志：`-Xlog:gc*` 等                                        |

---

## 五、安全更新

- **封装多数内部 API（JEP 260）**：模块只导出声明的包。JDK 9 对部分类路径反射访问保留了过渡行为，`sun.misc.Unsafe` 等少数关键内部 API 仍可通过 `jdk.unsupported` 访问。
- **模块化安全组件**：`java.security` 相关模块独立，安全策略随模块显式声明。
- **禁用 SHA-1 证书链限制**：9 起 TLS 逐步收紧（`jdk.certpath.disabledAlgorithms`）。
- **反序列化过滤（JEP 290）**：`ObjectInputFilter` 可按类名和流的深度、引用数等限制 `ObjectInputStream` 的反序列化输入。
- **`jdk.tls` 协议属性**：客户端默认不再启用 SSLv3/弱套件（按后续 9u 更新逐步收紧）。
- **SHA3 家族哈希（JDK-8051408）**：`MessageDigest.getInstance("SHA3-256")` 可用。

---

## 六、重要废弃与移除特性

| 变化                                       | 说明                                                                     |
| ---------------------------------------- | ---------------------------------------------------------------------- |
| **清理 JVM 选项** | Java 8 已忽略 `-XX:PermSize` / `-XX:MaxPermSize`，升级时可从启动脚本删除 |
| **移除 ` endorsed` 与 `ext` 目录机制（JEP 220）** | 扩展类加载器（`java.ext.dirs`）与 endorsed-standards 机制被移除，改为 `-classpath`/模块路径 |
| **弃用 Applet API（JEP 289）** | Java 17 标记为待移除（JEP 398），Java 26 移除（JEP 504） |
| **弃用 `Class.newInstance()`** | 迁移到 `getDeclaredConstructor().newInstance()`，并按新 API 处理构造器抛出的异常 |
| **`javah` 标记待移除** | 使用 `javac -h` 生成 JNI 头文件，`javah` 在 Java 10 移除（JEP 313） |
| **Java EE 与 CORBA 模块标记待移除** | JAXB、JAX-WS 等在 Java 9 过渡，Java 11 移除（JEP 320） |
| **`rt.jar` 消失**                          | 类库按模块存储于 `lib/modules` 运行时映像（JEP 220 运行时映像重构）；依赖解析 `rt.jar` 的工具需改造     |

---

## 七、版本间关系与升级建议

**与 Java 8 的关系**：类路径程序运行在未命名模块中。迁移时要检查模块导出、默认 GC、运行时目录布局，以及 `_` 已成为关键字等源码兼容性变化。

**从 Java 8 升级到 9 的检查清单**：
1. 是否用了 `sun.misc.*` / `com.sun.*` 内部 API？→ 换公开 API 或加 `--add-opens`/`--add-exports`（长期方案是替换）；
2. 是否依赖 `rt.jar`/`tools.jar`（IDE、字节码工具、Lombok 旧版、Javassist 旧版常见踩坑）？→ 升级工具版本；
3. `java.ext.dirs` / endorsed 机制？→ 改 classpath/模块路径；
4. JAXB/JAX-WS（Java EE 模块）？→ Java 9 只是警告，Java 11 会移除，尽早换 Maven 坐标；
5. GC 调优参数需按 G1 重新审视。

**不建议停在 Java 9**：它是非 LTS 版本且是过渡形态。实际升级应从 Java 8 直接规划到 **Java 11 或 17 LTS**；Java 9 的模块系统价值在 jlink 定制运行时与库封装治理，对微服务/CLI 工具尤其有用。

**后续演进**：Java 16 默认强封装 JDK 内部（JEP 396），Java 17 取消整体放开访问的过渡方式（JEP 403）。`sun.misc.Unsafe` 仍有例外，其内存访问方法在 Java 23 另行标记待移除（JEP 471）。
