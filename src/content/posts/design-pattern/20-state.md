---
slug: design-pattern-20-state
title: 状态模式（State）
description: 把对象的行为封装进独立状态对象，运行时通过切换状态对象来改变对象的行为。
published: 2026-01-25
updated: 2026-01-25
tags:
  - 设计模式
  - Java
category: 设计模式
draft: false
---

# 状态模式（State）

## 模式定义与核心概念

状态模式（State Pattern）是一种行为型设计模式，它允许一个对象在其**内部状态改变时改变它的行为**，对象看起来就好像**修改了它的类**。

理解状态模式的三个关键词：

- **行为随状态而变**：同一个方法调用，在不同状态下产生完全不同的响应——"能不能做、做了会发生什么"由当前状态决定。
- **状态即对象**：把每种状态封装成一个类，该状态下所有合法行为与迁移规则都写在这个类里。
- **伪装修改了类**：客户端看到的还是同一个对象、同一个方法签名，但背后真正干活的状态对象换了，于是行为"看似"彻底变了——本质是**用多态替代条件分支**。

现实类比：手机铃声。会议模式下（状态 A）来电静音，户外模式下（状态 B）来电响铃最大——"来电"是同一个事件（方法调用），但响应完全不同，因为手机当前持有的"模式对象"不同。又比如电梯：上行状态只响应"上"按键，下行状态只响应"下"。

## 模式分类

状态模式属于 GoF 23 种设计模式中的**行为型模式**。

行为型模式关注的是**对象之间的职责分配与通信方式**，回答"对象之间如何交互、谁负责什么"。状态模式在行为上的贡献是：把"状态相关的行为"**从上下文对象中剥离出来分散到各个状态类**，让"状态判定+行为选择"从一长串 if/else 变成一次多态分派，行为职责的分布从此清晰可维护。

行为型模式共 11 个：责任链、命令、解释器、迭代器、中介者、备忘录、观察者、状态、策略、模板方法、访问者。

## 设计意图

GoF 对状态模式的意图表述为：

> 允许一个对象在其内部状态改变时改变它的行为。对象看起来似乎修改了它的类。

换句话说，就是把"**当前处于什么状态、该状态允许什么操作、操作后跳到哪个状态**"这整套规则，从上下文类的 if/else 里搬进一个**专职状态对象体系**，让上下文看起来"随状态变身"。

## 解决的核心问题

- **巨型条件分支**：订单、审批流、游戏角色这类对象有大量状态分支——每个方法开头都是 `if (state == A) ... else if (state == B) ...`，分支随状态数与方法数相乘爆炸，改一处要检查所有分支。
- **状态迁移规则分散**：合法迁移（待支付→已支付→已发货→已完成）的规则散落在各个方法里，没人能一眼看全整个状态机，容易写出"非法迁移"的代码。
- **新增状态成本高**：加一个新状态（如"已取消"），要打开所有含状态判断的方法逐个修改，违反开闭原则。
- **状态相关的字段蔓延**：不同状态关心的字段不同，堆在同一个类里，字段语义含混。

## 适用场景

- **订单/工单/审批流状态机**：待支付→已支付→已发货→已完成（以及取消/退款分支），每个状态允许的操作集合固定、迁移路径明确。
- **游戏角色/怪物行为**：同一个"攻击"指令，无敌/隐身/正常状态下打出的效果不同；怪物巡逻/追击/返回三种状态切换控制不同 AI 行为。
- **线程生命周期管理**：新建→就绪→运行→阻塞→终止，不同状态下 `start()` / `sleep()` 等调用的合法性完全不同（`Thread` 类抛 `IllegalThreadStateException` 正是状态检查的体现）。
- **网关/网络连接管理**：TCP 连接的 LISTEN / ESTABLISHED / CLOSED 等状态下，对同一类报文的处理逻辑截然不同。
- **审批/权限流程**：草稿态只能编辑、审批中只能查看、已发布只能归档——"编辑""提交"等按钮的可用性随状态流转。
- **售货机/电梯/红绿灯控制**：按键响应取决于设备当前所处阶段，是嵌入式与教学场景的经典案例。

## 实现原理

状态模式的关键角色与协作机制：

| 角色 | 职责 |
| ---- | ---- |
| State（抽象状态） | 声明所有状态下可被触发的行为接口，是状态机的"操作集" |
| ConcreteState（具体状态） | 实现该状态下的具体行为；行为满足条件时，通过 context 迁移到下一个状态 |
| Context（上下文/环境） | 持有当前状态对象；把客户端请求**原样委托**给当前状态对象处理 |
| Client（客户端） | 始终调用 Context 的同一套方法，不感知内部状态切换 |

