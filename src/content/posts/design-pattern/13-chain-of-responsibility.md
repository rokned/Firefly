---
slug: design-pattern-13-chain-of-responsibility
title: 职责链模式（Chain of Responsibility）
description: 将请求沿着处理者链逐级传递，直到链上某一节点处理它，实现发送者与接收者解耦。
published: 2025-11-01
updated: 2025-11-01
tags:
  - 设计模式
  - Java
category: 设计模式
draft: false
---

# 职责链模式（Chain of Responsibility）

## 模式定义与核心概念

职责链模式（Chain of Responsibility Pattern）是一种**行为型**设计模式：它让多个对象都有机会处理请求，将这些对象**连成一条链**，请求沿着链**逐级传递**，直到链上某一个对象处理它为止。

理解职责链的三个关键词：

- **链式结构**：每个处理者都持有对下一个处理者（后继者 successor）的引用，多个处理者串成一条链——本质是一条"运行时可重组的单向链表"。
- **逐级传递**：请求发出后，从链头开始流动；当前节点**能处理就处理，不能处理就交给下一个节点**，客户端无需关心最终由谁处理。
- **发送者与接收者解耦**：客户端只面向链头发起请求，既不知道链上有谁，也不关心处理细节——新增/删除/调换处理者都不影响客户端。

现实类比：公司请假审批。员工提交 1 天的请假，组长就能批；提交 5 天，组长批不了，自动流转到经理；经理批不了，再流转到总监。员工（发送者）只管提交申请，不需要知道最终是谁审批的——这条"审批流"就是职责链。

## 模式分类

职责链模式属于 GoF 23 种设计模式中的**行为型模式**。

行为型模式关注的是**对象之间的职责分配与通信方式**，回答"行为由谁承担、请求如何在对象间流动"。职责链模式在行为上的贡献是：把"谁来处理请求"这一决策**推迟到运行时**、**分散到多个节点**，用一条可配置的链代替硬编码的 if-else 判断，从而做到请求发送者与处理者的完全解耦。

行为型模式共 11 个：职责链、命令、解释器、迭代器、中介者、备忘录、观察者、状态、策略、模板方法、访问者。

## 设计意图

GoF 对职责链模式的意图表述为：

> 使多个对象都有机会处理请求，从而避免请求的发送者和接收者之间的耦合关系。将这些对象连成一条链，并沿着这条链传递该请求，直到有一个对象处理它为止。

这段话包含三层含义：

1. **多个对象机会均等**——处理权不再独占，链上每个节点都有机会接手请求。
2. **避免发送者与接收者耦合**——发送者不持有任何具体处理者的引用，接收者之间也只认识"自己的下一跳"。
3. **沿着链传递直到有人处理**——"传递直到处理"是默认约定；实际使用中也允许每个节点都处理一遍（如 Servlet Filter 的拦截链，全部节点依次执行）。

## 解决的核心问题

- **发送者不知道谁该处理**：请求的合理处理者未知或按条件动态变化，客户端不想（也不能）写一堆 if-else 去分派。
- **处理者集合需要动态变化**：审批流程经常调整（新增职级、调整额度），硬编码的分派逻辑每改一次就要动一次客户端代码。
- **一个请求需要按序经过多个节点**：如"鉴权 → 日志 → 业务处理"，各节点存在先后依赖，希望以声明式的方式编排。
- **希望消除条件分支的蔓延**：把 `if (type == A) ... else if (type == B) ...` 的分派逻辑改造为每个处理者"自我判断 + 自主传递"的链式结构。

## 适用场景

- **多级审批/审核流**：请假、报销、合同审批按金额/天数分级处理，超限自动上报。
- **Servlet Filter / Spring Interceptor 风格的请求拦截**：一个 HTTP 请求依次经过编码、鉴权、日志、限流等多个过滤器，每个过滤器只做一件事。
- **事件冒泡与消息分发**：GUI 事件沿组件树向上传递，直到被某个控件消费；Netty Pipeline 中入站事件沿 handler 链流动。
- **异常处理链**：`try-catch` 多层捕获、日志框架按 Appender 级别逐级尝试输出。
- **规则/风控引擎**：多条规则按优先级排列，命中即短路返回；全部不命中则走默认策略。
- **中间件架构**：Web 框架（Express、Koa、OkHttp Interceptor）把请求/响应处理组织成洋葱圈式的链。

