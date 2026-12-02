---
slug: design-pattern-03-abstract-factory
title: 抽象工厂模式（Abstract Factory）
description: 提供一个创建一系列相关对象的统一接口，无需指定具体类即可整族切换配套产品。
published: 2025-08-16
updated: 2025-08-16
tags:
  - 设计模式
  - Java
category: 设计模式
draft: false
---

# 抽象工厂模式（Abstract Factory）

## 模式定义与核心概念

抽象工厂模式（Abstract Factory Pattern）提供一个创建**一系列相关或相互依赖对象**的接口，而无需指定它们的具体类。调用一次抽象工厂，得到的是一整套风格配套的产品族。

核心角色一句话概括：

- **抽象工厂（AbstractFactory）**：声明创建一族产品（多个产品等级）的多个工厂方法；
- **具体工厂（ConcreteFactory）**：生产某一个特定"风格/变体"的完整产品族；
- **抽象产品族**：多个抽象产品接口（如 Button、TextBox），属于同一产品等级结构。

## 模式分类

抽象工厂模式属于 GoF 23 种设计模式中的**创建型模式（Creational Pattern）**。

创建型模式负责把"对象怎么创建"封装起来。抽象工厂是其中维度最高的一个：**工厂方法解决"一个等级结构"的创建，抽象工厂解决"多个等级结构（产品族）"的创建**。同家族的还有单例模式、工厂方法模式、建造者模式与原型模式。

## 设计意图

GoF 对抽象工厂模式的原始意图表述为：

> 提供一个创建一系列相关或相互依赖对象的接口，而无需指定它们的具体类。

它的关键约束是"**配套**"：同一工厂产出的多个产品必须属于同一变体家族（例如按钮、文本框都是 Windows 风格），客户端绝不允许把 Windows 按钮和 Mac 文本框混搭使用——抽象工厂在类型层面天然阻止了这种混搭。

## 解决的核心问题

不用抽象工厂模式时会遇到的痛点：

- **产品混搭风险**：分别用两个独立工厂（或 `new`）创建按钮和文本框，无法从类型上保证它们属于同一风格，拼出"Windows 按钮配 Mac 文本框"的不伦不类界面；
- **整体切换成本高**：从 Windows 风格切到 Mac 风格需要改动所有 `new WindowsXxx()` 的调用点，工作量大且易漏；
- **产品族扩展逻辑分散**：每新增一种风格就要在若干处创建代码里各加一套 if 判断，重复且易错；
- **调用方感知太多具体类**：客户端要知道一族中每个成员的具体类型，耦合面太大。

## 适用场景

- **跨平台 UI 工具包**：Windows / macOS / Linux 各有一套按钮、文本框、滚动条（GoF 经典案例）；
- **主题/皮肤系统**：暗色主题、亮色主题成套切换字体、背景、图标；
- **多数据库访问层**：MySQL 家族的连接 + 语句 + 结果集 vs Oracle 家族的对应组件；
- **报表/文档导出**：PDF 家族（页眉、页脚、图表）与 Excel 家族各自成套；
- **游戏资源包**：普通难度与困难难度成套的怪物、装备数值；
- **支付渠道套件**：不同渠道成套的支付器、退款器、对账器。

## 实现原理

协作机制围绕"**一个工厂方法管一个产品等级，一个具体工厂管一个产品族**"展开：

1. 抽象工厂 `GuiFactory` 声明 `createButton()` 与 `createTextBox()` 两个工厂方法，返回的都是抽象产品接口；
2. 具体工厂 `WindowsGuiFactory` / `MacGuiFactory` 分别实现这两个方法，**并保证各自产出的成员同属一种风格**；
3. 客户端通常只持有一个工厂引用（配合单例模式或配置注入），按抽象产品接口使用这族组件；
4. 整体换肤时只把工厂引用替换成另一个具体工厂，一族产品整体切换。

理解两个维度是关键：

