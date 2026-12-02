---
slug: design-pattern-16-iterator
title: 迭代器模式（Iterator）
description: 将聚合对象的遍历行为抽离为独立的迭代器，封装内部结构并支持多种遍历策略。
published: 2025-12-07
updated: 2025-12-07
tags:
  - 设计模式
  - Java
category: 设计模式
draft: false
---

# 迭代器模式（Iterator）

## 模式定义与核心概念

迭代器模式（Iterator Pattern）是一种**行为型**设计模式：它提供一种方法**顺序访问一个聚合对象中的各个元素**，而又**不暴露该对象的内部表示**。

理解迭代器的三个关键词：

- **聚合与遍历分离**：聚合对象（集合）只负责"存"，迭代器负责"遍历"——存储结构和遍历策略彻底解耦，各自独立演化。
- **游标抽象**：迭代器用一个游标（cursor）记住"走到了哪"，客户端只面对 `hasNext()` / `next()` 两个动作，不关心底层是数组、链表还是哈希桶。
- **内部表示封装**：客户端拿不到集合的底层数组/指针，集合以后改成别的结构，遍历代码一行不用改。

现实类比：图书馆书架管理员。你想看书架上有哪些书，不必自己冲进书库翻架子（更不许你搬动内部书架），管理员推着记录车替你**一本一本递过来**，你只要说"还有吗/下一本"。书库内部怎么摆放、日后怎么重排，与你无关。

## 模式分类

迭代器模式属于 GoF 23 种设计模式中的**行为型模式**，也是 Java 语言级内置最彻底的一个——`java.util.Iterator` 与 for-each 语法让它从"设计模式"变成了"语言基础设施"。

行为型模式关注的是**对象之间的职责分配与通信方式**，回答"行为由谁承担、请求如何在对象间流动"。迭代器模式在行为上的贡献是：把"遍历"这一行为从聚合对象身上**剥离**给专职对象，聚合对象不再被各种遍历细节污染，客户端也不再依赖集合内部结构——遍历成为聚合与客户端之间唯一、稳定的通信契约。

行为型模式共 11 个：职责链、命令、解释器、迭代器、中介者、备忘录、观察者、状态、策略、模板方法、访问者。

## 设计意图

GoF 对迭代器模式的意图表述为：

> 提供一种方法顺序访问一个聚合对象中的各个元素，而又不暴露该对象的内部表示。

这段话包含三层含义：

1. **顺序访问**——元素按某种确定的次序逐个交付，一次一个，而非一次性倾倒内部结构。
2. **不暴露内部表示**——数组下标、链表指针、哈希桶分布统统藏起来；内部实现可自由替换，遍历方无感知。
3. **接口统一**——无论什么容器，遍历动作都是 `hasNext()` / `next()`，客户端可以写出一套对任何集合通用的遍历代码。

## 解决的核心问题

- **内部结构泄露**：集合把内部数组 `get(i)` 暴露出去，客户端直接按下标访问——一旦内部从数组换成链表，所有调用点全部遭殃。
- **遍历逻辑重复且分散**：每种集合、每种遍历方式（正序/逆序/过滤）都写一遍 for 循环，代码无法复用。
- **多种遍历策略共存**：同一集合需要正序、逆序、跳跃、深度优先等多种遍历，不应每种都在集合类里加方法。
- **并发遍历的独立性**：多个调用方同时在同一集合上各自遍历，互不干扰——游标状态天然属于迭代器实例，而非集合本身。
- **统一异构容器**：数组、链表、树、图结构完全不同，但都应能套进同一套遍历框架（for-each、stream）。

## 适用场景

- **自定义集合类**：内部用数组/链表/树存储的自研容器，通过 `iterator()` 对外交出统一遍历能力。
- **多种遍历策略**：同一结构需要正序、逆序、按优先级、过滤式等多种遍历——每种策略一个迭代器类，聚合对象零改动。
- **不希望调用方摸到内部结构**：安全敏感或需要保留重构自由度的数据结构（如数据库游标、分页迭代器）。
- **支持 for-each 语法**：实现 `java.lang.Iterable` 即可让自定义类型享受增强 for 循环与 Stream API。
- **惰性/大数据量遍历**：元素按需生成（倒排索引项、文件行、数据库游标），不必一次性载入全部数据。
- **树/图等非线性结构**：为树提供前序/中序/后序/层序迭代器，把"深度优先/广度优先"包装成普通 while 循环。

## 实现原理

迭代器模式的关键角色与协作机制：

