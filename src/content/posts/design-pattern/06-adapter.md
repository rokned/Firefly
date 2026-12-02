---
slug: design-pattern-06-adapter
title: 适配器模式（Adapter）
description: 将一个类的接口转换成客户端期望的另一种接口，使原本不兼容的类可以协同工作。
published: 2025-09-06
updated: 2025-09-06
tags:
  - 设计模式
  - Java
category: 设计模式
draft: false
---

# 适配器模式（Adapter）

## 模式定义与核心概念

适配器模式（Adapter Pattern）是一种结构型设计模式，它**将一个类的接口转换成客户端期望的另一种接口**。适配器让那些原本因为接口不兼容而无法一起工作的类可以协同工作。

通俗地说，适配器就是现实世界中"转接头"的软件版本：你的笔记本只有 Type-C 接口，而投影仪是 HDMI 接口，一个 Type-C 转 HDMI 的转接头就能让两者连起来——转接头不改变任何一方的接口，只负责在中间做"翻译"。

模式涉及三个核心概念：

| 概念 | 说明 |
| ---- | ---- |
| 目标接口（Target） | 客户端期望使用的接口，通常是新系统中定义的抽象 |
| 适配者（Adaptee） | 已存在的、接口与目标不兼容的旧类或第三方类 |
| 适配器（Adapter） | 实现 Target 接口、内部包装 Adaptee，负责接口翻译的中间层 |

## 模式分类

适配器模式属于 **结构型模式**。

结构型模式关注的是**如何将类或对象组合成更大的结构**，以形成更具功能的复合对象。如果说创建型模式回答"对象从哪里来"，结构型模式则回答"对象之间如何连接、如何组装"：

- 类结构型模式：通过**继承**组装结构（如类适配器）；
- 对象结构型模式：通过**组合/聚合**组装结构（如对象适配器、代理、装饰器等）。

GoF 的七种结构型模式中，适配器（Adapter）、桥接（Bridge）、组合（Composite）、装饰器（Decorator）、外观（Facade）、享元（Flyweight）、代理（Proxy）分别解决不同类型的结构组装问题。

## 设计意图

GoF 在《设计模式：可复用面向对象软件的基础》中给出的意图是：

> 将一个类的接口转换成客户希望的另外一个接口。适配器模式使得原本由于接口不兼容而不能一起工作的那些类可以一起工作。

其本质是**在不修改既有代码的前提下消除接口不匹配问题**——既不改动客户端依赖的 Target 接口，也不改动成熟稳定的 Adaptee，只新增一个中间翻译层。

## 解决的核心问题

- **接口不匹配**：系统中已有功能齐全的类，但其方法名、参数类型、参数单位等与新接口约定不一致（例如旧接口金额单位是"元"，新接口约定是"分"）。
- **无法修改第三方代码**：第三方库、遗留系统的源码不可改或不宜改，需要"复用其能力、替换其接口"。
- **接口升级的平滑过渡**：框架大版本升级时新旧接口并存，用适配器将旧实现包装成新实现，实现渐进式迁移。
- **消除对具体类的依赖**：客户端只面向 Target 接口编程，与 Adaptee 彻底解耦。

## 适用场景

- 系统需要复用一个**现有的类**，但其接口与系统要求的接口不一致。
- 需要**集成多个功能相似但接口不同的第三方组件**（如多种短信服务商、多种支付渠道），统一为一个内部接口。
- **遗留系统重构/迁移期**：新旧接口共存，用适配器把旧实现适配到新接口，逐步替换。
- 使用第三方 SDK 或开源库，希望将其 API 隔离在自己的抽象后面，避免**被第三方接口"绑架"**。
- JDK 或框架中大量"转换"场景：字节流到字符流、旧枚举到新迭代器等。

## 实现原理

适配器模式有两种经典实现，关键角色与协作机制如下：

| 角色      | 对象适配器                    | 类适配器                      |
| ------- | ------------------------ | ------------------------- |
| Target  | 接口 `PaymentGateway`      | 同左                        |
| Adaptee | 类 `LegacyPayService`     | 同左                        |
| Adapter | 实现 Target，**组合** Adaptee | **继承** Adaptee 并实现 Target |

协作机制（以对象适配器为例）：

1. 客户端只持有 **Target** 接口引用，调用 `pay()`；
2. **Adapter** 接收到调用后，进行参数转换（单位换算、货币路由）；
3. Adapter 把转换后的请求**转发**给内部的 **Adaptee**（`sendYuan()` / `sendDollar()`）；
4. Adaptee 完成实际工作并返回，结果原样透传给客户端。