要点说明：

1. **委托即多态分派**：Context 的方法体只有一行 `state.xxx(this)`——行为差异全部由状态对象的多态实现决定，条件判断彻底消失。
2. **谁触发迁移**：常见两种——状态对象自己执行完动作后调用 `context.setState(new 下一状态())`（本例采用，迁移规则内聚在状态里）；或由 Context/独立状态机配置迁移表统一驱动。
3. **状态可共享**：各具体状态通常是无字段的，可做成单例共享（本例为演示清晰每次 new，实际工程建议单例化减少对象分配）。
4. **终态约束**：终态（如"已完成"）的所有方法都实现为"拒绝"，天然防止越过状态机末端的非法操作。
5. **与策略的结构同构**：Context 持有 State 的结构与 Strategy 完全一致，差别在意图——见后文对比章节。

## UML 类图说明

```mermaid
classDiagram
    class StateDemo {
        +main(args: String[]) void
    }
    class OrderState {
        <<interface>>
        +getName() String
        +pay(context: OrderContext) void
        +ship(context: OrderContext) void
        +confirmReceive(context: OrderContext) void
    }
    class OrderContext {
        -state: OrderState
        -orderNo: String
        +OrderContext(orderNo: String)
        +getState() OrderState
        +setState(state: OrderState) void
        +pay() void
        +ship() void
        +confirmReceive() void
    }
    class UnpaidState {
        +getName() String
        +pay(context: OrderContext) void
        +ship(context: OrderContext) void
        +confirmReceive(context: OrderContext) void
    }
    class PaidState {
        +getName() String
        +pay(context: OrderContext) void
        +ship(context: OrderContext) void
        +confirmReceive(context: OrderContext) void
    }
    class ShippedState {
        +getName() String
        +pay(context: OrderContext) void
        +ship(context: OrderContext) void
        +confirmReceive(context: OrderContext) void
    }
    class CompletedState {
        +getName() String
        +pay(context: OrderContext) void
        +ship(context: OrderContext) void
        +confirmReceive(context: OrderContext) void
    }

    OrderState <|.. UnpaidState : 实现
    OrderState <|.. PaidState : 实现
    OrderState <|.. ShippedState : 实现
    OrderState <|.. CompletedState : 实现
    OrderContext o-- OrderState : 持有当前状态（多态分派）
    UnpaidState ..> PaidState : pay 后迁移
    PaidState ..> ShippedState : ship 后迁移
    ShippedState ..> CompletedState : confirmReceive 后迁移
    StateDemo ..> OrderContext : 驱动状态流转
```

逐角色解释：

- **`OrderState`（抽象状态）**：把订单的全部操作（支付/发货/确认收货）抽象成接口——每个状态都要对每个操作给出"执行或拒绝"的答复，这是状态机的操作集。
- **`UnpaidState`（待支付）**：只允许"支付"，`pay()` 执行后把 Context 迁移到"已支付"；发货/收货直接拒绝。
- **`PaidState`（已支付）**：只允许"发货"，重复支付被拒绝；发货后迁移到"已发货"。
- **`ShippedState`（已发货）**：只允许"确认收货"，确认后迁移到"已完成"。
- **`CompletedState`（已完成，终态）**：所有操作一律拒绝，体现状态机终态约束。
- **`OrderContext`（上下文）**：持有当前状态与订单号，`pay()`/`ship()`/`confirmReceive()` 三个方法都只有一行 `state.xxx(this)`——把 `this` 传给状态，是为了让状态对象能回调 `context.setState()` 完成迁移。
- **`StateDemo`（客户端）**：只调用 Context 的同一套方法，从不关心"现在是什么状态、该调哪个"——这正是状态模式要带给客户端的体验。

## 代码示例解析

以"订单状态机"为场景：待支付→已支付→已发货→已完成，演示同一方法在不同状态下的不同响应。

**抽象状态与具体状态（待支付）：**