| 角色                      | 职责                                                    |
| ----------------------- | ----------------------------------------------------- |
| Iterator（抽象迭代器）         | 声明遍历契约：`hasNext()` / `next()`（Java 标准库还包括 `remove()`） |
| ConcreteIterator（具体迭代器） | 持有聚合对象的引用 + 一个**游标**状态；实现具体遍历方向与步进规则                  |
| Aggregate（抽象聚合）         | 声明 `createIterator()`，把"造迭代器"作为聚合对外承诺的能力              |
| ConcreteAggregate（具体聚合） | 实现内部存储，实现 `createIterator()` 交出与自身结构匹配的迭代器            |
| Client（客户端）             | 聚合 `createIterator()` 拿到迭代器，只面向 `hasNext()/next()` 编程 |

要点说明：

1. **游标是迭代器唯一的私有状态**：`cursor` 记住"下一个该给谁"，正序是下标从 0 递增，逆序从末尾递减——两种迭代器的差别仅此而已，遍历策略由此变得可插拔。
2. **多迭代器互不干扰**：每次 `createIterator()` 都 new 一个新实例，游标各自独立——同一个书架上可以有任意多个"各自走到不同位置"的遍历者。
3. **JDK 的标准化**：`java.util.Collection extends Iterable`，`iterator()` 返回 `java.util.Iterator`；for-each 语法糖、`Stream`、`Spliterator`（并行遍历）都建立在 `Iterable` 契约之上。自研集合实现 `Iterable` 即可无缝接入整个生态。
4. **快速失败 vs 故障容忍**：JDK 迭代器通过 `modCount` 检测"遍历过程中集合被结构性修改"并抛 `ConcurrentModificationException`（fail-fast）；另一种思路是迭代器捕获快照（fail-safe，如 `CopyOnWriteArrayList`）。本 Demo 为简化不引入该机制，但生产实现必须考虑。
5. **双向与跳跃**：`ListIterator` 在基础契约上增加 `hasPrevious()/previous()/add()/set()`，说明迭代器接口可以按需增强——方向、步长、可写性都是可扩展维度。

## UML 类图说明

```mermaid
classDiagram
    class MyIterator~E~ {
        <<interface>>
        +hasNext() boolean
        +next() E
    }
    class BookshelfIterator {
        -bookshelf: Bookshelf
        -cursor: int
        +hasNext() boolean
        +next() String
    }
    class ReverseBookshelfIterator {
        -bookshelf: Bookshelf
        -cursor: int
        +hasNext() boolean
        +next() String
    }
    class Bookshelf {
        -books: String[]
        -size: int
        +addBook(book: String) void
        +size() int
        -getBookAt(index: int) String
        +createIterator() MyIterator~String~
        +createReverseIterator() MyIterator~String~
    }
    class IteratorDemo {
        +main(args: String[]) void
    }

    MyIterator <|.. BookshelfIterator : 正序实现
    MyIterator <|.. ReverseBookshelfIterator : 逆序实现
    BookshelfIterator o-- Bookshelf : 持有聚合引用
    ReverseBookshelfIterator o-- Bookshelf : 持有聚合引用
    Bookshelf ..> MyIterator : 工厂方法交出迭代器
    IteratorDemo ..> Bookshelf : 创建聚合
    IteratorDemo ..> MyIterator : 只面向迭代器契约编程
```

逐角色解释：

- **`MyIterator<E>`（抽象迭代器）**：本 Demo 不依赖 `java.util.Iterator`，自定义的极简两方法契约——`hasNext()` 问"还有吗"、`next()` 取"下一个"。泛型参数让同一套契约可用于任意元素类型。
- **`Bookshelf`（具体聚合）**：内部用定长数组 `books` 存书，`getBookAt()` 供包内迭代器读取（客户端无法直接访问内部数组）；`createIterator()` 与 `createReverseIterator()` 是两个**工厂方法**，分别交出正序、逆序迭代器。
- **`BookshelfIterator`（具体迭代器：正序）**：持有聚合引用 + 游标（从 0 递增），`next()` 返回当前书后游标前移。
- **`ReverseBookshelfIterator`（具体迭代器：逆序）**：游标从 `size()-1` 递减到 0——与正序迭代器唯一的差别是游标方向，却展示了"遍历策略可插拔"的全部含义。
- **`IteratorDemo`（客户端）**：只与 `Bookshelf`（要迭代器）和 `MyIterator`（遍历）两类抽象打交道，自始至终没碰过内部数组。

## 代码示例解析

以"自定义书架 + 正序/逆序遍历"为场景。首先是自研的迭代器契约（刻意不依赖 `java.util`，以展示模式本体）：

```java
/**
 * 迭代器接口（Iterator）角色
 *
 * 本 Demo 不依赖 java.util.Iterator，自己定义一套极简契约：
 * hasNext() 判断是否还有元素，next() 取出下一个元素。
 * 实现类负责"怎么遍历"——正序、逆序、跳跃均可。
 */
public interface MyIterator<E> {

    /** 是否还有下一个元素 */
    boolean hasNext();

    /** 返回下一个元素 */
    E next();
}
```

