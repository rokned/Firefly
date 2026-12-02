---
slug: design-pattern-23-visitor
title: 访问者模式（Visitor）
description: 在不改变元素类的前提下为一组对象定义新操作，通过双重分派实现。
published: 2026-03-22
updated: 2026-03-22
tags:
  - 设计模式
  - Java
category: 设计模式
draft: false
---

# 访问者模式（Visitor Pattern）

## 模式定义与核心概念

访问者模式表示一个作用于某对象结构中各元素的操作。它使你可以在**不改变各元素的类**的前提下，定义作用于这些元素的**新操作**。其实现依赖 Java 的**双重分派（Double Dispatch）**：第一次分派由客户端选择访问者，第二次分派由元素把自己的类型回传给访问者的重载方法。

核心概念一览：

| 概念 | 说明 |
| --- | --- |
| 访问者（Visitor） | 为每种具体元素声明一个重载 `visit` 方法，封装一种"操作" |
| 元素（Element） | 声明 `accept(visitor)` 方法，把自身引用回传给访问者 |
| 对象结构（ObjectStructure） | 能枚举元素的容器（列表/树/复合结构），提供统一遍历入口 |
| 双重分派 | 先按"访问者类型"分派，再按"元素真实类型"分派，两个维度共同决定最终执行的方法 |

一句话概括：**"操作围着结构转，而不是结构围着操作转"**——当元素结构稳定、操作频繁增加时，把操作做成访问者，新增操作零侵入。

## 模式分类

访问者模式属于 **行为型模式（Behavioral Pattern）**。

行为型模式关注**对象之间职责的分配与交互方式**。访问者模式处理的是一类特殊的行为问题：当一组对象形成一个稳定结构（如一棵语法树、一组图形、一个文件目录），而**施加在这组对象上的操作**种类繁多且不断增加（求值、渲染、校验、序列化……）时，如果把每种操作都写进元素类，元素类将随操作数量膨胀而臃肿不堪。访问者模式把"操作"从元素中剥离出来封装为独立的访问者对象，本质上是行为型模式"识别变化方向、把变化封装为对象"思想的极致体现。

## 设计意图

GoF 原始意图：

> 表示一个作用于某对象结构中的各元素的操作。它使你可以在不改变各元素的类的前提下定义作用于这些元素的新操作。

拆解为三个关键点：

1. **"作用于对象结构中各元素"**——操作与结构绑定，访问者按元素类型逐一处理；
2. **"不改变各元素的类"**——新增操作时元素类零修改，符合开闭原则（对操作的扩展开放）；
3. **"新操作"**——核心收益在"**增加**操作"，而不是"增加元素类型"（后者恰恰是访问者的短板）。

## 解决的核心问题

**核心问题：稳定元素结构上的多维度操作扩展。**

典型反例（操作写死在元素类里）：

```java
class Circle {
    double area() { /* 面积计算 */ }
    void render() { /* 渲染 */ }
    String toJson() { /* 序列化 */ }
}
class Rectangle {
    double area() { /* 又抄一遍 */ }
    void render() { /* 又抄一遍 */ }
    String toJson() { /* 又抄一遍 */ }
}
```

这种写法带来三大痛点：

- **职责错位**：图形元素被迫"什么都懂"——计算、渲染、序列化细节全部内嵌；
- **扩展冲突**：需求每加一种操作（导出 SVG？打印统计？），**每一个**元素类都要同步修改并重新编译发布；
- **无法集中管理操作逻辑**：同一种操作的逻辑被撕碎在各个元素类中，难以整体阅读、测试与复用。

访问者模式把操作方向反转：

| 痛点 | 访问者模式的解法 |
| --- | --- |
| 元素类臃肿 | 元素只剩 `accept` 一个方法，操作细节全部移入访问者 |
| 加操作要改所有元素类 | 新增操作 = 新增一个访问者实现类，元素零改动 |
| 同一操作逻辑分散 | 一种操作集中在一个访问者类中，整体阅读、独立测试 |

## 适用场景

