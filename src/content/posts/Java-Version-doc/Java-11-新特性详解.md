---
slug: java-version-11
title: Java 11 新特性详解
description: 标准 HTTP Client、String 与 Files 增强、ZGC 与 Epsilon、移除 Java EE 和 CORBA 模块、TLS 1.3
published: 2026-04-12
updated: 2026-04-12
tags:
  - Java
  - JDK
  - 版本特性
category: Java
draft: false
series: Java 版本特性详解
seriesOrder: 4
---

> 信息获取：[OpenJDK JDK 11 项目页](https://openjdk.org/projects/jdk/11/)、[OpenJDK JEP 索引](https://openjdk.org/jeps/0)、[Oracle Java SE 支持路线图](https://www.oracle.com/java/technologies/java-se-support-roadmap.html)。

## 一、版本概览

| 项目     | 内容                                                                                             |
| ------ | ---------------------------------------------------------------------------------------------- |
| 发布时间   | 2018 年 9 月 25 日                                                                                |
| 是否 LTS | **是**（Oracle 商业支持至 2026-09；Temurin/Corretto 等发行版长期支持至 2027+）                                   |
| JEP 数量 | 17 个                                                                                           |
| 历史地位 | Java 8 之后的首个 LTS，HTTP Client 转正，并移除 Java EE 与 CORBA 模块 |

Java 11 是事实上的现代 Java 起点：新 HTTP Client 转正、单文件源码运行降低了脚本化门槛、Flight Recorder 免费，同时完成一批阻碍演进的清理（Java EE 模块、CORBA、JavaFX 剥离、Nashorn 废弃预告）。

---

## 二、核心新增功能

### 2.1 标准 HTTP Client（JEP 321）

**JEP**：JEP 321。HTTP Client 在 Java 9 和 10 以 `jdk.incubator.httpclient` 模块孵化，在 Java 11 成为 `java.net.http` 标准模块。

**详细说明**：取代 `HttpURLConnection` 的现代客户端：
- 流式构建器 API（`HttpClient.newBuilder()` / `HttpRequest.newBuilder()`）；
- 同步 `send` 与异步 `sendAsync`（返回 `CompletableFuture`）；
- HTTP/2 支持与 HTTP/1.1 自动协商（`HttpClient.Version.HTTP_2` 为默认，服务端不支持时降级）；
- 请求体/响应体以 `BodyPublisher`/`BodyHandler` 抽象（文件、字节数组、流、String 均有现成实现）；
- WebSocket API（`httpClient.newWebSocketBuilder()`）。

```java
HttpClient client = HttpClient.newBuilder()
        .version(HttpClient.Version.HTTP_2)
        .connectTimeout(Duration.ofSeconds(3))
        .build();

HttpRequest request = HttpRequest.newBuilder()
        .uri(URI.create("https://example.com/api"))
        .timeout(Duration.ofSeconds(3))
        .POST(HttpRequest.BodyPublishers.ofString("{\"k\":\"v\"}"))
        .build();

HttpResponse<String> response =
        client.send(request, HttpResponse.BodyHandlers.ofString());
System.out.println(response.statusCode() + " " + response.body());

// 异步版
client.sendAsync(request, HttpResponse.BodyHandlers.ofString())
      .thenAccept(r -> System.out.println(r.statusCode()));
```

**适用场景**：REST/微服务调用、需要 HTTP/2 多路复用或异步非阻塞的客户端、替代 Apache HttpClient/OkHttp 的轻量选择（注意 11 时代尚无自动重定向 Cookie 管理等高级特性，按需取舍）。

### 2.2 var 用于 Lambda 参数（JEP 323）

**JEP**：JEP 323 "Local-Variable Syntax for Lambda Parameters"。

**详细说明**：`var` 从局部变量扩展到 Lambda 参数。核心价值：给参数加注解时必须写类型，`var` 允许此时不用写完整类型；统一两种 Lambda 风格。规则：要么全部参数用 `var`，要么全不用；单参数用 `var` 必须带括号。

```java
(var s) -> s.length()                       // 与 s -> s.length() 等价
(@NonNull var s) -> ...                     // 注解 + var 的组合是新语法的关键收益
(var a, var b) -> a + b                     // 多参数全用
(var a, Integer b) -> ...                   // 编译错误：不允许混用
```

### 2.3 String 新方法（JDK-8200377 等核心库更新）

**详细说明**：六个实用实例方法：

| 方法                                               | 行为                                                    |
| ------------------------------------------------ | ----------------------------------------------------- |
| `isBlank()`                                      | 空或仅含 Unicode 空白则 true                                 |
| `lines()`                                        | 返回 `Stream<String>`，按 `\n`、`\r\n`、`\r` 任意混合拆行，不产生尾部空串 |
| `strip()` / `stripLeading()` / `stripTrailing()` | 基于 Unicode 空白语义去空白，能处理全角空格等（`trim()` 只识别 `<= U+0020`） |
| `repeat(int)`                                    | 重复拼接                                                  |

```java
"  \t".isBlank();                      // true
"a\nb\r\nc".lines().count();           // 3
"　hello　".strip();                    // "hello"（全角空格也被识别）
"-".repeat(30);                        // 30 个连字符
```

### 2.4 Files 便捷读写（JDK-8201275 等核心库更新）

**详细说明**：`Files.writeString(Path, CharSequence[, Charset, OpenOption...])` 与 `Files.readString(Path[, Charset])` 一行完成文本读写（默认 UTF-8）；另有 `Path.of(String...)`/`Path.of(URI)` 工厂（`Paths.get` 的推荐替代）。

```java
Path file = Path.of("config.txt");
Files.writeString(file, "内容", StandardCharsets.UTF_8);
String content = Files.readString(file);
```

### 2.5 单文件源码运行（JEP 330）

**JEP**：JEP 330 "Launch Single-File Source-Code Programs"。

**详细说明**：`java Hello.java` 直接运行源文件，无需先 `javac`（编译发生在内存中，不落 class 文件）。支持传参、shebang 脚本（`#!/path/to/java` 可执行脚本，Linux 可 chmod +x 直接跑）。类名与文件名不匹配也可运行（运行的是文件里的第一个顶层类）。

```bash
$ java Hello.java world
你好 world

$ cat hello
#!/path/to/java
public class hello { public static void main(String... a){ System.out.println("hi"); } }
$ chmod +x hello && ./hello
hi
```

**适用场景**：脚本化小工具、教学示例、快速试验（正式项目仍应走编译构建）。

### 2.6 Epsilon：无操作 GC（实验性）（JEP 318）

**JEP**：JEP 318 "Epsilon: A No-Op Garbage Collector"（实验性，`-XX:+UnlockExperimentalVMOptions -XX:+UseEpsilonGC`）。

**详细说明**：分配内存但不做任何回收——堆耗尽即 JVM 退出。用途：超短生命周期任务（跑完就退，根本不用 GC）、性能基准（度量 GC 的开销影响）、last-drop 延迟优化、内存压力测试。**不适用**任何长生命周期服务。

### 2.7 ZGC：可扩展低延迟 GC（实验性）（JEP 333）

**JEP**：JEP 333 "ZGC: A Scalable Low-Latency Garbage Collector (Experimental)"。

**详细说明**：着色指针（colored pointers）与读屏障（load barriers）实现**并发整理**：标记、转移、重定位几乎全部与应用线程并发执行，目标是 TB 级堆下停顿 < 10ms（承诺「停顿不随堆大小/存活集增大而增长」）。Java 11 为实验版（`-XX:+UnlockExperimentalVMOptions -XX:+UseZGC`，Linux x86_64），Java 15 转正，Java 21 引入分代 ZGC。

**适用场景**：大堆（数十 GB–TB）、对延迟极敏感的服务（交易、实时风控、网关）。

### 2.8 飞行记录器免费开放（JEP 328）

**JEP**：JEP 328 "Flight Recorder"。

**详细说明**：JFR（Java Flight Recorder）此前是 Oracle JDK 商业特性，Java 11 起（含 OpenJDK）免费开放。低开销（设计目标 < 1%）的结构化事件采集框架：JVM 内部事件（GC、安全点、 JIT 编译、线程、锁、类加载、方法采样）+ 自定义事件 API（`jdk.jfr` 包，`@Enabled` 注解 + `Event` 子类）。配套 `jcmd <pid> JFR.start` / `JFR.dump` 与 JMC（Java Mission Control）分析。

```java
import jdk.jfr.Event;
import jdk.jfr.Label;
import jdk.jfr.Name;

public class JfrDemo {
    @Name("com.example.OrderEvent")
    static class OrderEvent extends Event {
        @Label("订单号")
        String orderId;
    }

    public static void main(String[] args) {
        OrderEvent event = new OrderEvent();
        event.orderId = "A-001";
        event.begin();
        try {
            System.out.println("处理订单 " + event.orderId);
        } finally {
            event.end();
            event.commit();
        }
    }
}
```

可先运行 `javac -encoding UTF-8 JfrDemo.java`，再用 `java -XX:StartFlightRecording=filename=orders.jfr JfrDemo` 录制事件。

**适用场景**：生产环境持续低开销剖析、故障回溯（采集环形缓冲里「事发前后」的数据）。

### 2.9 嵌套访问控制（JEP 181）

**JEP**：JEP 181 "Nest-Based Access Control"。

**详细说明**：class 文件新增 `NestHost`/`NestMembers` 属性，把同一顶层类的嵌套类记录为「同一巢（nest）」。此前 `Inner` 访问 `Outer` 私有成员依赖编译器生成的合成桥接方法（`access$000`）；Java 11 起 JVM 直接允许同巢私有访问，合成方法消失。反射新增 `Class.getNestHost()` / `getNestMembers()` / `isNestmateOf(Class)`。

```java
class Outer {
    private int secret = 42;
    class Inner { int read() { return secret; } }  // 现在由 JVM 直接放行
}
// 反射：Inner.class.getNestHost() == Outer.class
```

对日常源码零影响；受益方是 class 文件体积、反混淆与框架的反射语义。

### 2.10 TLS 1.3（JEP 332）

**JEP**：JEP 332 "TLS 1.3"。

**详细说明**：Java 11 的 JSSE 实现 RFC 8446，并默认启用 TLS 1.3。普通握手可在一个往返内完成，JDK 11 的实现未支持 0-RTT 早期数据。实际协商版本取决于客户端、服务端与安全策略。详见 [JDK 11 发布说明](https://www.oracle.com/java/technologies/javase/11-relnote-issues.html)。

### 2.11 动态类文件常量（JEP 309）

**JEP**：JEP 309 "Dynamic Class-File Constants"。

**详细说明**：类文件常量池新增 `CONSTANT_Dynamic`。JVM 首次解析该常量时调用引导方法得到值。后续 Java 12 的 JEP 334 交付了 `java.lang.constant` API，用于生成和解析常量的符号描述。

### 2.12 JEP 一览（共 17 个）

| JEP | 标题 |
|-----|------|
| [181](https://openjdk.org/jeps/181) | Nest-Based Access Control |
| [309](https://openjdk.org/jeps/309) | Dynamic Class-File Constants |
| [315](https://openjdk.org/jeps/315) | Improve Aarch64 Intrinsics |
| [318](https://openjdk.org/jeps/318) | Epsilon: A No-Op Garbage Collector (Experimental) |
| [320](https://openjdk.org/jeps/320) | Remove the Java EE and CORBA Modules |
| [321](https://openjdk.org/jeps/321) | HTTP Client API |
| [323](https://openjdk.org/jeps/323) | Local-Variable Syntax for Lambda Parameters |
| [324](https://openjdk.org/jeps/324) | Key Agreement with Curve25519 and Curve448 |
| [327](https://openjdk.org/jeps/327) | Unicode 10 |
| [328](https://openjdk.org/jeps/328) | Flight Recorder |
| [329](https://openjdk.org/jeps/329) | ChaCha20 and Poly1305 Cryptographic Algorithms |
| [330](https://openjdk.org/jeps/330) | Launch Single-File Source-Code Programs |
| [331](https://openjdk.org/jeps/331) | Low-Overhead Heap Profiling |
| [332](https://openjdk.org/jeps/332) | Transport Layer Security (TLS) 1.3 |
| [333](https://openjdk.org/jeps/333) | ZGC: A Scalable Low-Latency Garbage Collector (Experimental) |
| [335](https://openjdk.org/jeps/335) | Deprecate the Nashorn JavaScript Engine for Removal |
| [336](https://openjdk.org/jeps/336) | Deprecate the Pack200 Tools and API |

### 2.13 Pack200 标记待移除（JEP 336）

Java 11 将 `java.util.jar.Pack200` API 及 `pack200`、`unpack200` 工具标记为待移除。Java 14 通过 JEP 367 移除 API 和工具。

---

## 三、API 增强（新增类与方法明细）

### java.lang

| 类                     | 新增                                                                          | 说明            |
| --------------------- | --------------------------------------------------------------------------- | ------------- |
| `String`              | `isBlank` / `lines` / `strip` / `stripLeading` / `stripTrailing` / `repeat` | 见 2.3         |
| `Character`           | `toString(int)`（按码点）                                                        | Unicode 10 支持 |
| `Class`               | `getNestHost()` / `getNestMembers()` / `isNestmateOf(Class)`                | JEP 181       |
| `Runtime`             | 无（`exec` 无变化）                                                               | —             |
| `Boolean`/`Integer` 等 | 无                                                                           | —             |

### java.io / java.nio.file

| 类 | 新增 | 说明 |
|------|------|------|
| `Files` | `readString(Path[,Charset])` | 一行读文本（默认 UTF-8） |
| `Files` | `writeString(Path, CharSequence[,Charset, OpenOption...])` | 一行写文本（默认 CREATE/TRUNCATE/WRITE） |
| `Path` | `of(String...)` / `of(URI)` | 推荐工厂（替代 `Paths.get`） |
| `Reader` | `nullReader()` | 丢弃型字符流 |
| `Writer` | `nullWriter()` | 丢弃型字符流 |
| `InputStream` | `nullInputStream()` | 丢弃型字节流 |
| `OutputStream` | `nullOutputStream()` | 丢弃型字节流 |
| `InputStream` | `readNBytes(int)` | 返回最多指定字节数的新数组 |

### java.net.http（全新包）

| 类              | 核心成员                                                                                                                                                             |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `HttpClient`   | `newHttpClient()` / `newBuilder()` / `send` / `sendAsync` / `WebSocket` 支持；`Version`（HTTP_1_1/HTTP_2）、`Redirect`、`priority`                                      |
| `HttpRequest`  | `newBuilder()` / `uri` / `timeout` / `header` / `headers` / `GET/POST/PUT/DELETE` / `method` / `BodyPublishers.ofString/ofByteArray/ofFile/noBody/ofInputStream` |
| `HttpResponse` | `statusCode` / `headers` / `body` / `uri` / `previousResponse` / `BodyHandlers.ofString/ofByteArray/ofFile/ofInputStream/ofLines`                                |
| `WebSocket`    | `sendText` / `sendClose` 等异步接口                                                                                                                                   |

### java.util / 并发

| 类 | 新增 | 说明 |
|------|------|------|
| `Optional` | `isEmpty()` | `isPresent()` 的取反（Java 11 新增） |
| `Collection` | `toArray(IntFunction)` | 按生成器取数组（`list.toArray(String[]::new)` 的泛型版） |
| `Predicate` | `not(Predicate)` | 静态取反，` Predicate.not(String::isBlank)` |
| `TimeUnit` | `convert(Duration)` | 将 `Duration` 转成指定时间单位的整数值 |
| `Pattern` | `asMatchPredicate()` | 判断整个输入是否匹配正则表达式 |

### 其他

| 位置 | 新增 |
|------|------|
| `jdk.jfr`（全新包） | `Event` / `@Label` / `@Name` / `@Enabled` / `Recording` 等自定义事件 API |
| `jdk.jfr.consumer` | 录制文件读取（`RecordingFile`） |
| `javax.crypto` | `ChaCha20` / `ChaCha20-Poly1305` 算法与 `Cipher` 支持 |
| `javax.net.ssl` | TLS 1.3 协议字符串 |
| `KeyStore`/`KeyManager` 系 | TLS 1.3 适配 |
| `javac` | `--release 11` 可选择 Java 11 作为目标版本 |
| `java` 启动器 | 单文件源码运行（JEP 330） |
| `ByteArrayOutputStream` | `writeBytes(byte[])`（Java 11 新增） |

---

## 四、性能优化（JVM/GC/编译器）

| 优化 | 来源 | 说明 |
|------|------|------|
| ZGC（实验） | JEP 333 | 见 2.7：停顿 < 10ms 目标、TB 级堆 |
| Epsilon（实验） | JEP 318 | 见 2.6：无 GC、短任务/基准 |
| 密集线程栈遍历优化 | JEP 181 相关 | 嵌套访问控制减少合成方法与运行时开销 |
| 动态类文件常量 | JEP 309 | 常量引导机制，库作者受益 |
| TLS 1.3 | JEP 332 | 握手延迟明显下降（1-RTT） |
| JFR | JEP 328 | 持续剖析开销 < 1% |
| 低开销堆采样 | JEP 331 | 堆分布剖析不再需要昂贵 heap dump |
| 紧凑字符串等 9/10 优化延续 | — | byte[] String、G1 并行 Full GC、AppCDS 全部继承 |
| `ByteArrayOutputStream.toString(Charset)` 等 | 库优化 | 减少中间编码 |
| TLS 握手性能 | JEP 332 | 新连接建立更快 |

---

## 五、安全更新

- **TLS 1.3（JEP 332）**：更安全的握手（前向保密为默认、移除遗留弱算法如 RC4/DES/3DES/CBC 相关套件协商面）。
- **ChaCha20-Poly1305（JEP 329）**：移动场景优选的高安全 AEAD 套件。
- **移除 Java EE 模块（JEP 320）**：间接淘汰了一部分携带已知漏洞的老 SOAP/JAXB 栈（需显式升级依赖版本）。
- **Nashorn 废弃（JEP 335）**：预埋移除风险，涉及 JS 嵌入的应尽早换 GraalJS 等替代。
- **JEP 331 / 328**：低开销运行时观测间接提升安全事件的事后取证能力。
- **默认禁用/收紧延续 9/10 策略**：`jdk.tls.disabledAlgorithms`、`jdk.certpath.disabledAlgorithms` 继续收紧。
- 注意：**Oracle JDK 11 商用许可变化**（2019 起 OTN 许可不再免费商用）属许可层面而非技术安全，但直接推动了 OpenJDK 发行版（Temurin、Corretto、Zulu）的主流化。

---

## 六、重要废弃与移除特性

| 变化                             | JEP                          | 说明                                                                                                                                                                                                                                            |
| ------------------------------ | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **移除 Java EE 与 CORBA 模块**      | JEP 320                      | `java.xml.bind`(JAXB)、`java.xml.ws`(JAX-WS)、`java.activation`(JAF)、`java.corba`、`java.transaction`(部分) 从 JDK 删除；应用需改用 Maven 坐标（如 `jakarta.xml.bind` / `javax.xml.bind:jaxb-api:2.3.x`）。Java 9 已标记 deprecated for removal + `--add-modules` 过渡 |
| **Oracle JDK 不再捆绑 JavaFX** | — | 应用可单独引入 OpenJFX |
| **废弃 Nashorn（准备移除）**           | JEP 335                      | ECMAScript 演进太快、维护成本高；Java 15 正式移除（JEP 372）                                                                                                                                                                                                   |
| **Pack200 标记待移除** | JEP 336 | 工具和 API 在 Java 14 由 JEP 367 移除 |

---

## 七、版本间关系与升级建议

**与 Java 9/10 的关系**：9/10 的全部能力（模块、G1 默认、var、AppCDS、容器感知）继承；`var` 扩展到 Lambda 参数；HTTP Client 从孵化转正（**孵化 API 不保证兼容**，从 9 的 `jdk.incubator.http` 迁移需改包名与方法）。

**从 Java 8 升级到 11 的清单**（最常见路径）：
1. **Java EE 模块**：JAXB/JAX-WS/`javax.activation` 补依赖坐标（升级失败的头号原因）；
2. **内部 API**：`sun.misc`、`com.sun.*` 加 `--add-opens`/`--add-exports`（Lombok、Javassist、CGLIB 等需升级版本）；
3. **Nashorn/ScriptEngine**：有 JS 嵌入则评估 GraalJS；
4. **JavaFX**：换 OpenJFX 或 JavaFX Maven 插件；
5. **GC**：8 的 Parallel 调参不适用 G1，重新基线化；大堆可试 ZGC（实验）；
6. **`--illegal-access` 警告**：11 仍是 `permit`（警告），16 起默认 deny——趁早治理内部 API；
7. **字节码版本**：11 的 class 文件 major 55；确认字节码工具（asm、coverage、mock）支持。

**向后演进**：Java 12 预览 switch 表达式，Java 14 转正。Java 17 转正密封类，完成内部强封装，并移除 RMI Activation。Applet API 在 Java 17 标记待移除，最终在 Java 26 移除。

**LTS 摘要**：11 是「现代 Java 的最小公倍数」——新项目 2018–2021 期间的默认基线；2021 后建议直接以 17 或 21 为基线，11 更适合存量系统的第一步迁移。