聚合对象负责"存"并交出迭代器，内部数组对客户端完全不可见：

```java
/**
 * 自定义聚合对象（Aggregate）角色：书架
 *
 * 内部用一个定长数组存放图书，对外不暴露内部结构，
 * 只通过 createIterator() / createReverseIterator()
 * 交出访问内部元素的"工具"。
 */
public class Bookshelf {

    /** 内部存储：定长数组 */
    private final String[] books;
    /** 当前图书数量 */
    private int size;

    public Bookshelf(int capacity) {
        books = new String[capacity];
    }

    /**
     * 把书放到书架末尾；书架满则拒绝
     */
    public void addBook(String book) {
        if (size == books.length) {
            throw new IllegalStateException("书架已满");
        }
        books[size++] = book;
    }

    /** 当前图书数量 */
    public int size() {
        return size;
    }

    /**
     * 供迭代器读取内部元素
     */
    String getBookAt(int index) {
        if (index < 0 || index >= size) {
            throw new IndexOutOfBoundsException("无效下标：" + index);
        }
        return books[index];
    }

    /**
     * 创建正序迭代器：从第 0 本遍历到最后一本
     */
    public MyIterator<String> createIterator() {
        return new BookshelfIterator(this);
    }

    /**
     * 创建逆序迭代器：从最后一本倒着遍历回第 0 本。
     * 同一个聚合对象，可以交出多种遍历策略的迭代器
     */
    public MyIterator<String> createReverseIterator() {
        return new ReverseBookshelfIterator(this);
    }
}
```

注意 `getBookAt()` 是**包级私有**——只有同包的迭代器能读内部数组，客户端即使想绕过迭代器也无从下手，这正是"不暴露内部表示"的落地手段。

两个具体迭代器，结构对称、仅游标方向相反：

```java
/**
 * 具体迭代器：正序遍历
 */
public class BookshelfIterator implements MyIterator<String> {

    /** 被遍历的聚合对象 */
    private final Bookshelf bookshelf;
    /** 游标：下一个待返回元素的下标 */
    private int cursor;

    public BookshelfIterator(Bookshelf bookshelf) {
        this.bookshelf = bookshelf;
        this.cursor = 0;
    }

    @Override
    public boolean hasNext() {
        return cursor < bookshelf.size();
    }

    @Override
    public String next() {
        if (!hasNext()) {
            throw new IllegalStateException("没有更多元素了");
        }
        return bookshelf.getBookAt(cursor++);
    }
}

/**
 * 具体迭代器：逆序遍历
 */
public class ReverseBookshelfIterator implements MyIterator<String> {

    private final Bookshelf bookshelf;
    /** 游标：下一个待返回元素的下标（从末尾向 0 递减） */
    private int cursor;

    public ReverseBookshelfIterator(Bookshelf bookshelf) {
        this.bookshelf = bookshelf;
        this.cursor = bookshelf.size() - 1;
    }

    @Override
    public boolean hasNext() {
        return cursor >= 0;
    }

    @Override
    public String next() {
        if (!hasNext()) {
            throw new IllegalStateException("没有更多元素了");
        }
        return bookshelf.getBookAt(cursor--);
    }
}
```

对比两段代码：唯一区别是 `cursor` 的初值与步进方向（`cursor++` vs `cursor--`）。如果日后还需要"每隔一本取一本"的跳跃迭代器，再加一个类即可，`Bookshelf` 与客户端均不需要任何改动。

客户端的遍历代码是模式收益的直接体现：

```java
public class IteratorDemo {

    public static void main(String[] args) {
        // 1. 构建书架（聚合对象）
        Bookshelf bookshelf = new Bookshelf(5);
        bookshelf.addBook("设计模式：可复用面向对象软件的基础");
        bookshelf.addBook("重构：改善既有代码的设计");
        bookshelf.addBook("Effective Java");
        bookshelf.addBook("深入理解 Java 虚拟机");

        // 2. 正序遍历
        MyIterator<String> it = bookshelf.createIterator();
        while (it.hasNext()) {
            System.out.println("  " + it.next());
        }

        // 3. 逆序遍历：同一聚合对象，另一种遍历策略
        MyIterator<String> reverseIt = bookshelf.createReverseIterator();
        while (reverseIt.hasNext()) {
            System.out.println("  " + reverseIt.next());
        }

        // 4. 两个迭代器同时独立遍历（互不干扰）
        MyIterator<String> itA = bookshelf.createIterator();
        MyIterator<String> itB = bookshelf.createIterator();
        System.out.println("迭代器A第1个元素：" + itA.next());
        System.out.println("迭代器B前2个元素：" + itB.next() + " / " + itB.next());
        System.out.println("迭代器A继续：" + itA.next());
        System.out.println("迭代器B继续：" + itB.next());
    }
}
```

运行输出：