1. **图形 / 几何系统**：对圆、矩形、三角形等稳定元素集，新增面积计算、渲染、导出 SVG、求交点等不同操作；
2. **编译器与代码处理**：对抽象语法树（AST）执行类型检查、代码生成、语法高亮、代码统计——javac 的 `javax.lang.model` 体系、Eclipse JDT、LLVM 的 AST Visitor 均是此用法；
3. **字节码操作**：ASM、Javassist 等库以 `ClassVisitor` / `MethodVisitor` 遍历并改写字节码，Spring AOP、Jacoco 覆盖率插桩均建立其上；
4. **文件系统 / 树遍历**：`java.nio.file.Files.walkFileTree` 用 `FileVisitor` 对目录树做访问，每到一个文件/目录回调对应方法；
5. **文档对象模型处理**：对 XML/HTML DOM、富文本节点树做序列化、渲染、内容提取；
6. **报表 / 审计系统**：对一批稳定业务对象（订单、退款、调拨）按不同口径（财务口径、税务口径、运营口径）生成报表——口径可任意新增。

## 实现原理

### 关键角色与协作机制

- **Visitor（抽象访问者，如 `ShapeVisitor`）**：为每种具体元素声明一个重载的 `visit` 方法——方法数量与具体元素类型一一对应，这正是"元素结构必须稳定"这一适用前提的由来；
- **ConcreteVisitor（具体访问者，如 `AreaCalculator` / `ShapeRenderer`）**：一种访问者 = 一种操作，内部持有该操作的全部类型分支逻辑；
- **Element（抽象元素，如 `Shape`）**：声明 `accept(Visitor)` 方法；
- **ConcreteElement（具体元素，如 `Circle` / `Rectangle`）**：`accept` 的实现固定是一句话——`visitor.visit(this)`，把**自己的真实类型**回传给访问者；
- **ObjectStructure（对象结构，如 `ShapeGroup`）**：持有元素集合，提供 `accept` 遍历入口，把每个元素依次交给访问者。

### 双重分派机制（本模式的灵魂）

Java 的方法重载是**编译期静态绑定**的，仅靠一次虚方法调用无法同时按"访问者类型 + 元素类型"两个维度分派。访问者用两次分派解决：

1. **第一次分派（按访问者）**：客户端调用 `group.accept(new AreaCalculator())`，决定"执行哪种操作"；
2. **第二次分派（按元素）**：`accept` 内部执行 `visitor.visit(this)`，`this` 的**运行时类型**（Circle/Rectangle）决定进入哪个重载版本，决定"这个操作如何处理这种元素"。

两个维度相乘，精确落到唯一的 `具体Visitor.visit(具体Element)` 方法上。

### 要点说明

- **元素类唯一要做的事**：保证 `accept` 里正确回传 `this`——所有具体元素的 `accept` 写法完全一致；
- **操作的累积状态**：需要跨元素汇总数据时（如总面积），把累积变量放在具体访问者内部即可，遍历结束后取出；
- **访问者与迭代器的区别**：迭代器只解决"遍历顺序"，访问者解决"遍历时按类型做不同的事"。

## UML 类图说明

```mermaid
classDiagram
    class ShapeVisitor {
        <<interface>>
        +visit(Circle)
        +visit(Rectangle)
    }
    class AreaCalculator {
        -totalArea double
        +visit(Circle)
        +visit(Rectangle)
        +getTotalArea() double
    }
    class ShapeRenderer {
        +visit(Circle)
        +visit(Rectangle)
    }
    class Shape {
        <<interface>>
        +accept(ShapeVisitor)
    }
    class Circle {
        -radius double
        +accept(ShapeVisitor)
    }
    class Rectangle {
        -width double
        -height double
        +accept(ShapeVisitor)
    }
    class ShapeGroup {
        -shapes List~Shape~
        +add(Shape)
        +accept(ShapeVisitor)
    }
    ShapeVisitor <|.. AreaCalculator
    ShapeVisitor <|.. ShapeRenderer
    Shape <|.. Circle
    Shape <|.. Rectangle
    ShapeVisitor ..> Shape : visit(Element)
    Shape ..> ShapeVisitor : accept(Visitor)
    ShapeGroup o--> Shape : 聚合元素
    ShapeGroup ..> ShapeVisitor : 遍历时传入
```

逐角色解释：

