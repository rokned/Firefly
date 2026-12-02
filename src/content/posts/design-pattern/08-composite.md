---
slug: design-pattern-08-composite
title: 组合模式（Composite）
description: 将对象组合成树形结构以表示"整体-部分"层次，使客户端可以统一处理单个对象与对象组合。
published: 2025-09-21
updated: 2025-09-21
tags:
  - 设计模式
  - Java
category: 设计模式
draft: false
---

# 组合模式（Composite）

## 模式定义与核心概念

组合模式（Composite Pattern）是一种结构型设计模式，它**将对象组合成树形结构以表示"整体-部分"的层次结构**。组合模式使得客户端可以**用统一的方式处理单个对象和对象组合**——对一个叶子节点执行的操作，和对整棵子树执行的操作，写法完全一致。

核心思想是"**部分-整体**"的递归同构性：容器（整体）与叶子（部分）实现同一个接口，容器把收到的操作递归地分派给其子节点，于是"处理一个"和"处理一批"在代码层面不再有区别。

模式涉及的核心概念：

| 概念 | 说明 |
| ---- | ---- |
| 抽象构件（Component） | 叶子与容器的统一接口，声明默认操作与（可选的）子节点管理操作 |
| 叶子构件（Leaf） | 树的末端节点，无子节点，操作由自身直接完成 |
| 容器构件（Composite） | 有子节点列表，实现操作时把请求**递归**转发给所有子节点 |
| 客户端（Client） | 只依赖 Component，对叶子和容器一视同仁 |

## 模式分类

组合模式属于 **结构型模式**。

结构型模式关注**如何将类或对象组装成更大的结构**。组合模式的特殊之处在于它组装出的是一个**递归的树形结构**：容器本身实现了构件接口，因此容器可以包含容器——整个模式就是"用同一个接口让对象既能装下自己、又能像自己一样被操作"。相比适配器（连接两个不兼容接口）和桥接（分离两个变化维度），组合模式连接的是"个体"与"集合"这两种数量形态，让"一与多"的边界在客户端代码中消失。

## 设计意图

GoF 给出的意图是：

> 将对象组合成树形结构以表示"部分-整体"的层次结构。组合模式使得用户对单个对象和组合对象的使用具有一致性。

其本质是**消除客户端代码中的 `if (是叶子) ... else (是容器) ...` 分支**：无论层次多深、节点类型多少，客户端对整棵树的任何操作都只需要针对 Component 接口编写一份代码。

## 解决的核心问题

- **一对多分支**：业务代码里大量出现"处理单个 XX / 处理一批 XX"的重复逻辑，两套代码难以维护。
- **树形结构的递归遍历**：手工维护"目录里有文件也有子目录"的判断与递归，代码冗长且易错。
- **动态组装层级**：树结构需要在运行期增删节点，静态继承结构无法表达。
- **统一操作的传播**：统计、展示、序列化、权限校验等操作需要"一点触发、全树生效"。

## 适用场景

- 业务本身呈**树形/层次结构**：文件系统、组织架构（公司-部门-员工）、菜单/权限树、商品类目。
- 希望**忽略个体与整体的差异**，客户端用统一代码处理所有节点。
- 需要**递归传播**的操作：统计整棵树的大小/预算/人数、整树渲染、整树序列化。
- 节点需要在运行期**动态增删**（增删部门、调整菜单）。
- 配合**访问者模式**对整棵树做多种不同类型的遍历处理。

## 实现原理

关键角色的协作机制：

1. 客户端调用 Component 接口的某个操作（如 `size()` / `print()`）；
2. 若节点是 **Leaf**，直接返回自身数据，递归终止；
3. 若节点是 **Composite**，遍历自己的子节点列表，**把同一操作逐个转派给每个子节点**，再汇总结果；
4. 子节点若是更小的 Composite，重复第 3 步——请求沿树递归下探，结果逐层回溯汇总。

两个设计要点：

| 要点 | 透明式（安全性的取舍） | 安全式 |
| ---- | ---- | ---- |
| 子节点管理方法声明位置 | 声明在 **Component** 接口中（如 `add()`/`remove()`） | 只声明在 **Composite** 中 |
| 优点 | 客户端完全无需类型判断（透明） | Leaf 不会暴露无意义的 `add()` |
| 缺点 | Leaf 被迫实现无意义的方法（通常抛异常或空实现） | 客户端需要区分类型，失去部分一致性 |