```java
/**
 * 抽象状态（State）
 * 订单状态机统一接口：把“每个状态下允许做什么”抽象成方法。
 * 具体状态各自实现这些方法，行为差异完全由当前状态对象决定。
 */
public interface OrderState {
    /** 当前状态的名称（用于打印） */
    String getName();

    /** 支付：不同状态下的响应不同 */
    void pay(OrderContext context);

    /** 发货：不同状态下的响应不同 */
    void ship(OrderContext context);

    /** 确认收货：不同状态下的响应不同 */
    void confirmReceive(OrderContext context);
}

/**
 * 具体状态 A：待支付。
 * 只允许“支付”，发货/收货在当前状态下是非法操作。
 * 支付成功后把订单状态迁移到“已支付”。
 */
public class UnpaidState implements OrderState {
    @Override
    public String getName() {
        return "待支付";
    }

    @Override
    public void pay(OrderContext context) {
        System.out.println("[操作] 支付成功！");
        // 关键：状态迁移 -> 交给下一个状态对象
        context.setState(new PaidState());
    }

    @Override
    public void ship(OrderContext context) {
        System.out.println("[拒绝] 当前状态为【" + getName() + "】，不能发货，请先完成支付。");
    }

    @Override
    public void confirmReceive(OrderContext context) {
        System.out.println("[拒绝] 当前状态为【" + getName() + "】，不能确认收货。");
    }
}
```

**其余具体状态（已支付 / 已发货 / 已完成）：**

```java
/**
 * 已支付：只允许“发货”，发货成功后迁移到“已发货”。
 */
public class PaidState implements OrderState {
    @Override
    public String getName() { return "已支付"; }

    @Override
    public void pay(OrderContext context) {
        System.out.println("[拒绝] 当前状态为【" + getName() + "】，订单已支付，无需重复支付。");
    }

    @Override
    public void ship(OrderContext context) {
        System.out.println("[操作] 商家已发货！");
        context.setState(new ShippedState());
    }

    @Override
    public void confirmReceive(OrderContext context) {
        System.out.println("[拒绝] 当前状态为【" + getName() + "】，商品尚未发货，不能确认收货。");
    }
}

/**
 * 已发货：只允许“确认收货”，确认后迁移到“已完成”。
 */
public class ShippedState implements OrderState {
    @Override
    public String getName() { return "已发货"; }

    @Override
    public void confirmReceive(OrderContext context) {
        System.out.println("[操作] 买家确认收货，交易完成！");
        context.setState(new CompletedState());
    }
    // pay / ship 略，与 PaidState 同理拒绝重复操作
}

/**
 * 已完成（终态）：交易已结束，任何操作都被拒绝。
 */
public class CompletedState implements OrderState {
    @Override
    public String getName() { return "已完成"; }
    // pay / ship / confirmReceive 全部实现为拒绝
}
```

**上下文与客户端：**

```java
/**
 * 环境类（Context）：持有当前状态对象，把客户端的请求委托给该状态处理。
 * 客户端调用时完全不用关心“当前处于哪个状态”——
 * 这正是状态模式消除 if/else 判断的核心。
 */
public class OrderContext {
    /** 当前订单状态（多态核心：决定当前行为） */
    private OrderState state;
    /** 订单号 */
    private final String orderNo;

    public OrderContext(String orderNo) {
        this.orderNo = orderNo;
        this.state = new UnpaidState();   // 初始状态：待支付
        System.out.println("[订单 " + orderNo + "] 创建成功，当前状态：【" + state.getName() + "】");
    }

    /** 状态迁移：由具体状态在满足条件时调用 */
    void setState(OrderState state) {
        this.state = state;
        System.out.println("[订单 " + orderNo + "] 状态变更为：【" + state.getName() + "】");
    }

    /** 支付请求：委托给当前状态对象 */
    public void pay()   { state.pay(this); }

    /** 发货请求：委托给当前状态对象 */
    public void ship()  { state.ship(this); }

    /** 确认收货请求：委托给当前状态对象 */
    public void confirmReceive() { state.confirmReceive(this); }
}

/**
 * 客户端：客户端每次调用的都是同样的方法，
 * 但不同阶段下能否执行、执行后迁移到哪个状态，全由状态对象自己决定。
 */
public class StateDemo {
    public static void main(String[] args) {
        OrderContext order = new OrderContext("SO-20261201-001"); // 初始：待支付

        order.ship();          // 待支付下发货 -> 拒绝
        order.pay();           // 支付 -> 已支付
        order.pay();           // 重复支付 -> 拒绝
        order.ship();          // 发货 -> 已发货
        order.confirmReceive(); // 确认收货 -> 已完成（终态）

        order.ship();          // 已完成后再发货 -> 拒绝
    }
}
```

运行输出：

```text
[订单 SO-20261201-001] 创建成功，当前状态：【待支付】
[拒绝] 当前状态为【待支付】，不能发货，请先完成支付。
[操作] 支付成功！
[订单 SO-20261201-001] 状态变更为：【已支付】
[拒绝] 当前状态为【已支付】，订单已支付，无需重复支付。
[操作] 商家已发货！
[订单 SO-20261201-001] 状态变更为：【已发货】
[操作] 买家确认收货，交易完成！
[订单 SO-20261201-001] 状态变更为：【已完成】
[拒绝] 当前状态为【已完成】，订单已完结，不能发货。
```

