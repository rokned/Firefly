---
slug: design-pattern-17-mediator
title: 中介者模式（Mediator）
description: 用一个中介对象封装一系列对象的交互，将网状依赖收敛为星型结构，降低对象间的耦合。
published: 2025-12-20
updated: 2025-12-20
tags:
  - 设计模式
  - Java
category: 设计模式
draft: false
---

# 中介者模式（Mediator）

## 模式定义与核心概念

中介者模式（Mediator Pattern）是一种行为型设计模式，它用一个**中介对象封装一系列对象的交互**，使各对象不需要显式地相互引用，从而使其**耦合松散**，并且可以**独立地改变它们之间的交互**。

理解中介者的三个关键词：

- **交互集中化**：对象之间不再直接通信，所有交互都经过中介者转发/协调。
- **网状变星型**：N 个对象两两交互的复杂网状依赖（O(N²) 条关系），收敛为每个对象只依赖中介者的星型结构（O(N) 条关系）。
- **同事互不知晓**：每个对象（GoF 中称为"同事 Colleague"）只认识中介者，不持有任何其他同事的引用——新增同事无需修改任何已有同事。

现实类比：塔台与飞机。飞机之间不直接对话，全部通过塔台协调起降；Tower 是中介者，每架飞机是同事。又比如机场调度：若让每架飞机与所有其他飞机协商跑道，通信关系会爆炸；引入塔台后，每架飞机只和塔台说话。

## 模式分类

中介者模式属于 GoF 23 种设计模式中的**行为型模式**。

行为型模式关注的是**对象之间的职责分配与通信方式**，回答"对象之间如何交互、谁负责什么"。中介者模式在行为上的贡献是：把"多个对象之间如何协作"这一职责从各对象内部**抽离到一个专职协调者**身上，使交互逻辑可以独立于参与交互的对象而演化。

行为型模式共 11 个：责任链、命令、解释器、迭代器、中介者、备忘录、观察者、状态、策略、模板方法、访问者。

## 设计意图

GoF 对中介者模式的意图表述为：

> 用一个中介对象来封装一系列的对象交互。中介者使各对象不需要显式地相互引用，从而使其耦合松散，而且可以独立地改变它们之间的交互。

换句话说，当"一组对象以定义良好但复杂的方式进行通信"时，把这套通信规则**集中收敛到一个对象**里，参与者退化为只会"向中介者发消息、被中介者回调"的简单角色。

## 解决的核心问题

- **依赖关系爆炸**：系统内对象互相持有引用，任何新增/删除对象都要改动所有相关对象，关系呈网状蔓延。
- **交互逻辑分散**：协作规则散落在各个对象内部，改一条业务规则要在多个类里同时打补丁，极易遗漏。
- **对象难以复用**：对象 A 硬编码了"要通知 B 和 C"，换到没有 B/C 的场景就无法复用。
- **单元测试困难**：被测对象直接 new 出一堆同事，测试时无法隔离依赖。

## 适用场景

- **GUI 组件联动**：表单中"国家下拉框变了，省份下拉框要跟着变，省份变了邮费要重算"——组件间的联动规则交给表单中介者统一协调。
- **聊天室 / 即时通讯**：用户发消息，服务器（中介者）决定转发给房间内哪些人；用户之间互不持有引用。
- **MVC 中的 Controller**：Model 与 View 不直接通信，Controller 充当中介协调二者。
- **飞机/机场塔台调度、交易撮合系统**：多方参与但规则统一，撮合引擎作为中介。
- **对话框/向导中一堆控件的表单校验**：中介者持有"整体校验规则"，各控件只上报自己的变化。
- **微服务编排（Saga、服务网格控制面）**：跨服务流程的步骤协调收敛到编排器。

## 实现原理

中介者模式的关键角色与协作机制：

| 角色 | 职责 |
| ---- | ---- |
| Mediator（抽象中介者） | 定义与同事对象通信的接口（如注册同事、转发消息） |
| ConcreteMediator（具体中介者） | 实现协调逻辑：持有同事列表，决定消息如何路由、状态如何联动 |
| Colleague（抽象同事） | 持有对中介者的引用，定义同事的公共行为 |
| ConcreteColleague（具体同事） | 只与中介者通信：要发消息找中介者，被中介者回调时响应 |
| Client（客户端） | 创建中介者与同事，把同事注册到中介者 |

要点说明：

1. **同事只持有中介者**：`Colleague` 中唯一的依赖就是 `Mediator` 引用——这是解耦的落点。
2. **中介者持有所有同事**：与同事的"单边依赖"相反，中介者需要知道所有参与者（双向星型结构）。
3. **回调机制**：中介者把消息回传给目标同事的 `receive()`，同事被动响应。
4. **开闭原则的收益**：新增一个同事类，只需实现抽象同事并注册到中介者，所有既有同事零改动。
5. **代价提示**：交互规则越复杂，中介者越庞大，可能演化为"上帝对象"——需要按业务域拆分中介者。