```text
===== 1. 正序遍历 =====
  设计模式：可复用面向对象软件的基础
  重构：改善既有代码的设计
  Effective Java
  深入理解 Java 虚拟机

===== 2. 逆序遍历（同一聚合对象，另一种遍历策略） =====
  深入理解 Java 虚拟机
  Effective Java
  重构：改善既有代码的设计
  设计模式：可复用面向对象软件的基础

===== 3. 两个迭代器同时独立遍历（互不干扰） =====
迭代器A第1个元素：设计模式：可复用面向对象软件的基础（此时迭代器B还未开始）
迭代器B前2个元素：设计模式：可复用面向对象软件的基础 / 重构：改善既有代码的设计
迭代器A继续：重构：改善既有代码的设计
迭代器B继续：Effective Java
```

第 3 段输出值得细看：迭代器 A 先走了一步，此时创建的迭代器 B **从起点重新开始**，两者各走各的、互不影响——因为游标状态属于迭代器实例而不属于书架。同一段 `while (it.hasNext())` 代码原封不动地驱动了正序与逆序两种遍历，客户端对"书架内部是数组"这一事实一无所知。

## 优缺点分析

| 优点 | 说明 |
| ---- | ---- |
| 封装内部表示 | 集合的存储结构不再对外暴露，内部重构（数组换链表）不影响任何客户端代码 |
| 遍历职责单一、符合 SRP | 聚合只管存取，遍历逻辑归迭代器，各自可以独立演化 |
| 遍历策略可插拔 | 一个聚合可交出多种迭代器（正序/逆序/过滤/惰性），新增策略不改聚合类 |
| 多遍历并行互不干扰 | 游标状态在迭代器实例内，同一集合上可同时进行任意多个遍历 |

| 缺点 | 说明 |
| ---- | ---- |
| 简单集合遍历变啰嗦 | 只有一层 for 循环的小数组也要建两个类，属于过度设计 |
| 类数量增加 | 每种聚合 × 每种遍历都可能需要一个迭代器类 |
| 只读不写（基础形态） | 经典 `hasNext()/next()` 只支持遍历，中途安全删除需 `remove()` 或 fail-fast 机制支撑 |
| 遍历中修改集合的风险 | 结构性修改与遍历并发时需要额外的校验机制（如 JDK 的 modCount），否则状态错乱 |

## 与其他模式的对比

| 对比项 | 迭代器 | 组合 |
| ---- | ---- | ---- |
| 关注点 | **遍历**聚合元素的统一方式 | **组织**整体-部分的树结构 |
| 典型协作 | 递归组合结构（文件树、菜单树）常配合**递归迭代器**遍历——外层迭代器委托子节点的迭代器 |
| 意义 | 组合模式提供"树"这个数据结构，迭代器模式让客户端**用平铺的 while 循环遍历一棵树** |
| 例子 | `DefaultMutableTreeNode.preorderEnumeration()` |

迭代器 vs 访问者：两者都在"逐个处理聚合中的元素"。区别在于**处理逻辑放在哪**——迭代器把元素**交还**给客户端，`while` 循环体里怎么处理由客户端写（逻辑简单但每种处理各写一遍）；访问者把处理逻辑**封装进 Visitor** 并通过双重分派派发给不同类型节点（元素类型多态处理、可统一新增操作，但要改动节点接口）。树结构 AST 的遍历常两者并用：迭代器控制次序，访问者承载操作。

迭代器 vs 备忘录：迭代器的游标状态（"遍历到哪了"）是一种天然的轻量状态记录；某些实现（如 `CopyOnWriteArrayList` 的 COW 迭代器、快照迭代器）在创建时**复制/冻结底层结构**，本质上是"创建时拍快照"——与备忘录"保存对象状态以便恢复"的思想同源。

## 实际业务应用案例

- **`java.util.Iterator` 与 for-each**：JDK 集合框架是迭代器模式的官方范本。`Collection extends Iterable`，任何集合都能 `for (String s : list)`——增强 for 编译后就是 `Iterator` 的 `hasNext()/next()` 调用（对数组则是下标循环）。`List.listIterator()` 还支持双向遍历与遍历中安全增删（`add()/set()/remove()`）。
- **`CopyOnWriteArrayList` 与并发遍历**：遍历开始时对底层数组拍快照，遍历期间的写操作复制新数组、不影响进行中的迭代——不抛 `ConcurrentModificationException` 的 fail-safe 迭代器，是高并发读多写少场景（监听器列表、订阅者列表）的标准选择。
- **数据库游标与 MyBatis / JDBC**：`ResultSet.next()` 就是跨进程的迭代器——服务端维护游标，客户端逐行 `next()` 拉取，避免一次性把百万行加载进内存；MyBatis 的懒加载 `ResultIterator`、Hibernate 的 `ScrollableResults` 同样把"边遍历边处理"落到了大数据量查询上。
