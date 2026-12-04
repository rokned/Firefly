---
slug: java-version-24
title: Java 24 新特性详解
description: Stream Gatherers 与类文件 API 转正、虚拟线程监视器同步改进、后量子密码 ML-KEM 与 ML-DSA
published: 2026-07-04
updated: 2026-07-04
tags:
  - Java
  - JDK
  - 版本特性
category: Java
draft: false
series: Java 版本特性详解
seriesOrder: 17
---

> 信息获取：[OpenJDK JDK 24 项目页](https://openjdk.org/projects/jdk/24/)、[OpenJDK JEP 索引](https://openjdk.org/jeps/0)、[Oracle Java SE 支持路线图](https://www.oracle.com/java/technologies/java-se-support-roadmap.html)。

## 一、版本概览

| 项目 | 内容 |
|------|------|
| 发布时间 | 2025-03-18 |
| 版本类型 | 非 LTS（过渡版本） |
| 前置版本 | Java 23（2024-09） |
| 后继版本 | Java 25（2025-09，LTS） |

Java 24 转正 Stream Gatherers 和类文件 API，移除虚拟线程因 `synchronized` 固定载体线程的限制，并为 JCA 加入 ML-KEM 与 ML-DSA。

## 二、核心新增功能

### 2.1 Stream Gatherers（正式）— JEP 485

`java.util.stream.Gatherer` 成为流的中间操作新抽象，配合 `Stream.gather()` 使用：

```java
import java.util.List;
import java.util.stream.Gatherer;
import java.util.stream.Stream;

public class GathererDemo {
    private static final class Window {
        boolean hasPrevious;
        int previous;
    }

    public static void main(String[] args) {
        Gatherer<Integer, Window, Integer> slidingSum = Gatherer.ofSequential(
                Window::new,
                (state, value, downstream) -> {
                    if (state.hasPrevious && !downstream.push(state.previous + value)) {
                        return false;
                    }
                    state.previous = value;
                    state.hasPrevious = true;
                    return true;
                });

        List<Integer> result = Stream.of(1, 0, 2).gather(slidingSum).toList();
        System.out.println(result);  // [1, 2]
    }
}
```

Gatherer 可由四部分组成。无状态操作可省略初始化函数，并行实现可提供合并函数：

- **initializer**：创建状态
- **integrator**：处理单个元素，可向下游推送 0..n 个结果
- **combiner**：并行流合并状态
- **finisher**：流结束时刷出残余状态

**适用场景**：滑动窗口、去重扫描和其他有状态流变换。固定大小的滑动窗口也可使用 `Gatherers.windowSliding(int)`。

### 2.2 虚拟线程同步不再 Pin — JEP 491

Java 24 允许虚拟线程在等待监视器，以及在 `synchronized` 内进行可卸载的阻塞操作时释放载体线程。执行本地代码等情况仍可能固定载体线程。

**影响**：

- 可以继续用 `synchronized` 保护共享状态，并根据互斥或锁功能需求选择 `ReentrantLock`。
- 迁移旧代码时仍需衡量锁竞争，避免在持锁期间执行无必要的长时间操作。

### 2.3 类文件 API（正式）— JEP 484

`java.lang.classfile` 包转正，提供标准、且与 JDK 内部实现解耦的字节码解析/生成/转换 API，替代 ASM/Javassist 等第三方库的常见用法。框架开发者（AOP、ORM 字节码增强、Agent）是主要受益者。

### 2.4 后量子密钥封装与数字签名 — JEP 496 / 497

- **ML-KEM（JEP 496）**：密钥封装机制（FIPS 203）。
- **ML-DSA（JEP 497）**：数字签名算法（FIPS 204）。

可通过 JCA 调用这两种算法，例如用 `KeyPairGenerator.getInstance("ML-DSA")` 创建签名算法的密钥对生成器。TLS 1.3 使用后量子混合密钥交换是 Java 27 的独立更新。

### 2.5 GC 与运行时

| JEP | 内容 |
|-----|------|
| 404 | 分代 Shenandoah（实验性），Java 25 由 JEP 521 转为正式功能 |
| 490 | ZGC 移除非分代模式（分代成为唯一模式） |
| 450 | 紧凑对象头（JVM 实验特性），Java 25 转为正式选项 |
| 483 | AOT 类加载与链接，Java 25 的 JEP 514 简化训练与建缓存命令 |
| 491 | 虚拟线程不 Pin（见上） |
| 475 | G1 屏障后置展开，简化 G1 在 C2 编译器中的实现 |

### 2.6 其余预览特性

| JEP | 特性 |
|-----|------|
| 494 | 模块导入声明第二次预览，Java 25 转正（JEP 511） |
| 495 | 简单源文件与实例 `main` 第四次预览，Java 25 转正（JEP 512） |
| 492 | 灵活构造器体第三次预览，Java 25 转正（JEP 513） |
| 488 | 基本类型模式匹配第二次预览 |
| 478 | KDF API 首次预览 |
| 487 | Scoped Values 第四次预览 |
| 499 | 结构化并发第四次预览 |
| 489 | Vector API 第九次孵化 |

预览特性使用 `--enable-preview`。Vector API 使用 `--add-modules jdk.incubator.vector`。紧凑对象头由 JVM 参数 `-XX:+UnlockExperimentalVMOptions -XX:+UseCompactObjectHeaders` 启用。

## 三、API 增强

| 类/接口 | 新增内容 | 说明 |
|---------|---------|------|
| `java.util.stream.Gatherer` | 全新接口 + `Stream.gather()` | JEP 485 |
| `java.lang.classfile` | 标准类文件解析、生成和转换 API | JEP 484 |
| JCA | `ML-KEM`、`ML-DSA` 算法 | JEP 496、497 |
| `jlink` | 支持在部分 JDK 构建中从运行时映像链接（无需 JMOD 文件） | JEP 493 |

## 四、性能优化

- **JEP 491**：虚拟线程 + synchronized 组合性能解锁
- **紧凑对象头（JEP 450）**：在支持的 64 位 HotSpot 配置下把普通对象头压缩到 8 字节。应用实际的堆节省取决于对象大小分布和对齐。
- **AOT 类加载与链接（JEP 483）**：可用训练运行生成的缓存减少启动时类加载和链接的工作。
- **JEP 490**：ZGC 代码简化（只保留分代）

## 五、安全更新

- 后量子密码 ML-DSA/ML-KEM（JEP 496/497）——本版本最重要的安全特性
- JNI 未获本地访问授权时，JDK 会发出运行时警告。可为确需本地访问的模块配置 `--enable-native-access`（JEP 472）。
- 运行时首次调用 `sun.misc.Unsafe` 的内存访问方法时默认发出警告（JEP 498）。

## 六、重要废弃与移除特性

- **移除**：Windows 32 位 x86 端口（JEP 479）。
- **永久禁用**：Security Manager（JEP 486）。启动时启用 Security Manager 的应用会受影响。
- **标记待移除**：其余 32 位 x86 端口（JEP 501），随后在 Java 25 移除。
- **移除**：非分代 ZGC（JEP 490），清理旧的 `ZGenerational` 参数。

## 七、版本间关系与升级建议

- **从 Java 23 升级**：较为平滑；依赖 ASM 等字节码库的框架可开始评估类文件 API
- **向后续版本升级**：Java 25 简化 AOT 命令并将紧凑对象头列为正式选项，同时转正模块导入、灵活构造器体、紧凑源文件与 Scoped Values。
- 迁移时优先检查 Security Manager、JNI 和 Unsafe 警告、32 位部署与显式 GC 选项。

