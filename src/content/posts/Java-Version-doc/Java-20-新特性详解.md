---
slug: java-version-20
title: Java 20 新特性详解
description: 虚拟线程第二次预览、Scoped Values 首次孵化与 Record 模式第二次预览
published: 2026-06-07
updated: 2026-06-07
tags:
  - Java
  - JDK
  - 版本特性
category: Java
draft: false
series: Java 版本特性详解
seriesOrder: 13
---

> 信息获取：[OpenJDK JDK 20 项目页](https://openjdk.org/projects/jdk/20/)、[OpenJDK JEP 索引](https://openjdk.org/jeps/0)、[Oracle Java SE 支持路线图](https://www.oracle.com/java/technologies/java-se-support-roadmap.html)。

## 一、版本概览

| 项目   | 内容                                                                                  |
| ---- | ----------------------------------------------------------------------------------- |
| 发布时间 | 2023-03-21                                                                          |
| 版本类型 | 非 LTS（功能特性版本）                                                                       |
| 前置版本 | Java 19（2022-09）                                                                    |
| 后继版本 | Java 21（2023-09，LTS）                                                                |
| 历史地位 | **Java 21 LTS 的"最后彩排"**：所有重磅特性（虚拟线程、Record 模式、switch 模式匹配）的最终预览版；Scoped Values 首次登场 |

Java 20 的 7 个 JEP 都是预览或孵化特性。虚拟线程、Record 模式和 switch 模式匹配在半年后的 Java 21 转正。

官方 JEP 清单（共 7 个）：

| JEP | 标题 | 类型 |
|-----|------|------|
| 429 | Scoped Values (Incubator)（作用域值，首次孵化） | 孵化 API |
| 436 | Virtual Threads (Second Preview)（虚拟线程，第二次预览） | 平台预览 |
| 437 | Structured Concurrency (Second Incubator)（结构化并发，第二次孵化） | 孵化 API |
| 432 | Record Patterns (Second Preview)（Record 模式，第二次预览） | 语言预览 |
| 433 | Pattern Matching for switch (Fourth Preview)（switch 模式匹配，第四次预览） | 语言预览 |
| 434 | Foreign Function & Memory API (Second Preview)（外部函数与内存 API，第二次预览） | 预览 API |
| 438 | Vector API (Fifth Incubator)（向量 API，第五次孵化） | 孵化 API |

## 二、核心新增功能

### 2.1 虚拟线程（第二次预览）— JEP 436

**JEP 436: Virtual Threads (Second Preview)**

Java 19 首次预览（JEP 425）后的微调版，功能基本定型：

- 保留 `Thread.ofVirtual()`、`Thread.startVirtualThread()` 与 `Executors.newVirtualThreadPerTaskExecutor()`。
- 第二次预览调整虚拟线程与线程局部变量的交互，并为监控和诊断做了改进。
- 文档明确：虚拟线程是**预览特性但 API 已趋稳定**，转正前的最后一步。

```java
// 预览特性（Java 20），编译运行需 --enable-preview
try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
    IntStream.range(0, 50_000).forEach(i ->
        executor.submit(() -> {
            Thread.sleep(Duration.ofSeconds(1));   // 阻塞不占 OS 线程
            return i;
        }));
}  // close 等待已提交的任务结束
```

**后续演进**：虚拟线程在 Java 21 转正（JEP 444）。转正版始终支持线程局部变量，升级预览代码时应检查线程构造器选项并重新编译。

### 2.2 Scoped Values（首次孵化）— JEP 429

**JEP 429: Scoped Values (Incubator)**

Scoped Value 把值绑定到代码的动态作用域，绑定本身只读。结构化并发中的子任务可以继承绑定，普通新建线程不会自动继承，绑定的对象也仍可能是可变对象。

- `ThreadLocal` 的三大痛点被解决：**可变**导致的隐蔽状态污染、**生命周期不明确**导致的泄漏（尤其线程池复用线程时忘 remove）、**子线程不自动继承**；
- Scoped Value 绑定后只读、作用域结束自动失效，天然适合"请求上下文（用户身份/租户/trace id）"这类数据；
- API 位于 `jdk.incubator.concurrent`：`ScopedValue.newInstance()`、`ScopedValue.where(k, v).run(r)`、`ScopedValue.get()`。

```java
// 孵化特性（Java 20），需 --add-modules jdk.incubator.concurrent
private final static ScopedValue<User> CURRENT_USER = ScopedValue.newInstance();

ScopedValue.where(CURRENT_USER, user)
           .run(() -> handleRequest());   // 作用域内任意深度的调用都能读到 CURRENT_USER

// 在 handleRequest 内：
User u = CURRENT_USER.get();   // 只读；出作用域后不可再读
```

**后续演进**：从 20 的孵化模块迁入 Java 21 的 `java.lang`，经过四轮预览后于 Java 25 转正（JEP 506）。

### 2.3 结构化并发（第二次孵化）— JEP 437

**JEP 437: Structured Concurrency (Second Incubator)**

Java 19 孵化版的演进（仍在 `jdk.incubator.concurrent`）：

- 继续使用 `StructuredTaskScope` 的 `ShutdownOnFailure` 等策略，`fork()` 仍返回 `Future`。
- 与 **Scoped Values** 打通：作用域值可自动传播到 `scope.fork(...)` 出的子任务（Loom 组件协同的关键一步）。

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

在 JDK 20 下使用 `javac --add-modules jdk.incubator.concurrent ScopeDemo.java` 编译，再用 `java --enable-preview --add-modules jdk.incubator.concurrent ScopeDemo` 运行。默认作用域使用当时仍处于预览阶段的虚拟线程，因此运行时需要开启预览。

`Joiner` 从 Java 25 的第五次预览（JEP 505）引入。Java 21 的首次预览主要变更之一是 `fork()` 改为返回 `Subtask`。

**适用场景**：并行聚合调用、可取消的并行计算图。与 19 相同：生产慎用。

### 2.4 Record 模式（第二次预览）— JEP 432

**JEP 432: Record Patterns (Second Preview)**

Java 19 预览后的**通用性增强**：

1. **泛型参数可推断**：支持 `case Pair(var x, var y)` 这样的写法（Java 22 起才支持真正的运行时泛型穷尽检查 `case Pair<String, Integer>`）；
2. 记录模式用于增强 for 循环头：`for (Point(int x, int y) : points)`；
3. 放宽嵌套：允许对任意嵌套深度的 record 组合解构。

```java
// 预览特性（Java 20），需 --enable-preview
record Point(int x, int y) {}
record Line(Point start, Point end) {}

Object obj = new Line(new Point(1, 2), new Point(3, 4));
if (obj instanceof Line(Point(var x1, var y1), Point(var x2, var y2))) {
    System.out.println("从 (" + x1 + "," + y1 + ") 到 (" + x2 + "," + y2 + ")");
}
// 增强 for 中的解构
for (Point(int x, int y) : listOfPoints) { ... }
```

**适用场景**：不可变数据结构的深度解构分支。**Java 21 转正（JEP 440）**（转正版去掉了部分试验性语义，Java 22 补齐省略组件名的写法 JEP 456）。

### 2.5 switch 模式匹配（第四次预览）— JEP 433

**JEP 433: Pattern Matching for switch (Fourth Preview)**

相对 19 预览的变化：

- **穷尽性判断增强**：更精确地基于密封类层级推导是否覆盖所有可能（含从其他模块继承的密封接口）；
- **类型提升的 record 模式兼容**：switch 分支中解构 record 时对泛型/转型的语义微调；
- Java 21 转正时仍有调整。下例使用 Java 20 支持的具名模式变量。

```java
// Java 20 预览，使用对应 JDK 的 --release 20 --enable-preview 编译
double area(Shape s) {
    return switch (s) {
        case Circle c            -> Math.PI * c.radius() * c.radius();
        case Square(int side)    -> side * side;          // 解构 + 类型模式混用
        case Rect(Point tl, Point br)
                -> (br.x() - tl.x()) * (br.y() - tl.y());
        default                  -> 0;
    };
}
```

上例中的 `Rect` 是包含两个 `Point` 组件的 record。`_` 未命名模式从 Java 21 开始预览，在 Java 22 转正。

**适用场景**：同前两版。**Java 21 转正**。

### 2.6 外部函数与内存 API（第二次预览）— JEP 434

**JEP 434: Foreign Function & Memory API (Second Preview)**

Java 19 预览后的打磨：

- `MemorySession` 拆分为 `Arena` 与 `SegmentScope`。Java 20 使用 `Arena.openConfined()`，Java 21 的第三次预览改用 `Arena.ofConfined()`。
- `Arena` 负责受控分配与释放，`SegmentScope` 描述内存段可访问的生命周期。
- 在 `Linker`、`SymbolLookup`、`FunctionDescriptor` 上做 API 微调。

用法示例（概念与 19 章节相同，API 细节随版本演进）。

**适用场景**：同 19 章节。**Java 22 转正（JEP 454）**。

### 2.7 向量 API（第五次孵化）— JEP 438

**JEP 438: Vector API (Fifth Incubator)**

持续孵化：主要变化是**与预览版 FFM API（JEP 434）的内存段协同改进**（Vector 与堆外 `MemorySegment` 的加载/存储路径优化），以及向量化循环中字节/掩码操作的性能修正。API 仍在 `jdk.incubator.vector`。

## 三、API 增强

下表列出 Java 20 的预览或孵化特性。

| 位置 | 变化 | 说明 |
|------|------|------|
| 孵化模块 `jdk.incubator.concurrent` | 新增 `ScopedValue`、`ScopedValue.Carrier`、`ScopedValue.WhereOp` 相关 | JEP 429 首次登场 |
| 孵化模块 `jdk.incubator.concurrent` | 延续 `StructuredTaskScope` 与 `Future`，集成 Scoped Values | JEP 437 |
| 预览（`java.lang` / `java.util.concurrent`） | 虚拟线程 API（与 19 预览一致） | JEP 436，21 转正 |
| 预览包 `java.lang.foreign` | `Arena`、`SegmentScope` | JEP 434，Java 22 转正 |
| 孵化模块 `jdk.incubator.vector` | 与 FFM 协同的向量/内存段互操作改进 | JEP 438 |
| 语言（预览） | Record 模式支持泛型推断、增强 for 解构；switch 穷尽性增强 | JEP 432 / 433 |

核心库的其他变化包括支持 Unicode 15.0。虚拟线程、`SequencedCollection` 和 `Math.clamp` 的正式 API 从 Java 21 起可用。

## 四、性能优化（JVM / GC / 编译器）

- 分代 ZGC 首次交付于 Java 21（JEP 439）。
- **虚拟线程（436 预览）**：调度与 pin 场景的运行效率修正；为 21 转正做生产就绪打磨。
- **Vector API（第五孵化）**：与堆外内存段（FFM 预览 API）协同路径的性能提升，对 ML/加解密负载有可感知收益。
- AOT 类加载与链接首次交付于 Java 24（JEP 483）。

## 五、安全更新

- 2023-04 Oracle CPU 为 JDK 20.0.1 修补若干 CVE（编号见该季度 CPU 公告）。
- 本版本 JEP 无安全专项；`jdk.jar.disabledAlgorithms`、`jdk.tls.disabledAlgorithms` 等随补丁版本例行收紧（禁用弱 RSA/EC 密钥长度等延续性策略）。
- Scoped Values 的绑定在作用域内只读，读取方仍需按应用规则处理其中可能可变的数据。

## 六、重要废弃与移除特性

Java 20 的 7 个 JEP **不包含任何废弃/移除条目**。需说明的相关状态：

| 项 | 状态 | 说明 |
|----|------|------|
| `finalize()` | 延续 Java 18 的待移除状态 | Java 18 起可用 `--finalization=disabled` |
| 32 位 Windows | Java 21 废弃（JEP 449），24 完成移除 | 20 无涉及 |
| `Thread.suspend()` / `Thread.resume()` / `Thread.stop()` | Java 20 起抛出 `UnsupportedOperationException` | `suspend` 和 `resume` 在 Java 23 移除，`stop` 在 Java 26 移除 |
| `jdk.incubator.foreign` | 19 起已被 `java.lang.foreign`（预览）取代 | 20 孵化模块仅剩 vector 与 concurrent |

## 七、版本间关系与升级建议

### 与前后版本的关系

- 虚拟线程、Record 模式和 switch 模式匹配在 Java 21 转正。FFM 在 21 继续预览，于 22 转正。迁移预览代码时需要按目标版本重编译并核对语法和 API。
- 结构化并发延续 Java 19 的孵化 API，Java 20 新增 Scoped Values 并让结构化子任务继承绑定。

### 升级建议

1. **生产环境直接跳过 20，从 17 升 21**（仅隔半年）：20 的价值在于为 21 做**提前预演**——在 20 上开启 `--enable-preview` 验证虚拟线程与模式匹配改造，是风险最低的路径。
2. 若必须在 20 上线（罕见），避免依赖任何预览/孵化 API（`--enable-preview` 的字节码无法在无该参数的运行时上执行，且跨版本兼容性无保证）。
3. 预研顺序建议：先虚拟线程（收益最大、API 已定型）→ Record/switch 模式匹配（21 转正、改造局部）→ FFM API（22 才转正，可再等）→ Scoped Values/结构化并发（仍在剧烈演进，只做跟踪）。
4. 升级 21 前的检查清单：`synchronized` 长阻塞（虚拟线程 pin 风险，24 前需换 `ReentrantLock`）、ThreadLocal 大量使用（评估换 Scoped Values 的长期计划）、`finalize()` 残留（18 起已 forRemoval）。
