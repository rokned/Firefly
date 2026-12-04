---
slug: java-version-25
title: Java 25 新特性详解
description: 最新 LTS：紧凑对象头、AOT 类加载、模块导入声明、灵活构造器体、KDF API
published: 2026-07-11
updated: 2026-07-11
tags:
  - Java
  - JDK
  - 版本特性
category: Java
draft: false
series: Java 版本特性详解
seriesOrder: 18
---

> 信息获取：[OpenJDK JDK 25 项目页](https://openjdk.org/projects/jdk/25/)、[OpenJDK JEP 索引](https://openjdk.org/jeps/0)、[Oracle Java SE 支持路线图](https://www.oracle.com/java/technologies/java-se-support-roadmap.html)。

## 一、版本概览

| 项目 | 内容 |
|------|------|
| 发布时间 | 2025-09-16 |
| 版本类型 | **LTS（长期支持版本）**——继 Java 8、11、17、21 之后的第五个 LTS |
| 前置版本 | Java 24（2025-03） |
| 后继版本 | Java 26（2026-03） |
| 后继 LTS | Java 29（预计 2027-09） |

Java 25 是截至 2026 年 12 月的最新 LTS。模块导入、紧凑源文件与实例 `main`、灵活构造器体和 Scoped Values 转正，同时交付新的 AOT 工作流与正式的紧凑对象头选项。

## 二、核心新增功能

### 2.1 紧凑对象头（正式）— JEP 519

Java 24 的 JEP 450 实验性提供紧凑对象头，Java 25 的 JEP 519 将其转为正式选项。在支持的 64 位 HotSpot 配置下，普通对象头可从 12 或 16 字节缩为 8 字节：

- 原布局包含标记字和类指针。
- 紧凑布局在同一个 64 位对象头中编码压缩类指针、锁和哈希等信息。
- Java 25 默认关闭，可用 `-XX:+UseCompactObjectHeaders` 启用。Java 27 由 JEP 534 改为默认启用。

对象较小且对象数量多的负载更有可能受益。实际结果还受对象对齐、对象大小和运行时配置影响。

### 2.2 AOT 缓存命令与方法分析 — JEP 514 / 515

Java 24 的 JEP 483 首次交付 AOT 类加载与链接。Java 25 的 JEP 514 将训练运行和生成缓存合并为一个命令。下例要求 `app.jar` 已设置 `Main-Class`：

```bash
# 训练运行：生成 AOT 缓存
java -XX:AOTCacheOutput=app.aot -jar app.jar
# 生产启动：直接使用缓存
java -XX:AOTCache=app.aot -jar app.jar
```

应以代表性工作负载运行训练，验证目标环境与应用版本下的启动和预热时间。缓存应随应用或 JDK 的变化重建。

配套的 **JEP 515（AOT 方法性能分析）**将训练运行中的方法调用热度数据存入缓存，指导 JIT 在启动初期就按"热点预期"编译，缓解冷启动性能抖动。

### 2.3 模块导入声明（正式）— JEP 511

`import module` 在 Java 23、24 经两次预览（JEP 476、494），Java 25 转正：

```java
import module java.base;   // 按模块导入可访问的公开类型

public class Demo {
    void run() {
        List<String> l = List.of("a");   // 无需逐一 import java.util.*
        Path p = Path.of("f.txt");       // 无需 import java.nio.file.*
    }
}
```

可用于示例、原型及希望按模块组织导入的代码。出现同名类型时可以用明确的单类型导入消除歧义。

### 2.4 灵活构造器体（正式）— JEP 513

构造器中 `super(...)`/`this(...)` 不再强制是第一条语句（Java 22/23/24 三次预览后转正）：

```java
Rectangle(int width, int height) {
    if (width <= 0 || height <= 0)          // prologue：参数校验
        throw new IllegalArgumentException("宽和高必须为正数");
    super(width * height);                  // 显式父类构造器调用
    this.width = width; this.height = height;
}
```

**约束**：前导语句可校验参数，也可在规则允许时初始化当前类声明的字段。读取正在构造的实例状态或调用其普通实例方法仍受限制。

### 2.5 密钥派生函数 API（正式）— JEP 510

`javax.crypto.KDF` 经 Java 24 预览后转正。JDK 提供 HKDF 实现，原有 PBKDF2 继续通过 `SecretKeyFactory` 使用。

```java
KDF hkdf = KDF.getInstance("HKDF-SHA256");
HKDFParameterSpec spec = HKDFParameterSpec.ofExtract()
        .addIKM(ikm).addSalt(salt)
        .thenExpand(info, 32);
SecretKey key = hkdf.deriveKey("AES", spec);   // 派生 256 位 AES 子密钥
```

**适用场景**：从已有密钥材料派生用途分离的子密钥。示例中的 `ikm`、`salt`、`info` 是调用方提供的字节数组。

### 2.6 JFR 更新与分代 Shenandoah

- **JEP 509**：Linux 上实验性支持 JFR CPU 时间剖析。
- [JEP 518](https://openjdk.org/jeps/518) 增加协作式采样，[JEP 520](https://openjdk.org/jeps/520) 增加方法计时和追踪能力。
- **JEP 521**：分代 Shenandoah 从实验选项转为正式功能。

### 2.7 紧凑源文件与 Scoped Values 转正

[JEP 512](https://openjdk.org/jeps/512) 转正紧凑源文件与实例 `main`，允许在紧凑源文件中直接声明实例 `void main()`。[JEP 506](https://openjdk.org/jeps/506) 转正 `ScopedValue`，支持在动态作用域内使用只读绑定，并将其传给结构化并发的子任务。

### 2.8 预览与孵化特性

| JEP | 特性 | 说明 |
|-----|------|------|
| 502 | 稳定值（Stable Values） | 惰性初始化不可变值，与 AOT 协同 |
| 505 | 结构化并发（第五次预览） | Loom 组件，API 收敛中 |
| 507 | 基本类型模式匹配第三次预览 | 支持基本类型进入模式 |
| 508 | Vector API（第十次孵化） | 向量计算 |
| 470 | PEM 编码 API（预览） | 标准 PEM 读写 |

预览特性使用对应 JDK 的 `--enable-preview`。Vector API 使用 `--add-modules jdk.incubator.vector`。
## 三、API 增强

| 类/接口 | 新增内容 | 说明 |
|---------|---------|------|
| 语言 | `import module` | JEP 511 |
| 语言 | 构造器前导语句 | JEP 513 |
| `javax.crypto.KDF` | 全新类 + `HKDFParameterSpec` | JEP 510 |
| `javax.crypto.spec.HKDFParameterSpec` | `ofExtract()` / `Builder` / `expandOnly()` | JEP 510 |
| JVM | `-XX:+UseCompactObjectHeaders`（默认关闭） | JEP 519 |
| JVM | `-XX:AOTCache` / `-XX:AOTCacheOutput` | JEP 514 |
| JFR | CPU 时间采样事件 | JEP 509 |

## 四、性能优化

- **紧凑对象头（JEP 519）**：可减少每个对象的头部开销，收益取决于对象布局和负载。
- **AOT 类加载链接 + 方法性能分析**（JEP 514/515）：启动时间与启动后性能双优化
- **Stable Values（JEP 502）**：在 Java 25 首次预览，Java 26 演进为 `LazyConstant`。
- **分代 Shenandoah（JEP 521）**：分代模式成为正式功能，可独立评估年轻对象与长期存活对象的回收行为。

## 五、安全更新

- **KDF API 转正**（JEP 510）：密码学基础设施现代化
- **PEM API 预览**（JEP 470）：证书/密钥的 PEM 编解码标准化（告别 Base64 手拼）
- 后量子算法（Java 24 引入的 ML-DSA/ML-KEM）在 25 中继续完善
- 常规 CPU 安全补丁

## 六、重要废弃与移除特性

- **移除**：其余 32 位 x86 端口（JEP 503）。Windows x86-32 已于 Java 24 移除。
- **Unsafe 兼容性**：内存访问方法延续待移除状态，并保留 Java 24 引入的默认运行时警告。

## 七、版本间关系与升级建议

- **从 Java 21 升级**：检查虚拟线程同步行为、ZGC 参数变化、JNI 与 Unsafe 告警及 Security Manager 的变更。需要紧凑对象头时可显式启用并测量内存收益。
- **从 Java 17 或更早升级**：提前验证依赖和构建工具的目标 JDK 兼容性，特别是旧反射代码、Java EE 依赖与 Java 18 的默认 UTF-8 行为。
- **后续演进**：Java 26 扩展 AOT 缓存的 GC 适用范围。Java 27 默认启用紧凑对象头，并把 G1 默认选择扩展到此前的非服务端环境。