两种写法的要点对比：

- **对象适配器（推荐）**：基于组合，符合"多用组合、少用继承"原则；可适配 Adaptee 及其所有子类；不占用 Java 单继承名额；缺点是需要写少量转发代码。
- **类适配器**：基于继承，可以直接复用父类方法而无需显式转发；但把适配器与具体旧类绑死，且占用了继承名额，灵活性差。

## UML 类图说明

```mermaid
classDiagram
    class PaymentGateway {
        <<interface>>
        +pay(amountCents: long, currency: String) void
    }
    class LegacyPayService {
        +sendYuan(yuan: double) void
        +sendDollar(dollar: double) void
    }
    class ObjectPayAdapter {
        -legacy: LegacyPayService
        +pay(amountCents: long, currency: String) void
    }
    class ClassPayAdapter {
        +pay(amountCents: long, currency: String) void
    }
    class AdapterDemo

    PaymentGateway <|.. ObjectPayAdapter : 实现
    PaymentGateway <|.. ClassPayAdapter : 实现
    ObjectPayAdapter *--> LegacyPayService : 组合（对象适配器）
    ClassPayAdapter --|> LegacyPayService : 继承（类适配器）
    AdapterDemo ..> PaymentGateway : 只依赖目标接口
```

- **PaymentGateway（Target）**：目标接口，客户端唯一认识的类型，定义 `pay(分, 货币)`。
- **LegacyPayService（Adaptee）**：旧系统支付服务，能力完备但接口形式不同（`sendYuan` / `sendDollar`，单位为元）。
- **ObjectPayAdapter（对象适配器）**：实现 Target，内部组合 Adaptee，把 `pay` 翻译成对旧方法的调用。
- **ClassPayAdapter（类适配器）**：直接继承 Adaptee 并实现 Target，调用从父类继承的方法完成翻译。
- **AdapterDemo（Client）**：只面向 Target 编程，`checkout()` 方法对两种适配器一视同仁。

## 代码示例解析

场景：业务代码约定 `PaymentGateway.pay(long amountCents, String currency)`（金额单位：分），而遗留系统 `LegacyPayService` 只提供 `sendYuan(double)` / `sendDollar(double)`（单位：元）。

首先是目标接口与适配者：

```java
/**
 * 目标接口（Target）：客户端期望使用的接口。
 */
public interface PaymentGateway {
    void pay(long amountCents, String currency);
}

/**
 * 适配者（Adaptee）：接口与目标不兼容的旧类，金额单位是"元"。
 */
public class LegacyPayService {
    public void sendYuan(double yuan) {
        System.out.println("[旧系统] 人民币支付成功，金额：" + yuan + " 元");
    }
    public void sendDollar(double dollar) {
        System.out.println("[旧系统] 美元支付成功，金额：" + dollar + " 美元");
    }
}
```

**解析**：Target 是新系统的统一约定；Adaptee 是不可修改的旧代码。两者的差异体现在方法名、参数个数和金额单位上，这正是适配器要消除的"不兼容"。

对象适配器（组合写法）：

```java
public class ObjectPayAdapter implements PaymentGateway {

    private final LegacyPayService legacy;   // 组合被适配者

    public ObjectPayAdapter(LegacyPayService legacy) {
        this.legacy = legacy;
    }

    @Override
    public void pay(long amountCents, String currency) {
        double yuan = amountCents / 100.0;   // 单位换算：分 -> 元
        if ("CNY".equals(currency)) {
            legacy.sendYuan(yuan);           // 转发给旧系统
        } else if ("USD".equals(currency)) {
            legacy.sendDollar(yuan);
        } else {
            throw new UnsupportedOperationException("不支持的货币：" + currency);
        }
    }
}
```

**解析**：适配器在 `pay()` 中完成了两件翻译工作——金额单位换算（分转元）与方法路由（按货币选择旧方法），再把请求转发给内部持有的旧服务。客户端的调用体验与新接口完全一致。

类适配器（继承写法）：

```java
public class ClassPayAdapter extends LegacyPayService implements PaymentGateway {

    @Override
    public void pay(long amountCents, String currency) {
        double yuan = amountCents / 100.0;
        if ("CNY".equals(currency)) {
            sendYuan(yuan);      // 直接调用从父类继承的方法
        } else if ("USD".equals(currency)) {
            sendDollar(yuan);
        } else {
            throw new UnsupportedOperationException("不支持的货币：" + currency);
        }
    }
}
```

