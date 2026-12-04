---
slug: java-version-12
title: Java 12 新特性详解
description: Switch 表达式预览、Shenandoah GC、Microbenchmark 套件与 Collectors.teeing
published: 2026-04-18
updated: 2026-04-18
tags:
  - Java
  - JDK
  - 版本特性
category: Java
draft: false
series: Java 版本特性详解
seriesOrder: 5
---

> 信息获取：[OpenJDK JDK 12 项目页](https://openjdk.org/projects/jdk/12/)、[OpenJDK JEP 索引](https://openjdk.org/jeps/0)、[Oracle Java SE 支持路线图](https://www.oracle.com/java/technologies/java-se-support-roadmap.html)。

## 一、版本概览

| 项目 | 内容 |
|------|------|
| 发布时间 | 2019 年 3 月 19 日 |
| 是否 LTS | 否（半年节奏的常规版本，支持至 Java 13 发布） |
| JEP 数量 | 8 个（JDK 12 的 JEP 全集：189、230、325、334、340、341、344、346） |
| 历史地位 | 语言语法「新世代」的开端——switch 表达式首次预览（后续 13 二次预览、14 转正成为现代 Java 的标志性语法）；Shenandoah GC 与 G1 的两项重要改进进入主线 |

Java 12 首次预览 switch 表达式，引入箭头分支和 `break value`，后者在 Java 13 预览中改为 `yield`。`java.lang.constant` 则为类、方法类型和动态常量提供符号描述。

---

## 二、核心新增功能

### 2.1 Switch 表达式（预览）（JEP 325）

**JEP**：JEP 325 "Switch Expressions (Preview)"。

**详细说明**：将 `switch` 从「语句」升级为「表达式」并新增箭头分支。预览版要点：
- **箭头分支** `case L ->`：无 fall-through（不需要 break），一个分支可列多个常量；
- **switch 表达式产出值**：箭头分支可直接给出值。分支包含语句块或采用传统标签时，Java 12 使用 `break value`，Java 13 才改用 `yield`。
- **穷尽性检查**：switch 表达式必须覆盖所有可能（枚举需穷尽或给 default），漏分支编译报错；
- 多值 case `case A, B ->` 直接替代传统的 fall-through 分组。

```java
// 在 JDK 12 下用 javac --release 12 --enable-preview SwitchDemo.java 编译
public class SwitchDemo {
    static int days(java.time.Month month) {
        return switch (month) {
            case JANUARY, MARCH, MAY, JULY, AUGUST, OCTOBER, DECEMBER -> 31;
            case APRIL, JUNE, SEPTEMBER, NOVEMBER -> 30;
            case FEBRUARY -> 28;  // 示例按平年计算
        };
    }

    static int penalty(int mode) {
        return switch (mode) {
            case 1 -> 1;
            case 2 -> {
                int base = 5;
                break base * 2;
            }
            default -> 0;
        };
    }

    public static void main(String[] args) {
        System.out.println(days(java.time.Month.JANUARY));  // 31
        System.out.println(penalty(2));  // 10
    }
}
```

运行时使用 `java --enable-preview SwitchDemo`。

**演进路线**：JEP 325（12 预览）→ JEP 354（13 二次预览，`yield` 替代 `break value`）→ JEP 361（14 转正）→ 17 起与模式匹配融合（JEP 406+，21 转正的 pattern switch）。

**适用场景**：枚举映射、状态机、替代冗长 if-else 链与带 break 的传统 switch（消除漏 break 事故）。

### 2.2 Shenandoah：低停顿 GC（实验性）（JEP 189）

**JEP**：JEP 189 "Shenandoah: A Low-Pause-Time Garbage Collector (Experimental)"。

**详细说明**：Red Hat 主导的并发整理收集器，核心是**转发指针（Brooks pointer）** 与并发整理： evacuate、整理阶段与用户线程并发运行，目标停顿与堆大小无关（~10ms 量级），适用于超大堆。与 ZGC 的差异：Shenandoah 用转发指针而非着色指针（不占用地址位）。Java 12 为实验版（`-XX:+UnlockExperimentalVMOptions -XX:+UseShenandoahGC`），Java 15 转正（JEP 379）。

**适用场景**：大堆低延迟服务（与 ZGC 二选一，按发行版支持矩阵取舍）。

### 2.3 G1 可中止的混合回收（JEP 344）

**JEP**：JEP 344 "Abortable Mixed Collections for G1"。

**详细说明**：G1 混合回收（年轻代 + 老年代部分 region）若超过 `MaxGCPauseMillis` 目标，现在可以**中止**剩余工作并调整后续计划（把未完成工作推到下一个周期）。此前一旦开始就必须收完全部候选 region，可能造成超长停顿。

**适用场景**：延迟敏感且老年代较大的负载（避免混合回收停顿失控）。

### 2.4 G1 及时归还未使用内存（JEP 346）

**JEP**：JEP 346 "Promptly Return Unused Committed Memory from G1"。

**详细说明**：G1 在并发周期结束时或长空闲期（`G1PeriodicGCInterval` 可配置定时触发，`-XX:G1PeriodicGCSystemLoadThreshold` 空闲判定）将**不再使用的 Java 堆内存归还给操作系统**。对容器/密度优先的部署（按内存计费、动态扩缩容）很关键——JVM 不再「占着不用」。

**适用场景**：容器化、Serverless、多进程共享宿主机的场景；配合 Java 10 容器感知形成完整的「容器友好」故事。

### 2.5 Microbenchmark Suite（JEP 230）

**JEP**：JEP 230 "Microbenchmark Suite"。

**详细说明**：OpenJDK 源码树内置一套基于 JMH 的微基准套件（`make build MICRO` 之类目标），覆盖 JDK 核心组件，且新增基准需遵循编码规范。对 JDK 开发者是质量基础设施；对应用开发者的启示是「JDK 团队如何科学地度量性能」，也可作为 JMH 最佳实践参考。

### 2.6 JVM 常量 API（JEP 334）

**JEP**：JEP 334 "JVM Constants API"。

**详细说明**：新包 `java.lang.constant` 用符号描述表示类、方法类型、方法句柄和动态常量等。`Constable.describeConstable()` 返回 `Optional<? extends ConstantDesc>`，具体类型可以提供更精确的返回类型。例如，`Class.describeConstable()` 返回 `Optional<ClassDesc>`。

```java
// ClassDesc：类型的符号描述（不用拼 "Lcom/example/Foo;" 字符串）
ClassDesc cd = ClassDesc.of("com.example.Foo");
MethodTypeDesc mtd = MethodTypeDesc.of(ClassDesc.ofDescriptor("I"), ClassDesc.of("java.lang.String"));
// 也可从 Class/MethodType 生成描述符（describeConstable）
Optional<ClassDesc> described = String.class.describeConstable();
```

**适用场景**：字节码生成库（ByteBuddy/ASM 生态）、`Enum.EnumDesc`（Record/Enum 反序列化重建）、语言实现者。日常业务代码基本不直接使用。

### 2.7 统一 AArch64 端口（JEP 340）

JEP 340 保留 OpenJDK 的 `aarch64` 端口，删除另一套面向 64 位 ARM 的实现。该变更不涉及 32 位 ARM 端口。

> 12 的 8 个 JEP 完整清单：189（Shenandoah 实验）、230（微基准套件）、325（Switch 预览）、334（JVM 常量 API）、340（统一 AArch64 移植）、341（默认 CDS 归档）、344（G1 可中止混合回收）、346（G1 归还内存）。

### 2.8 默认 CDS 归档（JEP 341）

**JEP**：JEP 341 "Default CDS Archives"。

**详细说明**：JDK 构建流程为适用的 64 位构建生成默认 CDS 基础归档 `classes.jsa`。该归档包含常用平台类，可用 `-Xlog:class+load` 观察共享类加载，用 `-Xshare:off` 禁用。

### 2.9 核心库小更新（无独立 JEP，JDK 增强，常被误标）

| API | 说明 |
|------|------|
| `String.indent(int)` | 见下：正/负数调整每行缩进并规范化行终止符 |
| `String.transform(Function)` | 函数式转换 |
| `Collectors.teeing(c1, c2, merger)` | 一个流同时流经两个下游收集器再合并 |
| `Files.mismatch(Path, Path)` | 首个差异字节位置，相同返回 -1 |
| ` CompactNumberFormat`（`NumberFormat.getCompactNumberInstance`） | 紧凑数字格式：1234 → "1.2K"/“1.2千” |
| `Character` | 支持 Unicode 11 |

```java
// String.indent：正数加缩进，负数最多去 N 个行首空格，行终止符统一 \n
"text\nlines".indent(4);      // 每行前 4 空格
"    a\n  b".indent(-2);      // 每行最多去 2 个行首空格

// String.transform
int len = "Hello".transform(String::length);
var csv = "1,2,3".transform(s -> Arrays.stream(s.split(","))
        .map(Integer::parseInt).collect(Collectors.toList()));

// Collectors.teeing：一次遍历同时统计 min 与 max
String minMax = numbers.stream().collect(Collectors.teeing(
        Collectors.minBy(Integer::compareTo),
        Collectors.maxBy(Integer::compareTo),
        (mn, mx) -> "min=" + mn.orElseThrow() + ", max=" + mx.orElseThrow()));

// Files.mismatch
long pos = Files.mismatch(p1, p2);  // -1 表示内容一致
```

**适用场景**：`teeing` 用于一次遍历的多重统计（均值=和+计数、及格/不及格分组）；`indent/transform` 改善文本处理与函数式可读性；`Files.mismatch` 做文件内容比对。

---

## 三、API 增强（新增类与方法明细）

### java.lang

| 类 | 新增 | 说明 |
|------|------|------|
| `String` | `indent(int)` | 调整多行文本缩进（含负数去缩进、规范化 \n） |
| `String` | `transform(Function<? super String, ? extends R>)` | 函数式转换 |
| `Character` | Unicode 11 数据 | （数据更新，无新方法） |

### java.lang.constant（全新包，JEP 334）

| 类/接口                                       | 说明                                                                        |
| ------------------------------------------ | ------------------------------------------------------------------------- |
| `ConstantDesc`                             | 所有常量描述符的根接口（`resolveConstantDesc(MethodHandles.Lookup)`）                  |
| `ClassDesc`                                | 类/接口/基本类型/数组的符号描述（`ClassDesc.of(name)`、`ofDescriptor(...)`、`arrayType()`） |
| `MethodTypeDesc`                           | 方法类型的符号描述（`of(returnDesc, paramDescs...)`）                                |
| `MethodHandleDesc`                         | 方法句柄描述（`of(...)`、`Kind`：VIRTUAL/STATIC/FIELD 等）                           |
| `DynamicConstantDesc<T>`                   | Condy（CONSTANT_Dynamic）的建模与引导                                             |
| `DirectMethodHandleDesc` | 直接方法或字段的句柄描述 |
| `Constable`                                | 实现者可给出自身符号描述：`Optional<? extends ConstantDesc> describeConstable()`       |
| `ConstantDescs`                            | 常用常量描述符（`ConstantDescs.CD_int`、`CD_String` 等）                             |
| `Enum` 上的 `EnumDesc`                       | 枚举的符号引用（`Enum.EnumDesc`，支持通用枚举反序列化重建）                                     |

### java.util.stream

| 类            | 新增                                         | 说明       |
| ------------ | ------------------------------------------ | -------- |
| `Collectors` | `teeing(Collector, Collector, BiFunction)` | 分叉双收集再合并 |

### java.io / java.nio.file

| 类 | 新增 | 说明 |
|------|------|------|
| `Files` | `mismatch(Path, Path)` | 首个差异位置，-1 为相同 |

### java.text

| 类 | 新增 | 说明 |
|------|------|------|
| `NumberFormat` | `getCompactNumberInstance(Locale, Style)`（`Style.SHORT/LONG`） | 紧凑数字格式（1.2K / 1.2万） |
| `CompactNumberFormat` | `format` / `parse` | 紧凑格式的具体类型 |

### 其他

| 位置                                    | 新增                                                                      |
| ------------------------------------- | ----------------------------------------------------------------------- |
| JVM 选项                                | `-XX:G1PeriodicGCInterval`（JEP 346 相关）、`-XX:ShenandoahGCHeuristics`（实验） |
| `keytool`                             | `-groupname` 选项（生成命名组密钥）                                                |
| `jcmd`                                | G1 相关诊断命令增强                                                             |
| Unicode                               | 11 版字符数据                                                                |

---

## 四、性能优化（JVM/GC/编译器）

| 优化                                 | 来源      | 说明                         |
| ---------------------------------- | ------- | -------------------------- |
| Shenandoah（实验）                     | JEP 189 | 与堆大小无关的低停顿并发整理 GC          |
| G1 可中止混合回收                         | JEP 344 | 混合回收超时可中止，停顿更贴近目标          |
| G1 及时归还内存                          | JEP 346 | 空闲期把未用堆还给操作系统；容器/密度友好      |
| 默认 CDS 归档                          | JEP 341 | 开箱即用的启动加速（基础模块常用类）         |
| Microbenchmark Suite               | JEP 230 | JDK 内部性能工程基础设施（间接保障后续优化质量） |
| 统一 AArch64 移植                      | JEP 340 | ARM 服务器上更聚焦的优化路径           |
| ZGC/Epsilon/容器感知/AppCDS 等 10/11 能力 | —       | 全部继承                       |

---

## 五、安全更新

- 本版本无重量级安全 JEP；延续 11 的算法收紧路线（`jdk.tls.disabledAlgorithms` 持续更新）。
- **keytool `-groupname`**：支持 RFC 7748 命名组密钥（XDH：X25519/X448），为后续 Curve25519 密钥协商铺路。
- TLS 1.3 继承自 Java 11，实际协商版本取决于连接双方和安全策略。
- G1 归还内存（JEP 346）在多租户环境下降低跨租户内存挤压面。
- 提醒：非 LTS 版本（12）的公开更新在 13 发布后即终止，**不建议生产长期停留**——安全补丁随 LTS 走。

---

## 六、重要废弃与移除特性

| 变化                                                                                                    | 说明                                                                  |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| **`finalize` 体系**                                                                                     | 无正式动作（Java 18 才正式 forRemoval）                                       |
| **`Thread.stop`**                                                                                     | 仍为废弃状态                                                              |
| **Switch 预览语法中的 `break value`**                                                                       | 预览期内部演进：13 起改为 `yield`（仅影响用过 12 预览的代码）                              |
| **移除一套 64 位 ARM 实现** | JEP 340 将 64 位 ARM 支持统一到 `aarch64` 端口 |
| **无大的 API 移除**                                                                                        | 12 以「加」为主，破坏性极小                                                     |

---

## 七、版本间关系与升级建议

**与 Java 11 的关系**：保留标准 HTTP Client、Lambda 形参 `var` 和 TLS 1.3，并补充默认 CDS 归档与 G1 的回收改进。

**从 11 到 12 的决策**：
- 12 是非 LTS，生产系统没有从 11 升到 12 的必要（除非急需 G1 的 JEP 344/346 两个行为改进——它们也分别随后续版本继续演化）；
- 想提前体验 `switch` 表达式，在 12/13 上用 `--enable-preview` 试验，等 **Java 14 转正**后再生产化；
- 语言/库新 API（`indent/transform/teeing/mismatch`）在 12 即可用且后续版本持续可用，不受 LTS 门槛影响——但若团队基线是 11，用这些 API 意味着至少跑在 12 上，需权衡版本一致性。

**向后看**：12 的内容在 **17 LTS** 全部可用且成熟（switch 表达式 14 转正、Shenandoah 15 转正、G1 改进持续迭代）。因此推荐路径是 11 → 17（或 21）直接跳跃，把 12 当作「现代化特性的预告片」。

**给写代码的人**：
- `teeing` 是流式统计的利器，一次遍历多重聚合；
- `indent` 处理多行文本注意它会**规范化行终止符**（\r\n → \n）；
- 预览特性生产化原则：预览语法最多用于试验与评估（`--enable-preview` 运行时也需带标志，部署复杂度+1）。