## 实现原理

职责链模式的关键角色与协作机制：

| 角色                     | 职责                                             |
| ---------------------- | ---------------------------------------------- |
| Handler（抽象处理者）         | 定义处理请求的接口，并**持有后继者的引用**；通常提供"能处理则处理，否则转发"的模板逻辑 |
| ConcreteHandler（具体处理者） | 实现"是否处理"的判断条件与真正的处理动作；不能处理时把请求交给后继者            |
| Client（客户端）            | 组装链（或直接使用预先组装好的链），面向链头发起请求                     |

要点说明：

1. **链的组装在客户端**：处理者类只定义"接后继者"的能力，链的具体形态（谁连谁、什么顺序）由客户端在运行时拼装——同一批处理者可以按需重组成不同的链。
2. **自判断、自传递**：`canHandle()` 与 `doHandle()` 分离是常见手法——前者是"管辖权判断"（如天数上限），后者是"真正干活"。模板方法 `handleRequest()` 统一封装"判断 → 处理 → 转发"的流程，子类不必重复写转发逻辑。
3. **两种典型变体**：
   - **纯职责链**：请求要么被某节点处理，要么到链尾无人处理（本文 Demo 采用）；
   - **拦截式职责链**：每个节点都参与处理（前置/后置逻辑），全部节点依次执行（Servlet Filter、Spring Interceptor）。
4. **链尾要有兜底**：纯职责链到达链尾仍无人处理时，应给出明确结果（拒绝/默认处理），而不是静默丢弃请求。
5. **性能与可维护性**：链过长会拖慢请求传递，且调试时不易看出请求走到了哪一级——生产框架通常配合日志或调试开关记录传递路径。

## UML 类图说明

```mermaid
classDiagram
    class LeaveRequest {
        -name: String
        -days: int
        +getName() String
        +getDays() int
    }
    class Approver {
        <<abstract>>
        #name: String
        -successor: Approver
        +setSuccessor(successor: Approver) Approver
        +handleRequest(request: LeaveRequest) void
        #canHandle(request: LeaveRequest)* boolean
        #doHandle(request: LeaveRequest)* void
    }
    class TeamLeader {
        #canHandle(request) boolean
        #doHandle(request) void
    }
    class Manager {
        #canHandle(request) boolean
        #doHandle(request) void
    }
    class Director {
        #canHandle(request) boolean
        #doHandle(request) void
    }
    class ChainOfResponsibilityDemo {
        +main(args: String[]) void
    }

    Approver <|-- TeamLeader
    Approver <|-- Manager
    Approver <|-- Director
    Approver o-- Approver : successor 后继者
    Approver ..> LeaveRequest : 处理请求
    ChainOfResponsibilityDemo ..> Approver : 组装链并发起请求
```

逐角色解释：

- **`LeaveRequest`（请求对象）**：封装申请人姓名与请假天数，是沿链流动的"数据载荷"；审批权限判断依据 `days` 字段。
- **`Approver`（抽象处理者）**：核心角色。私有字段 `successor` 指向下一个处理者，`setSuccessor()` 用于组装链；公有模板方法 `handleRequest()` 统一实现"能处理则处理、否则转发、链尾兜底"，两个抽象方法把判断与动作下放给子类。
- **`TeamLeader`（组长）**：具体处理者，管辖权为 ≤1 天。
- **`Manager`（经理）**：具体处理者，管辖权为 ≤3 天。
- **`Director`（总监）**：具体处理者，管辖权为 ≤7 天；无后继者，链到此为止。
- **`ChainOfResponsibilityDemo`（客户端）**：创建三个审批者，调用 `setSuccessor()` 拼出"组长 → 经理 → 总监"的链，然后只面向链头（组长）提交申请。

## 代码示例解析

以"请假多级审批"为场景：组长批 1 天以内、经理批 3 天以内、总监批 7 天以内，超过 7 天无人能批。

首先是请求对象，它只是纯粹的数据载体，沿链流动：

