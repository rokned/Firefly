---
slug: java-version-16
title: Java 16 新特性详解
description: Records 与 instanceof 模式匹配转正、强封装 JDK 内部、Vector API 孵化
published: 2026-05-05
updated: 2026-05-05
tags:
  - Java
  - JDK
  - 版本特性
category: Java
draft: false
series: Java 版本特性详解
seriesOrder: 9
---

> 信息获取：[OpenJDK JDK 16 项目页](https://openjdk.org/projects/jdk/16/)、[OpenJDK JEP 索引](https://openjdk.org/jeps/0)、[Oracle Java SE 支持路线图](https://www.oracle.com/java/technologies/java-se-support-roadmap.html)。

## 一、版本概览

| 项目   | 内容                                                                                      |
| ---- | --------------------------------------------------------------------------------------- |
| 发布时间 | 2021-03-16                                                                              |
| 版本类型 | 非 LTS（功能特性版本）                                                                           |
| 前置版本 | Java 15（2020-09）                                                                        |
| 后继版本 | Java 17（2021-09，LTS）                                                                    |
| 历史地位 | Records 与 instanceof 模式匹配**双双转正**，Java 17 LTS 的"内容预演版"；强封装 JDK 内部（JEP 396）引发的迁移冲击从本版本开始 |

官方 JEP 清单（共 17 个）：

| JEP | 标题 | 类型 |
|-----|------|------|
| 338 | Vector API (Incubator) | 孵化 |
| 347 | Enable C++14 Language Features (in the JDK source) | 内部 |
| 357 | Migrate from Mercurial to Git | 开发基础设施 |
| 369 | Migrate to GitHub | 开发基础设施 |
| 376 | ZGC: Concurrent Thread-Stack Processing | GC |
| 380 | Unix-Domain Socket Channels | 库增强 |
| 386 | Alpine Linux Port | 平台 |
| 387 | Elastic Metaspace | JVM |
| 388 | Windows/AArch64 Port | 平台 |
| 389 | Foreign Linker API (Incubator) | 孵化 |
| 390 | Warnings for Value-Based Classes | 迁移提示 |
| 392 | Packaging Tool | 工具转正 |
| 393 | Foreign-Memory Access API (Third Incubator) | 孵化 |
| 394 | Pattern Matching for instanceof | 语言转正 |
| 395 | Records | 语言转正 |
| 396 | Strongly Encapsulate JDK Internals by Default | 封装 |
| 397 | Sealed Classes (Second Preview) | 语言预览 |

完整清单见 [OpenJDK JDK 16 项目页](https://openjdk.org/projects/jdk/16/)。

## 二、核心新增功能

### 2.1 Records 转正 — JEP 395

**JEP 395：Records**

经过 Java 14（JEP 359）、Java 15（JEP 384，新增局部 record）两轮预览，Records 在 Java 16 成为正式语言特性：

```java
// Java 16 起：正式特性
public record Point(int x, int y) {

    // 紧凑构造器：参数校验/规范化
    public Point {
        if (x < 0 || y < 0) {
            throw new IllegalArgumentException("x/y must be >= 0");
        }
    }

    // 可以添加静态工厂、普通方法
    public static Point origin() { return new Point(0, 0); }
    public double distanceTo(Point other) {
        return Math.hypot(x - other.x, y - other.y);
    }
}
```

正式版语义要点：

- 自动生成：紧凑构造器、访问器（`x()`/`y()`）、`equals`/`hashCode`/`toString`；
- **局部 record** 允许（Java 16 转正版包含）；
- record 可实现接口，可定义静态成员与实例方法；
- 不能 `extends`（隐式 `final`，父类固定为 `java.lang.Record`）；
- 组件应为不可变类型才真正安全（数组/可变集合属"浅不可变"陷阱）；
- record 的反序列化调用规范构造器，因此构造器中的校验同样适用于反序列化输入。

**适用场景**：DTO/值对象、多返回值、Stream/Map 复合键、模式匹配（Java 21 Record Patterns）的基础。

### 2.2 instanceof 模式匹配转正 — JEP 394

**JEP 394：Pattern Matching for instanceof**

经 Java 14（JEP 305）、Java 15（JEP 375）两轮预览后转正：

```java
// Java 16 起：正式特性
if (obj instanceof String s && !s.isEmpty()) {
    System.out.println(s.length());     // s 已绑定，直接使用
}
if (obj instanceof Integer i && i > 100) { ... }

// 典型重构：equals 的模式化写法（概念示意）
```

要点：

- 匹配成功自动声明绑定变量并完成强转；
- 遵守明确赋值（definite assignment）规则：`&&` 后续条件、`then` 块可用；`||` 分支不可用；
- `!(obj instanceof String s)` 反向判断时，`else`/后续语句可用 `s`（流程作用域）。

### 2.3 Sealed Classes（第二次预览）— JEP 397

**JEP 397：Sealed Classes (Second Preview)**

与 Java 15 预览版相比语义微调（约束放宽与规范澄清），为 Java 17 转正做最后打磨：

```java
// Java 16 预览特性，编译需 --enable-preview
public sealed interface Shape permits Circle, Square { }
record Circle(double radius) implements Shape { }   // record 隐式 final
final class Square implements Shape { }
```

> 于 **Java 17 转正（JEP 409）**。

### 2.4 Vector API（孵化）— JEP 338

**JEP 338：Vector API (Incubator)**

为利用 CPU SIMD 指令（AVX、SVE 等）提供的**向量化计算**孵化 API（Project Panama 组件）：

```java
// 孵化模块，编译/运行需 --add-modules jdk.incubator.vector
// 以下为概念示意（孵化 API 需 --add-modules 编译运行）
static final VectorSpecies<Float> SPECIES = FloatVector.SPECIES_256;

void vectorCompute(float[] a, float[] b, float[] c) {
    for (int i = 0; i < a.length; i += SPECIES.length()) {
        var va = FloatVector.fromArray(SPECIES, a, i);
        var vb = FloatVector.fromArray(SPECIES, b, i);
        va.mul(vb).intoArray(c, i);      // c[i] = a[i] * b[i]（SIMD 并行）
    }
}
```

要点：

- 位于 `jdk.incubator.vector` 模块，`--add-modules jdk.incubator.vector` 启用；
- 运行时按 CPU 能力自动映射到最优 SIMD 指令，回退到标量实现保证可移植；
- 目标：数值密集型计算（机器学习、图像、密码学）达到接近手写 intrinsics 的性能。

> Vector API 自 Java 16 起长期孵化演进（后续版本持续再孵化，转正节奏与 FFM 及 Valhalla 相关，截至 Java 25 仍未转正）。

### 2.5 ZGC 并发线程栈扫描 — JEP 376

**JEP 376：ZGC: Concurrent Thread-Stack Processing**

把**线程栈扫描从安全点（safepoint）移到并发阶段**：

- ZGC 的部分工作（根引用扫描）此前需在 safepoint 暂停所有 Java 线程；
- Java 16 转为并发处理，进一步压缩 STW 时间；
- 收益随线程数增加放大（数百线程的服务端场景尤为显著）。

**适用场景**：大线程数 + 低延迟要求的 ZGC 应用。

### 2.6 Unix 域套接字通道 — JEP 380

**JEP 380：Unix-Domain Socket Channels**

Java 16 在 `java.net` / `java.nio.channels` 增加了 **Unix 域（AF_UNIX）套接字**支持。相比 TCP 本地回环：无协议栈开销、不占用端口、天然受文件系统权限保护（Docker、PostgreSQL 等本地服务广泛采用）。

```java
// Java 16 API
UnixDomainSocketAddress addr = UnixDomainSocketAddress.of("/tmp/app.sock");
try (ServerSocketChannel server = ServerSocketChannel.open(StandardProtocolFamily.UNIX)) {
    server.bind(addr);
    try (SocketChannel ch = SocketChannel.open(addr)) {
        ch.write(StandardCharsets.UTF_8.encode("hello"));
    }
}
```

要点：通道可配合 `Selector` 使用；套接字文件不会随通道关闭自动删除（需自行清理）；Windows 需 10 1803+。

### 2.7 强封装 JDK 内部 — JEP 396

**JEP 396：Strongly Encapsulate JDK Internals by Default**

Java 9 起模块系统已封装多数 JDK 内部 API，并保留针对旧代码的放宽选项。Java 16 将 `--illegal-access` 的默认值改为 `deny`。

- 反射深度访问未开放的包时，`setAccessible(true)` 可能抛出 `InaccessibleObjectException`。`sun.misc.Unsafe` 等少数关键 API 仍为例外。
- 有必要时可用 `--add-opens java.base/java.lang=ALL-UNNAMED` 等参数开放指定包。长期迁移可将内部 API 替换为支持的公开 API。
- Java 17（JEP 403）进一步加强为**不可再整体放开**（`--illegal-access` 选项失效）。

**影响**：Spring/Hibernate 等主流框架自 Java 16 起需要新版本兼容；升级前用 `jdeps --jdk-internals` 扫描依赖。

### 2.8 弹性元空间 — JEP 387

**JEP 387：Elastic Metaspace**

类元数据（Metaspace）内存管理重写：

- 元空间按需分配/归还底层内存，**及时将未用内存返还给操作系统**（粒度更细）；
- 使用 `-XX:MetaspaceReclaimPolicy=balanced`（默认）、`aggressive` 或 `none` 配置回收策略。
- 显著降低类加载/卸载频繁场景（热部署、脚本引擎）的元空间膨胀与碎片。

### 2.9 外部链接器 API（孵化）— JEP 389 / 外部内存访问 API（三孵）— JEP 393

- **JEP 389：Foreign Linker API (Incubator)**：基于 C 语言调用的"纯 Java 版 JNI 替代"首次孵化，与外部内存 API 配合可直接声明式调用本地库（后续与内存 API 合并为 **FFM API，Java 22 转正 JEP 454**）；
- **JEP 393：Foreign-Memory Access API (Third Incubator)**：外部内存访问 API 第三轮孵化，API 修订完善。

### 2.10 jpackage 转正 — JEP 392

**JEP 392：Packaging Tool**：Java 14 孵化的 `jpackage` 转正，支持生成 Windows msi/exe、macOS dmg/pkg、Linux deb/rpm 自包含安装包。

### 2.11 平台扩展

- JEP 386：Alpine Linux 端口（musl）；
- JEP 388：Windows/AArch64 端口。

## 三、API 增强

| 类 / 接口 | 新增内容 | JEP / 主题 | 说明 |
|-----------|---------|-----------|------|
| `java.lang.Record` | 正式公开类 | 395 | 所有 record 的父类（14 预览 → 16 正式） |
| `java.util.stream.Stream` | `toList()` 默认方法 | JDK-8180352 | 终结操作，返回不可修改 List |
| `java.net.UnixDomainSocketAddress` | 新增类（`of(Path)`/`of(String)`） | 380 | Unix 域套接字地址 |
| `java.net.StandardProtocolFamily` | `UNIX` 枚举值 | 380 | `ServerSocketChannel.open(UNIX)` |
| `java.nio.channels.ServerSocketChannel` / `SocketChannel` | `open(ProtocolFamily)` 重载、绑定 Unix 域 `SocketAddress` | 380 | Unix 域通道（可配 Selector） |
| `java.lang.invoke`（内部） | `MethodHandles` 相关增强配合强封装 | 396 | 行为变化非新增 |
| 孵化 `jdk.incubator.vector` | `VectorSpecies`、`FloatVector`/`IntVector`/`…` | 338 | 非 Java SE 公开 API |
| 孵化 `jdk.incubator.foreign` | Foreign Linker（`CLinker`）等 | 389/393 | 非 Java SE 公开 API |

## 四、性能优化（JVM / GC / 编译器）

| 方向 | 内容 |
|------|------|
| GC — ZGC | 线程栈并发扫描（JEP 376），STW 进一步缩短，大线程数场景受益 |
| 内存 — 元空间 | 弹性元空间（JEP 387），按需伸缩、归还内存 |
| 数值 — SIMD | Vector API 孵化（JEP 338），向量计算性能潜力巨大 |
| 本地调用 | Foreign Linker/Access API（JEP 389/393），JNI 替代路线推进 |
| I/O | Unix 域套接字通道（JEP 380）：本机进程通信低开销替代 TCP 回环 |
| 内部 | C++14 语言特性（JEP 347，JDK 源码现代化） |

## 五、安全更新

- **强封装（JEP 396）**：默认阻断对绝大多数未开放的 JDK 内部包的深度反射。Java 17 取消 `--illegal-access` 的过渡能力。
- **Unix 域套接字**：本机 IPC 可借文件系统权限做访问控制，优于无鉴权的本地 TCP 端口。
- **record 反序列化**：会执行规范构造器中的不变量校验。反序列化输入的类型及流规模仍应按所需策略过滤。
- Oracle CPU 例行加密/TLS 修复；无新增加密算法 API。

## 六、重要废弃与移除特性

| 类型 | 内容 | JEP / 说明 |
|------|------|-----------|
| 行为收口 | **默认强封装 JDK 内部**：`--illegal-access` 默认 deny | 396 |
| 迁移提示 | 对值类使用同步会发出警告，包装类构造器也标记为待移除 | 390 |
| 孵化/预览 | Vector/Foreign-Linker/Foreign-Memory 与 Sealed Classes 均非正式特性 | 338/389/393/397 |

## 七、版本间关系与升级建议

### 与前后版本的关系

```
Java 15 ──> Java 16 ──> Java 17 (LTS)
文本块转正     Records 转正 (395)        Sealed Classes 转正 (409)
Records 二预   instanceof 模式转正 (394)  switch 模式匹配预览 (406)
Sealed 预      Sealed 二预 (397)          RandomGenerator (356)
ZGC/Shenandoah 转正  ZGC 并发栈扫描 (376)  macOS AArch64 (391)
Nashorn 移除   强封装内部 (396)            强封装收口 (403)
               Vector API 孵化 (338)       RMI Activation 移除 (407)
              弹性 Metaspace (387)        AOT/JIT 实验移除 (410)
```

- Java 16 与 17 的语言特性高度连续：16 转正 Records + instanceof 模式，17 转正 Sealed Classes 并预览 switch 模式匹配——**四块语言拼图（record、instanceof、sealed、switch pattern）在 16→17→21 三步内全部就位**；
- 强封装 396（16）→ 403（17）两步收紧，17 起无整体逃生门。

### 升级建议

1. **兼容性第一要务**：升级到 16 前先跑 `jdeps --jdk-internals your.jar`，找出对 `sun.misc` 等内部 API 的依赖；常见修复：升级 Spring/Hibernate/ASM/ByteBuddy 到 Java 16 兼容版本。
2. **框架版本**：Scala/Kotlin/Groovy 等编译器也需要适配（老版本字节码生成可能触碰强封装），升级 JDK 同时升级语言工具链。
3. **GC**：ZGC 应用可白拿 JEP 376 收益；元空间频繁增长的热部署应用建议验证 `MetaspaceReclaimPolicy`。
4. **目标版本**：16 为非 LTS。若已在 16 验证兼容，**Java 17 只差最后一小步（Sealed 转正 + 强封装收口）**，建议一步到位到 17 LTS。
