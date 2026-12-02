---
slug: design-pattern-19-observer
title: 观察者模式（Observer）
description: 定义对象间一对多依赖，主题状态变化时自动通知所有订阅者，实现解耦的事件广播。
published: 2026-01-10
updated: 2026-01-10
tags:
  - 设计模式
  - Java
category: 设计模式
draft: false
---

# 观察者模式（Observer）

## 模式定义与核心概念

观察者模式（Observer Pattern）是一种行为型设计模式，它定义对象间的**一对多依赖**关系：当一个对象（主题 Subject）的状态发生改变时，**所有依赖于它的对象（观察者 Observer）都得到通知并自动更新**。

理解观察者的三个关键词：

- **一对多**：一个主题对应零到多个观察者，主题与观察者之间的依赖关系是"广播"式的。
- **订阅/退订**：观察者动态决定是否接收通知，运行时随时加入或退出；订阅关系的变化不影响主题。
- **自动通知**：状态变化后，主题无需知道每个观察者具体是谁、要做什么，只需遍历通知接口——新增观察者对主题零改动。

现实类比：公众号订阅。你关注（subscribe）某个公众号，它每次发新文章，所有关注者（observers）都会收到推送；你不想看了就取消关注（unsubscribe），公众号不会因为你的去留而改变发文逻辑。发布方与接收方互不认识，只靠"关注"这个动作连接。

## 模式分类

观察者模式属于 GoF 23 种设计模式中的**行为型模式**。

行为型模式关注的是**对象之间的职责分配与通信方式**，回答"对象之间如何交互、谁负责什么"。观察者模式在行为上的贡献是：把"谁需要知道我的变化"这一知识**从发布方身上剥离出来**，发布方只需要持有一份"订阅名单"，从而实现发布方与接收方在时间与结构上的双向解耦。

行为型模式共 11 个：责任链、命令、解释器、迭代器、中介者、备忘录、观察者、状态、策略、模板方法、访问者。

## 设计意图

GoF 对观察者模式的意图表述为：

> 定义对象间的一种一对多的依赖关系，当一个对象的状态发生改变时，所有依赖于它的对象都得到通知并被自动更新。

换句话说，就是"**你变化时喊一声，所有关心你的人自己更新**"——发布方不点名通知任何人，接收方主动订阅，任何一方的增删都不影响另一方。

## 解决的核心问题

- **状态联动需求**：一个数据源变化，多个展示方（大屏、手机、告警）都要跟着刷新——但让数据源挨个调用每个展示方，耦合太重。
- **发布方与接收方的紧耦合**：如果数据源硬编码"我要通知 A、B、C"，以后加 D、删 B 都要修改数据源代码，违反开闭原则。
- **依赖方向颠倒**：接收方关心变化，那"关系"就应该由接收方主动建立（订阅），而不是由发布方维护对每个接收方的引用。
- **运行时动态关系**：接收方可能在运行时加入或退出（用户关闭某类推送），静态的编译期调用无法表达这种动态性。

## 适用场景

- **事件监听机制**：GUI 按钮点击、Servlet 容器生命周期监听、Spring 的 `@EventListener`，都是"一处发生、多处响应"。
- **发布订阅式消息广播**：业务系统把"订单已创建"事件广播出去，短信服务、积分服务、日志服务各自订阅处理，主流程零侵入扩展。
- **数据变化多视图刷新**：MVC 里 Model 变化后多个 View 同步刷新——经典《Head First》气象站案例：一个气象站数据，手机端、大屏端、统计端各自订阅展示。
- **缓存/状态失效通知**：配置中心配置变更后，通知所有订阅了该配置的应用节点刷新本地缓存（如 Nacos、Apollo）。
- **异步任务完成回调**：任务状态从未完成→完成，通知所有等待该结果的观察者。
- **监控告警链**：指标超过阈值（状态变化）触发多个告警渠道（邮件、短信、电话）并发响应。

## 实现原理

观察者模式的关键角色与协作机制：

