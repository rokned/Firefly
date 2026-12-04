---
slug: java-version-overview
title: Java 版本总览（Java 8 – Java 27）
description: Java 8 至 Java 27 的发布时间线、语言和 API 演进、JVM 关键节点及迁移注意事项。
published: 2026-03-08
updated: 2026-12-03
tags:
  - Java
  - JDK
  - 版本特性
category: Java
draft: false
---
# Java 版本总览（Java 8 – Java 27）

> 本文覆盖截至 2026 年 12 月 3 日已发布的 Java 8–27。LTS 标记采用 Oracle 的口径，其他发行版的维护周期可能不同。参考 [OpenJDK JEP 索引](https://openjdk.org/jeps/0) 和 [Oracle Java SE 支持路线图](https://www.oracle.com/java/technologies/java-se-support-roadmap.html)。

## 一、版本发布时间线

| 版本      | 正式发布时间     | 类型         | 代表特性                                                     |
| ------- | ---------- | ---------- | -------------------------------------------------------- |
| Java 8  | 2014-03-18 | LTS        | Lambda、Stream、`java.time`、Metaspace                      |
| Java 9  | 2017-09-21 | 非 LTS      | 模块系统、JShell、集合工厂、服务端默认 G1                                |
| Java 10 | 2018-03-20 | 非 LTS      | 局部变量 `var`、AppCDS、容器感知                                   |
| Java 11 | 2018-09-25 | LTS        | 标准 HTTP Client、TLS 1.3、JFR                               |
| Java 12 | 2019-03-19 | 非 LTS      | Switch 表达式首次预览、JVM 常量 API                                |
| Java 13 | 2019-09-17 | 非 LTS      | 文本块首次预览、动态 CDS、ZGC 归还内存                                  |
| Java 14 | 2020-03-17 | 非 LTS      | Switch 表达式转正、Records 预览、详细 NPE                           |
| Java 15 | 2020-09-15 | 非 LTS      | 文本块转正、密封类预览、ZGC 与 Shenandoah 转正                          |
| Java 16 | 2021-03-16 | 非 LTS      | Records 与 `instanceof` 模式转正、Vector API 首次孵化              |
| Java 17 | 2021-09-14 | LTS        | 密封类转正、强封装 JDK 内部、macOS/AArch64                           |
| Java 18 | 2022-03-22 | 非 LTS      | UTF-8 成为默认字符集、`jwebserver`                               |
| Java 19 | 2022-09-20 | 非 LTS      | 虚拟线程与 Record 模式首次预览、Linux/RISC-V                         |
| Java 20 | 2023-03-21 | 非 LTS      | 虚拟线程第二次预览、Scoped Values 首次孵化                             |
| Java 21 | 2023-09-19 | LTS        | 虚拟线程、Record 模式与 switch 模式转正，分代 ZGC                       |
| Java 22 | 2024-03-19 | 非 LTS      | FFM 和未命名变量与模式转正、多文件源码启动                                  |
| Java 23 | 2024-09-17 | 非 LTS      | Markdown 文档注释、ZGC 默认分代、基本类型模式首次预览                        |
| Java 24 | 2025-03-18 | 非 LTS      | Stream Gatherers 和类文件 API 转正、虚拟线程监视器同步改进、ML-KEM / ML-DSA |
| Java 25 | 2025-09-16 | **最新 LTS** | 模块导入、紧凑源文件、灵活构造器体和 Scoped Values 转正                      |
| Java 26 | 2026-03-17 | 非 LTS      | HTTP/3、G1 同步开销优化、AOT 对象缓存支持各收集器                          |
| Java 27 | 2026-09-15 | 非 LTS      | 默认紧凑对象头、G1 默认范围扩大、TLS 后量子混合密钥交换                          |

## 二、语言特性演进

| 特性 | 首次预览 | 转正版本 |
|------|---------|---------|
| Lambda 表达式 | — | Java 8 |
| Switch 表达式 | Java 12，Java 13 引入 `yield` | Java 14 |
| 文本块 | Java 13 | Java 15 |
| Records | Java 14 | Java 16 |
| `instanceof` 模式匹配 | Java 14 | Java 16 |
| 密封类 | Java 15 | Java 17 |
| Switch 模式匹配 | Java 17 | Java 21 |
| Record 模式 | Java 19 | Java 21 |
| 未命名变量与模式 `_` | Java 21 | Java 22 |
| 紧凑源文件与实例 `main` | Java 21，当时称未命名类与实例 `main` | Java 25 |
| 模块导入声明 `import module` | Java 23 | Java 25 |
| 灵活构造器体 | Java 22 | Java 25 |
| 基本类型模式 | Java 23 | Java 27 为第五次预览 |

字符串模板在 Java 21、22 预览，随后撤回。迁移使用历史预览特性的代码时，应对照目标版本的语言规范和 API。参见 [JEP 465](https://openjdk.org/jeps/465) 和 [Oracle 预览特性文档](https://docs.oracle.com/en/java/javase/25/language/preview-language-vm-features.html)。

## 三、运行时与 JVM 关键演进

| 能力 | 关键节点 |
|------|---------|
| G1 | Java 9 成为服务端默认 GC，22 支持区域固定，26 降低同步开销，27 扩大默认范围 |
| ZGC | Java 11 实验性引入，15 转正，21 增加可选分代模式，23 默认分代，24 移除非分代实现 |
| Shenandoah | Java 12 实验性引入，15 转正，24 增加实验性分代模式，25 分代模式转正 |
| 虚拟线程 | Java 19 首次预览，21 转正，24 消除监视器同步引起的载体线程固定 |
| 结构化并发 | Java 19、20 孵化，21 开始预览，27 为第七次预览 |
| Scoped Values | Java 20 孵化，21–24 预览，25 转正 |
| CDS 与 AOT | Java 10 AppCDS，13 动态 CDS，24 AOT 类加载与链接，25 简化 AOT 建缓存命令并加入方法分析，26 扩展 AOT 对象缓存的 GC 适用范围 |
| 紧凑对象头 | Java 24 实验性提供，25 成为正式选项且默认关闭，27 默认开启 |
| 默认字符集 | Java 18 将标准 API 的默认字符集改为 UTF-8，控制台输入输出有独立的编码规则 |

## 四、API 层面重点

- **Java 8–11**：`Stream`、`Optional`、`CompletableFuture`、`java.time`、`ProcessHandle`、集合工厂和不可修改集合拷贝、标准 HTTP Client。
- **Java 12–17**：`Collectors.teeing()`、`Files.mismatch()`、`Stream.toList()`、`RandomGenerator` 和 `HexFormat`。
- **Java 18–23**：DNS 解析器 SPI、Java 21 的 `SequencedCollection` 和 KEM API、Java 22 转正的 FFM API、Java 23 的 Markdown 文档注释。
- **Java 24–27**：标准类文件 API、`Stream.gather()`、ML-KEM 与 ML-DSA、`javax.crypto.KDF`、HTTP/3 和 TLS 1.3 后量子混合密钥交换。
- **Vector API**：Java 16 首次孵化，Java 27 为第十二次孵化，使用模块 `jdk.incubator.vector`。

## 五、废弃与移除大事记

| 版本 | 变更 |
|------|------|
| Java 9–10 | 模块化运行时取代 `rt.jar` 与旧扩展机制，Java 10 移除 `javah` |
| Java 11 | 移除 Java EE 与 CORBA 模块，Nashorn 和 Pack200 标记待移除，Oracle JDK 不再附带 JavaFX |
| Java 14 | 移除 CMS 和 Pack200 |
| Java 15 | 移除 Nashorn 与 Solaris/SPARC 端口，偏向锁默认禁用 |
| Java 16–17 | 默认强封装 JDK 内部，17 取消 `--illegal-access` 的过渡能力并移除 RMI Activation。关键内部 API 如 `sun.misc.Unsafe` 仍有例外 |
| Java 18 | 终结机制标记待移除，可用 `--finalization=disabled` 测试 |
| Java 23 | 移除 `Thread.suspend()`、`Thread.resume()` 和旧区域数据，Unsafe 内存访问方法标记待移除 |
| Java 24 | 永久禁用 Security Manager，移除 Windows x86-32 端口和非分代 ZGC，并对 JNI 及 Unsafe 相关操作增加默认运行时警告 |
| Java 25 | 移除其余 32 位 x86 端口 |
| Java 26 | 移除 Applet API、`Thread.stop()`，对深度反射修改受限的 `final` 字段增加警告 |
| Java 27 | 移除 `ThreadPoolExecutor.finalize()`、实验性 JVMCI 和若干旧启动选项 |

> Java 28 截至本文校订日期尚未正式发布，因此未列入时间线。
