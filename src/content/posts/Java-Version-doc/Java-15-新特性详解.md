---
slug: java-version-15
title: Java 15 新特性详解
description: 文本块转正、Sealed Classes 预览、ZGC/Shenandoah 转正、移除 Nashorn、禁用偏向锁
published: 2026-04-26
updated: 2026-04-26
tags:
  - Java
  - JDK
  - 版本特性
category: Java
draft: false
series: Java 版本特性详解
seriesOrder: 8
---

> 信息获取：[OpenJDK JDK 15 项目页](https://openjdk.org/projects/jdk/15/)、[OpenJDK JEP 索引](https://openjdk.org/jeps/0)、[Oracle Java SE 支持路线图](https://www.oracle.com/java/technologies/java-se-support-roadmap.html)。

## 一、版本概览

| 项目 | 内容 |
|------|------|
| 发布时间 | 2020-09-15 |
| 版本类型 | 非 LTS（功能特性版本） |
| 前置版本 | Java 14（2020-03） |
| 后继版本 | Java 16（2021-03） |
| 历史地位 | 两大低延迟 GC（ZGC、Shenandoah）转正；文本块转正；Sealed Classes 首次预览；偏向锁禁用、Nashorn 移除等运行时清理集中落地 |

官方 JEP 清单（共 14 个）：

| JEP | 标题 | 类型 |
|-----|------|------|
| 339 | EdDSA Cryptographic Algorithm | 安全 |
| 360 | Sealed Classes (Preview) | 语言预览 |
| 371 | Hidden Classes | JVM |
| 372 | Remove the Nashorn JavaScript Engine | 移除 |
| 373 | Reimplement the Legacy DatagramSocket API | 库改进 |
| 374 | Disable and Deprecate Biased Locking | JVM |
| 375 | Pattern Matching for instanceof (Second Preview) | 语言预 |
| 377 | ZGC: A Scalable Low-Latency GC (Production) | GC 转正 |
| 378 | Text Blocks (Standard) | 语言转正 |
| 379 | Shenandoah: A Low-Pause-Time GC (Production) | GC 转正 |
| 383 | Foreign-Memory Access API (Second Incubator) | 孵化 |
| 384 | Records (Second Preview) | 语言预览 |
| 381 | Remove the Solaris and SPARC Ports | 移除 |
| 385 | Deprecate RMI Activation for Removal | 废弃 |

## 二、核心新增功能

### 2.1 文本块转正 — JEP 378

**JEP 378：Text Blocks (Standard)**

经过 Java 13（JEP 355）、Java 14（JEP 368，新增 `\` 行延续与 `\s` 转义）两轮预览，文本块在 Java 15 成为正式语言特性，**无需 `--enable-preview`**：

```java
// Java 15 起：正式特性。
String json = """
        {
            "name": "Java",
            "version": 15
        }
        """;

// \ 行延续：拼接为一行
String line = """
        Java \
        15""";      // 内容为 "Java 15"

// \s 转义为一个空格，用于保留行尾空格
String colored = """
        red  \s
        green\s
        """;
```

要点（正式版语义）：

- 起始 `"""` 后必须换行，该换行不进入字符串；
- 缩进剥离：以**结束定界符所在行的缩进为基准**，结合所有非空行计算公共最小缩进；
- 转义序列：`\n`、`\t`、`\"` 等常规转义可用，另有 `\`(行延续) 与 `\s`(空格)；
- 编译期即为常量，`String.intern()`、常量折叠行为与普通字面量一致。

**适用场景**：JSON/SQL/HTML/正则/Shell 脚本等内嵌文本。

### 2.2 Sealed Classes（预览）— JEP 360

**JEP 360：Sealed Classes (Preview)**

Java 面向对象访问控制长期缺乏"谁可以继承我"的手段（只能全开 `public` 或全关 `final`/包私有）。Sealed 类/接口允许**精确授权子类集合**：

```java
// Java 15 预览（编译需 --enable-preview）
sealed interface Shape permits Circle, Square, Rectangle { }
record Circle(double radius) implements Shape { }
final class Square implements Shape { }
non-sealed class Rectangle implements Shape { }
```

预览版语义要点：

- `sealed` 修饰类/接口，必须与 `permits` 子句（或同文件子类）配合；
- 被允许的子类必须：与父类同模块（或同包，未命名模块时）、直接扩展父类，且必须是 `final`、`sealed` 或 `non-sealed` 三选一；
- `record` 隐含 `final`，天然适配 sealed 体系。

> Java 16 二次预览（JEP 397）澄清了与类型名称、泛型和强制转换有关的规则，密封类在 Java 17 转正（JEP 409）。命名模块内仍要求直接子类同模块，未命名模块内要求同包。

**适用场景**：代数数据类型（ADT）、领域建模封闭分类、为 switch 模式匹配的"穷尽性检查"打基础。

### 2.3 隐藏类 — JEP 371

**JEP 371：Hidden Classes**

面向框架/运行时动态生成类的场景（lambda、动态代理、JVM 语言实现、ORM 字节码增强），JEP 371 提供标准 API `Lookup::defineHiddenClass` 生成**隐藏类**：

- 不能被其他类通过名称直接发现/链接（未注册到全局字典）；
- 可被卸载（外层类被 GC 时随之卸载），生命周期可控；
- 支持**嵌套友元**（nestmate）访问，避免私有访问的桥接方法开销；
- 标准化此前 `Unsafe::defineAnonymousClass`（已废弃）的替代方案。

```java
// 概念示意（实际需要字节码生成配合，此处仅说明用法）
MethodHandles.Lookup lookup = MethodHandles.lookup();
Class<?> hidden = lookup.defineHiddenClass(classBytes, true,
        ClassOption.NESTMATE).lookupClass();
```

**适用场景**：框架字节码增强、JVM 语言运行时、动态代理与 lambda 后端、AOT/缓存安全。

### 2.4 Records（第二次预览）— JEP 384

**JEP 384：Records (Second Preview)**

在 Java 14 预览基础上，重点扩展：

- **局部 record**（local record）：可在方法体内定义；
- **密封类与 record 协同**（为 JEP 397/409 铺垫）；
- 紧凑构造器的参数校验等写法细化。
以下片段中的 `Trade` 提供 `symbol()` 方法。示例需导入 `java.util.List` 和 `java.util.stream.Collectors`。

```java
// Java 15 预览，编译需 --enable-preview
void analyze(List<Trade> trades) {
    // 局部 record：只在方法内使用的中间载体
    record SymbolCount(String symbol, long count) { }
    var top = trades.stream()
            .collect(Collectors.groupingBy(Trade::symbol, Collectors.counting()))
            .entrySet().stream()
            .map(e -> new SymbolCount(e.getKey(), e.getValue()))
            .collect(Collectors.toList());
}
```

> Records 于 **Java 16 转正（JEP 395）**。

### 2.5 instanceof 模式匹配（第二次预览）— JEP 375

**JEP 375：Pattern Matching for instanceof (Second Preview)**

作为预览特性再次发布，**语义与 Java 14 版本基本一致**（无语法变化），目的在于吸收反馈、等待与其他模式特性（switch 模式匹配）汇合。用法与 2.4 节一致：

```java
if (obj instanceof String s && s.length() > 3) {
    System.out.println(s.toUpperCase());
}
```

> 于 **Java 16 转正（JEP 394）**。

### 2.6 ZGC 转正 — JEP 377

**JEP 377：ZGC: A Scalable Low-Latency Garbage Collector (Production)**

从实验特性转为**产品级**特性：

- `-XX:+UseZGC` 无需 `-XX:+UnlockExperimentalVMOptions`；
- 自 Java 11 引入（JEP 333）经 13（内存归还 JEP 351）、14（macOS/Windows 移植 JEP 364/365）持续打磨；
- ZGC 以低暂停和可扩展堆为目标。实际暂停时间与吞吐开销需结合所用版本、堆大小和负载测量。

### 2.7 Shenandoah 转正 — JEP 379

**JEP 379：Shenandoah: A Low-Pause-Time Garbage Collector (Production)**

Red Hat 主导的低停顿 GC 也转为产品级：

- `-XX:+UseShenandoahGC` 直接可用；
- 通过**并发整理**（brooks pointer 转发指针机制）实现大部分 GC 工作与应用并发执行；
- 停顿时间与堆大小无关，适合大堆低延迟场景。

### 2.8 禁用并废弃偏向锁 — JEP 374

**JEP 374：Disable and Deprecate Biased Locking**

偏向锁自 JDK 1.5 引入，在如今的典型负载（大量并发竞争 + 乐观锁/不可变设计）下收益微小，而维护成本高（需在 safepoint 撤销、拖累其他特性演进）：

- Java 15 起**默认禁用**：`-XX:+UseBiasedLocking` 默认 false；
- 相关参数（`-XX:BiasedLockingStartupDelay` 等）弃用并告警；
- 显式重新启用：`-XX:+UseBiasedLocking -XX:+UnlockDiagnosticVMOptions` 仍可用（过渡期）。

**影响**：单线程反复进入同步块的极端模式可能出现轻微性能退化；绝大多数应用无感。

### 2.9 EdDSA 加密算法 — JEP 339

**JEP 339: EdDSA Cryptographic Algorithm (JDK-8230995 后正式编号 JEP 339)**

支持 **Edwards-Curve 数字签名算法**（RFC 8032）：

```java
// 概念示意
KeyPairGenerator kpg = KeyPairGenerator.getInstance("Ed25519");
KeyPair kp = kpg.generateKeyPair();
Signature sig = Signature.getInstance("Ed25519");
```

- 曲线：`Ed25519` 与 `Ed448`；
- 相比 ECDSA：性能更优（多数平台快数倍）、实现更简单、**确定签名**（无随机数重用风险）、侧信道防护好；
- JCA/JCE 标准 `Signature`/`KeyFactory` API 即可使用。

**适用场景**：TLS 证书/握手（Ed25519 证书）、JWT 等新型签名场景。

### 2.10 重新实现遗留 DatagramSocket API — JEP 373

**JEP 373：Reimplement the Legacy DatagramSocket API**

承接 Java 13 的 Socket API 重写（JEP 353），本版本把 `java.net.DatagramSocket`、`MulticastSocket` 底层也换成基于 NIO（`DatagramChannel`）的实现：

- 公开 API 不变，代码零改动；
- 解决旧实现（`DatagramSocketImpl` 派生 + native）中的并发缺陷与维护问题；
- 移除旧实现对应 native 路径（与新 Socket 实现同理可回退）。

## 三、API 增强

| 类 / 接口 | 新增内容 | JEP | 说明 |
|-----------|---------|-----|------|
| `java.lang.invoke.MethodHandles.Lookup` | `defineHiddenClass(byte[], boolean, ClassOption...)` | 371 | 定义隐藏类 |
| `java.lang.Class` / `ClassOption` | `ClassOption.NESTMATE`/`WEAK` 等 | 371 | 隐藏类选项枚举 |
| `java.security.*` | Ed25519/Ed448 签名支持（`Signature`、`KeyPairGenerator`、`KeyFactory`、`NamedParameterSpec`） | 339 | EdDSA 算法 |
| `java.net.DatagramSocket` 等底层 | 重实现（API 无变化） | 373 | 行为兼容 |
| 语言 | 文本块正式语法（含 `\s`、行延续） | 378 | 语言特性而非 API |
| 孵化 | `jdk.incubator.foreign` 二次孵化 | 383 | 非公开 API |
| 预览 | `sealed`/`permits`/`non-sealed` 关键字 | 360 | `--enable-preview` |

## 四、性能优化（JVM / GC / 编译器）

| 方向 | 内容 |
|------|------|
| GC — ZGC 转正 | 正式的低延迟 GC，支持大堆与归还未使用的堆内存 |
| GC — Shenandoah 转正 | 产品级低停顿 GC（JEP 379），并发整理 |
| 同步子 — 锁 | 默认禁用偏向锁（JEP 374），简化同步路径、降低维护成本 |
| 网络层 | DatagramSocket NIO 重写（JEP 373），解决并发缺陷、统一网络栈 |
| 字节码 | 隐藏类（JEP 371）+ nestmate：动态生成类的访问效率与卸载能力 |
| 加密 | EdDSA 签名性能优于 ECDSA（JEP 339） |
| 内存 | 外部内存访问 API 二次孵化（JEP 383），替代 Unsafe 路线的性能选型 |

## 五、安全更新

- **EdDSA（JEP 339）**：提供现代、安全、确定性的签名算法，缓解 ECDSA 随机数重用类漏洞。
- **Nashorn 移除（JEP 372）**：移除内置 JavaScript 引擎及其风险面（详见第六节）。
- **隐藏类（JEP 371）**：替代 `Unsafe::defineAnonymousClass`，减少对非标准内部 API 的依赖。
- 偏向锁禁用（JEP 374）消除了部分历史撤销竞争的原子操作路径。
- Oracle CPU 例行 TLS/证书路径缺陷修复。

## 六、重要废弃与移除特性

| 类型 | 内容 | JEP |
|------|------|-----|
| 移除 | **Nashorn JavaScript 引擎**：`jdk.scripting.nashorn` 模块与 `jjs` 工具一并移除，Java 11 已由 JEP 335 标记待移除 | 372 |
| 移除 | **Solaris 与 SPARC 端口**的源码和构建支持 | 381 |
| 废弃 | RMI Activation 标记待移除，Java 17 由 JEP 407 移除 | 385 |
| 弃用 + 默认禁用 | **偏向锁**（`-XX:+UseBiasedLocking` 默认关闭并告警） | 374 |
| 移除 | 旧 `DatagramSocketImpl` native 实现的默认使用（被 NIO 实现取代） | 373 |
| 预览提示 | Sealed Classes / Records 二预 / instanceof 二预 / Foreign API 均非正式特性 | 360/384/375/383 |

## 七、版本间关系与升级建议

### 与前后版本的关系

```
Java 14 ──> Java 15 ──> Java 16
文本块二预     文本块转正 (378)     Records 转正 (395)
Records 预     Records 二预 (384)   instanceof 模式转正 (394)
instanceof 预  instanceof 二预(375) Sealed 二预 (397)
ZGC 实验(mac/win) ZGC/Shenandoah 转正  Vector API 孵化 (338)
NPE 提示      NPE 提示默认开启       强封装内部 (396)
               Nashorn 移除 (372)    Unix 域套接字通道 (380)
```

- NPE 精确提示（Java 14 的 JEP 358）在本版本**默认开启**——升级后排障体验立即改善；
- 文本块 13→14→15 三版接力转正，是"预览节奏"的教科书案例；
- ZGC/Shenandoah 双双转正，低延迟 GC 进入默认可选菜单。

### 升级建议

1. **GC 选型**：升级到 15 后重新评估 GC：低延迟服务可尝试 ZGC/Shenandoah；若曾因实验性标签观望，现在可直接启用。
2. **Nashorn 依赖**：如使用 `jjs` 或内嵌 JS 脚本，迁移到 **GraalJS**（独立组件）后升级。
3. **偏向锁**：默认关闭后一般无需操作；如遇单线程重同步块性能退化（罕见），评估改用 `ReentrantLock` 或不可变设计。
4. **Solaris/SPARC**：相关平台部署在升级前需先规划硬件/系统更换。
5. **目标版本**：Java 15 为非 LTS。生产长期基线应规划 **Java 17 LTS**（Sealed Classes 转正、强封装完成），把 15 视作跳板或验证版本。
