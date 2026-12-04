---
slug: java-version-23
title: Java 23 新特性详解
description: Markdown 文档注释转正、ZGC 默认分代、撤回字符串模板、Unsafe 弃用推进
published: 2026-06-26
updated: 2026-06-26
tags:
  - Java
  - JDK
  - 版本特性
category: Java
draft: false
series: Java 版本特性详解
seriesOrder: 16
---

> 信息获取：[OpenJDK JDK 23 项目页](https://openjdk.org/projects/jdk/23/)、[OpenJDK JEP 索引](https://openjdk.org/jeps/0)、[Oracle Java SE 支持路线图](https://www.oracle.com/java/technologies/java-se-support-roadmap.html)。

## 一、版本概览

| 项目 | 内容 |
|------|------|
| 发布时间 | 2024-09-17 |
| 版本类型 | 非 LTS（过渡版本） |
| 前置版本 | Java 22（2024-03） |
| 后继版本 | Java 24（2025-03） |
	
Java 23 为 Javadoc 增加 Markdown 文档注释。使用 ZGC 时默认选择分代模式。此前两次预览的字符串模板从这一版起撤回。

## 二、核心新增功能

### 2.1 Markdown 文档注释 — JEP 467

Javadoc 支持 `///` 语法与 Markdown 格式，告别 HTML 标签与 `{@code}`：

```java
public class Distances {
    /// 计算两个坐标之间的欧氏距离。
    ///
    /// 使用 `Math.hypot` 计算结果。
    ///
    /// @param dx 横坐标差
    /// @param dy 纵坐标差
    /// @return 两点间距离
    public static double distance(double dx, double dy) {
        return Math.hypot(dx, dy);
    }
}
```

保存为 `Distances.java`，使用 JDK 23 及之后版本的 `javadoc -d docs Distances.java` 生成文档。

**适用场景**：所有新代码的文档编写，可读性大幅提升；`@param/@return/@throws` 标签仍可正常使用。

### 2.2 字符串模板结束预览

Java 21（JEP 430）和 Java 22（JEP 459）预览过字符串模板。[JEP 465](https://openjdk.org/jeps/465) 原拟针对 Java 23，后续撤回。Java 23 的编译器已不接受 `STR."..."` 等模板语法。

### 2.3 预览与孵化特性

| JEP | 特性 | 状态 |
|-----|------|------|
| 455 | 基本类型模式匹配、`instanceof` 与 `switch` | 首次预览 |
| 476 | 模块导入声明 `import module` | 首次预览 |
| 477 | 隐式类与实例 `main` | 第三次预览，简化隐式类中的常见导入和控制台 I/O |
| 482 | 灵活构造器体二预（super 前语句） | 预览（Java 25 转正，JEP 513） |
| 466 | 类文件 API 二预 | 预览（Java 24 转正，JEP 484） |
| 473 | Stream Gatherers 二预 | 预览（Java 24 转正，JEP 485） |
| 480 | 结构化并发三预 | 预览 |
| 481 | Scoped Values 三预 | 预览 |
| 469 | Vector API 八次孵化 | 孵化 |

预览特性需要 `--enable-preview`。Vector API 在编译和运行时使用 `--add-modules jdk.incubator.vector`。

### 2.4 ZGC 默认启用分代模式 — JEP 474

当使用 `-XX:+UseZGC` 时，Java 23 默认使用分代模式。非分代模式已标记待移除，仍可用 `-XX:-ZGenerational` 临时选择。Java 24 通过 JEP 490 移除非分代实现。

### 2.5 Unsafe 内存访问方法标记待移除 — JEP 471

Java 23 将 `sun.misc.Unsafe` 的内存访问方法标记待移除，编译使用这些方法的代码会收到弃用警告。默认运行时警告由 Java 24 的 JEP 498 引入。

## 三、API 增强

| 类/接口 | 新增内容 | 说明 |
|---------|---------|------|
| 文档注释 | `///` Markdown 语法 | JEP 467 |
| 预览 API | `ScopedValue`、结构化并发、类文件 API 等修订 | 需 `--enable-preview` |

## 四、性能优化

- 分代 ZGC 成为 ZGC 的默认模式（JEP 474）。升级可对比堆占用、分配速率和暂停时间。
- 向量 API 孵化持续优化（第八次）

## 五、安全更新

- Unsafe 内存访问的迁移目标包括 `VarHandle` 和 Java 22 转正的 FFM API。
- 常规 CPU 安全补丁

## 六、重要废弃与移除特性

- **撤回预览**：字符串模板不再提供。
- **废弃**：`sun.misc.Unsafe` 内存访问方法（JEP 471，forRemoval）
- **移除**：旧版 `JRE` / `COMPAT` 区域数据，应用可迁移到 CLDR 数据。
- **移除**：`Thread.suspend()`、`Thread.resume()` 及部分 `ThreadGroup` 旧方法。参见 [Oracle JDK 23 移除 API 清单](https://docs.oracle.com/en/java/javase/23/migrate/removed-apis.html)。

## 七、版本间关系与升级建议

- **从 Java 22 升级**：替换字符串模板代码，检查 Unsafe 编译警告，并验证使用旧区域数据的格式化结果。
- **向后看**：23 的预览特性是 24/25 转正特性的直接前身——灵活构造器体（482→513）、Stream Gatherers（473→485）、类文件 API（466→484）

