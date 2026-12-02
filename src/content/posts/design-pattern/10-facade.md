---
slug: design-pattern-10-facade
title: 外观模式（Facade）
description: 为复杂子系统提供一个统一的高层入口，降低子系统与客户端之间的耦合度。
published: 2025-10-02
updated: 2025-10-02
tags:
  - 设计模式
  - Java
category: 设计模式
draft: false
---

# 外观模式（Facade）

## 模式定义与核心概念

外观模式（Facade Pattern）是一种结构型设计模式，它为一个复杂子系统中的一组接口提供一个**统一的高层接口**，使得子系统更加容易使用。

在现实世界中，外观模式随处可见：你去银行办理一笔跨行转账，不需要亲自接触柜员、清算系统、风控系统、打印机等各个模块，只需要在综合业务窗口提交一次申请，窗口背后的一系列操作对外完全透明。这个"综合业务窗口"就是外观（Facade）。

核心概念拆解：

- **子系统（Subsystem）**：由许多功能相关但各自独立的类组成，它们协同完成一整套业务流程。
- **外观（Facade）**：一个了解子系统内部结构的"知情人"，对外只暴露少量粗粒度的方法，对内负责编排各子系统对象的调用顺序。
- **客户端（Client）**：只依赖外观，不直接接触子系统中的任何类。

## 模式分类

外观模式属于 GoF 23 种设计模式中的**结构型模式**。

结构型模式关注的是**类与对象如何组合**，以形成更大、更有用的结构。它并不关心对象的创建过程（那是创建型模式的职责），也不关心对象之间的消息流转与职责分配（那是行为型模式的职责），而是回答一个核心问题：**如何把零件装配成机器？**

结构型模式共 7 个：适配器、桥接、组合、装饰器、外观、享元、代理。外观模式是其中最"轻量"的一个——它不引入任何新的抽象层次，只是对既有结构做一层封装。

## 设计意图

GoF 在《设计模式：可复用面向对象软件的基础》中对外观模式的意图表述为：

> 为子系统中的一组接口提供一个一致的界面，外观模式定义了一个高层接口，这个接口使得这一子系统更加容易使用。

换言之，外观模式的本质是**"简化入口 + 隔离变化"**：

1. **简化入口**：把"客户端需要按正确顺序调用 N 个子系统类"简化为"客户端调用 1 个外观方法"。
2. **隔离变化**：子系统内部类的新增、删除、调整调用顺序，都不会波及到客户端代码。

## 解决的核心问题

- **客户端与子系统耦合过深**：客户端必须了解子系统的内部结构（要 new 哪些类、以什么顺序调用、需要传什么参数），子系统一变，客户端跟着变。
- **调用流程过于琐碎**：完成一件业务需要按固定顺序调用多个模块，样板代码在多处重复。
- **缺乏分层边界**：跨层、跨模块访问导致依赖关系混乱，无法对外提供清晰的能力清单。

外观模式通过引入一个"门面"，把上述问题收敛到一个类中：客户端只认门面，门面负责一切编排。

## 适用场景

- 为一个复杂子系统提供简单入口，例如电商系统对外提供"一键下单"接口，内部编排库存、支付、物流。
- 子系统随着迭代越来越复杂，但旧客户端只需要保留原有入口，新增入口以外观形式提供多版本 API。
- 客户端与实现类之间需要解耦，希望子系统内部重构不影响上层调用方。
- 需要对旧系统、第三方 SDK、遗留代码做防腐封装，对外只暴露业务语义清晰的方法。
- 多个模块存在重复的编排代码，把编排逻辑抽取为外观统一复用。
- 微服务架构中，用一个聚合服务（BFF）把多个后端服务的调用封装成一个面向前端的接口。

## 实现原理

外观模式的关键角色与协作机制：

| 角色 | 职责 |
| ---- | ---- |
| Facade（外观） | 持有全部子系统的引用，对外提供高层方法，对内完成调用编排 |
| Subsystem（子系统类） | 实现子系统的具体功能，不知道外观的存在，也可被客户端独立调用 |
| Client（客户端） | 只依赖外观，通过外观间接使用子系统 |

要点说明：

