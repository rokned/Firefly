---
slug: java-version-14
title: Java 14 新特性详解
description: Switch 表达式转正、精确 NPE 提示、Records 预览、移除 CMS
published: 2026-04-25
updated: 2026-04-25
tags:
  - Java
  - JDK
  - 版本特性
category: Java
draft: false
series: Java 版本特性详解
seriesOrder: 7
---

> 信息获取：[OpenJDK JDK 14 项目页](https://openjdk.org/projects/jdk/14/)、[OpenJDK JEP 索引](https://openjdk.org/jeps/0)、[Oracle Java SE 支持路线图](https://www.oracle.com/java/technologies/java-se-support-roadmap.html)。

## 一、版本概览

| 项目 | 内容 |
|------|------|
| 发布时间 | 2020-03-17 |
| 版本类型 | 非 LTS（功能特性版本） |
| 前置版本 | Java 13（2019-09） |
| 后继版本 | Java 15（2020-09） |
| 历史地位 | 预览特性"井喷"的一版：Switch 表达式**转正**，Records、instanceof 模式匹配两大重量级语言特性首次预览；生产排障利器"精确 NPE 提示"落地 |

官方 JEP 清单（共 16 个）：

| JEP | 标题                                                        | 类型             |
| --- | --------------------------------------------------------- | -------------- |
| 305 | Pattern Matching for instanceof (Preview)                 | 语言预览           |
| 343 | Packaging Tool (Incubator)                                | 工具孵化           |
| 345 | NUMA-Aware Heap Allocation for G1                         | GC 改进          |
| 349 | Foreign Function & Memory API (Incubator)                 | 孵化             |
| 352 | Non-Volatile Mapped Byte Buffers                          | 库（Linux x64）   |
| 358 | Helpful NullPointerExceptions                             | JVM/Diagnostic |
| 359 | Records (Preview)                                         | 语言预览           |
| 361 | Switch Expressions (Standard)                             | 语言转正           |
| 362 | Deprecate the Solaris and SPARC Ports                     | 移除铺垫           |
| 363 | Remove the Concurrent Mark Sweep (CMS) Garbage Collector  | 移除             |
| 364 | ZGC on macOS                                              | GC 扩展          |
| 365 | ZGC on Windows                                            | GC 扩展          |
| 366 | Deprecate the ParallelScavenge + SerialOld GC Combination | 弃用             |
| 367 | Remove the Pack200 Tools and API                          | 移除             |
| 368 | Text Blocks (Second Preview)                              | 语言预览           |
| 370 | Foreign-Memory Access API (Incubator)                     | 孵化             |

## 二、核心新增功能

### 2.1 Switch 表达式转正 — JEP 361

**JEP 361：Switch Expressions (Standard)**

经过 Java 12（JEP 325）与 Java 13（JEP 354，引入 `yield`）两轮预览，Switch 表达式在 Java 14 正式转正。两种用法：

```java
// day 为 java.time.DayOfWeek。箭头分支不会贯穿到下一个分支
int numLetters = switch (day) {
    case MONDAY, FRIDAY, SUNDAY -> 6;
    case TUESDAY -> 7;
    default -> day.name().length();
};

// 2. 传统 case 体中用 yield 返回值
int len = switch (day) {
    case MONDAY:
        yield 6;
    default:
        {
            int l = day.name().length();
            yield l;
        }
};
```

要点：

- 箭头分支**无需 `break`**，天然免疫"忘写 break"缺陷；
- 作为**表达式**使用时必须穷尽所有可能（配合枚举/`default` 保证完备性）；
- 多标签写法 `case A, B ->` 更紧凑；
- `yield` 只能出现在 switch 表达式内，用于从 `case` 体返回值。

**适用场景**：工厂/策略分发、枚举映射、数据转换管道；任何"多路分支求值"逻辑。

### 2.2 改进的 NullPointerException 提示 — JEP 358

**JEP 358：Helpful NullPointerExceptions**

JEP 358 为 JVM 生成的某些空指针异常补充细节，指出失败的操作和产生 null 的表达式。

```java
String name = user.getAddress().getCity().getName();
// 旧消息：Exception in thread "main" java.lang.NullPointerException
// 可能的消息：Cannot invoke "Address.getCity()" because the return value of "User.getAddress()" is null
```

细节：

- JVM 在需要异常消息时分析触发异常的字节码。显式构造的 `NullPointerException` 仍使用调用者提供的消息。
- Java 14 中默认关闭，需 `-XX:+ShowCodeDetailsInExceptionMessages` 开启；
- **Java 15 起默认开启**；
- 可提供细节的场景包括字段访问、方法调用、数组访问和拆箱所需的方法调用。

**适用场景**：所有生产排障；尤其链式调用、Optional 混合使用的复杂调用链。建议升级后**不要在生产异常日志里吞掉 NPE 消息**。

### 2.3 Records（预览）— JEP 359

**JEP 359：Records (Preview)**

一 行代码消灭"纯数据载体"类的样板（构造器、字段访问器、`equals`/`hashCode`/`toString`）：

```java
// Java 14 预览特性，编译需 --enable-preview
public record Point(int x, int y) { }

Point p = new Point(1, 2);
p.x();          // 访问器不是 getX() 而是 x()
p.equals(new Point(1, 2));  // true —— 自动生成值语义的 equals
```

预览版语义要点：

- 记录是**浅不可变**的数据载体：字段隐式 `final`；
- 自动生成：紧凑构造器（compact constructor）、全部组件的访问器、`equals`/`hashCode`/`toString`；
- 不能 `extends` 其他类（隐式继承 `java.lang.Record`），可以实现接口；
- 组件不能是可变类型时仍需自行注意（数组、可变集合是浅不可变的坑）。

> Records 经 Java 15 二次预览（JEP 384，支持局部 record、紧凑构造器增强）后于 **Java 16 转正（JEP 395）**。文档此处为预览语法演示。

**适用场景**：DTO/值对象、Map/Stream 的多字段中间载体、Java 16+ 后的解构模式匹配基础。

### 2.4 文本块（第二次预览）— JEP 368

**JEP 368：Text Blocks (Second Preview)**

在 Java 13 的基础上新增两个**转义序列**：

```java
// Java 14 预览特性，编译需 --enable-preview
String text = """
        Java \
        14""";
// \<行尾>：行延续，拼接后为 "Java 14"（消除长行换行）

String colors = """
        red  \s
        green\s
        blue \s
        """;
// \s：保留（转换为一个）尾部空格 —— 因为公共缩进剥离会把行尾空格也去掉
```

- `\<换行>`：行延续（line continuation），下一行内容接到本行；
- `\s`：转义为一个**空格**，用于保留行尾空格不被剥离机制吃掉。

> 文本块于 **Java 15 转正（JEP 378）**。

### 2.5 instanceof 模式匹配（预览）— JEP 305

**JEP 305：Pattern Matching for instanceof (Preview)**

消灭"判断类型 + 强转"的样板代码：

```java
// Java 14 预览，Java 16 转正 (JEP 394)
if (obj instanceof String s) {
    // s 已自动完成强转并绑定，作用域内直接使用
    System.out.println(s.length());
}
```

要点：

- `instanceof Pattern` 匹配成功后自动声明绑定变量，类型即为模式类型；
- 支持在后续 `&&` 条件中直接使用绑定变量（流程作用域，flow scoping）；
- 与 `!(obj instanceof String s)` 反向条件配合时同样遵守明确赋值规则。

> 该特性经 Java 15 二次预览（JEP 375）后于 **Java 16 转正（JEP 394）**。

### 2.6 外部内存访问 API（孵化）— JEP 370

**JEP 370：Foreign-Memory Access API (Incubator)**

- Project Panama 首次孵化外部内存访问 API，提供以下能力：

- `VarHandle` 风格的内存访问抽象；
- 堆外（native）内存的安全分配/复制/访问；
- 使用 `--add-modules jdk.incubator.foreign` 启用。

> 该 API 属于 Project Panama 前身工作，经 JEP 383（Java 15 二孵）、JEP 393（Java 16 三孵）后与外部链接器 API 合并为 **外部函数与内存 API（FFM）**，于 **Java 22 转正（JEP 454）**。

### 2.7 G1 的 NUMA 感知内存分配 — JEP 345

**JEP 345：NUMA-Aware Heap Allocation for G1**

多插槽服务器上，跨 NUMA 节点访存的延迟可能数倍于本地访存。Java 14 让 G1 的区域（region）分配具备 NUMA 感知：

- 尽量在**当前线程所在 NUMA 节点本地**分配 region，年轻代分区自动映射到节点；
- `-XX:+UseNUMA` 开启（仅 G1，Linux 上验证）；
- 自动交错（interleaving）大页内存时收益尤为明显。

**适用场景**：多路服务器、大堆、对延迟/吞吐敏感的 JVM。

### 2.8 ZGC 支持 macOS 与 Windows（实验性）— JEP 364 / 365

**JEP 364：ZGC on macOS**、**JEP 365：ZGC on Windows**

ZGC 此前仅支持 Linux/x64。Java 14 将其移植到：

- macOS（借助其内存压缩/多路复用 `kqueue` 等机制）；
- Windows（通过 `VirtualAlloc` 着色页机制实现堆多路映射）。

两者均为**实验特性**，需 `-XX:+UnlockExperimentalVMOptions -XX:+UseZGC` 启用。

### 2.9 删除 CMS GC — JEP 363

**JEP 363：Remove the Concurrent Mark Sweep (CMS) Garbage Collector**

- CMS 自 Java 9 起已弃用，G1 取代其定位，ZGC/Shenandoah 正在成熟；
- Java 14 移除了 CMS 实现。升级启动脚本时移除 `-XX:+UseConcMarkSweepGC` 等 CMS 选项，并按应用负载选择现代收集器。
- 移除了 10 万行以上 CMS 相关代码，显著降低 GC 代码维护负担；
- `-XX:+UseParNewGC`（与 CMS 配套）同样不可用。替代方案：G1（默认）、ZGC/Shenandoah（低延迟）。

### 2.10 打包工具（孵化）— JEP 343

**JEP 343：Packaging Tool (Incubator)**

`jpackage` 工具在 Java 14 首次孵化，可生成带自定义 Java 运行时的平台安装包（Windows MSI/EXE、macOS DMG/PKG、Linux DEB/RPM）。它在 Java 16 由 JEP 392 转正。

## 三、API 增强

Java 14 的 API 层新增较少（重心在语言/JVM），可用 `--release 14` 编译验证的公开 API 变化：

| 类 / 接口 | 新增内容 | JEP | 说明 |
|-----------|---------|-----|------|
| `java.lang.Record` | 新增类（预览） | 359 | 所有 record 的公共父类，`--release 14` 下需 `--enable-preview` |
| `java.io.*` | （无公开新增） | — | NPE 提示为 JVM 行为改进而非新 API |
| `jdk.jfr` | 事件/配置小幅增强 | — | Flight Recorder 持续细化（非语言级） |
| `java.util.zip` / `java.util.jar` | 移除 Pack200 相关 API | 367 | `Pack200` 类被移除（见第六节） |
| 孵化模块 `jdk.incubator.foreign` | 外部内存访问 API | 370 | 非 Java SE 公开 API |
| 孵化工具 `jpackage` | 原生打包 | 343 | 工具而非 API |

> 语言相关的 `switch` 表达式、`instanceof` 模式绑定不属于"类库 API"范畴，已在第二节覆盖。

## 四、性能优化（JVM / GC / 编译器）

| 方向 | 内容 |
|------|------|
| GC — G1 | NUMA 感知堆分配（JEP 345），多路服务器吞吐提升 |
| GC — ZGC | 移植 macOS/Windows（JEP 364/365，实验） |
| GC — 减负 | 移除 CMS（JEP 363），清理大量死代码 |
| 诊断 | 精确 NPE 提示（JEP 358）：`-XX:+ShowCodeDetailsInExceptionMessages` |
| 数据访问 | 堆外内存访问 API（JEP 370，孵化），为 Unsafe 替代铺路 |
| 数值计算 | 非易失映射字节缓冲区（JEP 352，Linux x64）——堆外 NV-DIMM 场景 |

## 五、安全更新

- **Pack200 工具与 API 移除（JEP 367）**：消除其复杂攻击面与长期维护成本（详见第六节）。
- Oracle CPU 例行加密/TLS 缺陷修复，无新增公开加密 API。
- 弃用 Solaris/SPARC 端口（JEP 362）：为后续完全移除做安全维护减负。

## 六、重要废弃与移除特性

| 类型 | 内容 | JEP |
|------|------|-----|
| 移除 | **CMS GC**（含 `ParNew` 配套选项） | 363 |
| 移除 | **Pack200 工具与 API**（`java.util.jar.Pack200`、`unpack200`/`pack200` 命令） | 367 |
| 弃用 | Solaris 与 SPARC 端口（Java 15 起源码不再维护） | 362 |
| 弃用 | ParallelScavenge + SerialOld 的 GC 组合（`-XX:+UseParallelGC -XX:-UseParallelOldGC`） | 366 |
| 预览提示 | Records / 文本块 / instanceof 模式 / Foreign API 均为预览或孵化，生产慎用 | 359/368/305/370 |

## 七、版本间关系与升级建议

### 与前后版本的关系

```
Java 13 ──> Java 14 ──> Java 15
文本块预览     文本块二预(\s 与 \)   文本块转正 (JEP 378)
Switch 二预   Switch 转正 (361)    Sealed Classes 预览 (JEP 360)
             Records 预览          Records 二预 (JEP 384)
             instanceof 模式预      instanceof 二预 (JEP 375)
             NPE 提示 (358)        ZGC/Shenandoah 转正
             CMS 移除              Nashorn 移除 (JEP 372)
```

- Java 14 是"承上启下"的关键节点：Switch 表达式转正（12→13→14 三版接力完成）；Records、instanceof 模式匹配、文本块三大特性进入最后一/二轮预览；
- 移除 CMS 是 GC 生态的重要分水岭。

### 升级建议

1. **从 Java 8/11 升级**：检查启动脚本和容器环境中的 CMS 配置，清理相关选项并重新验证 GC 指标。
2. **排障体验**：升级后建议开启 `-XX:+ShowCodeDetailsInExceptionMessages`（Java 15 起默认开启）。
3. **预览特性**：Records、文本块、instanceof 模式在 14 均为预览，`--enable-preview` 编译的 class 在下一 JDK 版本上**无法直接运行**，生产代码建议等转正版本（15/16）。
4. **目标版本**：Java 14 为非 LTS，生产长期运行建议直接规划到 **Java 17 LTS**；把 14 当作"预览体验版"或短期跳板。
