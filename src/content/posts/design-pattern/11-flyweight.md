---
slug: design-pattern-11-flyweight
title: 享元模式（Flyweight）
description: 通过共享细粒度对象减少内存占用，将内部状态共享、外部状态分离传入。
published: 2025-10-18
updated: 2025-10-18
tags:
  - 设计模式
  - Java
category: 设计模式
draft: false
---

# 享元模式（Flyweight）

## 模式定义与核心概念

享元模式（Flyweight Pattern）是一种结构型设计模式，它通过**共享已经存在的细粒度对象**来减少需要创建的对象数量，从而降低内存占用、提高对象利用率。

享元模式的灵魂在于对状态的两分法：

- **内部状态（Intrinsic State）**：对象中**不变、可共享**的部分，存储在享元对象内部，不随环境变化，因此可以被多个使用方安全共享。例如围棋棋子的"颜色/型号"。
- **外部状态（Extrinsic State）**：对象中**变化、不可共享**的部分，不能放在享元对象内部，必须在使用时由客户端**以参数形式传入**。例如该棋子落在棋盘上的坐标。

现实类比：一家餐厅接待 100 桌客人，不需要准备 100 套厨房，只需要共享厨房（内部状态），而每桌的点菜单（外部状态）由各桌自己持有。享元模式就是"共享重资产 + 传入轻参数"。

## 模式分类

享元模式属于 GoF 23 种设计模式中的**结构型模式**。

结构型模式关注的是**类与对象的组合方式**，回答"如何把零件装配成更大、更有用的结构"。享元模式在结构层面的贡献是：通过"共享"这一组合手段，让少量对象支撑起海量逻辑实体，用**对象结构上的共享关系**换取**运行时资源和性能上的收益**。

结构型模式共 7 个：适配器、桥接、组合、装饰器、外观、享元、代理。

## 设计意图

GoF 对享元模式的意图表述为：

> 运用共享技术有效地支持大量细粒度的对象。

换言之，当系统中出现**数量庞大、高度重复**的对象时，与其反复创建销毁，不如提取其共性作为共享单元，把差异部分外移。享元模式追求的是**"以共享换内存、以不变换万变"**。

## 解决的核心问题

- **海量对象导致内存爆炸**：系统需要创建百万级相似对象（如地图瓦片、字符字形、树节点），每个对象几 KB，总量就达数 GB。
- **重复创建带来 CPU 开销**：相同对象被反复 new、反复初始化、反复被 GC，产生大量无谓的分配与回收成本。
- **对象粒度矛盾**：想用面向对象方式表达每个细粒度实体，又承担不起实体数量的代价，享元模式解决了这一矛盾。

## 适用场景

- 系统中存在**大量相似对象**，且对象的大部分状态可以外部化（内部状态占比小）。
- 对象的**内部状态与使用环境无关**，可在不同上下文中安全复用。
- 文字/图形渲染类场景：编辑器中的字符字形、游戏中的棋子/树木/子弹贴图、地图应用中的 POI 图标。
- 缓存类场景：数据库连接池、线程池、常量池等"复用昂贵资源"的设施，其思想均源于享元。
- 需要节省内存且对象创建成本较高，接受用参数传递换取共享的编程模型。
- 换肤/多主题系统：主题对象全局共享，具体皮肤参数按上下文传入。

## 实现原理

享元模式的关键角色与协作机制：

| 角色 | 职责 |
| ---- | ---- |
| Flyweight（享元接口） | 声明共享单元的方法，方法参数即外部状态 |
| ConcreteFlyweight（具体享元） | 实现/持有内部状态，内部状态在构造时注入后**不可变** |
| FlyweightFactory（享元工厂） | 维护缓存池（Map），提供 `getFlyweight(key)`，命中返回已有实例，未命中创建并缓存 |
| Client（客户端） | 维护外部状态，向工厂请求享元对象，调用方法时传入外部状态 |

要点说明：

