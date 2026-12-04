---
slug: java-version-26
title: Java 26 新特性详解
description: HttpClient 支持 HTTP/3、G1 同步优化、AOT 缓存支持更多 GC、惰性常量与 Applet API 移除
published: 2026-07-18
updated: 2026-07-18
tags:
  - Java
  - JDK
  - 版本特性
category: Java
draft: false
series: Java 版本特性详解
seriesOrder: 19
---

> 参考 [OpenJDK JDK 26 项目页](https://openjdk.org/projects/jdk/26/) 和 [Oracle JDK 26 发布说明](https://www.oracle.com/java/technologies/javase/26-relnote-issues.html)。

## 一、版本概览

| 项目 | 内容 |
|------|------|
| 发布时间 | 2026-03-17 |
| 版本类型 | 非 LTS |
| 前置版本 | Java 25（2025-09，LTS） |
| 后继版本 | Java 27（2026-09） |

Java 26 为标准 HTTP 客户端加入 HTTP/3，减少 G1 的部分同步开销，并让 AOT 对象缓存适用于 ZGC 等此前不支持缓存 Java 对象的收集器。语言和库层面的基本类型模式、惰性常量、结构化并发与 PEM API 继续预览。

## 二、核心新增功能

### 2.1 HTTP Client 支持 HTTP/3 — JEP 517

JDK 内置的 `java.net.http.HttpClient` 可以通过 QUIC 使用 HTTP/3。请求可通过 `HttpClient.Version.HTTP_3` 指定首选协议，实际使用的协议由 `HttpResponse.version()` 返回。默认协商策略允许在无法建立 HTTP/3 连接时回退到 HTTP/2 或 HTTP/1.1。

```java
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

public class Http3Demo {
    public static void main(String[] args) throws Exception {
        try (var client = HttpClient.newHttpClient()) {
            var request = HttpRequest.newBuilder(URI.create(args[0]))
                    .version(HttpClient.Version.HTTP_3)
                    .timeout(Duration.ofSeconds(10))
                    .GET()
                    .build();
            var response = client.send(request, HttpResponse.BodyHandlers.discarding());
            System.out.println(response.version() + " " + response.statusCode());
        }
    }
}
```

可用 JDK 26 执行 `java Http3Demo.java https://example.com/`。替换为确认支持 HTTP/3 的 HTTPS 地址后，可观察首选协议与最终协商结果是否一致。详见 [JEP 517](https://openjdk.org/jeps/517)。

### 2.2 G1 减少同步开销 — JEP 522

G1 维护第二份卡表，使应用线程在记录引用写入时减少与并发 GC 线程的同步。这个改动作用于 G1 的实现，应用无需改动源码。收益取决于引用写入频率、堆配置和对象存活情况。详见 [JEP 522](https://openjdk.org/jeps/522)。

### 2.3 AOT 对象缓存适用于各收集器 — JEP 516

JDK 26 可用与收集器无关的格式保存 AOT 缓存中的 Java 对象，并在 JVM 启动时把它们加载到堆。ZGC 等收集器也可以利用对象缓存缩短启动和预热时间。通常可沿用 Java 25 引入的 `-XX:AOTCacheOutput` 训练流程，并用目标 JDK 和环境重新生成缓存。详见 [JEP 516](https://openjdk.org/jeps/516)。

### 2.4 惰性常量（第二次预览）— JEP 526

Java 25 的 `StableValue` 演进为 `java.lang.LazyConstant`。用 `LazyConstant.of` 提供初始化函数，首次调用 `get()` 时求值，成功初始化后复用同一值。缓存的是引用或值，引用指向的对象是否可变取决于其类型和使用方式。

```java
public class LazyDemo {
    private static final LazyConstant<String> MESSAGE = LazyConstant.of(() -> {
        System.out.println("initialize");
        return "hello";
    });

    public static void main(String[] args) {
        System.out.println(MESSAGE.get());
        System.out.println(MESSAGE.get());
    }
}
```

使用 JDK 26 执行 `javac --release 26 --enable-preview LazyDemo.java`，再运行 `java --enable-preview LazyDemo`。初始化消息只输出一次。详见 [JEP 526](https://openjdk.org/jeps/526)。

### 2.5 预览与孵化特性

| JEP | 特性 | 状态 |
|-----|------|------|
| [524](https://openjdk.org/jeps/524) | 密码学对象的 PEM 编解码 | 第二次预览 |
| [525](https://openjdk.org/jeps/525) | 结构化并发 | 第六次预览 |
| [526](https://openjdk.org/jeps/526) | 惰性常量 | 第二次预览 |
| [529](https://openjdk.org/jeps/529) | Vector API | 第十一次孵化 |
| [530](https://openjdk.org/jeps/530) | 基本类型模式、`instanceof` 与 `switch` | 第四次预览 |

预览特性需要 JDK 26 和 `--enable-preview`。Vector API 在编译和运行时使用 `--add-modules jdk.incubator.vector`。

## 三、API 增强

| API | 变化 |
|-----|------|
| `HttpClient.Version.HTTP_3` | 标准 HTTP Client 支持首选 HTTP/3，响应报告实际使用的协议 |
| `LazyConstant<T>` | 惰性初始化 API（预览） |
| `StructuredTaskScope` | 继续调整作用域配置与结果处理（预览） |
| `java.security.PEMEncoder`、`PEMDecoder` | 标准化密钥、证书等对象的 PEM 传输格式（预览） |

## 四、性能优化

- 开启 G1 的应用可比较迁移前后的 GC 吞吐、堆占用和停顿分布。
- 使用 AOT 缓存时可按目标收集器和实际负载测量启动与预热表现。

## 五、安全与运行时完整性

- **JEP 500**：深度反射修改受限的 `final` 实例字段时默认发出警告。可用 `--illegal-final-field-mutation=deny` 提前测试严格模式。确有迁移需求时，可用 `--enable-final-field-mutation` 指定获得授权的模块，类路径代码对应 `ALL-UNNAMED`。详见 [JEP 500](https://openjdk.org/jeps/500)。
- PEM API 第二次预览继续改进证书和密钥的编解码接口。升级旧预览代码时应对照本版 API 文档。

## 六、重要废弃与移除特性

- **Applet API**：移除 `java.applet`、`javax.swing.JApplet` 等类型（[JEP 504](https://openjdk.org/jeps/504)）。
- **`Thread.stop()`**：移除方法。调用旧字节码中的该方法可能得到 `NoSuchMethodError`。应用可改用中断或协作式取消。
- **JDK 工具与模块**：移除 `jrunscript` 和 JDK 自带的 `jdk.jsobject`。其他变动见 [JDK 26 发布说明](https://www.oracle.com/java/technologies/javase/26-relnote-issues.html)。

## 七、版本间关系与升级建议

- 从 25 升级时，检查 Applet、旧线程控制方法和对 `final` 实例字段的深度反射。一并检查仍处在预览阶段的 `StableValue` 与结构化并发代码。
- HTTP/3 联调应分别验证协议协商成功和服务端仅支持 HTTP/2 或 HTTP/1.1 时的回退。
- Java 26 是非 LTS。长期维护环境可按发行版的支持周期选择 Java 25 等 LTS，已使用 Java 26 的应用可用 Java 27 验证后续改动。
