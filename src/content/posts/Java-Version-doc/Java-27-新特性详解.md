---
slug: java-version-27
title: Java 27 新特性详解
description: G1 扩大默认范围、默认启用紧凑对象头、TLS 1.3 后量子混合密钥交换与 JFR 数据脱敏
published: 2026-12-03
updated: 2026-12-03
tags:
  - Java
  - JDK
  - 版本特性
category: Java
draft: false
series: Java 版本特性详解
seriesOrder: 20
---

> 参考 [OpenJDK JDK 27 项目页](https://openjdk.org/projects/jdk/27/) 和 [Oracle JDK 27 发布说明](https://www.oracle.com/java/technologies/javase/27-relnote-issues.html)。

## 一、版本概览

| 项目 | 内容 |
|------|------|
| 发布时间 | 2026-09-15 |
| 版本类型 | 非 LTS |
| 前置版本 | Java 26（2026-03） |
| 最近的 LTS | Java 25（2025-09） |

Java 27 更改了两项 HotSpot 默认配置：G1 的默认范围扩展到非服务端环境，支持的配置默认启用紧凑对象头。JSSE 为 TLS 1.3 加入后量子混合密钥交换。JFR 从进程内对部分启动参数和配置值进行脱敏。

## 二、核心新增功能

### 2.1 G1 扩大默认范围 — JEP 523

Java 9 将 G1 设为服务端配置的默认收集器。Java 27 在支持 G1 的 HotSpot 配置中将其设为默认，包括此前按资源条件选择 Serial GC 的非服务端环境。显式指定其他收集器的配置仍按指定选项运行。详见 [JEP 523](https://openjdk.org/jeps/523)。

### 2.2 默认启用紧凑对象头 — JEP 534

紧凑对象头在 Java 24 实验性提供，在 Java 25 转为正式选项，Java 27 则在支持的 64 位 HotSpot 配置下默认开启。普通对象头可从 12 字节缩为 8 字节，最终对象大小仍受对齐和字段布局影响。可用 `-XX:-UseCompactObjectHeaders` 做对照并测试依赖对象布局的工具。

```shell
java -XX:+PrintFlagsFinal -version
java -XX:-UseCompactObjectHeaders -XX:+PrintFlagsFinal -version
```

在输出中比较 `UseCompactObjectHeaders` 的值。默认 GC 可在启动时用 `java -Xlog:gc -version` 查看。详见 [JEP 534](https://openjdk.org/jeps/534)。

### 2.3 TLS 1.3 后量子混合密钥交换 — JEP 527

Java 24 在 JCA 中引入 ML-KEM。Java 27 在 JSSE 中把 ML-KEM 与传统 ECDHE 组合用于 TLS 1.3，默认优先尝试 `X25519MLKEM768`。连接能否使用混合组取决于对端能力与双方配置，客户端仍可和支持传统组的对端协商。已有自定义 `jdk.tls.namedGroups` 或 `SSLParameters.setNamedGroups` 配置的应用需要核对此行为。详见 [JEP 527](https://openjdk.org/jeps/527)。

### 2.4 JFR 进程内数据脱敏 — JEP 536

JFR 使用内置过滤器处理可能含密码或令牌的 JVM 命令行参数、环境变量初始值和系统属性初始值。在录制事件离开 JVM 之前，匹配项的值已替换为 `[REDACTED]`。应用可使用 `redact-key` 与 `redact-argument` 添加匹配规则，规则之外的自定义事件字段仍由应用管理。详见 [JEP 536](https://openjdk.org/jeps/536)。

### 2.5 结构化并发（第七次预览）— JEP 533

`StructuredTaskScope` 和 `Joiner` 增加表示 `join()` 所抛异常类型的类型参数。无参 `open()` 继续提供常见策略：等待所有子任务成功，或在任一子任务失败后请求取消同组任务。

```java
import java.util.concurrent.StructuredTaskScope;

public class ScopeDemo {
    public static void main(String[] args) throws Exception {
        try (var scope = StructuredTaskScope.open()) {
            var user = scope.fork(() -> "Ada");
            var orderCount = scope.fork(() -> 2);
            scope.join();
            System.out.println(user.get() + ": " + orderCount.get());
        }
    }
}
```

在 JDK 27 使用 `javac --release 27 --enable-preview ScopeDemo.java` 编译，然后执行 `java --enable-preview ScopeDemo`。详见 [JEP 533](https://openjdk.org/jeps/533)。

### 2.6 其余预览与孵化特性

| JEP | 特性 | 状态 |
|-----|------|------|
| [531](https://openjdk.org/jeps/531) | 惰性常量 | 第三次预览 |
| [532](https://openjdk.org/jeps/532) | 基本类型模式、`instanceof` 与 `switch` | 第五次预览 |
| [537](https://openjdk.org/jeps/537) | Vector API | 第十二次孵化 |
| [538](https://openjdk.org/jeps/538) | 密码学对象的 PEM 编解码 | 第三次预览 |

预览特性使用 JDK 27 和 `--enable-preview`。Vector API 继续使用 `--add-modules jdk.incubator.vector`。

## 三、API 与诊断增强

| API 或工具 | 变化 |
|-----------|------|
| `Linker.Option.captureCallState` | FFM 支持下调用前按缓冲区初始化平台线程局部执行状态，下调用后捕获状态 |
| `KeyStore.getCreationInstant(String)` | 将密钥库条目的创建时间作为 `Instant` 返回 |
| `jcmd <pid> VM.security_properties` | 查询运行中 JVM 当前的安全属性 |

## 四、性能优化

- G1 默认范围扩大后，资源较小的容器可能从 Serial GC 切换为 G1。升级前后可对比暂停、吞吐和堆开销。
- 默认紧凑对象头可减少部分工作负载的堆占用。可对比分配密集场景，并确认依赖 JVM 对象布局的诊断或字节码工具兼容。

## 五、安全更新

- TLS 1.3 证书压缩默认支持 `zlib`，双方支持时可减少握手中传输的证书链大小。
- Java 27 生成的 ML-KEM 与 ML-DSA 私钥默认采用 seed 编码。与旧 JDK 交换私钥前，应检查 PKCS#8 编码兼容性。详见 [JDK 27 安全库变更](https://www.oracle.com/java/technologies/javase/27-relnote-issues.html)。

## 六、重要废弃与移除特性

- 移除 `ThreadPoolExecutor.finalize()`。子类中依赖 `super.finalize()` 的代码需检查源码兼容性，并改为显式关闭执行器。
- 移除 `java.locale.useOldISOCodes` 属性的支持。希伯来语、意第绪语、印度尼西亚语使用现代代码 `he`、`yi`、`id`。
- Linux 移除 `jdk.lang.Process.launchMechanism=VFORK`。检查自定义进程启动配置。
- JDK 移除实验性 JVMCI 和 `-noverify`、`-Xverify:none` 等旧启动选项。完整清单见 [JDK 27 发布说明](https://www.oracle.com/java/technologies/javase/27-relnote-issues.html)。

## 七、版本间关系与升级建议

- 从 Java 25 或 26 升级时，先验证 GC 与对象布局这两项默认值，再检查 TLS 对端兼容性、JFR 录制内容及启动脚本。
- Java 26 的 HTTP/3 和 AOT 对象缓存改进延续至 Java 27。惰性常量、结构化并发和基本类型模式等仍以本版预览 API 为准。
- 截至 2026 年 12 月 3 日，Java 27 是已正式发布的最新功能版本。Java 28 尚未 GA，计划时间见 [Oracle Java SE 支持路线图](https://www.oracle.com/java/technologies/java-se-support-roadmap.html)。