```java
/**
 * 请假审批请求类
 *
 * 封装一次请假申请的信息：申请人姓名与请假天数。
 * 审批人根据天数判断自己是否有权处理该请求。
 */
public class LeaveRequest {

    /** 申请人姓名 */
    private final String name;
    /** 请假天数 */
    private final int days;

    public LeaveRequest(String name, int days) {
        this.name = name;
        this.days = days;
    }

    public String getName() {
        return name;
    }

    public int getDays() {
        return days;
    }

    @Override
    public String toString() {
        return "请假申请[申请人=" + name + ", 天数=" + days + "天]";
    }
}
```

`name` 与 `days` 均为 `final`，请求一旦创建就不可变——职责链上的节点可能"读"请求，但通常不应"改"请求。

接着是模式的灵魂——抽象处理者。它持有后继者引用，并用模板方法统一"判断 → 处理 → 转发 → 兜底"的流程：

```java
/**
 * 抽象审批者（Handler）角色
 *
 * 职责链模式的核心：每个处理者持有下一个处理者的引用，
 * 收到请求后先判断自己能否处理——能处理则处理，
 * 不能处理则把请求转发给后继者 successor。
 */
public abstract class Approver {

    /** 处理者名称（如：组长、经理、总监） */
    protected final String name;

    /** 下一个处理者（后继者），构成链表结构 */
    private Approver successor;

    protected Approver(String name) {
        this.name = name;
    }

    /**
     * 设置后继者，用于在客户端组装链
     */
    public Approver setSuccessor(Approver successor) {
        this.successor = successor;
        return successor;
    }

    /**
     * 处理请求的模板方法：能处理则处理，否则传递给后继者
     */
    public final void handleRequest(LeaveRequest request) {
        if (canHandle(request)) {
            doHandle(request);
        } else if (successor != null) {
            System.out.println(name + " 无权审批 " + request.getDays() + " 天，转交给 " + successor.name);
            successor.handleRequest(request);
        } else {
            System.out.println("没有任何审批者能处理该请求：" + request);
        }
    }

    /** 判断当前审批者是否有权处理该请求 */
    protected abstract boolean canHandle(LeaveRequest request);

    /** 真正执行审批动作 */
    protected abstract void doHandle(LeaveRequest request);
}
```

两处设计值得注意：`handleRequest()` 声明为 `final`，防止子类破坏"判断 → 转发"的既定流程；`canHandle()`（管辖权判断）与 `doHandle()`（审批动作）分离，子类各司其职，转发逻辑只写一份。

具体处理者只需回答"能不能"和"怎么批"两个问题，以下三个类结构完全一致，仅权限阈值不同：

```java
/**
 * 具体处理者：组长（只能审批 1 天以内的请假）
 */
public class TeamLeader extends Approver {

    public TeamLeader(String name) {
        super(name);
    }

    @Override
    protected boolean canHandle(LeaveRequest request) {
        return request.getDays() <= 1;
    }

    @Override
    protected void doHandle(LeaveRequest request) {
        System.out.println("组长[" + name + "] 审批通过：" + request);
    }
}

// Manager（经理）：canHandle 为 days <= 3
// Director（总监）：canHandle 为 days <= 7，代码结构同上，不再赘述
```

最后看客户端：组装链，然后只面向链头发起请求：

```java
public class ChainOfResponsibilityDemo {

    public static void main(String[] args) {
        // 1. 创建各级审批者
        Approver teamLeader = new TeamLeader("张组长");
        Approver manager = new Manager("李经理");
        Approver director = new Director("王总监");

        // 2. 组装职责链：组长 -> 经理 -> 总监
        teamLeader.setSuccessor(manager);
        manager.setSuccessor(director);

        // 3. 提交不同天数的请假申请
        LeaveRequest r1 = new LeaveRequest("小明", 1);   // 组长直接批
        teamLeader.handleRequest(r1);

        LeaveRequest r2 = new LeaveRequest("小红", 3);   // 组长 → 经理
        teamLeader.handleRequest(r2);

        LeaveRequest r3 = new LeaveRequest("小刚", 5);   // 组长 → 经理 → 总监
        teamLeader.handleRequest(r3);

        LeaveRequest r4 = new LeaveRequest("小王", 15);  // 链尾兜底：无人能批
        teamLeader.handleRequest(r4);
    }
}
```

运行输出：

