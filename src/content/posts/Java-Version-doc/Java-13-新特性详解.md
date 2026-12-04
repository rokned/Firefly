---
slug: java-version-13
title: Java 13 新特性详解
description: 文本块预览、动态 CDS 归档、遗留 Socket API 重写
published: 2026-04-19
updated: 2026-04-19
tags:
  - Java
  - JDK
  - 版本特性
category: Java
draft: false
series: Java 版本特性详解
seriesOrder: 6
---

> 信息获取：[OpenJDK JDK 13 项目页](https://openjdk.org/projects/jdk/13/)、[OpenJDK JEP 索引](https://openjdk.org/jeps/0)、[Oracle Java SE 支持路线图](https://www.oracle.com/java/technologies/java-se-support-roadmap.html)。

## 一、版本概览

| 项目 | 内容 |
|------|------|
| 发布时间 | 2019-09-17 |
| 版本类型 | 非 LTS（功能特性版本，跟随半年发布节奏） |
| 前置版本 | Java 12（2019-03） |
| 后继版本 | Java 14（2020-03） |
| 历史地位 | "小版本"：以预览特性与 JVM 改进为主，为 Java 14/15 的语言层面大更新铺路 |

Java 13 延续半年发布节奏。语言层面首次预览文本块，并在 switch 表达式第二次预览中引入 `yield`。运行时加入 ZGC 内存归还、动态 CDS 归档和遗留 Socket API 的新实现。

官方 JEP 清单（共 5 个）：

| JEP | 标题 | 类型 |
|-----|------|------|
| 350 | Dynamic CDS Archives（动态 CDS 归档） | JVM 改进 |
| 351 | ZGC: Uncommit Unused Memory（ZGC 释放未使用内存） | GC 改进 |
| 353 | Reimplement the Legacy Socket API（重新实现遗留 Socket API） | 库改进 |
| 354 | Switch Expressions (Second Preview)（Switch 表达式，第二次预览） | 语言预览 |
| 355 | Text Blocks (Preview)（文本块，预览） | 语言预览 |

## 二、核心新增功能

### 2.1 文本块（预览）— JEP 355

**JEP 355：Text Blocks (Preview)**

在 Java 13 之前，书写多行字符串（JSON、SQL、HTML 等）必须用 `+` 拼接或转义换行符，可读性极差：

```java
// Java 13 之前的写法
String json = "{\n" +
        "    \"name\": \"Java\",\n" +
        "    \"version\": 13\n" +
        "}";
```

Java 13 引入文本块（三引号 `"""`）：

```java
// Java 13 文本块（预览特性，编译需 --enable-preview）
String json = """
        {
            "name": "Java",
            "version": 13
        }
        """;
```

关键规则：

- 起始三引号 `"""` 之后必须换行，内容从下一行开始；
- 编译器会去除每行的**公共最小缩进**（以结束 `"""` 所在行与所有非空行共同决定），使源码缩进不影响字符串内容；
- 行尾反斜杠 `\` 和 `\s` 空格转义由 Java 14 的 JEP 368 引入。
- 文本块是 `String` 的字面量，仍支持 `+` 拼接、插值后处理等所有字符串操作。

**适用场景**：JSON/SQL/HTML/Shell 脚本等内嵌多行文本；单元测试中的示例数据；生成代码片段。

> 在 JDK 13 使用 `javac --release 13 --enable-preview` 编译，运行时加 `--enable-preview`。文本块在 Java 14 二次预览（JEP 368），Java 15 转正（JEP 378）。

### 2.2 Switch 表达式（第二次预览）— JEP 354

**JEP 354：Switch Expressions (Second Preview)**

Java 12 首次预览 Switch 表达式（JEP 325），Java 13 做了一处语法修正：**弃用 `break` 返回值，改用 `yield` 关键字**，以消除歧义：

```java
// Java 13 预览。day 为 java.time.DayOfWeek
int numLetters = switch (day) {
    case MONDAY, FRIDAY, SUNDAY -> 6;
    case TUESDAY -> 7;
    default -> {
        int len = day.name().length();
        yield len;   // Java 12 使用 break len; Java 13 改为 yield
    }
};
```

**适用场景**：把"多路分支求值"写成表达式，配合箭头语法省去 `break`，杜绝"贯穿"（fall-through）缺陷。

> 该特性于 **Java 14 转正（JEP 361）**。

### 2.3 ZGC：释放未使用内存 — JEP 351

**JEP 351：ZGC: Uncommit Unused Memory**

Java 11 首次实验性提供 ZGC。早期实现不归还已提交的堆内存，Java 13 解决了这一问题。

Java 13 使 ZGC 支持 **uncommit**：

- ZGC 默认可归还空闲堆内存，使用 `-XX:-ZUncommit` 关闭。
- `-XX:ZUncommitDelay=<秒>` 控制内存闲置多久后可以归还，默认为 300 秒。
- 已提交容量不会降到 `-Xms` 以下，`-Xms` 与 `-Xmx` 相等时不会缩堆。

**适用场景**：容器环境（Kubernetes）中按流量波动扩缩内存；云上按实际内存计费的场景。

### 2.4 动态 CDS 归档 — JEP 350

**JEP 350：Dynamic CDS Archives**

Java 10 的 AppCDS 已可归档应用类，但静态归档通常需要先收集类列表。JEP 350 可在应用正常退出时生成一份独立的动态归档文件，作为基础归档的上层。

```bash
# 第一步：以“动态归档”模式运行一次（-XX:ArchiveClassesAtExit 指定输出文件）
java -XX:ArchiveClassesAtExit=app.jsa -cp app.jar com.example.Main

# 第二步：复用该归档启动，类加载为“共享”模式，启动更快
java -XX:SharedArchiveFile=app.jsa -cp app.jar com.example.Main
```

要点：

- 动态归档**叠加在基础归档之上**（base archive + top archive 的分层结构）；
- 动态归档由 `-XX:ArchiveClassesAtExit=<文件>` 创建，由 `-XX:SharedArchiveFile=<文件>` 载入。
- 典型收益是**缩短启动时间与启动期内存占用**（类元数据由多个进程共享映射）。

**适用场景**：启动敏感的 CLI 工具、Serverless/函数计算、短生命周期微服务。

### 2.5 重新实现遗留 Socket API — JEP 353

**JEP 353：Reimplement the Legacy Socket API**

`java.net.Socket` / `java.net.ServerSocket` 自 JDK 1.0 起的底层实现（基于 `SocketImpl` 私有派生类 + 大量遗留 native 代码）存在维护成本高、并发模型落后、与虚拟线程（当时的 Fibers/Loom 项目）方向冲突的问题。

Java 13 用全新的实现替换了客户端 TCP Socket 的底层（`NioSocketImpl`，基于 `java.nio` 的非阻塞 I/O 与现有文件描述符抽象）：

- 用户可见的 `java.net.Socket`/`ServerSocket` **公开 API 完全不变**，无需修改代码；
- 默认启用新实现，`-Djdk.net.usePlainSocketImpl=true` 可回退到旧实现（过渡期保险）；
- 移除了新实现下不再需要的 native 代码路径（部分仍被 DatagramSocket 使用，后者在 **Java 15 由 JEP 373 重写**）。

**适用场景**：所有使用 `java.net.Socket`/`ServerSocket` 的程序自动受益；为虚拟线程铺路。

## 三、API 增强

Java 13 除了语言预览和 JVM 更新，还扩展了部分核心库。

| 位置 | 变化 | 说明 |
|------|------|------|
| `java.net` | `Socket`/`ServerSocket` 底层实现替换 | 公开 API 无变化，行为兼容（JEP 353） |
| 预览 API | 文本块、Switch 表达式 `yield` | 编译于 `--enable-preview` 下的语言级预览，不属于稳定 API |
| `java.nio.ByteBuffer` | 新增绝对索引的批量 `get` / `put` 重载 | 在指定索引读写数组，无需移动缓冲区当前位置 |
| `java.lang.Character` | 更新字符数据 | Unicode 12.1 |

> 提示：`Files.mismatch()` 是 **Java 12** 的 API、`String.strip()/repeat()` 是 **Java 11** 的 API，经常被误归到 Java 13，使用时注意区分。

## 四、性能优化（JVM / GC / 编译器）

| 方向           | 内容                                                              |
| ------------ | --------------------------------------------------------------- |
| GC — ZGC     | 支持将未使用堆内存归还操作系统（JEP 351），容器/弹性伸缩友好                              |
| 启动 — CDS     | 动态 CDS 归档（JEP 350）：运行时生成归档、启动加速、共享元数据降低内存                       |
| I/O — Socket | 遗留 Socket API 基于 NIO 重写（JEP 353），降低同步开销与维护成本，为后续虚拟线程做铺垫         |
| 编译器          | 本版本无 C2/Graal 重大变化；继续延续 Java 12 的 Micro Benchmark Suite 等基础设施成果 |
| 运行时          | 文本块在**编译期**即完成字符串常量池相关处理，运行期无额外解析开销（常量折叠与普通字符串字面量一致）            |

## 五、安全更新

- 安全修复随 JDK 更新发布，具体变更取决于发行版与补丁版本。
- ZGC 内存归还（JEP 351）间接改善了容器环境下的资源隔离表现。
- 本版本无新增的加密算法 API；EdDSA 签名等加密能力在 **Java 15（JEP 339）** 才落地。

## 六、重要废弃与移除特性

Java 13 本身的废弃/移除较少，主要为：

| 类别 | 内容 |
|------|------|
| 弃用 | Java 12 中已废弃的 `Switch` 预览版 `break value` 语法在 JEP 354 中被 `yield` 取代（预览层面） |
| 移除 | 上一版本已移除特性的收尾（无重大公开移除） |
| 预警 | CMS GC 已于 Java 9 标记弃用（后续在 **Java 14 被 JEP 363 移除**），Java 13 中仍可用但已进入倒计时 |

## 七、版本间关系与升级建议

### 与前后版本的关系

```
Java 12 ──> Java 13 ──> Java 14
Switch 预览   Switch 二次预览    Switch 转正 (JEP 361)
             文本块首次预览      文本块二次预览 (JEP 368)
             ZGC 内存归还       Records 预览 (JEP 359)
             Socket 重写        精确 NPE 提示 (JEP 358)
```

- Java 13 的两大预览语言特性（文本块、Switch 表达式 `yield`）分别在 **Java 15 / Java 14** 转正——它是"预览版特性集散地"；
- Socket API 重写（JEP 353）是系列工程的第一步，**Java 15（JEP 373）** 完成遗留 `DatagramSocket` API 的重写。

### 升级建议

1. **长期部署**：Java 13 为历史非 LTS 版本，可用于复现这些特性当时的行为。迁移时选择仍受所用发行版支持的 LTS。
2. **容器化部署**：若在 K8s 中使用 ZGC 且内存波动大，Java 13 的 JEP 351 有直接收益。
3. **语言尝鲜**：想在 Java 13 试用文本块，编译/运行都必须带 `--enable-preview`，且**下一版本预览语法可能调整**（事实也如此：`yield` 在 13 引入），不适合生产代码。
4. **升级成本**：无公开 API 移除，从 Java 11/12 升级到 13 风险很低，重点回归测试网络 I/O 路径（Socket 重实现）即可。