| 角色    | 类图对应                             | 职责                                                          |
| ----- | -------------------------------- | ----------------------------------------------------------- |
| 抽象访问者 | `ShapeVisitor` 接口                | 按元素类型声明重载方法 `visit(Circle)` / `visit(Rectangle)`，是"操作"的公共契约 |
| 具体访问者 | `AreaCalculator`、`ShapeRenderer` | 每个类封装一种操作的全部类型分支；`AreaCalculator` 还演示了访问者内部累积状态（totalArea）  |
| 抽象元素  | `Shape` 接口                       | 只声明 `accept(ShapeVisitor)`——这是元素侧唯一的扩展点                     |
| 具体元素  | `Circle`、`Rectangle`             | `accept` 的实现固定为 `visitor.visit(this)`，回传真实类型                |
| 对象结构  | `ShapeGroup`                     | 持有元素列表，`accept` 中遍历并逐个触发分派                                  |

类图上两处**虚线依赖**最值得注意：

- `Shape ..> ShapeVisitor`（元素依赖访问者）与 `ShapeVisitor ..> Shape`（访问者依赖元素）形成**双向依赖**——这是访问者模式的固有代价，也是它要求"元素结构稳定"的深层原因：元素类型一旦增加，`ShapeVisitor` 及其所有实现类都必须同步新增 `visit` 方法。

## 代码示例解析

Demo 以"图形元素 + 两种访问者"为场景，展示同一组元素零改动地接受"面积计算"与"渲染"两种操作。

### 1. 抽象访问者与抽象元素

```java
/**
 * 图形访问者接口（抽象访问者角色）
 * 为每一个具体元素类型声明一个重载的 visit 方法。
 */
public interface ShapeVisitor {

    /** 访问圆形 */
    void visit(Circle circle);

    /** 访问矩形 */
    void visit(Rectangle rectangle);
}

/**
 * 图形元素接口（抽象元素角色）
 * accept 方法是"第一次分派"的入口。
 */
public interface Shape {

    /**
     * 接受一个访问者，把自身引用回传给访问者，
     * 从而触发基于本元素真实类型的"第二次分派"
     */
    void accept(ShapeVisitor visitor);
}
```

**解析**：`visit` 方法按元素类型重载——一个访问者接口要认识所有元素类型；`accept` 只关心"把访问者请进来"，不关心访问者要干什么。

### 2. 具体元素——`accept` 的固定写法

```java
/** 圆形（具体元素） */
public class Circle implements Shape {
    private final double radius;

    public Circle(double radius) { this.radius = radius; }

    public double getRadius() { return radius; }

    @Override
    public void accept(ShapeVisitor visitor) {
        // 关键一步：this 的静态类型是 Shape，但运行时会进入 visit(Circle)
        visitor.visit(this);
    }
}

/** 矩形（具体元素） */
public class Rectangle implements Shape {
    private final double width;
    private final double height;

    public Rectangle(double width, double height) {
        this.width = width;
        this.height = height;
    }

    public double getWidth() { return width; }
    public double getHeight() { return height; }

    @Override
    public void accept(ShapeVisitor visitor) {
        // 关键一步：运行时进入 visit(Rectangle) 重载版本
        visitor.visit(this);
    }
}
```

**解析**：两个 `accept` 都只有一句 `visitor.visit(this)`。`this` 在编译期是 `Shape`，但**运行期**是 `Circle` / `Rectangle`，因此 JVM 会在访问者的重载方法族中选中对应版本——这就是第二次分派。元素类不包含任何业务操作。

### 3. 具体访问者——"操作"的两种实现

```java
/**
 * 面积计算访问者（具体访问者角色）
 * 新增一种"操作"无需改动任何元素类，只需新增一个访问者实现。
 */
public class AreaCalculator implements ShapeVisitor {

    /** 累计面积 */
    private double totalArea = 0;

    @Override
    public void visit(Circle circle) {
        double area = Math.PI * circle.getRadius() * circle.getRadius();
        System.out.printf("[面积计算] 圆形 r=%.1f，面积 = %.4f%n", circle.getRadius(), area);
        totalArea += area;
    }

    @Override
    public void visit(Rectangle rectangle) {
        double area = rectangle.getWidth() * rectangle.getHeight();
        System.out.printf("[面积计算] 矩形 %.1f x %.1f，面积 = %.4f%n",
                rectangle.getWidth(), rectangle.getHeight(), area);
        totalArea += area;
    }

    public double getTotalArea() { return totalArea; }
}

/** 渲染访问者（具体访问者角色） */
public class ShapeRenderer implements ShapeVisitor {

    @Override
    public void visit(Circle circle) {
        System.out.printf("[渲染] 使用 OpenGL 画一个半径 %.1f 的圆%n", circle.getRadius());
    }

    @Override
    public void visit(Rectangle rectangle) {
        System.out.printf("[渲染] 使用 OpenGL 画一个 %.1f x %.1f 的矩形%n",
                rectangle.getWidth(), rectangle.getHeight());
    }
}
```

