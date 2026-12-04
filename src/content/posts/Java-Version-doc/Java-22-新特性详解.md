---
slug: java-version-22
title: Java 22 新特性详解
description: 未命名变量与模式、FFM API、多文件源码启动、G1 区域固定和字符串模板第二次预览
published: 2026-06-21
updated: 2026-06-21
tags:
  - Java
  - JDK
  - 版本特性
category: Java
draft: false
series: Java 版本特性详解
seriesOrder: 15
---

> 信息获取：[OpenJDK JDK 22 项目页](https://openjdk.org/projects/jdk/22/)、[OpenJDK JEP 索引](https://openjdk.org/jeps/0)、[Oracle Java SE 支持路线图](https://www.oracle.com/java/technologies/java-se-support-roadmap.html)。

## 一、版本概览

| 项目 | 内容 |
|------|------|
| 发布时间 | 2024-03-19 |
| 版本类型 | 非 LTS（过渡版本） |
| 前置版本 | Java 21（2023-09，LTS） |
| 后继版本 | Java 23（2024-09） |

Java 22 让未命名变量与模式以及外部函数和内存 API 转正。源码启动器也可以按需编译同一应用的其他源文件。

## 二、核心新增功能

### 2.1 未命名变量与模式（正式）— JEP 456

JDK 21 预览（JEP 443）后，Java 22 转正。下划线 `_` 可用于声明"确定不会被使用"的变量，覆盖以下场景：

```java
import java.util.List;
import java.util.Map;

public class UnnamedDemo {
    record Point(int x, int y) {}

    public static void main(String[] args) {
        int count = 0;
        for (var _ : List.of("Ada", "Lin")) {
            count++;
        }
        System.out.println(count);  // 2

        Map.of("first", 42).forEach((_, value) -> System.out.println(value));

        Object value = new Point(3, 4);
        if (value instanceof Point(int x, _)) {
            System.out.println(x);  // 3
        }
    }
}
```

**适用场景**：消除"未使用变量"警告，明确表达变量不使用的意图，提升代码可读性。

### 2.2 外部函数与内存 API 转正 — JEP 454

外部内存 API 在 Java 14–16 孵化，外部链接器在 Java 16 首次孵化。两者在 Java 17 由 JEP 412 合并，18 第二次孵化，19–21 三次预览，最后在 Java 22 由 [JEP 454](https://openjdk.org/jeps/454) 转正。API 位于 `java.lang.foreign`。

```java
try (Arena arena = Arena.ofConfined()) {
    MemorySegment segment = arena.allocate(ValueLayout.JAVA_INT);
    segment.set(ValueLayout.JAVA_INT, 0, 42);        // 堆外写
    int value = segment.get(ValueLayout.JAVA_INT, 0); // 堆外读
} // Arena 关闭时自动释放全部堆外内存
```

核心三要素：

- **Arena**：管理内存段的生命周期。关闭 confined 或 shared arena 时会释放它管理的原生内存。
- **MemorySegment**：提供对堆内或堆外内存区域的有界视图。
- **Linker/FunctionDescriptor**：声明式调用本地（C）函数，替代 JNI 胶水代码

**适用场景**：零拷贝网络缓冲、调用 C/C++ 本地库、与向量化/GPU 计算互操作。

### 2.3 G1 区域固定（Region Pinning）— JEP 423

JEP 423 以前，G1 在 JNI 关键区域存在时可能被迫推迟 GC。Java 22 可固定相关堆区域，继续回收其他区域，减少 GC 被原生代码延后的机会。

实际暂停时间仍取决于应用负载和 JNI 使用方式。

### 2.4 多文件源码启动 — JEP 458

可用 `java Main.java` 启动程序，启动器会按需查找并编译源码树中的其他文件。此前源码启动主要限于单个源文件。详见 [JEP 458](https://openjdk.org/jeps/458)。

### 2.5 预览与孵化特性

| JEP | 特性 | 状态 |
|-----|------|------|
| 457 | 类文件 API（Class-File API）首预 | 预览（Java 24 转正） |
| 461 | Stream Gatherers 首预 | 预览（Java 24 转正） |
| 459 | 字符串模板第二次预览 | Java 23 起撤回 |
| 463 | 隐式类与实例 `main` 第二次预览 | Java 25 以紧凑源文件与实例 `main` 转正（JEP 512） |
| 462 | 结构化并发第二次预览 | Java 27 为第七次预览 |
| 464 | Scoped Values 第二次预览 | Java 25 转正（JEP 506） |
| 447 | `super(...)` 前的语句 | 灵活构造器体首次预览，Java 25 转正 |
| 460 | Vector API 第七次孵化 | 孵化模块 `jdk.incubator.vector` |

预览特性使用对应版本的 JDK，在编译及运行时开启 `--enable-preview`。Vector API 使用 `--add-modules jdk.incubator.vector`。字符串模板从 Java 23 起不再提供，相关提案 [JEP 465](https://openjdk.org/jeps/465) 已撤回。

## 三、API 增强

| 类/接口 | 新增内容 | 说明 |
|---------|---------|------|
| `java.lang.foreign` | 全新包（Arena、MemorySegment、Linker、ValueLayout 等） | FFM API 转正 |
| 语言层面 | `_` 未命名变量/模式 | JEP 456 |
| `java.lang.Character` | Unicode 15.1 数据 | 字符数据更新 |
| `ScopedValue` 等 | 预览 API 更新 | 需 `--enable-preview` |

## 四、性能优化

- **G1 区域固定**（JEP 423）：JNI 关键区期间 GC 不再整体让路
- **外部内存访问性能**：FFM 正式 API 的开销较 Unsafe 更可控，且 JIT 可内联优化

## 五、安全更新

- `sun.misc.Unsafe` 内存访问方法将在 Java 23 由 JEP 471 标记待移除。内存访问可按场景迁移到 `VarHandle` 或正式版 FFM API。
- 安全相关 CVE 修复（具体编号以 Oracle 关键补丁更新 CPU 为准）

## 六、重要废弃与移除特性

- `Thread.countStackFrames()` 已移除。参见 [Oracle JDK 迁移指南](https://docs.oracle.com/en/java/javase/26/migrate/removed-apis.html)。
- `Thread.suspend()` 和 `Thread.resume()` 在 Java 23 移除。

## 七、版本间关系与升级建议

- **从 Java 21 升级**：检查字符串模板、Scoped Values 和结构化并发等 Java 21 预览代码。FFM 应按正式 API 重新编译，使用受限的本地操作时可配置 `--enable-native-access`。
- **后续演进**：类文件 API 和 Stream Gatherers 在 Java 24 转正，紧凑源文件和灵活构造器体在 Java 25 转正。