| 角色 | 职责 |
| ---- | ---- |
| Subject（抽象主题） | 维护观察者列表，提供 subscribe / unsubscribe / notify 的统一契约 |
| ConcreteSubject（具体主题） | 持有业务状态；状态变化时调用 notify 通知所有观察者 |
| Observer（抽象观察者） | 定义通知回调接口 update()，所有观察者面向它编程 |
| ConcreteObserver（具体观察者） | 实现 update()，收到通知后按各自需要响应 |
| Client（客户端） | 组装主题与观察者，执行订阅动作，驱动状态变化 |

要点说明：

1. **依赖方向**：主题持有观察者列表（聚合），但只依赖抽象 `Observer` 接口——具体观察者是谁，主题一概不知（依赖倒置）。
2. **动态订阅**：subscribe/unsubscribe 在运行时增删观察者列表成员，关系随时可变。
3. **推 vs 拉**：推模型把变化数据随通知发给观察者（update 携带参数）；拉模型只发"变了"信号，观察者反查主题。本例采用推模型（携带温度/湿度）。
4. **多播广播**：notify 遍历列表依次调用 update；不同观察者收到同一条通知，却各自展示不同形态——多态的体现。
5. **线程安全提醒**：多线程环境下观察者列表的增删需要同步（如 `CopyOnWriteArrayList`），避免通知过程中列表被并发修改。

## UML 类图说明

```mermaid
classDiagram
    class ObserverDemo {
        +main(args: String[]) void
    }
    class Observer {
        <<interface>>
        +update(temperature: float, humidity: float) void
    }
    class Subject {
        <<interface>>
        +subscribe(observer: Observer) void
        +unsubscribe(observer: Observer) void
        +notifyObservers() void
    }
    class WeatherStation {
        -observers: ArrayList~Observer~
        -temperature: float
        -humidity: float
        +subscribe(observer: Observer) void
        +unsubscribe(observer: Observer) void
        +notifyObservers() void
        +setMeasurements(temperature: float, humidity: float) void
    }
    class PhoneDisplay {
        +update(temperature: float, humidity: float) void
    }
    class WindowDisplay {
        +update(temperature: float, humidity: float) void
    }

    Subject <|.. WeatherStation : 实现
    Observer <|.. PhoneDisplay : 实现
    Observer <|.. WindowDisplay : 实现
    WeatherStation o-- Observer : 聚合观察者列表
    ObserverDemo ..> WeatherStation : 组装并驱动
    ObserverDemo ..> PhoneDisplay : 创建
    ObserverDemo ..> WindowDisplay : 创建
```

逐角色解释：

- **`Observer`（抽象观察者）**：唯一的 `update(temperature, humidity)` 回调签名，是所有接收方的共同契约（推模型）。
- **`Subject`（抽象主题）**：把"管理观察者"的三个动作（订阅、退订、通知）抽象成接口，让具体主题不必重复设计。
- **`WeatherStation`（具体主题）**：气象站业务实现——持有观察者列表与最新数据；`setMeasurements()` 是状态变化入口，变化后立即 `notifyObservers()` 广播。
- **`PhoneDisplay` / `WindowDisplay`（具体观察者）**：实现同一个 `update()`，收到同一条通知却分别按"手机版式"与"大屏版式"展示——主题无需感知这种差异。
- **`ObserverDemo`（客户端）**：组装方——创建主题、创建观察者、调用 subscribe 建立订阅关系，最后通过 `setMeasurements` 触发状态变化，验证订阅/退订前后广播范围的变化。

## 代码示例解析

以"气象站广播"为场景：自定义 Subject/Observer 接口（不使用 `java.util.Observable`），完整演示订阅、通知、取消订阅。

**抽象观察者与抽象主题：**

```java
/**
 * 抽象观察者（Observer）
 * 主题状态变化时被通知的目标需要实现的更新接口（推模型：携带最新数据）。
 */
public interface Observer {
    /**
     * 主题通知观察者的回调方法
     * @param temperature 最新温度
     * @param humidity    最新湿度
     */
    void update(float temperature, float humidity);
}

/**
 * 抽象主题（Subject）
 * 观察者管理接口：维护观察者列表，提供订阅 / 取消订阅 / 通知的统一契约。
 */
public interface Subject {
    /** 订阅：把观察者加入通知列表 */
    void subscribe(Observer observer);

    /** 取消订阅：把观察者移出通知列表 */
    void unsubscribe(Observer observer);

    /** 通知：向所有已订阅的观察者广播最新状态 */
    void notifyObservers();
}
```

