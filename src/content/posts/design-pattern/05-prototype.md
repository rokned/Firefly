---
slug: design-pattern-05-prototype
title: 原型模式（Prototype）
description: 通过克隆已有实例来创建新对象，免重复初始化，深拷贝保证引用字段互相独立。
published: 2025-08-30
updated: 2025-08-30
tags:
  - 设计模式
  - Java
category: 设计模式
draft: false
---

# 原型模式（Prototype）

## 模式定义与核心概念

原型模式（Prototype Pattern）用**已经存在的实例作为原型**，通过复制该原型来创建新对象，而不是从零开始 `new` 一个并重复初始化。

核心角色一句话概括：

- **原型（Prototype）**：声明克隆自己的接口（Java 中即实现 `Cloneable` 并公开 `clone()` 方法），克隆出的副本与原型结构相同、字段值相同但**不是同一个对象**。

## 模式分类

原型模式属于 GoF 23 种设计模式中的**创建型模式（Creational Pattern）**。

创建型模式都致力于隐藏创建细节，原型模式的独特之处在于：**创建新对象的原材料不是"空对象"，而是一个现成的样例**——复制比从头构造更便宜。同家族还包括单例模式、工厂方法模式、抽象工厂模式与建造者模式。

## 设计意图

GoF 对原型模式的原始意图表述为：

> 用原型实例指定创建对象的种类，并且通过拷贝这些原型创建新的对象。

换句话说，"原型"承担了"类模板"的角色：系统只需要维护少量高价值的样板实例，需要新对象时对样板做一次克隆，就能跳过昂贵的构建过程（查库、计算、读配置等）。

## 解决的核心问题

不用原型模式时会遇到的痛点：

- **重复初始化成本高**：一个对象创建需要查数据库、调远程接口、做复杂计算，每次 `new` 都重复这套动作，性能不可接受；
- **类结构动态、不易new出来**：对象的具体类型在运行时才确定（配置驱动），调用方没有对应的具体类可用 `new`；
- **希望保持状态基线**：想让新对象天然带上"上一份"的默认状态，而不是每个字段从零填起；
- **浅拷贝陷阱**：手工"复制对象"时漏掉引用字段，两个对象共享同一个内部对象，改一个坏一个，产生隐蔽 Bug。

其中最后一点是原型模式落地的最大坑：`Object.clone()` 默认只做**浅拷贝**，引用型字段仍指向同一对象，必须针对嵌套对象**补一层深拷贝**。

## 适用场景

- **周报/公文/邮件模板复制**：新文档基于"上周报告"改少量内容，而不是从空白文档重写；
- **游戏对象生成**：怪物、子弹、粒子等海量同类对象，克隆原型比逐个构造省 CPU；
- **复杂对象缓存副本**：初始化昂贵的对象（如加载大模型的配置对象）用克隆派生副本；
- **避免持有者与具体类的耦合**（GoF 列出的动机）：运行时动态注册新"类"，客户端只依赖 clone 协议；
- **对象快照/草稿机制**：编辑前先克隆一份做备份，失败可回滚（与备忘录模式相邻的场景）；
- **层级或组合结构的整体复制**：配合组合模式克隆整棵对象树。

## 实现原理

Java 原型模式的标准实现三步走：

1. **实现 `Cloneable` 接口**（标记接口）：不实现它，调用 `Object.clone()` 时会抛出 `CloneNotSupportedException`；
2. **重写 `clone()` 并提升为 `public`**：`Object.clone()` 是 `protected`，外部无法直接调用，必须放宽访问权限；
3. **处理引用字段——深拷贝**：先 `super.clone()` 完成字段级浅拷贝（基本类型与不可变对象如 `String` 天然安全），再对引用型字段**单独 new / 单独 clone**，切断新旧对象的引用共享。

浅拷贝与深拷贝的对比：

| 维度 | 浅拷贝（Shallow Copy） | 深拷贝（Deep Copy） |
| --- | --- | --- |
| 基本类型/不可变字段 | 独立 | 独立 |
| 引用型字段 | 原型与副本指向**同一对象** | 副本拥有**全新对象** |
| 修改副本的引用字段内容 | 原型跟着被改（隐蔽 Bug） | 原型不受影响 |
| 成本 | 低，仅复制引用 | 较高，需递归复制嵌套对象 |