1. **外观不是"包办一切"**：外观只是编排者，不实现具体业务逻辑，真正的功能仍在子系统中，避免外观变成新的"上帝类"。
2. **子系统不感知外观**：单向依赖——外观依赖子系统，子系统对外观一无所知，因此同一个子系统可以被不同外观按不同方式编排。
3. **不限制客户端直接使用子系统**：需要更细粒度控制的客户端仍然可以绕过外观直接调用子系统，外观提供的是"更易用的选项"，而非"唯一的通道"。
4. **可以按需分层**：子系统本身很庞大时，可以为每一层子系统再引入一个外观，形成"外观套外观"的分层结构。
5. **外观与单例常搭配**：外观对象通常无状态，往往实现为单例或直接提供静态方法。

## UML 类图说明

```mermaid
classDiagram
    class FacadeDemo {
        +main(args: String[]) void
    }
    class OrderFacade {
        -inventoryService: InventoryService
        -paymentService: PaymentService
        -logisticsService: LogisticsService
        +placeOrder(product: String, amount: double, address: String) boolean
    }
    class InventoryService {
        -stock: Map~String, Integer~
        +checkStock(product: String) boolean
        +deductStock(product: String) void
    }
    class PaymentService {
        +pay(amount: double) boolean
    }
    class LogisticsService {
        +ship(product: String, address: String) String
    }

    FacadeDemo --> OrderFacade : 调用统一入口
    OrderFacade --> InventoryService : 编排调用
    OrderFacade --> PaymentService : 编排调用
    OrderFacade --> LogisticsService : 编排调用
```

逐角色解释：

- **`OrderFacade`（外观）**：客户端唯一的依赖对象。它聚合了三个子系统类，`placeOrder()` 方法内部按"扣库存 → 支付 → 发货"的固定顺序完成编排，客户端完全不需要知道这套流程。
- **`InventoryService` / `PaymentService` / `LogisticsService`（子系统类）**：各自实现独立的功能模块，彼此之间没有依赖，也不知道自己被谁编排。它们可以被外观调用，也可以被其他客户端单独调用。
- **`FacadeDemo`（客户端）**：只调用 `facade.placeOrder(...)`，一行代码完成原本需要三步的操作。

## 代码示例解析

以"电商下单"为场景：库存、支付、物流三个模块构成子系统，`OrderFacade` 对外提供一键下单入口。

```java
import java.util.HashMap;
import java.util.Map;

/**
 * 子系统：库存服务
 * 只负责库存相关逻辑，不感知外观的存在
 */
class InventoryService {
    /** 模拟库存数据 */
    private final Map<String, Integer> stock = new HashMap<>();

    public InventoryService() {
        stock.put("iPhone 15", 100);
        stock.put("MacBook Pro", 20);
    }

    /** 检查商品是否有货 */
    public boolean checkStock(String product) {
        return stock.getOrDefault(product, 0) > 0;
    }

    /** 扣减库存 */
    public void deductStock(String product) {
        stock.put(product, stock.get(product) - 1);
        System.out.println("[库存] 已扣减商品库存：" + product);
    }
}

/**
 * 子系统：支付服务
 */
class PaymentService {
    /** 模拟支付，金额大于 0 视为支付成功 */
    public boolean pay(double amount) {
        System.out.println("[支付] 支付成功，金额：" + amount + " 元");
        return amount > 0;
    }
}

/**
 * 子系统：物流服务
 */
class LogisticsService {
    /** 模拟下单发货，返回物流单号 */
    public String ship(String product, String address) {
        String trackingNo = "SF" + System.currentTimeMillis() % 100000;
        System.out.println("[物流] 商品已发货：" + product + "，收货地址：" + address + "，运单号：" + trackingNo);
        return trackingNo;
    }
}

/**
 * 外观类：订单门面
 * 对外提供统一的高层入口，对内编排各子系统
 */
class OrderFacade {
    private final InventoryService inventoryService = new InventoryService();
    private final PaymentService paymentService = new PaymentService();
    private final LogisticsService logisticsService = new LogisticsService();

    /**
     * 一键下单：客户端只需调用这一个方法
     * 内部按固定顺序编排 库存 -> 支付 -> 物流
     */
    public boolean placeOrder(String product, double amount, String address) {
        System.out.println("=== 开始处理订单：" + product + " ===");
        if (!inventoryService.checkStock(product)) {
            System.out.println("[外观] 库存不足，下单失败");
            return false;
        }
        inventoryService.deductStock(product);
        if (!paymentService.pay(amount)) {
            System.out.println("[外观] 支付失败，下单终止");
            return false;
        }
        logisticsService.ship(product, address);
        System.out.println("[外观] 下单流程全部完成");
        return true;
    }
}
```