**具体主题**：业务状态变化后主动广播。

```java
import java.util.ArrayList;

/**
 * 具体主题：气象站。持有最新气象数据与观察者列表，
 * 状态一旦变化，就遍历列表通知所有观察者——观察者之间互不知晓。
 */
public class WeatherStation implements Subject {
    /** 观察者列表：谁订阅了气象数据 */
    private final ArrayList<Observer> observers = new ArrayList<>();

    private float temperature;   // 最新温度
    private float humidity;       // 最新湿度

    @Override
    public void subscribe(Observer observer) {
        if (!observers.contains(observer)) {
            observers.add(observer);
            System.out.println("[气象站] 新观察者订阅，当前订阅数：" + observers.size());
        }
    }

    @Override
    public void unsubscribe(Observer observer) {
        if (observers.remove(observer)) {
            System.out.println("[气象站] 一个观察者取消订阅，当前订阅数：" + observers.size());
        }
    }

    /** 状态变化时通知所有观察者 */
    @Override
    public void notifyObservers() {
        for (Observer observer : observers) {
            observer.update(temperature, humidity);
        }
    }

    /**
     * 业务方法：气象数据更新入口。
     * 数据变化后主动调用 notifyObservers 完成广播。
     */
    public void setMeasurements(float temperature, float humidity) {
        System.out.println("\n[气象站] 气象数据更新 -> 温度：" + temperature + "℃，湿度：" + humidity + "%");
        this.temperature = temperature;
        this.humidity = humidity;
        notifyObservers();
    }
}
```

**具体观察者与客户端**：

```java
/**
 * 具体观察者 A：手机端展示，按手机界面风格显示。
 */
public class PhoneDisplay implements Observer {
    @Override
    public void update(float temperature, float humidity) {
        System.out.println("[手机端] 收到推送 -> 当前温度 " + temperature + "℃，湿度 " + humidity + "%");
    }
}

/**
 * 具体观察者 B：窗口大屏展示，收到同一条通知但展示形式不同。
 */
public class WindowDisplay implements Observer {
    @Override
    public void update(float temperature, float humidity) {
        System.out.println("[窗口大屏] ====== 实时气象 ======");
        System.out.println("[窗口大屏] 温度：" + temperature + "℃ | 湿度：" + humidity + "%");
        System.out.println("[窗口大屏] ======================");
    }
}

/**
 * 客户端：演示订阅、通知、取消订阅三个关键动作。
 */
public class ObserverDemo {
    public static void main(String[] args) {
        WeatherStation station = new WeatherStation();   // 1. 创建主题

        Observer phone = new PhoneDisplay();            // 2. 创建观察者
        Observer window = new WindowDisplay();

        station.subscribe(phone);                        // 3. 订阅
        station.subscribe(window);

        station.setMeasurements(25.5f, 60f);             // 4. 双观察者都收到通知

        station.unsubscribe(phone);                      // 5. 手机端取消订阅

        station.setMeasurements(27.3f, 55f);            // 6. 只有大屏收到通知
    }
}
```

运行输出（节选）：

```text
[气象站] 新观察者订阅，当前订阅数：2

[气象站] 气象数据更新 -> 温度：25.5℃，湿度：60.0%
[手机端] 收到推送 -> 当前温度 25.5℃，湿度 60.0%
[窗口大屏] ====== 实时气象 ======
[气象站] 一个观察者取消订阅，当前订阅数：1

[气象站] 气象数据更新 -> 温度：27.3℃，湿度：55.0%
[窗口大屏] ====== 实时气象 ======
```

解析：

