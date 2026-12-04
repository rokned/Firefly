---
slug: java-version-18
title: Java 18 新特性详解
description: UTF-8 成为默认字符集、jwebserver、@snippet Javadoc、废弃 Finalization
published: 2026-05-24
updated: 2026-05-24
tags:
  - Java
  - JDK
  - 版本特性
category: Java
draft: false
series: Java 版本特性详解
seriesOrder: 11
---

> 信息获取：[OpenJDK JDK 18 项目页](https://openjdk.org/projects/jdk/18/)、[OpenJDK JEP 索引](https://openjdk.org/jeps/0)、[Oracle Java SE 支持路线图](https://www.oracle.com/java/technologies/java-se-support-roadmap.html)。

## 一、版本概览

| 项目 | 内容 |
|------|------|
| 发布时间 | 2022-03-22 |
| 版本类型 | 非 LTS（功能特性版本，半年发布节奏） |
| 前置版本 | Java 17（2021-09，LTS） |
| 后继版本 | Java 19（2022-09） |
| 历史地位 | Java 17 LTS 之后的首个小版本：**UTF-8 成为全平台默认字符集**，并带来面向开发者的简易 Web 服务器与 javadoc `@snippet` 标签 |

Java 18 是 Java 17 LTS 之后的第一个功能版本，共包含 9 个 JEP。本版本没有转正的新语言特性（Pattern Matching for switch 仍在预览），重点在**平台基础行为统一**（默认字符集）、**开发者体验**（简易 Web 服务器、javadoc 代码片段）以及多个长期孵化项目的持续推进（Vector API、外部函数与内存 API）。

官方 JEP 清单（共 9 个）：

| JEP | 标题 | 类型 |
|-----|------|------|
| 400 | UTF-8 by Default（UTF-8 成为默认字符集） | 平台标准 |
| 408 | Simple Web Server（简易 Web 服务器） | 工具 |
| 413 | Code Snippets in Java API Documentation（javadoc 代码片段标签） | 文档工具 |
| 417 | Vector API (Third Incubator)（向量 API，第三次孵化） | 孵化 API |
| 418 | Internet-Address Resolution SPI（互联网地址解析 SPI） | 库改进 |
| 419 | Foreign Function & Memory API (Second Incubator)（外部函数与内存 API，第二次孵化） | 孵化 API |
| 420 | Pattern Matching for switch (Second Preview)（switch 模式匹配，第二次预览） | 语言预览 |
| 421 | Deprecate Finalization for Removal（废弃 Finalization 以待移除） | 废弃 |
| 416 | Reimplement Core Reflection with Method Handles（基于方法句柄重写核心反射） | 内部实现 |

> 注：2022 年 4 月 Oracle 曾随 JDK 18.0.1 发布关于 TZesc/时区数据的更新，但**不属于 JDK 18 的 JEP**，此处不列入。

## 二、核心新增功能

### 2.1 UTF-8 成为默认字符集 — JEP 400

**JEP 400: UTF-8 by Default**

在此之前，Java 的默认字符集（`Charset.defaultCharset()` 的返回值）取决于**操作系统与 locale**：在 Windows 的简体中文环境下默认是 GBK，在多数 Linux/macOS 环境下是 UTF-8。这导致同样的代码在不同机器上读写文件、解析网络数据时行为不一致，是跨平台中文乱码问题的头号根源。

Java 18 将依赖默认字符集的标准 API 统一为 UTF-8，控制台输入输出仍有独立的编码。需要恢复按平台和区域设置推导的旧行为时，可在启动时指定 `-Dfile.encoding=COMPAT`。

```java
// Java 18 前后对比
System.out.println(Charset.defaultCharset());
// Java 18 之前，Windows + 简体中文 locale：GBK
// Java 18 起统一为：UTF-8

// 显式覆盖为兼容模式启动：java -Dfile.encoding=COMPAT ...
```

注意：`System.out` / `System.err` 的**控制台编码**由 `stdout.encoding` / `stderr.encoding` 控制，`file.encoding` 影响的是**未被显式指定字符集**的 API（如 `String` 构造、`InputStreamReader` 单参构造、`Files` 部分方法）。

**适用场景**：
- 跨平台部署的服务端程序、容器镜像（统一为 UTF-8 后"在 Windows 上测是好的，上了 Linux 就乱码"这一类问题消失）；
- 需要回旧行为的遗留系统：`-Dfile.encoding=COMPAT`。

> 建议代码中永远**显式**指定字符集（如 `new String(bytes, StandardCharsets.UTF_8)`），不依赖默认值。

### 2.2 简易 Web 服务器（jwebserver）— JEP 408

**JEP 408: Simple Web Server**

提供一个最小化的 HTTP 静态文件服务器命令行工具 `jwebserver`，基于 JDK 内置的 `com.sun.net.httpserver.HttpServer`（仅支持 HTTP/1.1，不支持 HTTPS）。适合开发期的静态页面预览、原型演示、测试辅助，替代手写代码或引入第三方工具。

```shell
# 启动：默认监听 127.0.0.1:8000，根目录为当前目录
jwebserver

# 自定义绑定地址、端口与根目录
jwebserver -b 0.0.0.0 -p 8080 -d /var/www/html
```

它不是 Servlet 容器、不支持 CGI/JSP，**不应用于生产环境**。

**适用场景**：本地静态网页快速预览、前端联调时的假静态服务、教学演示。

### 2.3 javadoc 代码片段标签 `@snippet` — JEP 413

**JEP 413: Code Snippets in Java API Documentation**

此前 javadoc 中嵌示例代码用 `<pre>{@code ...}</pre>`，无法校验、无法高亮。Java 18 引入 `@snippet` 标签，支持两种形式：

```java
/**
 * 内联片段：
 * {@snippet lang="java" :
 * int sum = 1 + 2;   // 会作为 Java 代码被处理
 * }
 *
 * 外部片段（引用文件，便于 IDE 与测试直接复用真实源码）：
 * {@snippet file="MyDemo.java" region="example"}
 */
```

片段可加 `region` 标记、可通过 javadoc 的 `--snippet-path` 校验**外部**片段能否编译（内联片段不做编译校验）。

**适用场景**：JDK 自身与库作者维护高质量 API 文档；企业内部公共组件的示例代码管理。

### 2.4 互联网地址解析 SPI — JEP 418

**JEP 418: Internet-Address Resolution SPI**

JEP 418 增加 `java.net.spi.InetAddressResolverProvider` 和 `InetAddressResolver`，自定义解析器可通过 `ServiceLoader` 提供。JDK 选用第一个找到的提供者。无提供者时使用内置解析器，提供者也可通过配置获取内置解析器以实现自己的委托策略。

**适用场景**：集成测试中把域名指向受控地址；自定义 DNS 策略（如服务发现）；安全沙箱内禁止系统解析。

### 2.5 外部函数与内存 API（第二次孵化）— JEP 419

**JEP 419: Foreign Function & Memory API (Second Incubator)**

Java 18 在 `jdk.incubator.foreign` 继续孵化 FFM。它用 `ResourceScope` 管理原生内存生命周期，`MemorySegment` 和 `MemoryAddress` 在本版仍是独立类型，本地调用使用 `CLinker`。

```java
// 编译和运行均需 --add-modules jdk.incubator.foreign
try (var scope = jdk.incubator.foreign.ResourceScope.newConfinedScope()) {
    var segment = jdk.incubator.foreign.MemorySegment.allocateNative(100, scope);
    System.out.println(segment.byteSize());  // 100
}
```

**适用场景**：替代 JNI 调用本地库；替代 `sun.misc.Unsafe` 操作堆外内存（高性能缓存、零拷贝网络）。

### 2.6 向量 API（第三次孵化）— JEP 417

**JEP 417: Vector API (Third Incubator)**

Project Vector 的持续演进（Java 16 首次孵化、17 二次、18 三次），位于 `jdk.incubator.vector`。在向量计算可靠映射到 CPU SIMD 指令（x86 AVX、ARM NEON/SVE）的平台上，可获得数倍于标量循环的性能。本次变化包括与 JEP 419 的新内存 API 协同、性能与实现修正。

```java
// 孪生示例（孵化特性，需 --add-modules jdk.incubator.vector）
// VectorSpecies<Float> SPECIES = FloatVector.SPECIES_256;
// for (int i = 0; i + SPECIES.length() <= a.length; i += SPECIES.length()) {
//     var va = FloatVector.fromArray(SPECIES, a, i);
//     var vb = FloatVector.fromArray(SPECIES, b, i);
//     va.mul(vb).intoArray(c, i);
// }
```

**适用场景**：机器学习推理、图像处理、加解密等可向量化的数值密集循环。

### 2.7 switch 模式匹配（第二次预览）— JEP 420

**JEP 420: Pattern Matching for switch (Second Preview)**

守卫仍使用 `case 类型 变量 && 条件`。这次预览改进了常量标签和守卫模式的支配关系检查，也改进了泛型密封层级的穷尽性分析。`when` 从 Java 19 的第三次预览开始使用。

```java
// 预览特性，编译运行均需 --enable-preview
static String formatValue(Object o) {
    return switch (o) {
        case Integer i && (i > 100) -> "大整数：" + i;
        case Integer i              -> "整数：" + i;
        case String s               -> "字符串：" + s;
        case null                   -> "空值";
        default                     -> "其他";
    };
}
```

**适用场景**：替代 `if-else instanceof` 链，尤其在密封类层级上的穷尽 switch 分支。

### 2.8 基于方法句柄重写核心反射 — JEP 416

`Method.invoke`、`Constructor.newInstance` 和 `Field.get` / `set` 的底层实现统一使用方法句柄，公开反射 API 保持兼容。依赖内部生成类或对反射开销敏感的框架可重新验证行为和性能。

### 2.9 废弃 Finalization（以待移除）— JEP 421

**JEP 421: Deprecate Finalization for Removal**

将 `Object.finalize()` 等终结机制相关方法标记待移除。Java 18 保持终结机制默认开启，可用 `java --finalization=disabled` 提前验证应用能否在关闭终结机制后正常运行。
- `java.lang.ref.Cleaner`（Java 9+，不可复活对象的安全清理机制）；
- `try-with-resources` 管理原生资源。

## 三、API 增强

Java 18 **新增的正式（非孵化/预览）公开 API 很少**，集中在 `java.net.spi` 与 javadoc 工具：

| 位置                                            | 新增内容                                                                                   | 说明                            |
| --------------------------------------------- | -------------------------------------------------------------------------------------- | ----------------------------- |
| `java.net.spi`                                | `InetAddressResolver`、`InetAddressResolverProvider`、`InetAddressResolver.LookupPolicy` | JEP 418 新增包，DNS 解析可插拔         |
| `java.net`                                    | `ServerSocket`/`SocketImpl` 等内部改造以支持上述 SPI                                             | 公开行为兼容                        |
| `java.nio.charset`                            | 行为变化：`Charset.defaultCharset()` 全平台返回 UTF-8                                            | 非 API 新增，而是**语义变化**（JEP 400）  |
| `jdk.httpserver` 模块（`com.sun.net.httpserver`） | 无 API 变化                                                                               | jwebserver 基于该已有模块构建（JEP 408） |
| `jdk.javadoc`                                 | `SnippetTag` 相关支持、`--snippet-path` 选项                                                  | JEP 413 工具增强                  |
| 系统属性                                          | `stdout.encoding` / `stderr.encoding` 成为文档化属性                                          | 控制台 I/O 编码                    |
| 孵化 API                                        | `jdk.incubator.vector`（JEP 417）、`jdk.incubator.foreign`（JEP 419）                       | 模块级 API，非 Java SE 标准 API      |

> 常见误归：`RandomGeneratorFactory`、`HexFormat` 是 **Java 17** 的 API，`CharSequence.compare` 等也非 Java 18 新增。

## 四、性能优化（JVM / GC / 编译器）

- **无新 GC 特性**：G1、ZGC、Shenandoah、Parallel 均为常规性能与稳定性修正；分代 ZGC 要到 Java 21（JEP 439）。
- **UTF-8 默认字符集（JEP 400）对性能的间接影响**：与 locale 相关的编解码路径统一，减少 Windows 下 GBK 转换开销与乱码重试成本。
- **jwebserver / javadoc 启动体验**：均为开发者侧效率改进，不改变 JVM 运行时性能。
- **核心反射（JEP 416）**：反射底层改用方法句柄。对反射性能敏感的应用可用实际调用模式评估。
- **Vector API（JEP 417）与 FFM API（JEP 419）**：孵化阶段性能持续改善（特别是与 FFM 堆外内存协同的向量加载/存储路径），为后续转正蓄力。

## 五、安全更新

- JDK 18 时间线内的 Oracle 季度 CPU 修补了多条 JDK 漏洞（具体 CVE 编号随各 CPU 公告更新，详见 Oracle Critical Patch Update Advisory）。
- JEP 400 统一 UTF-8 之后，因编码不一致引发的数据损坏/注入类风险面收窄。
- Finalization 废弃（JEP 421）间接推动安全资源清理（Cleaner / try-with-resources），减少因 finalize 延迟导致的敏感资源滞留。
- 默认**禁用**了 TLS 与证书路径中的一些弱算法（延续 17 起的 `jdk.tls.disabledAlgorithms` 收紧趋势，具体算法清单随补丁版本更新）。

## 六、重要废弃与移除特性

| 项 | 状态 | 说明 |
|----|------|------|
| `Object.finalize()` | **废弃以待移除**（JEP 421） | 替代为 `Cleaner` 与 try-with-resources |
| 实验性 AOT / Graal JIT | JEP 410 已从 Java 17 的 OpenJDK 主线移除这两项实验特性 | 迁移时检查发行版提供的相关选项 |
| `Thread.suspend()` / `Thread.resume()` | 本版仍存在，Java 23 移除 | 升级时需替换这些线程控制方法 |


## 七、版本间关系与升级建议

### 与前后版本的关系

- **承接 Java 17（LTS）**：17 转正的密封类、强封装内部 API（JEP 403）构成 18 的基线；18 是 17 之后小版本演进的第一步。
- **预览/孵化特性的演进链**：
  - switch 模式匹配：17 预览 → **18 二次预览** → 19/20 三四次 → **21 转正**（JEP 441）；
  - Vector API：Java 16 开始孵化，18 是第三次，27 是第十二次。
  - FFM API：17 孵化 → **18 二次孵化** → 19 预览（JEP 424）→ 20 二次 → 21 三次 → **22 转正**（JEP 454）。
- Java 19 首次预览虚拟线程，并交付 Linux/RISC-V 端口（JEP 422）。

### 升级建议

1. **默认字符集变化是最大兼容性风险点**：升级 Java 18+ 前排查所有未显式指定字符集的 `new String(bytes)`、`InputStreamReader`、`Files.readAllBytes` 后手工解码等调用；遗留系统可临时用 `-Dfile.encoding=COMPAT` 过渡，但应尽快显式化。
2. 应用依赖 `finalize()` 时，可先用 `--finalization=disabled` 验证关闭终结机制后的行为，再迁移到显式关闭、try-with-resources 或 `Cleaner`。
3. 非 LTS 版本不建议直接用于生产，除非明确需要某项特性（如 Windows 下统一 UTF-8）；**生产升级可跳过 18，直接规划 Java 21 LTS**。
4. RISC-V 目标平台的项目可从 18 起获得官方支持。
5. 文档工程可尽早引入 `@snippet`，外部片段可参与编译校验，长期收益明显。