客户端使用时极其简单，完全不接触子系统：

```java
public class FacadeDemo {
    public static void main(String[] args) {
        OrderFacade facade = new OrderFacade();

        // 客户端只依赖外观，一行代码完成整条下单链路
        facade.placeOrder("iPhone 15", 5999.0, "北京市海淀区");

        System.out.println();

        // 库存不足的失败场景
        facade.placeOrder("不存在的商品", 1.0, "上海市浦东新区");
    }
}
```

解析：

- **子系统无感知**：三个子系统类都是普通类，没有任何一处引用 `OrderFacade`，依赖方向是单向的（外观 → 子系统）。
- **编排即外观的全部职责**：`placeOrder()` 中不写业务细节，只决定"调用谁、什么顺序、失败时如何终止"，这正是外观模式的关键——把流程知识从客户端搬进外观。
- **失败短路**：库存不足或支付失败时外观直接返回 `false`，体现了外观对流程的管控能力，这类判断逻辑如果散落在客户端，会造成大量重复代码。
- **客户端的独立性**：`InventoryService` 也可以被库存管理后台单独调用，外观并不垄断对子系统的访问。

## 优缺点分析

优点：

1. **简化调用**：客户端从"记住 N 个类和调用顺序"简化为"调用 1 个方法"，降低了使用成本和学习成本。
2. **解耦客户端与子系统**：子系统内部怎么改，只要外观方法签名不变，客户端代码就无需调整，符合最少知识原则（迪米特法则）。
3. **更好的分层与权限边界**：外观天然形成一层"API 边界"，便于在边界上统一做参数校验、日志、事务等横切处理。

缺点：

1. **外观可能成为上帝类**：所有编排逻辑集中到一个类，子系统庞大时外观会迅速膨胀，违背单一职责原则，需要拆分为多个外观。
2. **违背"不限制访问"的开闭性**：新增业务能力往往需要修改外观代码，外观本身不完全符合开闭原则。
3. **额外的间接层**：对于简单系统，引入外观是过度设计，反而多了一层无意义的转发。

## 与其他模式的对比

| 对比项 | 外观模式 | 适配器模式 | 中介者模式 |
| ---- | ---- | ---- | ---- |
| 意图 | 为子系统提供简化的统一入口 | 转换接口，使不兼容的类可以协作 | 封装多个对象之间的双向交互 |
| 对象关系 | 单向：外观调用子系统 | 单向：适配器包住被适配者 | 多向：同事对象通过中介者互发消息 |
| 是否改变接口语义 | 不改变子系统接口，只是"收拢" | 明确改变接口形态 | 把网状依赖收拢为星型依赖 |
| 典型场景 | 一键下单、对外统一 API | 旧接口复用、第三方 SDK 兼容 | 聊天室、飞机塔台调度 |
| 是否新增功能 | 否，只做编排 | 否，只做转换 | 否，只做路由（但常承载协调逻辑） |

其他相关区别：

- **外观 vs 代理**：代理与真实对象接口一致，控制的是"对单个对象的访问"；外观接口与子系统不同，关注的是"对一组对象的编排"。代理一对一，外观一对多。
- **外观 vs 单例**：二者常搭配使用（外观通常实现为单例），但解决的问题完全不同——单例管"实例个数"，外观管"入口收拢"。

## 实际业务应用案例

1. **SLF4J（Simple Logging Facade for Java）**：名字本身就是外观。应用代码只面向 `Logger` / `LoggerFactory` 编程，底层由 Logback、Log4j2 等具体日志实现承担，`slf4j-api` 就是日志子系统对外的统一门面。
2. **Tomcat / Jersey 等对 Servlet API 的封装**：上层框架开发者不需要直接操作 `Servlet`、`Filter`、`Connector` 等大量内部组件，框架通过门面类（如 Tomcat 的 `RequestFacade` / `ResponseFacade`）把内部复杂结构包起来，只暴露规范要求的接口，同时防止应用破坏内部状态。
3. **电商/支付系统的"聚合下单接口"**：微服务架构下的订单中台对外提供 `createOrder` BFF 接口，内部依次调用商品服务、库存服务、优惠券服务、支付服务、物流服务。前端只依赖这一个聚合接口，这正是外观思想在分布式场景的落地。