1. **内部状态必须不可变**：一旦内部状态可被修改，共享就会产生"一个客户端改了，所有客户端遭殃"的脏数据问题。最稳妥的做法是把享元类设计为不可变对象（字段 `final`）。
2. **缓存池是享元工厂的核心**：`Map<K, Flyweight>` 实现"同 key 只创建一次"，工厂把"是否已存在"的判断从业务代码中隔离出来。
3. **外部状态由调用方维护**：享元对象不知道外部状态的存在，每次调用方法时才按参数传入，调用方通常需要自己保存这部分状态（或另行建模，如棋盘的"落子记录"）。
4. **享元 vs 对象池**：对象池中的对象会被"借出归还"，同一时刻只被一个使用方占用；享元对象是**同时共享**给任意多方的，无需归还。
5. **配合单例工厂**：享元工厂本身常实现为单例，保证全局一个缓存池，否则"两个池"就失去共享意义。

## UML 类图说明

```mermaid
classDiagram
    class FlyweightDemo {
        +main(args: String[]) void
    }
    class ChessPieceFactory {
        -cache: Map~String, ChessPiece~
        +getChessPiece(type: String) ChessPiece
        +getCacheSize() int
    }
    class ChessPiece {
        -type: String
        -radius: double
        -weight: double
        +display(x: int, y: int) void
    }

    FlyweightDemo --> ChessPieceFactory : 按类型请求享元
    ChessPieceFactory o-- ChessPiece : 缓存/共享
    FlyweightDemo ..> ChessPiece : 获取后传入外部状态调用
```

逐角色解释：

- **`ChessPiece`（具体享元）**：`type`（型号）、`radius`（半径）、`weight`（重量）是**内部状态**，构造后不可变，可被所有对局共享；`display(x, y)` 的坐标参数是**外部状态**，每次落子时才传入。
- **`ChessPieceFactory`（享元工厂）**：内部用 `Map` 做缓存池。`getChessPiece("黑棋")` 第一次会创建实例并放入缓存，之后所有调用都返回**同一个对象**。
- **`FlyweightDemo`（客户端）**：负责维护外部状态（坐标），多次向工厂请求同一型号棋子并验证引用相同，同时演示不同坐标复用同一对象。

## 代码示例解析

以"围棋棋子"为场景：棋子型号（黑/白）及其物理参数是内部状态，落子坐标是外部状态。

```java
import java.util.HashMap;
import java.util.Map;

/**
 * 享元类：棋子
 * 内部状态（型号、半径、重量）在构造后不可变，可被多方安全共享
 */
class ChessPiece {
    /** 内部状态：棋子型号（黑棋/白棋） */
    private final String type;
    /** 内部状态：棋子物理参数，同一型号完全相同 */
    private final double radius;
    private final double weight;

    public ChessPiece(String type, double radius, double weight) {
        this.type = type;
        this.radius = radius;
        this.weight = weight;
        System.out.println("[工厂] 创建具体享元对象：" + type + "（仅创建一次）");
    }

    /**
     * 展示棋子：坐标 x、y 是外部状态，由客户端每次调用时传入
     */
    public void display(int x, int y) {
        System.out.println("[" + type + "] 落在坐标 (" + x + ", " + y + ")"
                + " | 物理参数 radius=" + radius + "cm, weight=" + weight + "g"
                + " | 对象哈希：" + System.identityHashCode(this));
    }
}

/**
 * 享元工厂：维护缓存池，保证同 key 只创建一个实例
 */
class ChessPieceFactory {
    /** 缓存池：型号 -> 享元对象 */
    private final Map<String, ChessPiece> cache = new HashMap<>();

    /**
     * 获取享元对象：命中缓存直接返回，否则创建并缓存
     */
    public ChessPiece getChessPiece(String type) {
        ChessPiece piece = cache.get(type);
        if (piece == null) {
            if ("黑棋".equals(type)) {
                piece = new ChessPiece(type, 1.1, 5.5);
            } else {
                piece = new ChessPiece(type, 1.1, 5.2);
            }
            cache.put(type, piece);
        }
        return piece;
    }

    /** 返回缓存池中当前享元对象数量 */
    public int getCacheSize() {
        return cache.size();
    }
}
```

测试类验证共享效果：同一型号返回同一实例，不同坐标复用同一对象。

