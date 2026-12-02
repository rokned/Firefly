---
slug: design-pattern-07-bridge
title: 桥接模式（Bridge）
description: 将抽象与实现分离为两个独立维度，使二者可独立变化，避免多维度继承导致的类爆炸。
published: 2025-09-13
updated: 2025-09-13
tags:
  - 设计模式
  - Java
category: 设计模式
draft: false
---

# 桥接模式（Bridge）

## 模式定义与核心概念

桥接模式（Bridge Pattern）是一种结构型设计模式，它**将抽象部分与它的实现部分分离，使它们都可以独立地变化**。所谓"分离"，不是把一个类拆成两个文件，而是把**两个独立变化的维度**拆到两条继承结构上，再用组合（而非继承）把两条结构连接起来。

一句话理解：如果系统中的某个类型在 N 个维度上变化，"继承"方案需要 `维度1数量 × 维度2数量 × …` 个子类（类爆炸），而桥接方案只需要 `维度1数量 + 维度2数量 + …` 个类，中间靠一个"桥"（抽象持实现的引用）自由组合。

模式涉及的核心概念：

| 概念                        | 说明                             |
| ------------------------- | ------------------------------ |
| 抽象（Abstraction）           | 变化维度之一，持有一个实现维度对象的引用，把相关操作委托给它 |
| 扩展抽象（RefinedAbstraction）  | 抽象维度的具体子类，变化该维度时新增一个即可         |
| 实现（Implementor）           | 另一个变化维度的接口，只定义最基本的行为           |
| 具体实现（ConcreteImplementor） | 实现维度的具体类                       |

## 模式分类

桥接模式属于 **结构型模式**。

结构型模式关注的是**如何将类或对象组装成更大、更灵活的结构**，其指导思想是"组合优于继承"。桥接是这一思想最典型的体现：它把"通过继承组织多个变化维度"改为"通过组合连接两条独立的继承结构"，让结构在两个维度上都保持可扩展性。相比同样基于组合的适配器（事后消除接口不兼容），桥接是**事先的架构设计**，用于预防多维变化带来的结构僵化。

## 设计意图

GoF 给出的意图是：

> 将抽象部分与它的实现部分分离，使它们都可以独立地变化。

理解这句话的关键是"分离"：**不使用继承而使用组合来连接抽象与实现**。抽象维度（如"消息等级：普通/加急"）与实现维度（如"发送渠道：邮件/短信"）各自演化，互不知晓；桥接保证任意组合可用，新增维度成员时另一侧零修改。

## 解决的核心问题

- **多维度变化的类爆炸**：`NormalEmailMessage`、`NormalSmsMessage`、`UrgentEmailMessage`、`UrgentSmsMessage`……每新增一个等级或一个渠道，子类数量成倍增长。
- **继承导致的强耦合**：用继承组织多个变化维度时，任何一个维度的改动都会波及整棵继承树。
- **运行期切换实现**：同一个抽象对象可以在运行期换一个实现（换渠道、换驱动），继承做不到。
- **对实现细节的隔离**：抽象层不关心实现细节，便于并行开发、便于对实现维度做mock 测试。

## 适用场景

- 一个类存在**两个（或更多）独立变化的维度**，且不希望用多层继承把它们绑死。
- 不希望在抽象与实现之间写死绑定关系，希望**运行期可以切换实现**。
- 图形/驱动类场景：同一套图形抽象（形状）要在多个平台（绘制实现）上运行。
- 需要**跨平台/跨渠道/跨存储引擎**的分层架构，如消息（等级 × 渠道）、报表（格式 × 输出目标）。
- 希望抽象层与实现层由不同团队并行开发、各自演进。
- 想用组合替代继承来组织"体系结构型"复用，避免继承层次过深。

## 实现原理

关键角色的协作机制：

1. **Implementor** 只声明最基本、最细粒度的操作（如 `send(text)`），不包含高层业务语义；
2. **Abstraction** 持有 `Implementor` 引用（这就是"桥"），定义面向客户端的完整行为（如 `send(content)` 含格式化语义），把底层动作委托给实现；
3. **RefinedAbstraction** 通过构造函数注入具体实现，只负责自己维度（如消息等级）的差异化逻辑；
4. 客户端自由组装：`new UrgentMessage(new SmsChannel())`，两个维度互不感知。

要点说明：