- **动态订阅关系**：第一次数据变化时两个观察者都收到通知；`unsubscribe(phone)` 之后，第二次变化只有大屏收到——广播范围完全由"当前订阅名单"决定，主题代码一个字都没改。
- **依赖倒置**：气象站只持有 `Observer` 接口引用，加一个"网页端观察者"不需要改 `WeatherStation` 任何代码，只需实现 `Observer` 并订阅——符合开闭原则。
- **推模型**：`update()` 携带温度与湿度两个参数，观察者无需回查主题，直接使用最新数据。
- **多态广播**：`notifyObservers()` 只调用同一个 `update()`，手机端与大屏的展示差异完全由各观察者自身实现决定——主题对具体观察者类型零感知。

## 优缺点分析

优点：

1. **发布方与接收方解耦**：主题只依赖抽象观察者接口，观察者数量与类型的增删对主题完全透明（符合开闭原则）。
2. **支持广播一对多通信**：一次状态变化同时通知任意多个订阅者，且订阅关系可在运行时动态调整。
3. **易建立对象间的事件联动**：观察者模式是"事件驱动架构"的基石——事件源与处理器解耦，系统各模块可以独立演进。

缺点：

1. **通知顺序不可控**：多个观察者被通知的顺序取决于列表实现，若观察者之间存在隐式先后依赖，容易产生难以定位的 Bug。
2. **观察者忘记退订导致内存泄漏**：主题持有观察者强引用，观察者生命周期结束时若未 unsubscribe，将一直无法被回收（Java 中需改用弱引用或及时退订）。
3. **性能与循环依赖风险**：观察者很多或 update 很重时，同步广播会拖慢主流程；观察者之间或观察者再反过来改主题状态时，可能引发级联更新甚至死循环。

## 与其他模式的对比

| 对比项 | 观察者模式（GoF） | 发布订阅模式（Pub/Sub） | 中介者模式 |
| ---- | ---- | ---- | ---- |
| 意图 | 一对多的**单向依赖通知** | 一对多的**解耦消息投递** | 多个平等对象之间的**双向交互协调** |
| 结构 | 主题直接持有观察者引用 | 发布者与订阅者之间隔着**消息代理（Broker）**，互相完全不可见 | 中介者持有所有同事，同事只依赖中介者 |
| 耦合度 | 松耦合（仍同进程同地址空间） | 完全解耦（可跨进程、跨语言、异步） | 同事之间零耦合，中介者知道所有同事 |
| 通信方向 | 单向：主题→观察者 | 单向：发布者→Broker→订阅者 | 双向：同事↔中介者 |
| 典型场景 | GUI 监听器、Spring 事件（同进程） | Kafka、RabbitMQ、Redis 发布订阅 | 聊天室、GUI 表单联动 |

其他相关区别：

- **观察者 vs 中介者**：观察者是"广播通知"，中介者是"居中协调"。二者可组合：中介者内部可用观察者机制把状态变化通知给各同事。
- **观察者 vs 发布订阅**：发布订阅可视为观察者模式的进阶——把"主题持有的观察者列表"外移到独立的 Broker，并引入"主题 Topic"这一间接层，实现发布方与订阅方在时空上彻底解耦；Java 生态中的 MQ、消息总线都是这一形态。

## 实际业务应用案例

1. **JDK 与 GUI 的事件监听体系**：`java.util.Observable/Observer`（JDK 9 起废弃，因其非线程安全、不支持泛型，但仍是最经典的教科书实现）；Swing 的 `ActionListener`、JavaFX 的 `InvalidationListener` 都是其变体；`Servlet` 规范的 `ServletContextListener`、`HttpSessionListener` 同样由容器在生命周期节点回调。
2. **Spring 事件机制**：`ApplicationEventPublisher.publishEvent()` 发布事件，`@EventListener` 标注的观察者方法被容器回调（`ApplicationListener<E>` 接口）——典型如"订单创建事件"广播出去，库存、积分、通知服务各自订阅；配合 `@TransactionalEventListener` 还能实现事务提交后再通知。
3. **Guava EventBus 与 MQ 消息广播**：Guava `EventBus` 用注解 `@Subscribe` 声明观察者，`post()` 一次广播给所有匹配类型的订阅方法；跨进程场景下 Kafka / RocketMQ / RabbitMQ 的发布订阅是观察者模式引入 Broker 之后的工业化形态——业务上订单系统发"订单已支付"消息，下游十几万个消费者各自订阅互不干扰。