典型工作流：系统启动时构建好"原型对象池"（缓存若干样板实例）→ 客户端向池子索要副本 → `clone()` 直接返回字段相同的复制品 → 在副本上做差异化修改。

## UML 类图说明

```mermaid
classDiagram
    class Cloneable {
        <<interface>>
    }
    class Report {
        -String title
        -String content
        -Attachment attachment
        +clone() Report
        +getAttachment() Attachment
    }
    class Attachment {
        -String name
        +getName() String
        +setName(String name) void
    }
    class PrototypeDemo {
        +main(String[] args)$ void
    }

    Cloneable <|.. Report : Java 标记接口
    Report o-- Attachment : 引用字段，需深拷贝
    PrototypeDemo ..> Report : prototype.clone()

    note for Report "super.clone() 浅拷贝后\n对 attachment 再单独 new\n实现深拷贝"
```

- **Cloneable**：Java 提供的标记接口，是 `Object.clone()` 合法运行的前提；
- **Report（原型类）**：核心角色。字段 `title`、`content` 是不可变 `String`，浅拷贝即可；`attachment` 是引用型字段，必须深拷贝；
- **Attachment（嵌套对象）**：深浅拷贝差异的验证点——克隆体的 `attachment` 必须是另一个 `Attachment` 实例；
- **PrototypeDemo（客户端）**：持有原型，通过 `clone()` 派生副本并修改副本验证解耦。

## 代码示例解析

### 原型类（含深拷贝）

```java
public class Report implements Cloneable {

    /** 标题（String 不可变，浅拷贝即可） */
    private String title;

    /** 正文 */
    private String content;

    /** 附件：引用型字段，必须深拷贝，否则克隆体会与原型共享同一附件 */
    private Attachment attachment;

    public Report(String title, String content, Attachment attachment) {
        this.title = title;
        this.content = content;
        this.attachment = attachment;
        System.out.println("[原型] 构造一份新周报（模拟耗时的初始化过程）");
    }

    /**
     * 深拷贝克隆方法：
     * 1. super.clone() 完成字段级浅拷贝；
     * 2. 对引用型字段 attachment 手动再克隆一次，切断与原型的引用共享。
     */
    @Override
    public Report clone() {
        try {
            Report copied = (Report) super.clone();
            // 深拷贝关键步骤：为克隆体创建一份全新的附件
            copied.attachment = new Attachment(this.attachment.getName());
            return copied;
        } catch (CloneNotSupportedException e) {
            // 实现了 Cloneable 就不会走到这里，按异常兜底处理
            throw new AssertionError(e);
        }
    }
}
```

**解析**：

- 构造器里打印了"耗时的初始化"日志——验证克隆时**不会再次执行**，这正是原型模式的性能价值所在；
- `clone()` 中先 `super.clone()` 得到浅拷贝副本：`title`、`content`（不可变对象）安全复制；
- 随后补上深拷贝的关键一行：`copied.attachment = new Attachment(...)`，让克隆体持有独立的附件。**删掉这一行就是浅拷贝**，两个 `Report` 会共享同一个 `Attachment`。

### 嵌套对象

```java
public class Attachment {
    private String name;

    public Attachment(String name) { this.name = name; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
}
```

**解析**：`Attachment` 是验证深浅差异的"探针"。若深拷贝到位，修改克隆体的附件名后，原型附件的 `name` 应保持原值。

### 客户端验证

```java
public class PrototypeDemo {

    public static void main(String[] args) {
        System.out.println("===== 创建原型周报 =====");
        Report prototype = new Report("第 48 周周报", "本周完成订单模块开发",
                new Attachment("性能测试报告.pdf"));

        System.out.println("\n===== 克隆一份新周报（不再执行构造逻辑） =====");
        Report cloned = prototype.clone();

        System.out.println("两者是否同一对象：" + (prototype == cloned));
        System.out.println("附件是否同一对象（深拷贝应为 false）："
                + (prototype.getAttachment() == cloned.getAttachment()));

        System.out.println("\n===== 修改克隆体，验证与原型彻底解耦 =====");
        cloned.setTitle("第 49 周周报");
        cloned.setContent("本周完成支付模块开发");
        cloned.getAttachment().setName("回归测试报告.pdf");

        System.out.println("原型标题是否保持不变："
                + prototype.getTitle().equals("第 48 周周报"));
        System.out.println("原型附件名是否保持不变："
                + prototype.getAttachment().getName().equals("性能测试报告.pdf"));
    }
}
```