| 要点       | 说明                                                         |
| -------- | ---------------------------------------------------------- |
| 桥在哪里     | Abstraction 中 `protected final Implementor channel` 这个引用即桥 |
| 两个维度如何扩展 | 等级维度新增子类 / 渠道维度新增实现类，互不影响                                  |
| 数量对比     | M 个等级 × N 个渠道：继承需 `M×N` 个类，桥接只需 `M+N` 个类                   |
| 粒度原则     | Implementor 接口应尽量"小而底"，避免实现类背上抽象层语义                        |

## UML 类图说明

```mermaid
classDiagram
    class MessageChannel {
        <<interface>>
        +send(text: String) void
    }
    class EmailChannel {
        +send(text: String) void
    }
    class SmsChannel {
        +send(text: String) void
    }
    class AbstractMessage {
        <<abstract>>
        #channel: MessageChannel
        +send(content: String)* void
    }
    class NormalMessage {
        +send(content: String) void
    }
    class UrgentMessage {
        +send(content: String) void
    }
    class BridgeDemo

    MessageChannel <|.. EmailChannel
    MessageChannel <|.. SmsChannel
    AbstractMessage o--> MessageChannel : 桥（组合实现）
    AbstractMessage <|-- NormalMessage
    AbstractMessage <|-- UrgentMessage
    BridgeDemo ..> AbstractMessage : 客户端自由组装两个维度
```

- **MessageChannel（Implementor）**：实现维度接口——"发送渠道"，只声明最底层的 `send(text)`。
- **EmailChannel / SmsChannel（ConcreteImplementor）**：两种具体渠道，代表实现维度的变化。
- **AbstractMessage（Abstraction）**：抽象维度基类，`channel` 字段就是连接两个维度的桥；`send()` 声明为抽象方法，把格式化语义留给子类，把底层发送委托给 `channel`。
- **NormalMessage / UrgentMessage（RefinedAbstraction）**：等级维度上的两种变化，只关心如何组织消息内容。
- **BridgeDemo（Client）**：通过构造函数把任一渠道注入任一等级，`2×2=4` 种组合无需写 4 个类。

## 代码示例解析

场景：消息系统有两个独立变化维度——**消息等级**（普通/加急）与**发送渠道**（邮件/短信）。

首先是实现维度（渠道）：

```java
/**
 * 实现类角色（Implementor）：消息发送渠道的抽象接口。
 * 该维度独立于消息类型维度，可自由扩展。
 */
public interface MessageChannel {
    void send(String text);
}

public class EmailChannel implements MessageChannel {
    @Override
    public void send(String text) {
        System.out.println("[邮件渠道] " + text);
    }
}

public class SmsChannel implements MessageChannel {
    @Override
    public void send(String text) {
        System.out.println("[短信渠道] " + text);
    }
}
```

**解析**：渠道接口刻意保持"小而底层"——只接收格式化完成的文本，不含任何等级语义。新增"钉钉渠道""Webhook 渠道"只需各加一个类。

抽象维度与"桥"：

```java
/**
 * 抽象角色（Abstraction）：持有渠道引用（即"桥"），把发送委托给渠道。
 */
public abstract class AbstractMessage {
    protected final MessageChannel channel;   // 桥

    protected AbstractMessage(MessageChannel channel) {
        this.channel = channel;
    }

    public abstract void send(String content);
}

public class NormalMessage extends AbstractMessage {
    public NormalMessage(MessageChannel channel) {
        super(channel);
    }

    @Override
    public void send(String content) {
        channel.send("【普通】" + content);   // 组织内容后委托给渠道
    }
}

public class UrgentMessage extends AbstractMessage {
    public UrgentMessage(MessageChannel channel) {
        super(channel);
    }

    @Override
    public void send(String content) {
        channel.send("【加急】" + content + "（请立即处理）");
    }
}
```

**解析**：等级类只做"等级语义"这一件事（加前缀、加提示语），发送动作全部委托给注入的渠道。`super(channel)` 完成架桥，等级与渠道从此互不知晓。

客户端自由组装：