| 概念 | 含义 | 示例 |
| --- | --- | --- |
| 产品等级结构（抽象产品） | 同类功能的不同抽象维度 | Button、TextBox |
| 产品族（具体工厂） | 一个变体下的一整套产品 | Windows 族、Mac 族 |

## UML 类图说明

```mermaid
classDiagram
    class GuiFactory {
        <<interface>>
        +createButton() Button
        +createTextBox() TextBox
    }
    class WindowsGuiFactory {
        +createButton() Button
        +createTextBox() TextBox
    }
    class MacGuiFactory {
        +createButton() Button
        +createTextBox() TextBox
    }
    class Button {
        <<interface>>
        +render() void
    }
    class TextBox {
        <<interface>>
        +render() void
    }
    class WindowsButton
    class WindowsTextBox
    class MacButton
    class MacTextBox

    GuiFactory <|.. WindowsGuiFactory
    GuiFactory <|.. MacGuiFactory
    Button <|.. WindowsButton
    Button <|.. MacButton
    TextBox <|.. WindowsTextBox
    TextBox <|.. MacTextBox
    WindowsGuiFactory ..> WindowsButton : 生产同族产品
    WindowsGuiFactory ..> WindowsTextBox
    MacGuiFactory ..> MacButton
    MacGuiFactory ..> MacTextBox
```

- **GuiFactory（抽象工厂）**：两个工厂方法对应两个产品等级结构；
- **WindowsGuiFactory / MacGuiFactory（具体工厂）**：每个工厂产出的产品共同构成一个产品族，横向上不会越界交叉；
- **Button / TextBox（抽象产品）**：客户端只面向它们编程；
- **四个具体产品**：按"风格 × 类型"两两分组，一个具体工厂只触碰自己那一列。

## 代码示例解析

### 抽象产品与具体产品

```java
/** 抽象产品 A：按钮 */
public interface Button {
    void render();
}

/** 抽象产品 B：文本框 */
public interface TextBox {
    void render();
}

/** 具体产品：Windows 风格按钮 */
public class WindowsButton implements Button {
    @Override
    public void render() {
        System.out.println("渲染 [Windows 风格] 按钮：方角、深灰色");
    }
}

/** 具体产品：Windows 风格文本框 */
public class WindowsTextBox implements TextBox {
    @Override
    public void render() {
        System.out.println("渲染 [Windows 风格] 文本框：细边框、宋体");
    }
}

/** 具体产品：Mac 风格按钮 */
public class MacButton implements Button {
    @Override
    public void render() {
        System.out.println("渲染 [Mac 风格] 按钮：圆角、浅色渐变");
    }
}

/** 具体产品：Mac 风格文本框 */
public class MacTextBox implements TextBox {
    @Override
    public void render() {
        System.out.println("渲染 [Mac 风格] 文本框：无边框、苹方字体");
    }
}
```

**解析**：每个具体产品只实现一个抽象产品接口，"风格"信息体现在实现类内部，客户端无从直接引用。

### 抽象工厂与具体工厂

```java
public interface GuiFactory {
    /** 创建按钮（产品族成员 1） */
    Button createButton();
    /** 创建文本框（产品族成员 2） */
    TextBox createTextBox();
}

/** 具体工厂：Windows 风格组件工厂 */
public class WindowsGuiFactory implements GuiFactory {
    @Override
    public Button createButton() {
        return new WindowsButton();
    }
    @Override
    public TextBox createTextBox() {
        return new WindowsTextBox();
    }
}

/** 具体工厂：Mac 风格组件工厂 */
public class MacGuiFactory implements GuiFactory {
    @Override
    public Button createButton() {
        return new MacButton();
    }
    @Override
    public TextBox createTextBox() {
        return new MacTextBox();
    }
}
```

**解析**：注意 `WindowsGuiFactory` 里的两个方法**只会**返回 Windows 系列组件——这就是产品族一致性在代码结构上的保障，客户端想混搭都做不到。

### 客户端