```java
public class FlyweightDemo {
    public static void main(String[] args) {
        ChessPieceFactory factory = new ChessPieceFactory();

        // 外部状态（坐标）由客户端维护，随调用传入
        System.out.println("--- 黑棋落子两枚 ---");
        ChessPiece black1 = factory.getChessPiece("黑棋");
        black1.display(3, 3);
        ChessPiece black2 = factory.getChessPiece("黑棋");
        black2.display(15, 15);

        System.out.println("--- 白棋落子一枚 ---");
        ChessPiece white1 = factory.getChessPiece("白棋");
        white1.display(8, 8);

        System.out.println("--- 验证享元复用 ---");
        System.out.println("black1 == black2 ? " + (black1 == black2));
        System.out.println("缓存池大小（应为 2）：" + factory.getCacheSize());
    }
}
```

解析：

- **内部状态不可变**：`ChessPiece` 的三个字段全部为 `final`，构造后无法修改，这是共享安全的前提。
- **工厂缓存池**：两次 `getChessPiece("黑棋")` 只会打印一次"创建具体享元对象"日志，第二次直接命中 `cache`；引用比较 `black1 == black2` 输出 `true`，直观证明复用。
- **外部状态传入**：两个"黑棋"其实是**同一个对象**，却能在 `(3,3)` 和 `(15,15)` 两个不同位置展示——不同的落子位置由调用参数区分，而非由对象状态区分。
- **内存收益**：无论落多少枚黑棋，堆中都只有一个 `ChessPiece("黑棋")` 实例，棋盘只需要额外记录 `(type, x, y)` 的轻量坐标数据。

## 优缺点分析

优点：

1. **大幅降低内存占用**：海量重复实体收敛为少量共享对象，`Integer` 缓存池就是最经典的落地。
2. **减少创建/回收开销**：对象创建一次反复使用，降低了 GC 压力和分配成本。
3. **集中管理共享单元**：缓存池由工厂统一维护，对象的生命周期和数量清晰可控。

缺点：

1. **需要分离内外状态**：把状态拆成"可共享/不可共享"两部分增加了设计难度，特别是外部状态较多时。
2. **接口变"重"**：外部状态必须通过方法参数传入，方法签名变长，调用方需要额外维护这些状态。
3. **线程安全与修改风险**：一旦有人破坏不可变性（或缓存池本身非线程安全），共享就会引发难以排查的脏数据问题。

## 与其他模式的对比

| 对比项 | 享元模式 | 单例模式 | 对象池模式 |
| ---- | ---- | ---- | ---- |
| 目标 | 减少对象总数，多个实例共享复用 | 保证全局唯一实例 | 复用昂贵资源，避免重复创建 |
| 实例数量 | 每种内部状态一个 | 全局一个 | 池中固定若干个 |
| 使用方式 | 多方**同时**持有同一对象 | 所有方共用同一对象 | 借出-归还，同一时刻独占 |
| 状态管理 | 内部状态不可变，外部状态传入 | 通常可变但由全局唯一持有 | 归还前状态归当前借出方 |

其他相关区别：

- **享元 vs 外观**：享元优化的是对象的"数量"，外观优化的是入口的"复杂度"，二者关注点完全不同。
- **享元 vs 代理**：代理在访问层做控制（延迟加载、权限），享元在实例层做共享，享元的 `getInterned` 类接口有时会用代理实现延迟创建。
- **享元工厂常与单例结合**：工厂全局唯一才能保证缓存池全局唯一，这是两模式的天然互补。

## 实际业务应用案例

1. **`Integer.valueOf` 缓存池 / 字符串常量池**：`Integer.valueOf(127)` 返回缓存的同一实例（`-128~127` 范围内 `==` 为 true），`String.intern()` 把字符串放入常量池，都是 JDK 内建的最典型享元实现。
2. **数据库连接池（HikariCP、Druid）与线程池**：连接、线程的创建成本极高，池化后反复借出复用，本质是享元思想的工程化扩展（配合借出-归还语义）。
3. **游戏中海量重复实体渲染**：如《我的世界》方块贴图、《植物大战僵尸》同类植物的模型资源，只加载一份纹理对象，位置等外部状态由各实体单独持有，支撑起数以万计的同类对象。
