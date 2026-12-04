---
slug: java-version-17
title: Java 17 新特性详解
description: LTS 基线：Sealed Classes 转正、伪随机数生成器、macOS AArch64、强封装内部 API
published: 2026-05-16
updated: 2026-05-16
tags:
  - Java
  - JDK
  - 版本特性
category: Java
draft: false
series: Java 版本特性详解
seriesOrder: 10
---

> 信息获取：[OpenJDK JDK 17 项目页](https://openjdk.org/projects/jdk/17/)、[OpenJDK JEP 索引](https://openjdk.org/jeps/0)、[Oracle Java SE 支持路线图](https://www.oracle.com/java/technologies/java-se-support-roadmap.html)。

## 一、版本概览

| 项目   | 内容                                                                                                                                          |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 发布时间 | 2021-09-14                                                                                                                                  |
| 版本类型 | **LTS**。Oracle 的商业支持时间以 [Java SE 支持路线图](https://www.oracle.com/java/technologies/java-se-support-roadmap.html) 为准 |
| 前置版本 | Java 16（2021-03）                                                                                                                            |
| 后继版本 | Java 18（2022-03）                                                                                                                            |
| 历史地位 | 密封类转正并强化 JDK 内部封装，成为 Spring Framework 6 和 Spring Boot 3 的最低 Java 版本 |

官方 JEP 清单（共 14 个）：

| JEP | 标题 | 类型 |
|-----|------|------|
| 306 | Restore Always-Strict Floating-Point Semantics | 语义恢复 |
| 356 | Enhanced Pseudo-Random Number Generators | API |
| 382 | New macOS Rendering Pipeline (Metal) | 桌面图形 |
| 391 | macOS/AArch64 Port | 平台 |
| 398 | Deprecate the Applet API for Removal | 弃用 |
| 403 | Strongly Encapsulate JDK Internals | 封装收口 |
| 406 | Pattern Matching for switch (Preview) | 语言预览 |
| 407 | Remove RMI Activation | 移除 |
| 409 | Sealed Classes | 语言转正 |
| 410 | Remove the Experimental AOT and JIT Compiler | 移除 |
| 411 | Deprecate the Security Manager for Removal | 废弃 |
| 412 | Foreign Function & Memory API (Incubator) | 孵化 |
| 414 | Vector API (Second Incubator) | 孵化 |
| 415 | Context-Specific Deserialization Filters | 安全 |

## 二、核心新增功能

### 2.1 Sealed Classes 转正 — JEP 409

**JEP 409：Sealed Classes**

经 Java 15（JEP 360）、Java 16（JEP 397）两轮预览，密封类正式落地：

```java
// Java 17 起：正式特性
// 密封接口：只有 permits 列出的类型可以实现它
sealed interface Shape permits Circle, Square, Triangle {
    double area();
}

// record 隐式 final，天然适配密封体系
record Circle(double radius) implements Shape {
    public double area() { return Math.PI * radius * radius; }
}

record Square(double side) implements Shape {
    public double area() { return side * side; }
}

// 普通类必须显式声明 final / sealed / non-sealed 之一
non-sealed class Triangle implements Shape {
    private final double base, height;
    public Triangle(double base, double height) { this.base = base; this.height = height; }
    public double area() { return 0.5 * base * height; }
}
```

正式版规则：

- `sealed` + `permits`：子类集合封闭在编译期即确定；
- 子类必须 `final`、`sealed` 或 `non-sealed`（重新开放继承树）；
- 未写 `permits` 时，子类必须与父类在**同一源文件**；
- 类与子类必须同模块（或同包，未命名模块）；
- 与 switch 模式匹配（JEP 406）配合获得**编译期穷尽性检查**。

**适用场景**：领域建模封闭分类、替代"字符串枚举"分支、ADT（代数数据类型）实现。

### 2.2 switch 模式匹配（预览）— JEP 406

**JEP 406：Pattern Matching for switch (Preview)**

让 switch 直接按**类型/结构**分支，是 21 世纪 Java 语言演化的主线之一：

```java
// Java 17 预览特性，编译需 --enable-preview
static String formatValue(Object obj) {
    return switch (obj) {
        case Integer i && (i < 0) -> "negative int: " + i;
        case Integer i -> "int: " + i;
        case Long l    -> "long: " + l;
        case String s  -> "string: " + s;
        case int[] arr -> "int[" + arr.length + "]";
        case null      -> "null value";                      // 直接处理 null
        default        -> "unknown";
    };
}
```

要点：

- Java 17 和 18 预览使用守卫模式 `case Integer i && 条件`。Java 19 第三次预览改用 `when`，该语法保留到 Java 21 转正。
- 密封类型 switch 时若穷尽所有 permits 子类可省略 `default`（编译器检查完备性）；
- `case null` 支持（此前 switch 遇 null 直接 NPE）。

> 该特性经 Java 18–20 多轮预览（含 record 解构模式加入）后于 **Java 21 转正（JEP 441）**。

### 2.3 增强的伪随机数生成器 — JEP 356

**JEP 356：Enhanced Pseudo-Random Number Generators**

为 `java.util.random` 引入统一的**生成器接口体系**（四层）与多个新算法实现：

```java
import java.util.random.RandomGenerator;
import java.util.random.RandomGeneratorFactory;

public class RandomDemo {
    public static void main(String[] args) {
        RandomGenerator rng = RandomGeneratorFactory.of("L64X128MixRandom").create();
        System.out.println(rng.nextInt(100));

        var jumpable = (RandomGenerator.JumpableGenerator)
                RandomGeneratorFactory.of("Xoroshiro128PlusPlus").create();
        jumpable.jump();
        System.out.println(jumpable.nextLong());
    }
}
```

接口层级（新包 `java.util.random`）：

| 接口 | 能力 |
|------|------|
| `RandomGenerator` | 基础：`nextInt()`/`nextLong()`/`nextDouble()`/`nextInt(bound)` 等 |
| `RandomGenerator.StreamableGenerator` | 可 `rngs()` 流式生成多个生成器 |
| `RandomGenerator.JumpableGenerator` | `jump()` 跳过算法规定的状态步数 |
| `RandomGenerator.LeapableGenerator` | `leap()` 跳过比 `jump()` 更多的状态步数 |
| `RandomGenerator.ArbitrarilyJumpableGenerator` | 任意跳跃距离 |
| `RandomGenerator.SplittableGenerator` | `split()` 派生新的生成器 |

新增算法包括 `L32X64MixRandom`、`L64X128MixRandom`、`L128X256MixRandom`、`Xoshiro256PlusPlus` 和 `Xoroshiro128PlusPlus`。`Random`、`SplittableRandom` 和 `SecureRandom` 也接入统一的 `RandomGenerator` 接口。

**适用场景**：并行/分布式计算需要互不重叠随机流（jump/leap）、蒙特卡洛模拟、算法性能选型。

### 2.4 macOS AArch64 端口 — JEP 391

**JEP 391：macOS/AArch64 Port**

为 Apple Silicon（M1/M2，AArch64）提供原生 JDK 支持：

- `AArch64` 架构 macOS 上原生运行（此前只能 Rosetta 2 转 x86_64，性能损失明显）；
- 与 Linux/Windows AArch64 共享大部分 HotSpot 代码。

**适用场景**：Apple Silicon 开发者/CI 与 macOS 原生 Java 桌面/服务部署。

### 2.5 上下文特定反序列化过滤器 — JEP 415

**JEP 415：Context-Specific Deserialization Filters**

Java 9 已支持进程级默认过滤器和通过 `ObjectInputStream.setObjectInputFilter` 设置流级过滤器。JEP 415 新增 JVM 级过滤器工厂，可根据调用上下文选择或组合过滤器。

```java
// Java 17：为新建的反序列化流选择过滤器
ObjectInputFilter.Config.setSerialFilterFactory((current, requested) -> {
    if (requested == null) return current;
    return current == null ? requested : ObjectInputFilter.merge(current, requested);
});
```

过滤器工厂在 JVM 中设置一次。上例保留进程级过滤器，并将之后请求的流级过滤器与之合并。各过滤器可限制输入类型、流深度、引用数与数组长度。

**适用场景**：反序列化不可信数据（RPC、消息队列、缓存）——按业务上下文精确限定可反序列化的类，抵御反序列化攻击。

### 2.6 macOS Metal 渲染管线 — JEP 382

**JEP 382：New macOS Rendering Pipeline (Metal)**

为 Swing/AWT（Java 2D）提供基于 **Apple Metal** 的渲染管线，替代被 Apple 废弃的 OpenGL 管线：

- Mac 上的 Java 17 仍默认使用 OpenGL，可设置 `-Dsun.java2d.metal=true` 启用 Metal。
- Java 19 将 Metal 设为默认。见 [Java 19 发布说明](https://www.oracle.com/java/technologies/javase/19-relnote-issues.html)。

### 2.7 外部函数与内存 API（孵化）— JEP 412 / Vector API（二孵）— JEP 414

- **JEP 412**：把此前的 Foreign-Memory Access API（三孵）与 Foreign Linker API（一孵）**合并**为统一的"外部函数与内存 API"（`jdk.incubator.foreign`，含 `CLinker`、`MemorySegment` 等）——此后继续孵化，**Java 22 转正为 `java.lang.foreign`（JEP 454）**；
- **JEP 414**：Vector API 第二次孵化，增强掩码操作并支持将向量与字节数组互转。

## 三、API 增强

| 类 / 接口 | 新增内容 | JEP | 说明 |
|-----------|---------|-----|------|
| `java.util.random.RandomGenerator`（新包） | `RandomGenerator` 及 5 个派生接口 | 356 | 统一随机数接口体系 |
| `java.util.random.RandomGeneratorFactory` | `of(String)`/`all()`/`getDefault()` 等 | 356 | 按算法名/属性查找生成器 |
| `java.util.Random` 等 | 适配实现 `RandomGenerator` | 356 | 旧 API 兼容接入 |
| `java.io.ObjectInputFilter` | 上下文/动态组合过滤（`Config` 工具增强） | 415 | 反序列化安全 |
| `jdk.incubator.foreign` | `CLinker`、`MemorySegment`、`ResourceScope` 等 | 412 | 孵化模块 |
| `javax.swing` / `java.awt` | Metal 渲染管线（行为变化，无新公开类） | 382 | macOS |
| `java.lang` | Sealed Classes 关键字转正 | 409 | 语言特性 |

## 四、性能优化（JVM / GC / 编译器）

| 方向    | 内容                                                                            |
| ----- | ----------------------------------------------------------------------------- |
| 平台    | macOS AArch64 原生支持（JEP 391），Apple Silicon 性能大幅提升                              |
| 图形    | macOS Metal 渲染管线（JEP 382），Swing/Java2D 长期可维护                                  |
| 数值    | 恢复**始终严格浮点语义**（JEP 306）：`strictfp` 变为多余，统一 1.0 规范（对旧硬件可产生微小性能变化，对可移植性/正确性是加分） |
| 向量/本地 | Vector API 二孵（414）与 FFM 一孵（412）持续改进（孵化性质）                                     |
| GC    | 本版本无大 GC 变化：ZGC/Shenandoah（15 转正）与 G1 默认继续；AOT/JIT 实验编译器移除（410）后 C2 仍是默认 JIT  |
| 启动    | C2/分层编译稳定；Graal 原生镜像由外部 GraalVM 提供（不影响 OpenJDK）                               |

## 五、安全更新

- **JEP 415 上下文反序列化过滤器**（见 2.5）：本版本最重要的安全新能力；
- **JEP 403 强封装 JDK 内部收口**：`--illegal-access` 整体开关**失效**（仅剩 `--add-opens` 精确放行），内部 API 攻击面彻底关闭；
- RMI Activation 已移除（JEP 407）。Security Manager（JEP 411）和 Applet API（JEP 398）标记待移除。
- Oracle CPU 例行加密/TLS 修复；JDK 17 TLS/证书栈延续 15 的 EdDSA 支持。

## 六、重要废弃与移除特性

| 类型 | 内容 | JEP |
|------|------|-----|
| 移除 | **实验性 AOT 与 JIT 编译器**（`jaotc` 工具、Graal 的 `UseJVMCICompiler` 早期实验路径等 JDK 内实验代码） | 410 |
| 移除 | **RMI Activation**：删除 `java.rmi.activation` 包，其余 RMI 机制保留 | 407 |
| 弃用 | **Applet API** 标记为将来移除 | 398 |
| 弃用 | **Security Manager** 标记为待移除，Java 24 永久禁用 | 411 |
| 封装 | **强封装 JDK 内部**（`--illegal-access` 失效） | 403 |


## 七、版本间关系与升级建议

### 与前后版本的关系

```
Java 16 ──> Java 17 (LTS) ──> Java 21 (LTS)
Records 转正        Sealed Classes 转正 (409)      switch 模式匹配转正 (441)
instanceof 模式转正 switch 模式匹配预览 (406)       虚拟线程转正 (444)
Sealed 二预 (397)   RandomGenerator (356)           SequencedCollection
强封装 (396)        强封装收口 (403)                 分代 ZGC
Vector 孵化 (338)   macOS AArch64 (391)             Record Patterns (440)
```

- Java 17 = Java 16 语言特性的"收口版" + 平台/安全补全；
- 生态拐点：**Spring 6/Boot 3 最低要求 Java 17**，微服务/云原生栈自此向 17 迁移；
- 从 Java 17 升到 21 可获得虚拟线程和 switch 模式匹配等正式功能。迁移时也要检查 Java 18 的默认 UTF-8 等中间版本变化。

### 升级建议（重点：Java 8/11 → 17）

1. **先扫强封装**：`jdeps --jdk-internals` 列出内部 API 依赖；升级 Spring/Hibernate/ASM/Groovy/Kotlin 到 Java 17 兼容版本。`--add-opens` 只能救急，不能当长期方案。
2. **检查遗留组件**：RMI Activation 和实验性 AOT 工具已移除。Applet API 在此版标记待移除，实际于 Java 26 移除。
3. **反序列化加固**：接手老系统先上 JEP 415 的过滤器，比黑名单类清单更可靠。
4. **随机数**：新代码直接面向 `RandomGenerator` 接口编程；老 `Random` 无需改（已适配）。
5. **升级路径**：从 Java 8 或 11 升级时，用 `jdeprscan` 和 `jdeps` 排查兼容性，按依赖的框架与发行版支持周期选择目标 LTS。
