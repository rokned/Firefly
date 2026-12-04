---
slug: java-version-21
title: Java 21 新特性详解
description: LTS：虚拟线程转正、分代 ZGC、switch 模式匹配与 Record 模式转正、SequencedCollection
published: 2026-06-13
updated: 2026-06-13
tags:
  - Java
  - JDK
  - 版本特性
category: Java
draft: false
series: Java 版本特性详解
seriesOrder: 14
---

> 信息获取：[OpenJDK JDK 21 项目页](https://openjdk.org/projects/jdk/21/)、[OpenJDK JEP 索引](https://openjdk.org/jeps/0)、[Oracle Java SE 支持路线图](https://www.oracle.com/java/technologies/java-se-support-roadmap.html)。

## 一、版本概览

| 项目   | 内容                                                                                  |
| ---- | ----------------------------------------------------------------------------------- |
| 发布时间 | 2023-09-19                                                                          |
| 版本类型 | **LTS**（长期支持版本）                                                                     |
| 前置版本 | Java 20（2023-03）                                                                    |
| 后继版本 | Java 22（2024-03）                                                                    |
| 历史地位 | **Java 8/11/17 之后的第四个主流 LTS**；Loom/分代 ZGC/语言模式匹配三大主线的集中收割版，被广泛视为"自 Java 8 以来最重要的版本" |

Java 21 交付了 15 个 JEP。虚拟线程、Record 模式、switch 模式匹配、有序集合与 KEM 成为正式功能，同时推出可选择启用的分代 ZGC。

官方 JEP 清单（共 15 个）：

| JEP                     | 标题                                                                    | 类型     |
| ----------------------- | --------------------------------------------------------------------- | ------ |
| 444                     | Virtual Threads（虚拟线程，转正）                                              | 平台正式   |
| 431                     | Sequenced Collections（有序集合）                                           | 库正式    |
| 440                     | Record Patterns（Record 模式，转正）                                         | 语言正式   |
| 441                     | Pattern Matching for switch（switch 模式匹配，转正）                           | 语言正式   |
| 439                     | Generational ZGC（分代 ZGC）                                              | GC 正式  |
| 449                     | Deprecate the Windows 32-bit x86 Port for Removal（废弃 32 位 Windows 端口） | 废弃     |
| 451                     | Prepare to Disallow Dynamic Loading of Agents（准备默认禁止动态加载代理）           | 平台治理   |
| 452 | Key Encapsulation Mechanism API（KEM 正式 API） | 标准 API |
| 453                     | Structured Concurrency (Preview)（结构化并发，预览）                            | 预览     |
| 446                     | Scoped Values (Preview)（作用域值，预览）                                      | 预览     |
| 442                     | Foreign Function & Memory API (Third Preview)（FFM API，第三次预览）          | 预览 API |
| 448                     | Vector API (Sixth Incubator)（向量 API，第六次孵化）                            | 孵化     |
| 430                     | String Templates (Preview)（字符串模板，预览）                                  | 语言预览   |
| 443                     | Unnamed Patterns and Variables (Preview)（未命名模式与变量，预览）                 | 语言预览   |
| 445                     | Unnamed Classes and Instance Main Methods (Preview)（未命名类与实例 main，预览）  | 语言预览   |

## 二、核心新增功能

### 2.1 虚拟线程（转正）— JEP 444

**JEP 444: Virtual Threads**

Project Loom 五年磨一剑，**正式转正**。虚拟线程是由 JVM 调度的轻量线程，挂起/恢复发生在 JVM 层，阻塞式代码不再消耗 OS 线程：

- **成本**：初始栈仅几百字节（在堆上），可创建百万级；
- **适用判断**：任务数量大且大部分时间在**等 I/O**（HTTP 服务、DB 调用）；CPU 密集任务无收益；
- **正式 API**（与 19/20 预览一致）：`Thread.ofVirtual().start(...)`、`Thread.startVirtualThread(...)`、`Executors.newVirtualThreadPerTaskExecutor()`；`Thread.isVirtual()` 判别；虚拟线程始终为守护线程、优先级固定为 NORM_PRIORITY；
- **注意事项**：`synchronized` 内阻塞会钉住载体线程（Java 24 才解决），热点路径用 `java.util.concurrent.locks.ReentrantLock` 替代；避免在虚拟线程用昂贵 ThreadLocal。

```java
// Java 21 正式特性，无需 --enable-preview
// 1) 万级并发任务
try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
    IntStream.range(0, 10_000).forEach(i ->
        executor.submit(() -> {
            Thread.sleep(Duration.ofMillis(100));
            return i;
        }));
}
// 2) 单个虚拟线程
Thread vt = Thread.ofVirtual().name("worker-1").start(() ->
    System.out.println("当前线程是否虚拟: " + Thread.currentThread().isVirtual()));
vt.join();
```

**适用场景**：高并发 Web/网关/爬虫/消息消费；"每个请求一个线程"的旧架构平移（Tomcat 已支持虚拟线程执行器）。

### 2.2 分代 ZGC（转正）— JEP 439

**JEP 439: Generational ZGC**

分代 ZGC 将堆分为年轻代和老年代。年轻代通常回收得更频繁，两个代也能独立处理相应的回收工作。

- 分代有助于减少反复扫描存活时间较长对象的开销，可降低内存、CPU 和分配停顿方面的压力。
- ZGC 的设计仍强调短暂停顿，实际延迟和吞吐应使用应用负载验证。
- **启用**：`-XX:+UseZGC -XX:+ZGenerational`；非分代模式仍可用（`-XX:-ZGenerational`）。
- 分代模式在 Java 23 成为 ZGC 默认模式，Java 24 移除非分代实现。

```shell
java -XX:+UseZGC -XX:+ZGenerational MyApp
```

**适用场景**：大堆低延迟服务（交易、缓存、实时风控）；原先因 ZGC 吞吐不足而犹豫的场景。

### 2.3 switch 模式匹配（转正）— JEP 441

**JEP 441: Pattern Matching for switch**

经 Java 17/18/19/20 四次预览后转正。能力集：

- **类型模式**：`case Integer i`；
- **when 守卫**：`case Integer i when i > 0`；
- **null 处理**：`case null`（此前 switch 遇 null 直接 NPE）；
- **record 解构 + 密封类穷尽匹配**：与 JEP 440 协同，编译器校验密封层级全覆盖，可省略 default；
- **枚举常量带参数的兼容**：泛型记录模式使用时需通配符（`case Pair<?, ?> p`，受限于运行时泛型擦除）。

```java
// Java 21 正式特性
static String describe(Object o) {
    return switch (o) {
        case Integer i when i > 0 -> "正整数 " + i;
        case Integer i            -> "非正整数 " + i;
        case String s             -> "字符串：" + s;
        case Color c              -> "颜色：" + c;
        case null                 -> "null";          // 显式接住 null
        default                   -> "未知类型";
    };
}

static double area(Shape s) {        // Shape 为密封接口，分支穷尽
    return switch (s) {
        case Circle c         -> Math.PI * c.radius() * c.radius();
        case Square sq        -> sq.side() * sq.side();
        case Rect(Point tl, Point br)  // 配合 JEP 440 record 解构
                             -> (br.x() - tl.x()) * (br.y() - tl.y());
    };
}
```

**适用场景**：替代 if-instanceof 链；密封类 + record 实现"代数数据类型"式的穷尽分支。

### 2.4 Record 模式（转正）— JEP 440

**JEP 440: Record Patterns**

经 Java 19/20 预览后转正：允许 `instanceof` 与 `case` 标签**解构 Record**，且支持**任意深度嵌套**，可混用 `var` 推断：

```java
// Java 21 正式特性
record Point(int x, int y) {}
record Line(Point start, Point end) {}

static void print(Object obj) {
    if (obj instanceof Line(Point(var x1, var y1), Point(var x2, var y2))) {
        System.out.println("线段长度 = " + Math.hypot(x2 - x1, y2 - y1));
    }
    switch (obj) {
        case Point(int x, int y) when x == y -> System.out.println("在对角线上");
        case Point p                          -> System.out.println("普通点");
        default -> { }
    }
}
```

记录模式解构的是 record 的组件，支持嵌套和在可验证时的泛型推断。未命名模式 `_` 在 Java 21 是单独的预览特性，在 Java 22 转正。

**适用场景**：与 2.3 联动的核心语言工具；所有以 record 表达的不可变数据。

### 2.5 SequencedCollection 有序集合 — JEP 431

**JEP 431: Sequenced Collections**

新增**有序集合族接口**，统一"有确定顺序（ encounter order）"的集合 API：

- 新接口：`SequencedCollection`、`SequencedSet`、`SequencedMap`（后者放入既有 `java.util`）；
- 统一方法：`getFirst()` / `getLast()` / `addFirst()` / `addLast()` / `reversed()`；
- 改造既有类：`List`、`Deque` 继承 `SequencedCollection`；`LinkedHashSet` 实现 `SequencedSet`；`LinkedHashMap` 实现 `SequencedMap`。

从此 `list.get(list.size() - 1)` 的尴尬写法成为历史（此前 Deque 有 offerFirst、List 只有 size 索引，两套不统一）：

```java
// Java 21 正式 API
List<Integer> list = new ArrayList<>(List.of(1, 2, 3));
list.getFirst();       // 1
list.getLast();        // 3
list.addFirst(0);      // [0, 1, 2, 3]
list.reversed();       // [3, 2, 1, 0]（逆序视图）

LinkedHashMap<String, Integer> lhm = new LinkedHashMap<>(Map.of("a", 1));
lhm.firstEntry();      // 首个 Entry
lhm.pollLastEntry();   // 取出并移除最后一个
```

**适用场景**：所有需要首尾操作的有序结构；框架/库作者以 `SequencedCollection` 作为参数/返回类型表达"有序"契约。

### 2.6 字符串模板（预览）— JEP 430

**JEP 430: String Templates (Preview)**

**预览特性，需 `--enable-preview`**。内嵌表达式的新语法 `STR."..."`（`STR` 为标准模板处理器）：

```java
// Java 21 预览特性
int x = 10, y = 20;
String s = STR."x = \{x}, y = \{y}, sum = \{x + y}";
// 多行模板、嵌套模板均支持
String json = STR."""
    {"name": "\{name}", "age": \{age}}
    """;
```

可用 `FMT` 处理器做格式化、自定义 `StringTemplate.Processor` 做 SQL 转义/本地化等安全模板。**后续**：该特性在 Java 23 被**撤销**（为让位更全面的 redesign），因此生产不要依赖。

### 2.7 未命名模式与变量（预览）— JEP 443

**JEP 443: Unnamed Patterns and Variables (Preview)**

**预览特性**。`_` 作为"我不用这个变量"的占位：

```java
// Java 21 预览（Java 22 转正为 JEP 456）
record Point(int x, int y) {}
// 未命名模式变量：只关心 x
if (obj instanceof Point(int x, _)) { ... }
// 未命名变量：循环不想用、异常不想接、try-with-resources 不引用
for (var _ : list) { count++; }
try { ... } catch (NumberFormatException _) { return 0; }
try (var _ = acquireLock()) { ... }
```

**适用场景**：解构时忽略部分组件、提高可读性（显式声明"未使用"）。**Java 22 转正（JEP 456）**。

### 2.8 未命名类与实例 main 方法（预览）— JEP 445

**JEP 445: Unnamed Classes and Instance Main Methods (Preview)**

**预览特性**。降低 Java 入门门槛（面向教学）：源文件可不声明类、main 可为**实例方法**且参数可选：

```java
// Java 21 预览特性（整个文件就这些）
void main() {
    System.out.println("Hello, Java 21!");
}
```

演进修正：Java 22/23 的后续预览引入 `void main()` 之外的更多宽容规则（Java 23 的 JEP 445 后继 467，以及匿名类、紧凑源文件），尚未转正。

### 2.9 结构化并发（预览改进）— JEP 453

**JEP 453: Structured Concurrency (Preview)**

API 从 Java 19、20 的孵化模块迁入 `java.util.concurrent` 并进入预览。`fork()` 改为返回 `Subtask`，保留 `ShutdownOnFailure` 等完成策略。`Joiner` 在 Java 25 第五次预览才引入。

```java
// Java 21 预览特性，需 --enable-preview
Response handle() throws Exception {
    try (var scope = new StructuredTaskScope.ShutdownOnFailure()) {  // 21 预览仍提供该便捷子类
        var user  = scope.fork(() -> findUser());
        var order = scope.fork(() -> fetchOrder());
        scope.join().throwIfFailed();
        return new Response(user.get(), order.get());
    }
}
```

（后续：Java 22 二次预览，23 三次，24 四次，25 五次，26 六次，27 七次。各版 API 可能变化。）

### 2.10 Scoped Values（预览）— JEP 446

**JEP 446: Scoped Values (Preview)**

从孵化（Java 20 JEP 429）升级为**预览**，移入 `java.lang.ScopedValue`。语义：作用域内只读、自动向 `StructuredTaskScope.fork()` 的子任务传播（`ScopedValue.where(...).run(...)` / `call(...)`）。适用场景与 20 章节一致：请求上下文替代 ThreadLocal。

### 2.11 外部函数与内存 API（第三次预览改进）— JEP 442

**JEP 442: Foreign Function & Memory API (Third Preview)**

第三次预览统一 `Arena` 相关 API，包括 `Arena.ofConfined()` 和 `MemorySegment.Scope`。Java 22 由 JEP 454 转正。

### 2.12 向量 API（第六次孵化）— JEP 448

**JEP 448: Vector API (Sixth Incubator)**

Vector API 仍位于孵化模块 `jdk.incubator.vector`，在编译和运行时使用 `--add-modules jdk.incubator.vector`。

### 2.13 密钥封装机制 API（正式）— JEP 452

**JEP 452: Key Encapsulation Mechanism API**

`javax.crypto.KEM` 是 Java 21 的正式 API。发送端用接收方公钥生成共享密钥和封装消息（`KEM.Encapsulated`），接收方用私钥解封装。Java 21 提供 DHKEM，ML-KEM 在 Java 24 由 JEP 496 正式交付。

### 2.14 废弃 32 位 Windows x86 端口 — JEP 449

**JEP 449: Deprecate the Windows 32-bit x86 Port for Removal**

Java 21 将 Windows 32 位 x86 端口标记待移除，Java 24 由 JEP 479 移除。

### 2.15 准备默认禁止动态加载 Agent — JEP 451

**JEP 451: Prepare to Disallow Dynamic Loading of Agents**

未来版本将默认**禁止在运行时动态加载 agent**（`-javaagent` 仍可启动期使用）。Java 21 起：运行时通过 attach 动态加载 agent 会在控制台打印告警。目的：强化运行时完整性（防止生产 JVM 被动态注入字节码增强而绕过审计）——对 APM/Profiler 工具链有直接影响，厂商需转向启动期声明。


### 2.16 补充：废弃 finalize 的推进

JEP 421 已在 Java 18 将终结机制标记待移除。Java 21 仍可用同一版本引入的 `--finalization=disabled` 验证关闭终结机制的影响。

## 三、API 增强

Java 21 的**正式 API** 变化在近年版本中最显著：

| 位置 | 新增内容 | 说明 |
|------|---------|------|
| `java.lang` | `Thread.ofVirtual()`、`Thread.startVirtualThread()`、`Thread.Builder.OfVirtual`、`Thread.isVirtual()` | JEP 444 |
| `java.util.concurrent` | `Executors.newVirtualThreadPerTaskExecutor()` | JEP 444 |
| `java.util` | 新接口 `SequencedCollection`、`SequencedSet`（`java.util`）；`SequencedMap`；`List/Deque/Set/NavigableSet/LinkedHashSet/AbstractList…` 继承/实现之 | JEP 431 |
| `java.util` | `List.getFirst/getLast/addFirst/addLast/reversed()`；`LinkedHashMap.firstEntry/pollFirstEntry/…/reversed()`；`SortedSet.getFirst/getLast/addFirst/addLast/reversed()` 等 | JEP 431 具体方法 |
| `java.util` 集合工厂 | `List.copyOf` 等返回的紧凑实现有内部优化（object header 减少为 24/25 的事，属 JVM 侧） | 性能相关 |
| `javax.crypto`（正式） | `KEM`、`KEMSpi`，以及 `KEM.Encapsulator`、`KEM.Encapsulated`、`KEM.Decapsulator` | JEP 452 |
| `java.util.concurrent`（预览） | `StructuredTaskScope` 及 `Subtask` | JEP 453 |
| `java.lang`（预览） | `ScopedValue`、`ScopedValue.Carrier` | JEP 446 |
| `java.time` | `LocalDate` 等 `plusDays` 修正若干 | 无公开新增大项 |
| `java.util.regex` | Emoji 相关 flag 支持增强 | 常规修复 |

> `Math.clamp`、`String.indexOf(String, int, int)` 和 `String.splitWithDelimiters` 均从 Java 21 起可用。FFM API 在 Java 22 转正。

## 四、性能优化（JVM / GC / 编译器）

- **分代 ZGC（JEP 439）**：Java 21 可用 `-XX:+UseZGC -XX:+ZGenerational` 启用，按负载比较停顿、CPU 和堆使用。
- **虚拟线程（JEP 444）**：可提高大量阻塞 I/O 任务的并发能力，吞吐仍受 CPU、连接池和下游限流约束。
- **JIT/编译器**：C2 常规修正；密串池/常量折叠微改进；Graal 无涉及（已于 17 移除）。
- **Vector API（448 孵化）**：持续性能改进。

## 五、安全更新

- 2023-10 Oracle CPU（JDK 21.0.1）修补多条 CVE（编号详见该季度公告）。
- **JEP 451（agent 动态加载治理）**：面向运行时完整性的安全策略，动态 attach 将来默认禁止（21 起打印告警）——对 APM/Profiler 厂商影响：需改为启动期 `-javaagent` 声明。
- **KEM API（JEP 452）**：为密钥封装提供标准接口。JDK 自带的 ML-KEM 实现和 TLS 1.3 混合密钥交换分别在 Java 24 和 27 交付。
- 例行：`jdk.tls.disabledAlgorithms` 收紧（SHA-1 相关继续禁用）、弱密钥长度限制延续。

## 六、重要废弃与移除特性

| 项 | 状态（Java 21） | 说明 |
|----|----------------|------|
| Windows 32 位 x86 端口 | **废弃以待移除**（JEP 449） | Java 24 由 JEP 479 移除 |
| 动态加载 agent | **预告将来禁止**（JEP 451，21 起动态加载告警） | 未来版本默认禁止运行时 attach 加载 agent |
| `finalize()` | 沿用 Java 18 的待移除状态 | 同一版本引入 `--finalization=disabled` |
| `Thread.getId()` | Java 19 已标记弃用 | 改用 `threadId()` |
| 非分代 ZGC | 仍可用（`-XX:-ZGenerational`） | Java 23 起废弃 |
| 字符串模板 | 21 预览引入 | **Java 23 撤销**，生产勿依赖 |

## 七、版本间关系与升级建议

### 与前后版本的关系

- **集大成（Java 17 → 21 的两年成果收割）**：
  - Loom 主线：虚拟线程在 21 转正，结构化并发从孵化升为预览，Scoped Values 从 20 孵化升为预览并在 25 转正。
  - 语言主线（switch 模式匹配 17–20 四次预览 → **21 转正**；Record 模式 19/20 → **21 转正**）；
  - GC 主线：分代 ZGC 在 21 交付并可选启用，23 起默认，24 成为 ZGC 的唯一模式。
- **向 Java 22+ 延伸**：FFM 和未命名模式在 22 转正，字符串模板从 23 起撤回，简化 `main` 的特性在 Java 25 以紧凑源文件和实例 `main` 转正。

### 升级建议

1. **从 Java 17 升到 21**：可使用虚拟线程、模式匹配、有序集合及分代 ZGC。建议用构建工具和应用的实际依赖验证兼容性。
2. **升级前体检清单**：
   - 默认字符集已为 UTF-8（18 起生效），排查隐式编码依赖（Windows 上从 17 直接升 21 尤其注意）；
   - `synchronized` 长阻塞 I/O 的代码（虚拟线程 pin 风险，Java 24 前需换 `ReentrantLock`）；
   - RMI Activation 已于 Java 17 移除，迁移早期版本的应用时需排查；
   - 32 位 Windows 部署（21 是最后一个支持该平台的 LTS；24 起无 32 位 Windows）；
   - 动态 attach 的 APM agent（评估启动期加载改造，为未来版本做准备）；
   - `finalize()` 使用（forRemoval 状态，规划 Cleaner/try-with-resources）。
3. **预览特性策略**：仅 Java 21 预览（未命名变量、字符串模板、结构化并发、Scoped Values、KEM）不要上生产；未命名变量等 22 转正后再用，字符串模板已撤销勿投入。
4. **容器/云环境**：21 与主流框架（Spring Boot 3.2+ 原生支持虚拟线程）、Jakarta EE 11 基线对齐，升级生态已成熟。