## UML 类图说明

```mermaid
classDiagram
    class MediatorDemo {
        +main(args: String[]) void
    }
    class ChatMediator {
        <<interface>>
        +registerUser(user: User) void
        +sendMessage(message: String, sender: User) void
    }
    class ChatRoom {
        -users: List~User~
        +registerUser(user: User) void
        +sendMessage(message: String, sender: User) void
    }
    class User {
        <<abstract>>
        #mediator: ChatMediator
        #name: String
        +User(mediator: ChatMediator, name: String)
        +getName() String
        +send(message: String)* void
        +receive(message: String)* void
    }
    class ChatUser {
        +ChatUser(mediator: ChatMediator, name: String)
        +send(message: String) void
        +receive(message: String) void
    }

    ChatMediator <|.. ChatRoom : 实现
    User <|-- ChatUser : 继承
    ChatUser --> ChatMediator : 只依赖中介者
    ChatRoom o-- User : 持有并回调所有同事
    MediatorDemo ..> ChatRoom : 组装
    MediatorDemo ..> ChatUser : 组装
```

逐角色解释：

- **`ChatMediator`（抽象中介者）**：定义"注册用户"与"转发消息"两个协调接口，是所有同事的唯一通信入口。
- **`ChatRoom`（具体中介者）**：维护 `users` 列表，实现消息路由——遍历列表、跳过发送者、回传给其余所有人。路由规则集中在这一个类里。
- **`User`（抽象同事）**：持有 `mediator` 引用与昵称，声明 `send`/`receive` 抽象行为。
- **`ChatUser`（具体同事）**：`send()` 只是把消息交给中介者，自己不关心发给谁；`receive()` 是被中介者回调的接收端。
- **`MediatorDemo`（客户端）**：创建中介者、创建同事并注册，之后驱动消息交互——可以看到客户端也从不直接操作"某用户发给另一用户"。

## 代码示例解析

以"聊天室"为场景：用户发消息，全部经聊天室中介者转发。

**抽象中介者与抽象同事：**

```java
/**
 * 抽象中介者（Mediator）
 * 同事对象只认识中介者，不认识其他同事。
 */
public interface ChatMediator {
    /** 同事对象注册：把用户加入聊天室 */
    void registerUser(User user);

    /** 核心转发方法：把消息从发送者转发给聊天室内的其他用户 */
    void sendMessage(String message, User sender);
}

/**
 * 抽象同事类（Colleague）
 * 持有对中介者的引用，所有与其他同事的交互都通过中介者完成。
 */
public abstract class User {
    /** 对中介者（聊天室）的唯一依赖 */
    protected ChatMediator mediator;
    /** 用户昵称 */
    protected String name;

    public User(ChatMediator mediator, String name) {
        this.mediator = mediator;
        this.name = name;
    }

    public String getName() {
        return name;
    }

    /** 发送消息：委托给中介者转发，自己不关心具体发给谁 */
    public abstract void send(String message);

    /** 接收消息：由中介者回调，展示收到的内容 */
    public abstract void receive(String message);
}
```

**具体中介者**：路由规则集中在此，不散落在任何用户类中。

```java
import java.util.ArrayList;
import java.util.List;

/**
 * 具体中介者：维护注册用户列表，负责消息路由。
 */
public class ChatRoom implements ChatMediator {
    /** 注册到聊天室的所有用户（同事对象） */
    private final List<User> users = new ArrayList<>();

    @Override
    public void registerUser(User user) {
        if (!users.contains(user)) {
            users.add(user);
            System.out.println("[聊天室] " + user.getName() + " 加入了聊天室");
        }
    }

    /** 核心转发逻辑：遍历用户列表，把消息转发给除发送者之外的所有人 */
    @Override
    public void sendMessage(String message, User sender) {
        for (User user : users) {
            if (user != sender) {           // 不把消息回发给发送者自己
                user.receive(message);      // 回调同事的接收方法
            }
        }
    }
}
```

**具体同事与客户端**：