**验证结果**：

- 克隆阶段**没有**再次打印"构造一份新周报"，说明跳过了构造器；
- `prototype == cloned` 为 `false`，`attachment` 引用也为 `false`——基础字段与引用字段全部独立；
- 修改克隆体的标题、正文、附件名后，原型三者**全部保持原值**，深拷贝解耦成立。

## 优缺点分析

**优点**：

1. **跳过昂贵初始化**：克隆不走构造器，查库/计算/IO 等重活只做一次，新对象几乎零成本；
2. **运行时动态扩展**：不依赖具体类即可创建"新对象"，甚至可对克隆体做字段替换从而"动态造类型"；
3. **隐藏创建细节**：客户端只调 `clone()`，不需要知道对象内部有哪些字段、如何组装。

**缺点**：

1. **深拷贝实现繁琐**：嵌套引用多时，每一层都要写 clone 逻辑，漏写一处就是共享引用的隐蔽 Bug；
2. **`clone()` 与构造器语义冲突**：克隆不调用构造器，若构造器中有不变量校验、注册登记等逻辑，克隆体会被"绕过"（如忘记登记到某个注册表）；
3. **`Cloneable` 接口设计缺陷**：它没有声明 `clone()` 方法却改变 `Object.clone()` 的行为，属于非常规的标记接口用法；《Effective Java》建议用"拷贝构造器/拷贝工厂"替代。

## 与其他模式的对比

| 对比项 | 原型模式（clone） | 直接 new |
| --- | --- | --- |
| 创建成本 | 低，内存复制，跳过初始化 | 高，走完整构造流程 |
| 是否保留样例状态 | 保留，可作基线继续修改 | 从零开始填字段 |
| 类型耦合 | 不依赖具体类 | 必须持有具体类的引用 |

- **原型 vs new（工厂系模式）**：工厂方法/抽象工厂本质仍是"调用某个构造逻辑"生成全新对象，原型则"复制现成对象"。当初始化昂贵或类型只存在于运行时，原型完胜；反之对象初始化很轻，`new` 更直接。
- **原型 vs 建造者模式**：建造者把"从头装配"的过程拆成可控步骤，适合参数定制；原型假定"已有成品"做整体复制，适合派生相似副本。如果副本还需要大改字段，可以把克隆当作快速起点，再用建造者思路补齐差异。
- **原型 vs 单例模式**：两者都涉及 `clone()` 的管控，但目标相反——单例要**全局唯一**，不允许被克隆（单例类不应实现 `Cloneable`）；原型则**鼓励复制出很多副本**。原型对象池本身也常借助[单例模式](01-singleton)全局共享。

## 实际业务应用案例

1. **`Object.clone()` 与 `ArrayList.clone()`**：JDK 中 `ArrayList`、`HashMap` 等容器都实现了 `Cloneable` 并重写 `clone()`（注意容器内部数组是引用字段，其 `clone()` 也只是"浅拷贝容器本体"）。前端场景中常见的"复制一份列表做草稿编辑"就依托这一机制。
2. **MyBatis / MyBatis-Plus 的对象复制工具**：业务系统里常见的深拷贝工具（如 Spring 的 `BeanUtils.copyProperties`、Apache Commons 的 `SerializationUtils.clone`，后者基于序列化实现真正的深拷贝）都是原型模式思想的工程化封装，广泛用于 DTO/Entity 之间的转换复制。
3. **游戏与图形系统中的粒子/怪物批量生成**：游戏引擎（如 Unity 的 `Instantiate`，国内主流 MMO 的怪物刷新系统）普遍以"预制体/原型怪物"为样板批量克隆，把初始化成本摊薄到一次，是原型模式最重的实战场景。