**解析**：面积计算的全部逻辑集中在一个类中，累积状态 `totalArea` 就是访问者内部的成员变量；新增"渲染"操作时，`Circle`、`Rectangle`、`ShapeGroup` 一个字都没改——这是访问者模式收益的直接体现。

### 4. 对象结构与客户端

```java
import java.util.ArrayList;
import java.util.List;

/** 图形集合（对象结构角色） */
public class ShapeGroup {

    private final List<Shape> shapes = new ArrayList<>();

    public void add(Shape shape) { shapes.add(shape); }

    /** 遍历所有元素，执行"第二次分派" */
    public void accept(ShapeVisitor visitor) {
        for (Shape shape : shapes) {
            shape.accept(visitor);
        }
    }
}

public class VisitorDemo {
    public static void main(String[] args) {
        ShapeGroup group = new ShapeGroup();
        group.add(new Circle(2.0));
        group.add(new Rectangle(3.0, 4.0));
        group.add(new Circle(1.5));
        group.add(new Rectangle(2.0, 5.0));

        System.out.println("===== 面积计算访问者 =====");
        AreaCalculator areaCalculator = new AreaCalculator();
        group.accept(areaCalculator);
        System.out.printf("所有图形总面积 = %.4f%n", areaCalculator.getTotalArea());

        System.out.println();
        System.out.println("===== 渲染访问者 =====");
        group.accept(new ShapeRenderer());
    }
}
```

**运行输出**：

```text
===== 面积计算访问者 =====
[面积计算] 圆形 r=2.0，面积 = 12.5664
[面积计算] 矩形 3.0 x 4.0，面积 = 12.0000
[面积计算] 圆形 r=1.5，面积 = 7.0686
[面积计算] 矩形 2.0 x 5.0，面积 = 10.0000
所有图形总面积 = 41.6350

===== 渲染访问者 =====
[渲染] 使用 OpenGL 画一个半径 2.0 的圆
[渲染] 使用 OpenGL 画一个 3.0 x 4.0 的矩形
[渲染] 使用 OpenGL 画一个半径 1.5 的圆
[渲染] 使用 OpenGL 画一个 2.0 x 5.0 的矩形
```

**解析**：同一组 4 个元素对象被原封不动地遍历了两遍，产出完全不同的两种结果——客户端只是**换了一个访问者对象**（第一次分派），元素类型自动落到对应的 `visit` 重载（第二次分派），元素与对象结构全部零改动。

## 优缺点分析

| 维度   | 内容                                                                               |
| ---- | -------------------------------------------------------------------------------- |
| 优点 1 | **新增操作零侵入**：新操作 = 新访问者类，元素与对象结构一行不改，严格遵守开闭原则（对操作维度）                              |
| 优点 2 | **同类操作逻辑集中**：一种操作的所有类型分支集中在一个访问者中，便于阅读、测试、复用与跨元素统计（如累计面积）                        |
| 优点 3 | **积累状态自然内聚**：访问者作为普通对象可以持有中间结果，操作完成直接取回，不必用参数层层透传                                |
| 缺点 1 | **新增元素类型极其痛苦**：每加一种元素，Visitor 接口及**所有**具体访问者都要加一个 `visit` 重载并重新编译——违反开闭原则（对元素维度） |
| 缺点 2 | **破坏封装**：为便于访问者处理，元素往往要暴露内部状态（`getRadius()`、`getWidth()`），加大泄露内部细节的风险            |
| 缺点 3 | **双向依赖 + 分派绕脑**：元素与访问者互相依赖，链式调用 `a.accept(v) → v.visit(a)` 阅读成本高，调试时跳转层次多        |

> 经验法则：**元素结构稳定 + 操作频繁扩展 → 访问者；元素类型经常增加 → 放弃访问者**，改用策略或简单的多态方法即可。

## 与其他模式的对比

### 访问者 vs 装饰器 vs 组合

三者常被混为一谈，但解决的问题完全不同：