```text
组长[张组长] 审批通过：请假申请[申请人=小明, 天数=1天]
----------------------------
张组长 无权审批 3 天，转交给 李经理
经理[李经理] 审批通过：请假申请[申请人=小红, 天数=3天]
----------------------------
张组长 无权审批 5 天，转交给 李经理
李经理 无权审批 5 天，转交给 王总监
总监[王总监] 审批通过：请假申请[申请人=小刚, 天数=5天]
----------------------------
张组长 无权审批 15 天，转交给 李经理
李经理 无权审批 15 天，转交给 王总监
没有任何审批者能处理该请求：请假申请[申请人=小王, 天数=15天]
```

从输出可以清晰看到请求沿链流动的轨迹：1 天停在第一级，3 天走到第二级，5 天走到第三级，15 天穿透整条链后由兜底逻辑明确拒绝。如果公司新增一个"副总裁"层级，只需再写一个 `Approver` 子类并接到链尾，客户端其余代码零改动。

## 优缺点分析

| 优点 | 说明 |
| ---- | ---- |
| 解耦发送者与处理者 | 客户端只认识链头，完全不知道链上有谁、请求会走到哪里 |
| 符合开闭原则/单一职责 | 新增处理者只需新增子类并接入链，无需改动任何既有代码；每个节点只负责一种判断与处理 |
| 链可动态重组 | 同一批处理者可在运行时按需拼装出不同的链（不同流程、不同优先级） |
| 增强指派灵活性 | 处理权随链动态传递，可在运行时改变"谁能处理"这一规则 |

| 缺点 | 说明 |
| ---- | ---- |
| 请求可能无人处理 | 纯职责链到达链尾仍无节点接手，若缺兜底逻辑请求会被静默丢弃 |
| 调试困难 | 请求在链上流动，出错时不易一眼看出卡在哪一级，需要依赖日志追踪 |
| 链过长影响性能 | 请求要经过多次"判断 + 转发"，节点越多开销越大 |
| 阅读成本 | 业务逻辑分散在各个处理者中，想看懂完整流程必须通读整条链 |

## 与其他模式的对比

| 对比项 | 职责链 | 策略 |
| ---- | ---- | ---- |
| 关注点 | 请求**由谁处理**（处理权沿链流动） | 请求**如何处理**（算法可替换） |
| 参与者数量 | 多个处理者**串联**协作 | 一个上下文**选一个**算法 |
| 是否短路 | 通常命中即停（纯职责链） | 一次只执行一个策略 |
| 客户端感知 | 只知道链头，不知道最终处理者 | 通常明确指定（或由条件选择）策略 |
| 典型实现 | Servlet Filter、Netty Pipeline | `Comparator`、支付渠道选择 |

职责链 vs 观察者：两者都能做到"发送者不认识接收者"。区别在于**传递路径**——职责链是**点对点单向传递**，请求逐跳流动且通常只被一个节点消费；观察者是**一点对多点广播**，一个事件同时通知所有订阅者，且互不感知顺序。此外职责链有明确的先后顺序语义，观察者则强调订阅关系的动态建立与解除。

职责链 vs 组合模式：组合模式常与职责链联用。GUI 的事件冒泡底层是组合树结构——事件先交给最内层节点，不处理则沿"父引用"逐级上抛，这条"链"其实是组合树的父路径。组合负责**结构**（整体-部分的树），职责链负责**行为**（请求沿结构的流动路线）。

## 实际业务应用案例

- **Servlet Filter / Spring Interceptor**：`javax.servlet.FilterChain` 是拦截式职责链的标准实现。HTTP 请求依次流过编码过滤器、登录校验过滤器、日志过滤器，每个 Filter 调用 `chain.doFilter()` 把控制权交给下一环；Spring MVC 的 `HandlerInterceptor`（`preHandle`/`postHandle`/`afterCompletion`）同理，用于鉴权、审计、接口耗时统计。
- **Netty Pipeline**：`ChannelPipeline` 把一串 `ChannelHandler` 串成双向链，入站事件从头流向尾、出站事件从尾流向头。编解码、粘拆包、业务逻辑各占一个 handler，新增能力只需 `addLast()` 插入节点——是职责链在中间件领域的教科书级应用。
- **Tomcat / Spring Security**：Tomcat 容器内部 Valve 链也是职责链；Spring Security 的过滤器链（`SecurityFilterChain`）把十余个安全过滤器按序排列，认证、授权、会话管理各司其职，可按 URL 模式配置多条不同的链。