```java
public class BridgeDemo {
    public static void main(String[] args) {
        MessageChannel email = new EmailChannel();
        MessageChannel sms = new SmsChannel();

        new NormalMessage(email).send("数据库备份完成");    // 普通 + 邮件
        new NormalMessage(sms).send("数据库备份完成");      // 普通 + 短信
        new UrgentMessage(email).send("磁盘占用超过 90%");  // 加急 + 邮件
        new UrgentMessage(sms).send("磁盘占用超过 90%");    // 加急 + 短信

        // 运行期切换渠道
        AbstractMessage msg = new UrgentMessage(new EmailChannel());
        msg.send("主库心跳丢失");
    }
}
```

**解析**：4 种组合全部由 `2+2=4` 个类组装而成；若再新增"特级消息"和"钉钉渠道"，继承方案需要新增 `2×1+3×1=…` 共 5 个组合类，桥接方案只需新增 2 个类。运行输出：

```text
[邮件渠道] 【普通】数据库备份完成
[短信渠道] 【普通】数据库备份完成
[邮件渠道] 【加急】磁盘占用超过 90%（请立即处理）
[短信渠道] 【加急】磁盘占用超过 90%（请立即处理）
```

## 优缺点分析

| 优点                             | 缺点                                   |
| ------------------------------ | ------------------------------------ |
| 消除多维度继承的类爆炸：`M×N` 个类降为 `M+N` 个 | 需要预先识别出独立变化的维度，设计不当反而增加复杂度           |
| 两个维度都符合开闭原则：任一侧扩展另一侧零改动        | 增加了对象间的一层间接性，理解成本上升                  |
| 运行期可切换实现，比继承灵活得多               | Implementor 接口的粒度需要精心拿捏，抽象不当会导致实现类臃肿 |
| 抽象与实现分离后可并行开发、便于对实现维度做独立单测     | 对于只有单一变化维度的场景是"过度设计"                 |

## 与其他模式的对比

| 对比维度           | 桥接（Bridge）                                | 适配器（Adapter）           | 策略（Strategy）                  |
| -------------- | ----------------------------------------- | ---------------------- | ----------------------------- |
| 出现时机           | **事前**架构设计，预防多维变化                         | **事后**补救两个既有接口的不兼容     | 事前设计，封装可替换的算法                 |
| 关注点            | 分离两个**结构维度**，均长期演化                        | 只做接口翻译，不增加功能           | 只切换**单一行为**，Context 结构不变      |
| 结构             | Abstraction 持有 Implementor 的稳定组合，两侧都是继承结构 | Adapter 包裹一个固定 Adaptee | Context 持有一个 Strategy 引用      |
| 与桥bridge 最易混淆处 | ——                                        | 形似"连接两个层次"但无独立维度演化意图   | 形似"抽象持实现"，但策略维度通常只有一个、可运行期热切换 |

**桥接 vs 适配器**：适配器解决"接口已经不兼容、让它兼容"；桥接解决"预见到两个维度都要变、提前解耦"。适配器常用在重构期，桥接常用在架构期。

**桥接 vs 策略**：结构几乎相同（都是抽象持有接口引用并委托），区别在于意图——策略是**行为替换**（一个 Context 通常同时只挂一个策略，且维度只有一个），桥接是**结构分离**（两个维度各自都是长期扩展的继承结构）。

## 实际业务应用案例

1. **JDBC 驱动体系**：`java.sql.Connection` / `Statement` / `ResultSet` 是抽象维度的接口，各数据库厂商驱动（`MySQLDriver`、`OracleDriver` 返回的底层实现）是实现维度。应用面向 JDBC 接口编程，切换数据库只需换驱动 Jar——这正是"抽象与实现分离、桥接组合"的经典应用。

2. **SLF4J + Logback/Log4j2**：`org.slf4j.Logger` 是统一的日志抽象（Abstraction），具体输出能力由绑定实现（`slf4j-log4j12`、`logback-classic`、`slf4j-simple`）提供；抽象层持有底层 `ILoggerFactory` 实现的引用，运行期按 classpath 绑定。日志门面体系同时用到外观与桥接思想。

3. **消息中心 / 通知系统**：典型的业务场景——告警平台需按"告警等级"（提示/警告/严重）与"通知渠道"（邮件/短信/钉钉/Webhook）自由组合，还要支持"等级-渠道路由矩阵"（严重告警才允许短信）。用桥接组织两个维度后，新增渠道对告警模块零侵入；类似的还有"报表导出"（格式 × 目标）与"支付"（支付方式 × 签名/通信实现）等中台能力。