**解析**：类适配器"继承旧类 + 实现新接口"，省去了显式转发，但代价是把适配器与 `LegacyPayService` 这个具体类绑死，且占用了 Java 单继承名额。

客户端只依赖目标接口：

```java
public class AdapterDemo {

    // 业务方法只认识 PaymentGateway，与旧系统彻底解耦
    private static void checkout(PaymentGateway gateway, long amount, String ccy) {
        gateway.pay(amount, ccy);
    }

    public static void main(String[] args) {
        PaymentGateway objectAdapter = new ObjectPayAdapter(new LegacyPayService());
        checkout(objectAdapter, 12345L, "CNY");   // [旧系统] 人民币支付成功，金额：123.45 元

        PaymentGateway classAdapter = new ClassPayAdapter();
        checkout(classAdapter, 500L, "CNY");       // [旧系统] 人民币支付成功，金额：5.0 元
    }
}
```

**解析**：`checkout()` 对适配器的具体类型毫无感知，两种写法可以随意替换——这正是适配器"客户端零改动"的价值所在。

## 优缺点分析

| 优点 | 缺点 |
| ---- | ---- |
| 符合开闭原则：不修改 Target 与 Adaptee，仅新增适配器类即可接入新实现 | 引入额外的中间层，类的数量增多，系统复杂度上升 |
| 将客户端与具体实现解耦，客户端只依赖抽象接口 | 大量使用适配器会让代码"绕来绕去"，调用链路不够直观，排查问题成本变高 |
| 提升复用性：遗留代码、第三方组件无需改造即可复用 | 对象适配器需编写转发与换算代码；类适配器与具体类耦合、占用继承名额 |
| 支持运行期替换适配器实例，灵活性高 | 若接口差异过大（大量方法不匹配），适配器自身可能膨胀成"上帝类"，此时应考虑重构 |

## 与其他模式的对比

| 对比维度 | 适配器（Adapter） | 装饰器（Decorator） | 外观（Facade） |
| ---- | ---- | ---- | ---- |
| 意图 | **改变**已有对象的接口，使其匹配期望接口 | **不改变**接口，动态增强对象功能 | 为子系统提供**一个简化的统一入口**接口 |
| 接口关系 | Target ≠ Adaptee 接口 | Decorator 与 Component 接口完全一致 | Facade 接口是子系统接口的简化汇总 |
| 对象数量 | 包裹 1 个旧对象 | 可层层包裹多个装饰器 | 面向整个子系统（多个对象） |
| 典型场景 | 兼容旧系统/第三方 | java.io 流的层层包装 | `SLF4J` 门面、`Statement` 执行入口 |
| 一句话区分 | 换接口 | 加功能 | 简化入口 |

**适配器 vs 桥接**：桥接关注**把抽象与实现两个维度分离**以便独立扩展（连接的是"结构"，事先设计）；适配器关注**事后补救**两个既有接口的不兼容（连接的是"接口"，常常是重构期的无奈之举）。

**适配器 vs 策略**：策略模式中 Context 与 Strategy 是**主动协作**关系——Context 把可变算法委托出去，接口在设计时就是对齐的；适配器则是让两个**本来不认识**的接口强行对话。

## 实际业务应用案例

1. **JDK 的字节流-字符流转换**：`java.io.InputStreamReader` 是典型的对象适配器——它实现 `Reader`（字符接口），内部持有 `InputStream`（字节实现），完成"字节 → 字符"的接口翻译；`OutputStreamWriter` 同理。`java.util.Arrays.asList()`、`Collections.enumeration()` 也是将旧枚举接口适配到新集合框架的经典适配器。

2. **Spring MVC 的 `HandlerAdapter`**：Spring 内部没有强制所有控制器实现同一个接口（早期的 `Controller`、注解控制器、`HttpRequestHandler` 接口各不相同）。`DispatcherServlet` 统一只依赖 `HandlerAdapter`，通过 `RequestMappingHandlerAdapter`、`HttpRequestHandlerAdapter` 等适配器把各种"形态各异"的处理器适配成统一的调用方式，新增一种控制器类型只需增加一个适配器。

3. **老系统支付渠道统一化**：典型的业务重构场景——公司早年接入了各支付渠道（早期接口单位是"元"），后来统一收银台重构为"分 + ISO 货币码"的标准接口。此时为每个旧渠道写一个适配器（或用 `@Adaptable` 风格的注册式适配层），旧渠道实现不动、新收银台平滑上线。同类思路还有 `SLF4J` 中将 Logback / Log4j 绑定为统一 `Logger` 的桥接包。