```java
/**
 * 具体同事：发送与接收行为都依赖中介者协调。
 */
public class ChatUser extends User {
    public ChatUser(ChatMediator mediator, String name) {
        super(mediator, name);
    }

    /** 发消息给聊天室，具体路由逻辑全部交给中介者 */
    @Override
    public void send(String message) {
        System.out.println("[" + name + "] 发送消息：" + message);
        mediator.sendMessage(message, this);
    }

    /** 收到其他用户经由中介者转发来的消息 */
    @Override
    public void receive(String message) {
        System.out.println("    [" + name + "] 收到消息：" + message);
    }
}

/**
 * 客户端：用户之间不直接通信，全部消息经聊天室中介者转发。
 */
public class MediatorDemo {
    public static void main(String[] args) {
        ChatMediator chatRoom = new ChatRoom();          // 1. 创建中介者

        User alice = new ChatUser(chatRoom, "Alice");    // 2. 同事只依赖中介者
        User bob = new ChatUser(chatRoom, "Bob");
        User carol = new ChatUser(chatRoom, "Carol");

        chatRoom.registerUser(alice);                    // 3. 注册进聊天室
        chatRoom.registerUser(bob);
        chatRoom.registerUser(carol);

        alice.send("大家好，我刚到！");                   // 4. 消息由中介者路由
        bob.send("欢迎 Alice！");
        carol.send("自我介绍一下吧~");
    }
}
```

运行输出（节选）：

```text
[Alice] 发送消息：大家好，我刚到！
    [Bob] 收到消息：大家好，我刚到！
    [Carol] 收到消息：大家好，我刚到！
```

解析：

- **星型依赖**：`ChatUser` 只有 `mediator` 一个字段，三个用户之间零引用；若把用户数从 3 扩到 300，用户类一行都不用改。
- **规则集中**："不回发给发送者自己"这条规则写在 `ChatRoom.sendMessage()` 一处，若将来要支持"私聊/禁言/敏感词过滤"，只改中介者即可。
- **双向协作**：`send()` 是"同事 → 中介者"，`receive()` 是"中介者 → 同事"，两者共同构成一次完整交互。
- **可测试性**：mock 一个 `ChatMediator` 即可单独测试 `ChatUser` 的发送/接收行为。

## 优缺点分析

优点：

1. **解耦同事对象**：网状依赖收敛为星型，同事之间互不知晓，可独立开发、独立复用、独立测试。
2. **交互规则集中可维护**：一条协作规则只在一个地方修改，避免了"散弹式修改"。
3. **符合开闭原则**：新增同事（如聊天室新进一个"机器人用户"）只需注册进中介者，既有类零改动。

缺点：

1. **中介者可能成为上帝对象**：所有交互逻辑都汇聚于此，随着规则膨胀，中介者本身变得巨大难维护，甚至比原来的网状结构更糟。
2. **中介者单点**：它持有全部同事、承担全部协调，职责和复杂度都高度集中（也因此通常需要按业务域拆分多个中介者）。
3. **增加了一层间接**：一次交互多经过一跳转发，链路变长，问题排查时调用栈更绕。

## 与其他模式的对比

| 对比项 | 中介者模式 | 观察者模式 | 外观模式 |
| ---- | ---- | ---- | ---- |
| 意图 | 协调**多个平等对象之间**的双向交互 | **一对多**的单向依赖通知 | 为子系统提供**统一的简化入口** |
| 通信方向 | 双向（同事↔中介者互相调用） | 单向（主题→观察者广播） | 单向（客户端→外观→子系统） |
| 参与方关系 | 同事相互平等，中介者居中协调 | 主题与观察者是一对多订阅关系 | 外观与子系统是一对多的封装关系 |
| 是否感知彼此 | 同事互不感知，只感知中介者 | 观察者只感知主题；主题通常不关心观察者是谁 | 子系统完全不知道外观存在 |
| 典型场景 | 聊天室、GUI 组件联动、MVC Controller | 事件监听、消息广播 | 给复杂模块提供易用 API |

其他相关区别：

- **中介者 vs 观察者**：两者常被合用——中介者内部可以用观察者机制实现"状态变化通知"。区别在于意图：中介者强调"平等同事之间的协作仲裁"，观察者强调"订阅/广播的一对多解耦"。
- **中介者 vs 外观**：外观是"客户端→子系统"的单向简化包装，子系统之间没有协作；中介者面对的是子系统**内部相互协作**的多个对象，且交互是双向的。

## 实际业务应用案例

1. **聊天室 / IM 服务**：服务端为每个房间维护成员列表，用户消息统一由服务端路由（单聊、群聊、禁言、敏感词过滤都是服务端这一"中介者"的职责）；客户端用户之间从不直连。
2. **MVC 中的 Controller**：Spring MVC 里 Controller 是 Model 与 View 之间的中介者——View 的事件经 Controller 调用 Model，Model 的变化又经 Controller 回填 View，两者不直接引用。
3. **Spring ApplicationContext / 事件广播**：容器是 Bean 之间协作的中介：Bean 之间不直接 new 或持有引用，而是把装配与依赖关系全部交给容器协调；`ApplicationEventPublisher` + `@EventListener` 在其上叠加了一对多的事件广播。
4. **GUI 框架的 Dialog / Form**：SWT 的 `Display`、传统桌面开发的"Form 事件协调器"都是中介者：几十个控件联动（勾选禁用另一个、下拉变化刷新表格）的规则集中在 Form 类，控件间互不引用。