本示例采用**透明式**的变体：统一操作（`size()` / `print()`）放在 Component 中，而 `add()` 只放在 Composite 中，兼顾两者。

## UML 类图说明

```mermaid
classDiagram
    class FileNode {
        <<interface>>
        +size() long
        +print(indent: int) void
    }
    class FileLeaf {
        -name: String
        -bytes: long
        +size() long
        +print(indent: int) void
    }
    class DirectoryNode {
        -name: String
        -children: List~FileNode~
        +add(node: FileNode) DirectoryNode
        +size() long
        +print(indent: int) void
    }
    class CompositeDemo

    FileNode <|.. FileLeaf : 实现
    FileNode <|.. DirectoryNode : 实现
    DirectoryNode o--> FileNode : 持有子节点（含自身类型，递归结构）
    CompositeDemo ..> FileNode : 统一操作，不区分叶子/容器
```

- **FileNode（Component）**：统一声明 `size()` 与 `print(indent)`，这是叶子与容器共同暴露的能力。
- **FileLeaf（Leaf）**：文件节点，`size()` 直接返回自身字节数，是递归的"基准情形"。
- **DirectoryNode（Composite）**：目录节点，`children` 列表中既可以放 FileLeaf 也可以放其他 DirectoryNode（泛型统一为 FileNode）；`size()` 累加所有子节点结果，`print()` 先打印自己再让子节点以更深缩进递归打印。
- **CompositeDemo（Client）**：构建嵌套目录树，然后对**整棵树**和**单个文件**用同样的方式调用接口。

## 代码示例解析

场景：用组合模式实现一个目录树，支持递归统计大小、递归打印结构。

统一构件接口与叶子：

```java
/**
 * 抽象构件（Component）：文件系统中"节点"的统一接口。
 * 叶子与容器都实现该接口，因此客户端可以一视同仁地操作它们。
 */
public interface FileNode {
    long size();
    void print(int indent);
}

/**
 * 叶子构件（Leaf）：文件节点，没有子节点。
 */
public class FileLeaf implements FileNode {
    private final String name;
    private final long bytes;

    public FileLeaf(String name, long bytes) {
        this.name = name;
        this.bytes = bytes;
    }

    @Override
    public long size() {
        return bytes;   // 基准情形：直接返回自身大小
    }

    @Override
    public void print(int indent) {
        System.out.println(" ".repeat(indent) + "- " + name + " (" + bytes + " 字节)");
    }
}
```

**解析**：`FileNode` 是"整体-部分"的统一契约；`FileLeaf` 是递归的终点，行为完全本地化，不涉及任何子节点。

容器构件——递归的核心：

```java
/**
 * 容器构件（Composite）：目录节点，可包含任意子节点。
 */
public class DirectoryNode implements FileNode {
    private final String name;
    private final java.util.List<FileNode> children = new java.util.ArrayList<>();

    public DirectoryNode(String name) {
        this.name = name;
    }

    /** 添加子节点（叶子或其他目录均可），返回 this 支持链式调用 */
    public DirectoryNode add(FileNode node) {
        children.add(node);
        return this;
    }

    /** 递归求和：目录大小 = 所有子节点大小之和 */
    @Override
    public long size() {
        long total = 0;
        for (FileNode child : children) {
            total += child.size();   // 子节点可能是叶子也可能是子树，统一递归
        }
        return total;
    }

    /** 递归打印：先打印自身，再让子节点以更深缩进打印 */
    @Override
    public void print(int indent) {
        System.out.println(" ".repeat(indent) + "+ " + name + "/ (" + size() + " 字节)");
        for (FileNode child : children) {
            child.print(indent + 2);
        }
    }
}
```

**解析**：`children` 的类型是 `FileNode`——这个声明正是"容器可以包含容器"的关键。`size()` 与 `print()` 中对 `child` 的调用不区分类型：若 child 是文件则直接返回，若是目录则继续下探，递归自然展开、自然收敛。

客户端构建树并统一操作：

```java
public class CompositeDemo {
    public static void main(String[] args) {
        DirectoryNode doc = new DirectoryNode("doc").add(new FileLeaf("README.md", 512L));
        DirectoryNode src = new DirectoryNode("src")
                .add(new FileLeaf("Main.java", 2048L))
                .add(new FileLeaf("Util.java", 1024L))
                .add(doc);                       // 目录里套目录——树形结构
        DirectoryNode lib = new DirectoryNode("lib").add(new FileLeaf("core.jar", 8192L));
        DirectoryNode project = new DirectoryNode("project").add(src).add(lib);

        project.print(0);                        // 对整棵树递归打印
        System.out.println("project 总大小 = " + project.size() + " 字节");
        System.out.println("doc   总大小 = " + doc.size() + " 字节");   // 对子树操作
        System.out.println("README 大小  = " + new FileLeaf("README.md", 512L).size() + " 字节"); // 对叶子操作
    }
}
```

