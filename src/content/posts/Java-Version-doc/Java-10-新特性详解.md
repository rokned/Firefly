---
slug: java-version-10
title: Java 10 新特性详解
description: 局部变量类型推断 var、AppCDS、线程局部握手、容器感知与不可变收集器
published: 2026-04-11
updated: 2026-04-11
tags:
  - Java
  - JDK
  - 版本特性
category: Java
draft: false
series: Java 版本特性详解
seriesOrder: 3
---

> 信息获取：[OpenJDK JDK 10 项目页](https://openjdk.org/projects/jdk/10/)、[OpenJDK JEP 索引](https://openjdk.org/jeps/0)、[Oracle Java SE 支持路线图](https://www.oracle.com/java/technologies/java-se-support-roadmap.html)。

## 一、版本概览

| 项目     | 内容                                                    |
| ------ | ----------------------------------------------------- |
| 发布时间   | 2018 年 3 月 20 日（Java 9 之后的第 6 个月，新发布节奏的第一个如期版本）       |
| 是否 LTS | 否（新节奏下 LTS 为 11/17/21/25）                             |
| JEP 数量 | 12 个（列表精简、节奏常态化）                                      |
| 历史地位   | 第一个「半年节奏」版本；用 `var` 让局部变量声明显著瘦身；也是容器（Docker）感知落地的重要节点 |

Java 10 是小步快跑模式的代表：语言层面只有一个 `var`，但运行时层面的容器感知与 AppCDS 对生产部署影响深远。同年 9 月发布的 Java 11 才是 LTS 升级目标，Java 10 的价值在于验证并沉淀这些改动。

---

## 二、核心新增功能

### 2.1 局部变量类型推断 var（JEP 286）

**JEP**：JEP 286 "Local-Variable Type Inference"。

**详细说明**：`var` 让编译器根据初始化表达式推断局部变量的静态类型。它适用于初始化过的局部变量、循环变量和 try-with-resources 资源。字段、返回类型、方法参数、裸 `null`、没有目标类型的数组初始化器和多变量声明均不适用。Lambda 形参的 `var` 由 Java 11 的 JEP 323 引入。

```java
var list = new ArrayList<String>();                 // ArrayList<String>
var map = new HashMap<String, List<Pair>>();        // 告别冗长泛型
for (var i = 1; i <= 5; i++) { ... }
for (var name : names) { ... }

var s = "hello";
s = 42;   // 编译错误：var 不是动态类型
```

**适用场景/建议**：右侧类型显而易见（构造器、工厂方法、字面量）时用 `var`；右侧类型不明显（复杂方法调用链）时写显式类型，可读性优先。

### 2.2 可选并行的 Full GC for G1（JEP 307）

**JEP**：JEP 307 "Parallel Full GC for G1"。

**详细说明**：Java 9 的 G1 在 Full GC（退化的单线程整理）时只用了单线程，大堆 Full GC 停顿可能秒级。Java 10 起启用并行 Full GC（`-XX:ParallelGCThreads` 个线程并行整理），同样场景停顿大幅缩短。G1 的设计目标仍是避免 Full GC，此改动是兜底保险的强化。

**适用场景**：G1 大堆应用、内存分配速率波动大的服务（预防性的最坏情况保障）。

### 2.3 容器感知 / Docker 内存限制识别（JDK-8146115）

[JDK-8146115](https://bugs.openjdk.org/browse/JDK-8146115) 为 HotSpot 增加了 Linux 容器识别与配置。

**详细说明**：此前 JVM 通过 `/proc` 看到的是宿主机 CPU/内存，在容器（cgroup）限制下会设置过大的堆导致被 OOM Kill。Java 10 起 JVM 识别 cgroup 的限制：
- 按 CPU 配额推导默认 `ParallelGCThreads`/`CICompilerCount`（`Runtime.availableProcessors()` 也遵守 cpuset/quota）；
- 堆内存按容器限制（`-m` / cgroup memory limit）比例计算默认最大堆；
- 新增选项显式控制：`-XX:+UseContainerSupport`（Java 10 默认开）、`-XX:ActiveProcessorCount=N`；Java 8u191 起向 8 回移了同等能力。

**适用场景**：所有容器化部署（Docker/K8s）——这是当时「JVM 在容器里跑对」的分水岭修复。

### 2.4 应用类数据共享 AppCDS（JEP 310）

**JEP**：JEP 310 "Application Class-Data Sharing"。

**详细说明**：CDS（类数据共享，把解析好的类元数据存档并在启动时映射内存）此前仅限 JDK 内部类与「归档类」。Java 10 的 AppCDS 允许**应用类与依赖库类**进入 CDS 归档：
1. 运行时 dump：`-XX:DumpLoadedClassList=classes.lst` 记录类列表；
2. `-Xshare:dump -XX:SharedClassListFile=classes.lst -XX:SharedArchiveFile=app.jsa` 生成归档；
3. 正式运行加 `-XX:SharedArchiveFile=app.jsa` 映射复用。

收益：启动时间明显缩短（类已解析、常量池去重）、多进程共享同一份只读映射、内存占用降低。Java 13 的 JEP 350 进一步支持运行结束自动 dump。

**适用场景**：启动敏感的 CLI 工具、Serverless/FaaS、同型 JVM 进程批量部署。

### 2.5 线程局部握手（JEP 312）

**JEP**：JEP 312 "Thread-Local Handshake"。

**详细说明**：HotSpot 新增「线程局部安全点」能力：不触发全局安全点，仅让个别线程停下来执行回调（如只对某些线程撤销/重编译其代码）。此机制为后续 GC 改进（如 G1 的并发细化）与 `jcmd` 上的线程级诊断命令（如 `Thread.print` 范围化）提供基础。对应用开发者不可见，属于 JVM 内部机制增强。

**适用场景**：JVM 内部（降低全局安全点频率→缩短停顿）；`jcmd <pid> Thread.print -l` 等工具命令。

### 2.6 其余 JEP 一览（共 12 个）

| JEP | 标题 | 说明 |
|-----|------|------|
| 286 | Local-Variable Type Inference | 见 2.1 |
| 296 | Consolidate the JDK Forest into a Single Repository | OpenJDK 源码由 8+ 个仓库合并为单仓库（工程内部） |
| 304 | Garbage-Collector Interface | GC 接口化（内部重构，为新增 GC 铺路） |
| 307 | Parallel Full GC for G1 | 见 2.2 |
| 310 | Application Class-Data Sharing | 见 2.4 |
| 312 | Thread-Local Handshake | 见 2.5 |
| 313 | Remove the Native-Header Generation Tool (javah) | 移除 javah，用 `javac -h` |
| 314 | Additional Unicode Language-Tag Extensions | `Locale` 支持 BCP 47 扩展（`ca`/`nu`/`cu`/`fw` 等，`Locale.getUnicodeLocaleType`） |
| 316 | Heap Allocation on Alternative Memory Devices | 可将堆放在 NV-DIMM 等备用内存设备（`-XX:AllocateHeapAt`） |
| 317 | Experimental Java-Based JIT Compiler (Graal) | Graal 作为 Linux x64 实验性 JIT（`-XX:+UseJVMCICompiler`） |
| 319 | Root Certificates | OpenJDK 内置一组根 CA 证书（默认 cacerts 不再为空，TLS 场景开箱可用） |
| 322 | Time-Based Release Versioning | 版本号格式 `Feature.Interim.Update.Patch`（`$FEATURE` 等通过 `Runtime.version()` 查询） |

---

## 三、API 增强（新增类与方法明细）

| 类/接口                    | 新增                                                                    | 说明                                                   |
| ----------------------- | --------------------------------------------------------------------- | ---------------------------------------------------- |
| `Optional<T>`           | `orElseThrow()`（无参）                                                   | 空则抛 `NoSuchElementException`，语义明确的 `get()` 替代        |
| `Optional<T>`           | `orElseThrow(Supplier)`                                               | Java 8 即有，列此对照                                       |
| `Collectors`            | `toUnmodifiableList()`                                                | 收集为不可变 List                                          |
| `Collectors`            | `toUnmodifiableSet()`                                                 | 收集为不可变 Set                                           |
| `Collectors` | `toUnmodifiableMap(keyMapper, valueMapper[, mergeFunction])` | 收集为不可修改的 Map |
| `List` / `Set` / `Map` | `List.copyOf(Collection)`、`Set.copyOf(Collection)`、`Map.copyOf(Map)` | Java 10 新增，按输入创建不可修改的集合或映射 |
| `Locale` 的 Unicode 扩展 | 扩展键 `cu`、`fw`、`rg`、`tz` 的支持 | JEP 314 扩展了已有的 BCP 47 Locale 机制 |
| `Runtime.Version`       | `feature()` / `interim()` / `update()` / `patch()`                    | 结构化版本号（JEP 322），取代旧的 `major()` 系                     |
| `ByteArrayOutputStream` | `toString(Charset)`（Java 10 新增）                                       | 显式字符集的字符串转换                                          |
| `jar` 工具                | 多版本 JAR 增强                                                            | —                                                    |

> 归属提醒（常见误标）：`Files.readString/writeString`、`String.strip/isBlank/lines/repeat` 是 **Java 11**；`String.indent/transform`、`Collectors.teeing` 是 **Java 12**；`Optional.or`/`ifPresentOrElse`/`stream`、`List.of` 系列是 **Java 9**。Java 10 的 API 增量很小，核心就是 `Optional.orElseThrow()` 无参版与 `Collectors.toUnmodifiable*` 三件套。

---

## 四、性能优化（JVM/GC/编译器）

| 优化 | 来源 | 说明 |
|------|------|------|
| G1 并行 Full GC | JEP 307 | 见 2.2，大堆退化场景停顿显著缩短 |
| AppCDS | JEP 310 | 启动时间与常驻内存下降（多进程共享归档） |
| 容器感知 | JDK-8146115 | 依据 cgroup 限制估算默认堆大小及线程数 |
| Graal 实验 JIT | JEP 317 | Linux x64 上 Graal 可作为 C2 替代试验 |
| GC 接口化 | JEP 304 | 新增 GC（Epsilon/ZGC/Shenandoah）的实现成本大幅下降——后续 GC 大爆发的直接前提 |
| 备用内存设备堆 | JEP 316 | NV-DIMM 等廉价大容量内存承载堆 |
| 线程局部握手 | JEP 312 | 减少全局安全点，降低长尾停顿 |

---

## 五、安全更新

- **根证书内置（JEP 319）**：OpenJDK 去掉了空 cacerts 的痛点，默认包含一组根 CA（Oracle 提供，免授权费），TLS 连接开箱即用——对 OpenJDK 发行版用户是重要安全补齐。
- **容器隔离语义**：JVM 不再越过容器限制抢资源，间接提升宿主稳定性。
- **`javah` 移除（JEP 313）**：减少维护面。
- **`-XX:+UseContainerSupport` 显式开关**：对容器内存攻击面（OOM）与资源配额的管理更可控。
- 其余安全策略沿用 9u 系列收紧（禁用弱算法、`jdk.certpath.disabledAlgorithms` 更新）。

---

## 六、重要废弃与移除特性

| 变化 | 说明 |
|------|------|
| **移除 javah（JEP 313）** | native 头文件生成并入 `javac -h` |
| **没有大的 API 移除** | 本版本以「增」为主，兼容性良好 |

---

## 七、版本间关系与升级建议

**与 Java 9 的关系**：增量小、兼容好；模块系统与内部 API 封装策略不变。

**从 Java 8 直接升级**：Java 10 不是合理落点（非 LTS），但它解决的两个 8 痛点值得了解——容器感知（Java 8u191 后向移植）与 AppCDS（Java 8 商业特性、10 起免费）。

**生产建议**：
- 若在 9 上运行良好，升级到 10 成本低；但 10 的支持周期极短（6 个月），应继续演进到 **Java 11 LTS**；
- 升级到 11 前先在 10 上验证 `var` 代码风格与 G1 并行 Full GC 行为；
- 迁移 Linux 容器时，可用 `java -XX:+PrintFlagsFinal -version` 查看 `UseContainerSupport`，并按实际容器限额验证默认堆大小和可见 CPU 数。

**版本号语义**：JEP 322 起，`10.0.2` 之类版本号的 `$FEATURE.$INTERIM.$UPDATE.$PATCH` 结构固定下来，`Runtime.version().feature()` 取大版本——监控与构建脚本应改用结构化 API 而非字符串解析。
