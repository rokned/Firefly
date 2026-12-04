---
slug: java-version-19
title: Java 19 新特性详解
description: 虚拟线程首次预览、结构化并发孵化、FFM API 预览、RISC-V 端口
published: 2026-05-30
updated: 2026-05-30
tags:
  - Java
  - JDK
  - 版本特性
category: Java
draft: false
series: Java 版本特性详解
seriesOrder: 12
---

> 信息获取：[OpenJDK JDK 19 项目页](https://openjdk.org/projects/jdk/19/)、[OpenJDK JEP 索引](https://openjdk.org/jeps/0)、[Oracle Java SE 支持路线图](https://www.oracle.com/java/technologies/java-se-support-roadmap.html)。

## 一、版本概览

| 项目   | 内容                                                         |
| ---- | ---------------------------------------------------------- |
| 发布时间 | 2022-09-20                                                 |
| 版本类型 | 非 LTS（功能特性版本）                                              |
| 前置版本 | Java 18（2022-03）                                           |
| 后继版本 | Java 20（2023-03）                                           |
| 历史地位 | **Project Loom 之年**：虚拟线程首次进入 JDK（预览），结构化并发首次孵化；RISC-V 端口转正 |

Java 19 共包含 7 个 JEP，是**预览与孵化特性占比最高的版本之一**——除 RISC-V 端口外，其余 6 个均处于预览/孵化阶段。其中最重磅的是**虚拟线程（Virtual Threads，Project Loom）首次预览**，它在此后两个版本内快速走向转正，被视为 Java 有史以来最大的并发模型变革。

官方 JEP 清单（共 7 个）：

| JEP | 标题 | 类型 |
|-----|------|------|
| 425 | Virtual Threads (Preview)（虚拟线程，预览） | 平台预览 |
| 428 | Structured Concurrency (Incubator)（结构化并发，孵化） | 孵化 API |
| 405 | Record Patterns (Preview)（Record 模式，预览） | 语言预览 |
| 427 | Pattern Matching for switch (Third Preview)（switch 模式匹配，第三次预览） | 语言预览 |
| 422 | Linux/RISC-V Port（Linux/RISC-V 端口，正式） | 平台移植 |
| 424 | Foreign Function & Memory API (Preview)（外部函数与内存 API，预览） | 预览 API |
| 426 | Vector API (Fourth Incubator)（向量 API，第四次孵化） | 孵化 API |

## 二、核心新增功能

### 2.1 虚拟线程（预览）— JEP 425

**JEP 425: Virtual Threads (Preview)**

Project Loom 的核心成果首次进入 JDK。虚拟线程是**由 JVM 管理而非操作系统**的轻量线程：

- **成本极低**：每个虚拟线程只占用少量堆内存（而非 OS 线程的 MB 级栈），可轻松创建**数百万**个；
- **同步阻塞代码风格**：写在虚拟线程上的传统阻塞式代码（JDBC、HTTP、`Thread.sleep`），在底层会自动**挂起/恢复**，不占用 OS 线程——用同步写法获得异步的吞吐；
- **与现有 API 兼容**：`Thread.currentThread()`、`ThreadLocal`、调试器、Profiler 对虚拟线程均有效；
- **适用前提**：任务为 **I/O 密集**。CPU 密集任务无收益（CPU 就那么多核）。

```java
// 预览特性（Java 19），编译运行需 --enable-preview
// 写法一：直接启动
Thread.startVirtualThread(() -> {
    System.out.println("运行在虚拟线程: " + Thread.currentThread());
});

// 写法二：Thread.Builder
Thread vt = Thread.ofVirtual().name("worker-", 0).start(runnable);

// 写法三：新的线程池（ExecutorService 支持）
try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
    for (int i = 0; i < 10_000; i++) {   // 一万个任务轻松创建一万个虚拟线程
        executor.submit(() -> { Thread.sleep(100); return null; });
    }
}
```

该预览版的关键 API：`Thread.ofVirtual()`、`Thread.startVirtualThread()`、`Executors.newVirtualThreadPerTaskExecutor()`、`Thread.Builder`。

**适用场景**：高并发 Web 服务、网关、爬虫、消息消费——所有"线程数多、大部分时间在等 I/O"的应用。虚拟线程在 **Java 21 转正（JEP 444）**（API 有微调，`newVirtualThreadPerTaskExecutor` 保留）。

> 使用 Java 19 时，虚拟线程在 `synchronized` 内执行某些阻塞操作会固定载体线程。Java 24 的 JEP 491 消除了由监视器同步引起的固定，进入本地代码等场景仍可能固定。

### 2.2 结构化并发（孵化）— JEP 428

**JEP 428: Structured Concurrency (Incubator)**

`StructuredTaskScope` 把相关子任务纳入同一生命周期。下例的 `ShutdownOnFailure` 在子任务失败时请求取消其余任务，`throwIfFailed()` 将失败传给调用者。

```java
import java.util.concurrent.Future;
import jdk.incubator.concurrent.StructuredTaskScope;

public class ScopeDemo {
    public static void main(String[] args) throws Exception {
        try (var scope = new StructuredTaskScope.ShutdownOnFailure()) {
            Future<String> user = scope.fork(() -> "Ada");
            Future<Integer> orderCount = scope.fork(() -> 2);
            scope.join().throwIfFailed();
            System.out.println(user.resultNow() + ": " + orderCount.resultNow());
        }
    }
}
```

在 JDK 19 下使用 `javac --add-modules jdk.incubator.concurrent ScopeDemo.java` 编译，再用 `java --enable-preview --add-modules jdk.incubator.concurrent ScopeDemo` 运行。默认作用域使用当时仍处于预览阶段的虚拟线程，因此运行时需要开启预览。

该 API 在 Java 20 第二次孵化，Java 21 改为预览 API 且 `fork` 返回 `Subtask`。到 Java 27 已进行第七次预览。

### 2.3 Record 模式（预览）— JEP 405

**JEP 405: Record Patterns (Preview)**

允许在模式匹配中**解构 Record**，一次绑定多个组件；并可嵌套（record 套 record 直接拆到底），也能与 for 循环增强结合。

```java
// 预览特性（Java 19），需 --enable-preview
record Point(int x, int y) {}
record Line(Point start, Point end) {}

// 1) instanceof 中解构
if (obj instanceof Point(int x, int y)) {
    System.out.println(x + "," + y);
}
// 2) 嵌套解构
if (obj instanceof Line(Point(var x1, var y1), Point(var x2, var y2))) { ... }
// 3) switch 标签中解构（与 JEP 427 配合）
switch (shape) {
    case Circle(Point(var cx, var cy), double r) -> "圆";
    ...
}
```

**适用场景**：遍历/分支处理不可变数据结构（DTO、代数数据类型），消除逐字段 getter。**Java 21 转正（JEP 440）**，Java 22 起支持在解构处省略组件名（JEP 456）。

### 2.4 switch 模式匹配（第三次预览）— JEP 427

**JEP 427: Pattern Matching for switch (Third Preview)**

相对 Java 18 预览的**一处语法简化**：保护子句的关键字从 `when` 前的上下文敏感形式统一为 `when`（18 预览中曾用 `&&` 衍生形式），并放宽了 switch 语句对 null 处理的约束（`case null` 可与类型模式配合使用）。枚举 + 密封类 + record 模式三者结合，已逼近函数式语言的穷尽匹配体验。

```java
// 预览特性（Java 19），需 --enable-preview
String describe(Object o) {
    return switch (o) {
        case Integer i when i < 0   -> "负数";
        case Integer i              -> "非负数";
        case String s               -> "字符串 " + s;
        case Point(int x, int y) when x == y -> "对角线上的点";  // 配合 JEP 405
        case null                   -> "null（Java 19 预览支持显式 case null）";
        default                     -> "未知";
    };
}
```

**适用场景**：同 18 章节；**Java 21 转正（JEP 441）**。

### 2.5 Linux/RISC-V 端口 — JEP 422

**JEP 422: Linux/RISC-V Port**

Java 19 将 64 位 Linux/RISC-V 端口纳入 OpenJDK 主线，目标指令集为 RV64GV。该端口包含 HotSpot 解释器及 JIT 支持，具体可用的构建与硬件范围取决于发行版。

### 2.6 外部函数与内存 API（预览）— JEP 424

**JEP 424: Foreign Function & Memory API (Preview)**

FFM 从孵化模块升级为预览 API，并迁入 `java.lang.foreign`。需要在 JDK 19 下用 `--release 19 --enable-preview` 编译，运行时也启用预览。

核心概念：
- `Linker`：定位并链接本地函数；
- `FunctionDescriptor`：函数签名的内存布局描述；
- `SymbolLookup`：加载并查找目标库中的符号；
- `MemorySession`：本版用于管理内存段的生命周期和线程访问范围。

```java
import java.lang.foreign.MemorySegment;
import java.lang.foreign.MemorySession;
import java.lang.foreign.ValueLayout;

public class ForeignMemoryDemo {
    public static void main(String[] args) {
        try (var session = MemorySession.openConfined()) {
            var segment = MemorySegment.allocateNative(4, session);
            segment.set(ValueLayout.JAVA_INT, 0, 42);
            System.out.println(segment.get(ValueLayout.JAVA_INT, 0));  // 42
        }
    }
}
```

Java 20 引入 `Arena` 和 `SegmentScope`，Java 21 使用 `Arena.ofConfined()`。后续版本需按对应 API 改写。

**适用场景**：调用 C/C++ 原生库（科学计算、驱动、数据库引擎）；替代 `sun.misc.Unsafe` 的堆外内存操作。**Java 22 转正（JEP 454）**。

### 2.7 向量 API（第四次孵化）— JEP 426

**JEP 426: Vector API (Fourth Incubator)**

继续在 `jdk.incubator.vector` 孵化：性能调优（尤其 ARM AArch64 上的掩码循环）、与预览版 FFM API 的内存协同改进。API 形态与 18 版基本一致，仍以 `FloatVector`/`IntVector` + `VectorSpecies` 抽象 SIMD。

## 三、API 增强

Java 19 的**正式（非预览/孵化）Java SE API 变化极小**——本版本的重磅特性全部处于预览/孵化状态：

| 位置 | 变化 | 说明 |
|------|------|------|
| 预览 API（`java.lang` / `java.util.concurrent`） | `Thread.ofVirtual()`、`Thread.startVirtualThread()`、`Thread.Builder`、`Executors.newVirtualThreadPerTaskExecutor()` | 虚拟线程预览（JEP 425），21 转正 |
| 孵化模块 `jdk.incubator.concurrent` | `StructuredTaskScope`，`fork` 返回 `Future` | JEP 428，需 `--add-modules jdk.incubator.concurrent` |
| 预览包 `java.lang.foreign` | `Linker`、`MemorySession`、`MemorySegment`、`SymbolLookup`、`FunctionDescriptor` | JEP 424 |
| 孵化模块 `jdk.incubator.vector` | `VectorSpecies`、`*Vector` 等 | JEP 426 |
| `java.lang.Thread`（正式） | `threadId()` | `getId()` 同版标记弃用 |
| 平台 | Linux/RISC-V 成为正式支持目标（JEP 422） | 非类库 API |

macOS 上的 Java 2D 默认管线由 OpenGL 改为 Metal。字符数据库更新到 Unicode 14.0。见 [Java 19 发布说明](https://www.oracle.com/java/technologies/javase/19-relnote-issues.html)。

> 常见误归：`SequencedCollection` 是 **Java 21**（JEP 431）的 API；`Thread.ofVirtual` 在 19/20 为预览、**21 转正**，21 才可作为正式 API 使用。

## 四、性能优化（JVM / GC / 编译器）

- 分代 ZGC 首次交付于 Java 21（JEP 439）。
- **虚拟线程本身即"吞吐优化"**（JEP 425 预览）：I/O 密集应用线程数不再受 OS 线程上限约束，相同硬件可承载的并发连接数呈数量级提升。
- **Vector API（JEP 426）**：AArch64 上掩码操作的性能调优；对 x86 AVX 路径的渐进改进。
- **FFM API（JEP 424）预览**：相对 JNI 有可观的调用开销优化（绑定直接可被 JIT 内联优化），并为长期替代 Unsafe 铺路。
- **JVM 常规**：解释器与 C2 的修正若干（以稳定为主，无重大 JIT 新特性）。

## 五、安全更新

- 2022-10 Oracle CPU 为 JDK 19.0.1 修补了包括高严重性漏洞在内的多条 CVE（详细编号见 Oracle CPU 公告）。
- Security Manager 已在 Java 17 标记待移除，随后在 Java 24 永久禁用。
- FFM 对受限原生操作设置访问控制。内存段提供边界与生命周期检查，调用原生库仍然涉及该库自身的行为。

## 六、重要废弃与移除特性

Java 19 的 7 个 JEP 中**没有废弃/移除条目**，是少见的"纯增量"版本。补充说明：

| 项 | 状态 | 说明 |
|----|------|------|
| `finalize()` | 沿用 Java 18 的"废弃以待移除"状态（JEP 421 于 18 落地） | 19 无新增动作 |
| `SecurityManager` | 已标记待移除 | Java 17 的 JEP 411 |
| `Thread.suspend()` / `Thread.resume()` | 仍保留已废弃方法 | Java 23 移除 |

## 七、版本间关系与升级建议

### 与前后版本的关系

- **三大主线在 19 汇合**：
  - **Loom**：虚拟线程在 19、20 预览，21 转正。结构化并发在 19、20 孵化，21 起预览。Scoped Values 在 20 开始孵化并于 25 转正。
  - **语言主线**：Record 模式 19 预览 → 20 二次（加 record 泛型解构，JEP 432）→ 21 转正；switch 模式匹配 19 三次预览 → 20 四次（JEP 433）→ 21 转正。
  - **Panama 主线**：FFM API 19 预览 → 20 二次 → 21 三次（JEP 442）→ **22 转正**。
- 19 是"从 Java 17 直奔 Java 21"的路上**最值得了解的非 LTS 中间版本**——21 的三大转正特性都在 19 完成了形态定型。

### 升级建议

1. **生产环境不建议直接升级到 19**（非 LTS 且主力特性全为预览）；但**建议在 19 上预研虚拟线程**，把线程池、`synchronized` 长阻塞等热点摸清，为 21 迁移做代码体检。
2. 使用预览特性编译需 `javac --enable-preview --release 19`，运行需 `java --enable-preview`；预览 API 在下一版本可能形态变化（如 FFM 的 `allocateUtf8String` 在 22 转正前后的 API 演进），**不要在正式交付物中依赖预览 API**。
3. 若已在 17 LTS：**直接规划 Java 21 LTS** 升级，19 仅作试验场。
4. RISC-V 设备项目可从 19 起采用官方二进制（18 的 RISC-V 支持在 19 才正式 GA）。
5. 关注 `ThreadLocal` 在虚拟线程下的开销（百万级虚拟线程 × ThreadLocal 需谨慎），为 21 时代的 Scoped Values 做准备。