**解析**：客户端对**整棵树**（project）、**子树**（doc）和**叶子**（单个文件）使用完全相同的调用方式 `size()` / `print()`——这正是组合模式要达到的一致性。运行输出（节选）：

```text
+ project/ (11776 字节)
  + src/ (3584 字节)
    - Main.java (2048 字节)
    - Util.java (1024 字节)
    + doc/ (512 字节)
      - README.md (512 字节)
  + lib/ (8192 字节)
    - core.jar (8192 字节)
```

## 优缺点分析

| 优点 | 缺点 |
| ---- | ---- |
| 客户端统一处理叶子与容器，彻底消除"单个 vs 一批"的分支代码 | 设计过于通用时，难以限制容器中能放哪些类型（如"文件不能放进文件"） |
| 新增构件类型符合开闭原则：加一种节点无需改客户端 | 透明式设计中 Leaf 被迫实现无意义的 `add()`/`remove()`（空实现或抛异常） |
| 天然适配树形递归操作，结构越复杂收益越大 | 深层递归在超大树上可能带来性能与栈深问题 |
| 运行期可自由增删节点，结构动态可变 | 让系统"处处是树"，有时会掩盖真实业务中并不存在的层次语义 |

## 与其他模式的对比

| 对比维度   | 组合（Composite）                     | 装饰器（Decorator）                         | 迭代器（Iterator）        |
| ------ | --------------------------------- | -------------------------------------- | -------------------- |
| 包裹对象数量 | 一个容器包含 **N 个**子节点                 | 一个装饰器只包裹 **1 个**对象（但可链式多层）             | 不包裹，只负责遍历访问          |
| 接口关系   | Composite 与 Leaf 实现**同一接口**，形成递归树 | Decorator 与 Component 接口**完全相同**，形成递归链 | 与目标结构的接口无继承关系        |
| 意图     | 统一"整体-部分"的**结构**表达                | 动态**增强**单个对象的功能                        | 顺序**访问**集合元素而不暴露内部结构 |
| 一句话区分  | 装了一群                              | 包了一层                                   | 走了一遍                 |

**组合 vs 装饰器**：两者结构上都是"实现同一接口 + 持有该接口的引用"，极易混淆。区别在于：组合的目的是**聚合多个子节点**（一对多、横向、树形），装饰器的目的是**增强一个对象**（一对一、纵向、链形）；装饰器通常不向外暴露 `add()` 这类管理方法，而组合的核心恰是子节点管理。

**组合 vs 访问者**：访问者常与组合联袂出现——组合负责组织树形结构，访问者负责把"对整棵树的多种操作"从节点类中抽离出来（如本例中的 `size()`、`print()` 若演化成多种统计口径，可迁移为 Visitor）。

## 实际业务应用案例

1. **`java.awt.Container`**：AWT/Swing 的 GUI 体系是教科书级组合模式——`Component` 是抽象构件，`Button`/`Label` 等是叶子，`Container`/`Panel`/`Frame` 是容器；`Container.add()` 可向其中放入任意 Component（含子 Container），`paint()`、`validate()` 等操作在容器间递归传播，一个 `Frame.paint()` 会画出整棵组件树。

2. **MyBatis 的 `CompositeSqlSource` / `MixedSqlNode`**：动态 SQL 的解析结果是一棵节点树——`MixedSqlNode` 持有 `List<SqlNode>`，其中既有叶子节点（`StaticTextSqlNode`、`IfSqlNode` 内的文本）也有容器节点（`TrimSqlNode`、`ChooseSqlNode` 内部又嵌套 `MixedSqlNode`）；`apply()` 沿树递归拼接出最终 SQL。多数据源配置里的 `CompositeSqlSource` 同理。

3. **组织架构 / 权限树**：常见后台业务——部门树、菜单权限树通常直接建模为"目录-资源"两态节点（容器：公司/部门/菜单分组；叶子：员工/按钮），一次"计算某部门总人力成本""查询用户可见菜单"都是对整棵树的递归操作；前端 `TreeSelect` 组件的渲染逻辑同样是 `renderNode()` 的递归调用。