| 对比项 | 访问者模式 | 装饰器模式 | 组合模式 |
| --- | --- | --- | --- |
| 意图 | 在不改变元素的前提下**增加操作** | 在不改变接口的前提下**增加职责** | 用统一接口表达**部分-整体**的树形结构 |
| 变化方向 | 操作维度扩展 | 职责/功能的叠加 | 结构维度的构建 |
| 对象数量 | 元素集合不变，访问者可增 | 原对象不变，包一层新对象 | 叶子与容器统一为节点 |
| 典型代码 | `visitor.visit(circle)` | `new BufferedInputStream(in)` | `node.accept(v)` 递归下传 |

三者常有协作：组合模式构建树（如文件目录、AST），访问者模式遍历树做操作，Java 的 `Files.walkFileTree`（FileVisitor）正是"组合结构 + 访问者"的联袂出演。

### 访问者 vs 迭代器

| 对比项 | 访问者模式 | 迭代器模式 |
| --- | --- | --- |
| 关注点 | 遍历时**按元素类型做不同的事** | 只关心**遍历顺序**与元素获取 |
| 是否感知类型 | 有 visit 重载族，强类型 | 完全不区分元素类型 |
| 状态 | 可携带跨元素累积状态 | 无（或仅遍历位置） |

迭代器只解决"一个个取出来"，访问者解决"取出来之后按类型分别处理"，两者可以组合使用。

### 关于"双重分派"的补充

双重分派（Double Dispatch）是访问者模式的实现基石：Java 的重载在**编译期**按参数静态类型绑定，因此 `visitor.visit(shape)`（shape 声明为接口类型）无法按运行时类型分派。访问者通过让元素"自己回头调用 `visit(this)`"补上了第二次分派。除了访问者，实现双重分派还有一种更轻量的做法——**instanceof 链**：

```java
for (Shape s : shapes) {
    if (s instanceof Circle c) { ... }
    else if (s instanceof Rectangle r) { ... }
}
```

相比之下访问者把分支收进类型安全的重载方法（编译期检查全覆盖），并且每个操作独立成类——元素类型超过两三种、操作超过三种时，访问者的结构化优势才真正显现。

## 实际业务应用案例

### 1. JDK —— `javax.lang.model` 的 `ElementVisitor` 与 `Files.walkFileTree`

javac 注解处理 API（JSR 269）中，`Element` 及其子类（`TypeElement`、`VariableElement`、`ExecutableElement` 等）构成稳定的程序元素结构，而 `ElementVisitor<R, P>` 及其骨架实现 `ElementScanner` 提供了对其做各种操作的标准通道——Lombok、AutoValue 等注解处理器都靠它在编译期扫描并改写 AST。JDK 7 还引入了 `TreePathScanner` 与 `Files.walkFileTree(path, FileVisitor)`：`FileVisitor` 定义 `preVisitDirectory` / `visitFile` / `postVisitDirectory` 等回调，按目录树结构分派——是访问者模式在 JDK 中最直观的落地。

### 2. ASM —— 字节码访问与 Spring AOP / Jacoco 的基石

ASM 库把 class 文件的字节码结构建模为"访问者可访问的元素流"：`ClassVisitor` 依次回调 `visitField` / `visitMethod` / `visitAnnotation`，`MethodVisitor` 再深入到每条指令。Spring 的 ASM 读取（注解元数据解析）、CGLIB 动态代理、JaCoCo 覆盖率插桩，本质上都是在字节码的固定结构上"插入一个访问者"，对方法体做增强或统计，而不必关心字节码的全部细节——这是访问者模式在工业级框架中的巅峰应用。

### 3. 办公文档处理 —— Apache POI 的 `XSSFVisitor` 式遍历与富文本导出

以"合同/订单文档导出"类业务为例：文档对象（段落、表格、图片、页眉）结构由规范固定、极少变化，但业务对文档的操作频繁新增——导出 PDF、统计字数、抽取摘要、替换占位符、水印等。把每种处理实现为访问者，遍历 DOM（或 POI 的 `XWPFDocument`）时按节点类型分派到对应的 `visit` 重载，新增一种导出格式只需新增一个访问者类，文档模型零改动。POI 的事件式解析（如 `XSSFSheetXMLHandler.SheetContentsHandler`）以及各框架对 OOXML 部件（`POIXMLDocumentPart`）的遍历处理，正是这一思想的实现。