解析：

- **无一行 if/else**：`OrderContext.pay()` 等方法体只有一行 `state.pay(this)`——"支付到底做什么"由当前状态对象的多态实现决定，状态判断消失了。
- **迁移规则内聚**：`UnpaidState.pay()` 里写死"成功后去已支付"，`PaidState.ship()` 里写死"成功后去已发货"——每个状态的"出口规则"就在这个状态类里，一目了然。
- **终态天然安全**：`CompletedState` 把所有操作都实现为拒绝，客户端即使越权调用也不会产生脏数据。
- **传 `this` 的原因**：状态对象要触发迁移，必须能回调 `context.setState()`，所以每个状态方法都携带上下文参数。

## 优缺点分析

优点：

1. **消除巨型条件分支**：与"状态检查相关的 if/else"被多态分派取代，每个状态的行为集中在一个类里，定位修改一目了然。
2. **符合开闭原则**：新增状态（如"已取消"）只需新写一个状态类并在相关状态里接上迁移，既有状态几乎不动。
3. **状态机结构清晰**：合法操作与迁移路径内聚在各状态类中，"什么状态能做什么"可读可审，非法迁移在编译层面就有了约束点。

缺点：

1. **类的数量膨胀**：每种状态一个类，状态多时（复杂审批流十几种状态）系统中的小类大幅增加。
2. **迁移分散带来全局理解成本**：状态两两分散在各自类里，想一眼看清完整状态机全貌反而困难，通常需要额外绘制状态机图或引入配置式迁移表。
3. **简单场景过度设计**：状态少、迁移逻辑简单（两三个分支）时，直接用枚举 + switch 反而更简洁直观，上状态模式纯属"高射炮打蚊子"。

## 与其他模式的对比

| 对比项 | 状态模式 | 策略模式 |
| ---- | ---- | ---- |
| 意图 | 行为随**内部状态**变化，状态间有**迁移关系** | 行为由**外部选定**的算法决定，策略间**相互独立** |
| 状态/策略对象是否互通 | 状态对象知道彼此（可触发迁移到另一个状态） | 策略对象彼此完全不知晓，是平行可替换的算法族 |
| 谁决定切换 | 状态对象**自己**在动作完成后迁移（内部驱动） | 通常由**客户端或上下文**在创建时/运行中指定（外部驱动） |
| 客户端是否感知 | 不感知，只看到方法调用结果不同 | 常常感知并主动选择策略 |
| 典型场景 | 订单/工单状态机、连接生命周期 | 排序策略、支付方式选择 |

其他相关区别：

- **状态 vs 策略**：两者结构几乎同构（Context 持有一个可替换的行为对象），区别全在**语义**——状态模式关注"生命周期内的迁移"，策略模式关注"算法的可替换"。判断技巧：如果"执行完一个动作后要自动跳到另一个行为"，用状态；如果各行为平行可选、用完即换，用策略。
- **状态 vs 备忘录**：状态模式把"状态"封装为行为对象；备忘录把"状态"封装为可回存的数据快照。状态模式的状态是"当前所处阶段"，备忘录的备忘录是"过去某刻的完整数据"——两者协作时（工作流引擎）常见状态对象管理当前节点、备忘录支持节点回退。

## 实际业务应用案例

1. **电商订单状态机**：淘宝/京东的订单从"待付款→待发货→待收货→已完成/已关闭"，各状态允许的操作与迁移规则由专门的状态机（常配合状态表配置化，如 Spring StateMachine）统一管理，超时未付、取消、退款等分支也各是独立状态——状态模式是这类业务最直接的表达。
2. **Spring StateMachine / 工作流引擎（Activiti、Flowable）**：把节点定义为状态，节点流转规则声明式配置；每个节点绑定的行为（任务分配、超时催办、回退）就是状态模式+规则表的工业化实现，审批流的"驳回回到上一节点"进一步结合了备忘录思想。
3. **Java `Thread` 与 JSF 生命周期**：`Thread` 的 NEW / RUNNABLE / TERMINATED 状态由 JVM 维护，已启动的线程再次 `start()` 会抛 `IllegalThreadStateException`——这正是"状态决定操作合法性"的 JDK 级体现；JSF 的 Restore View → Apply Request → Render Response 六个生命周期阶段，每阶段对事件的处理逻辑完全不同，是 Web 框架中状态模式的经典应用。