```java
public class AbstractFactoryDemo {

    public static void main(String[] args) {
        System.out.println("===== 使用 Windows 组件族 =====");
        GuiFactory windowsFactory = new WindowsGuiFactory();
        buildUi(windowsFactory);

        System.out.println("\n===== 使用 Mac 组件族 =====");
        GuiFactory macFactory = new MacGuiFactory();
        buildUi(macFactory);
    }

    /** 通用 UI 装配方法：不关心具体风格，保证整族一致 */
    private static void buildUi(GuiFactory factory) {
        Button button = factory.createButton();
        TextBox textBox = factory.createTextBox();
        button.render();
        textBox.render();
    }
}
```

**解析**：`buildUi()` 是整族切换的核心——签名里只有抽象工厂，换风格时传入另一个工厂即可，方法体一行不改。运行结果分别输出两套风格统一的组件渲染信息。

## 优缺点分析

**优点**：

1. **产品族一致性有硬保障**：客户端只能从同一个工厂拿配套组件，杜绝混搭；
2. **切换变体成本极低**：换主题/换平台只换一个具体工厂，符合开闭原则（对客户端而言）；
3. **客户端与具体类完全解耦**：只见抽象工厂与抽象产品，便于测试与替换。

**缺点**：

1. **新增产品等级很痛苦**：要给抽象工厂加新方法（如 `createScrollBar()`），所有具体工厂都要跟着改，违反开闭原则（这是该模式最著名的"开闭原则倾斜"）；
2. **类数量随族别 × 等级数膨胀**：族别和产品类型一多，类的数量呈乘法增长；
3. **接口扩展需权衡**：产品等级稳定（很少加新成员）、产品族常变（常加新风格）时才划算，用反了会疲于奔命。

## 与其他模式的对比

| 对比项 | 抽象工厂模式 | 工厂方法模式 |
| --- | --- | --- |
| 工厂方法数量 | 多个，对应一族产品 | 一个，对应一种产品 |
| 关注点 | 产品族的配套一致性 | 单个产品的多态创建 |
| 新增产品类型 | 改抽象工厂及全部具体工厂，代价大 | 新增一对产品/工厂类即可 |
| 新增产品族 | 只加一个具体工厂，很轻松 | 平行加一组类，同样轻松 |

- **抽象工厂 vs 工厂方法模式**：可以认为抽象工厂是工厂方法的"多方法加强版"。当工厂方法只有一个时，两者结构几乎等价；差别在于抽象工厂在类型层面强制了产品族配套关系。反过来，若产品族中每个成员都独立可选，就该退回工厂方法。
- **抽象工厂 vs 单例模式**：具体工厂通常无状态，实践中常配合[单例模式](01-singleton)把工厂实现为单例，让全应用共享同一个工厂实例，减少重复创建开销。
- **抽象工厂 vs 建造者模式**：抽象工厂"一次性返回成品族"，不暴露装配过程；建造者"分步装配、最后 build"，强调中间过程可介入。UI 组件成套取用选抽象工厂，复杂单对象精细组装选建造者。

## 实际业务应用案例

1. **`javax.sql.DataSource`（JDBC 连接体系）**：不同数据库的 `DataSource` 实现是一族产品族的总入口，从它能拿到配套的 `Connection`、`Statement` 等一系列同族对象，业务代码只面向 JDBC 抽象接口。
2. **Java AWT / Swing 的 `Toolkit`**：`java.awt.Toolkit` 是抽象工厂，`createButton()`、`createTextField()`、`createScrollPane()` 等方法按当前平台（Windows / macOS / GTK）返回一整套原生风格的 Peer 组件，是 GoF 抽象工厂意图在 JDK 里的标准落地。
3. **Spring 的多数据源/多 ORM 场景**：业务系统通过配置切换 `DataSource` + `TransactionManager` + `JdbcTemplate` 这一组配套 Bean（如 MySQL 一套、达梦一套），Spring 的 Java Config 类实际上扮演了具体工厂的角色，切换环境只改一个工厂配置。
