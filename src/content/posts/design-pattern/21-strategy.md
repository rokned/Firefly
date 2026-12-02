---
slug: design-pattern-21-strategy
title: 策略模式（Strategy）
description: 定义一系列可互相替换的算法，使算法的选择与使用方解耦，运行时可动态切换。
published: 2026-03-07
updated: 2026-03-07
tags:
  - 设计模式
  - Java
category: 设计模式
draft: false
---

# 策略模式（Strategy）

## 模式定义与核心概念

策略模式（Strategy Pattern）定义了一组算法，并将每一个算法封装到具有公共接口的独立类中，使它们可以互相替换。算法的使用方（客户端/上下文）只依赖抽象策略接口，而不依赖任何具体算法实现，从而让"算法的变化"不会影响到使用算法的一方。

核心概念一览：

| 概念                     | 说明                              |
| ---------------------- | ------------------------------- |
| 抽象策略（Strategy）         | 所有具体算法的公共接口，通常是一个方法             |
| 具体策略（ConcreteStrategy） | 接口的不同实现，即一组可互相替换的算法             |
| 上下文（Context）           | 持有一个策略引用，把工作委托给当前策略             |
| 动态切换                   | Context 提供 setXxx 方法，运行时可替换策略对象 |

一句话概括：**"定义一族算法，分别封装，让它们可以互换"**——用组合替代继承，用委托替代硬编码的 if-else 分支。

## 模式分类

策略模式属于 **行为型模式（Behavioral Pattern）**。

行为型模式关注的是**对象之间的职责分配与通信方式**——它不关心"对象长什么样"（那是创建型、结构型的职责），而是回答"对象之间如何交互、如何分配行为、谁负责做什么"。策略模式把"一个可变的行为（算法）"从使用它的类中抽离出去，封装为独立的对象，本质上是行为型模式"把会变化的行为取出并封装起来，以便以后可以改动或扩展而不影响其他部分"这一思想的典型代表。

## 设计意图

GoF 在《设计模式：可复用面向对象软件的基础》中的原始意图是：

> 定义一系列的算法，把它们一个个封装起来，并且使它们可相互替换。本模式使得算法可独立于使用它的客户而变化。

拆解为三个关键点：

1. **"一系列算法"**——多个实现同一目标的不同做法（微信支付、支付宝支付、银行卡支付）；
2. **"封装"**——每个算法是一个独立的类，内部细节对外隐藏；
3. **"可独立变化"**——新增或修改算法，不影响 Context 与客户端代码，符合开闭原则。

## 解决的核心问题

**核心问题：算法（行为）的多种实现与使用方代码的耦合。**

典型反例（硬编码分支）：

```java
if ("wechat".equals(type)) {
    // 微信支付逻辑 ...
} else if ("alipay".equals(type)) {
    // 支付宝逻辑 ...
} else if ("bank".equals(type)) {
    // 银行卡逻辑 ...
}
```

这种写法带来三大痛点：

- **违反开闭原则**：每新增一种支付方式都要修改已稳定的支付方法，改动风险大；
- **违反单一职责**：方法里塞满了所有支付方式的细节，臃肿且难以阅读；
- **无法复用与测试**：算法无法独立提取、单独测试，也难以在运行时动态切换。

策略模式通过"面向接口 + 组合 + 委托"把三个痛点一并消除：

| 痛点 | 策略模式的解法 |
| --- | --- |
| 新增算法要改旧代码 | 新增实现类即可，Context 面向接口不变 |
| 算法细节混在调用处 | 细节下沉到具体策略类 |
| 运行时无法切换 | Context 的 setStrategy 随时替换策略对象 |

## 适用场景

1. **多种可互换的支付/登录/通知渠道**：电商支付（微信/支付宝/银行卡）、消息推送（短信/邮件/站内信），运行时由用户选择；
2. **排序与比较规则**：同一集合按价格、销量、评分等不同维度排序，如 `Comparator`；
3. **资源加载方式**：Spring 的 `Resource` 体系按 URL 前缀选择 `ClassPathResource`、`FileSystemResource`、`HttpResource` 等不同加载策略；
4. **折扣/定价/风控规则引擎**：满减、打折、直减等促销策略，营销活动频繁变化，需"配置 + 策略"快速接入；
5. **压缩与加密算法选择**：ZIP/GZIP 压缩、MD5/SHA256/AES 加密，按场景按安全等级切换；
6. **路线规划 / 导航算法**：最短时间、最短距离、避开高速等多种导航策略。

## 实现原理

### 关键角色与协作机制

```mermaid
classDiagram
    class PaymentContext {
        -PaymentStrategy strategy
        +setStrategy(PaymentStrategy)
        +executePay(double)
    }
    class PaymentStrategy {
        <<interface>>
        +pay(double)
    }
    class WechatPayStrategy {
        +pay(double)
    }
    class AlipayStrategy {
        +pay(double)
    }
    class BankCardStrategy {
        +pay(double)
    }
    PaymentContext o--> PaymentStrategy : 持有并委托
    PaymentStrategy <|.. WechatPayStrategy
    PaymentStrategy <|.. AlipayStrategy
    PaymentStrategy <|.. BankCardStrategy
```

- **PaymentContext（Context）**：持有一个 `PaymentStrategy` 引用，`executePay` 不做任何具体支付逻辑，只做前置检查后调用 `strategy.pay(amount)`——纯委托；
- **PaymentStrategy（Strategy 接口）**：声明统一的算法契约，是 Context 与各算法之间唯一的耦合点；
- **WechatPayStrategy / AlipayStrategy / BankCardStrategy（ConcreteStrategy）**：各自实现接口，封装不同渠道的支付细节。

### 运行时序

1. 客户端选定某个具体策略，通过构造器或 `setStrategy()` 注入 Context；
2. 客户端调用 `context.executePay(amount)`；
3. Context 校验后调用 `strategy.pay(amount)`；
4. 虚拟机按策略对象的实际类型执行对应实现（多态分派）；
5. 客户端需要换算法时，再次调用 `setStrategy()` 注入新的策略对象，**Context 代码零改动**。

### 要点说明

- **组合优先于继承**：把"变化的行为"抽出来组合，比在父类里写大量可覆盖方法更干净；
- **策略可无状态**：多数策略类不持有上下文状态，可作为单例或用 Lambda 表达（`Comparator.comparing(...)` 正是单方法接口的天然 Lambda 用法）；
- **警惕策略爆炸**：算法维度超过 3 个以上时可结合工厂/注册表统一管理策略实例。

## UML 类图说明

类图中的三个角色逐个说明：

| 角色 | 类图中位置 | 职责 |
| --- | --- | --- |
| Context（环境） | `PaymentContext` | 持有 `strategy` 字段并对外提供统一入口，本身不包含任何具体算法 |
| Strategy（抽象策略） | `PaymentStrategy` 接口 | 声明唯一契约方法 `pay(double)`，是唯一耦合点 |
| ConcreteStrategy（具体策略） | `WechatPayStrategy`、`AlipayStrategy`、`BankCardStrategy` | 各自实现一种渠道的支付逻辑，彼此完全独立，可自由增删 |

类图上的关系：

- `PaymentContext o--> PaymentStrategy`：组合关系（菱形在 Context 一端），Context 生命周期内持有并使用一个策略对象；
- `PaymentStrategy <|.. XxxStrategy`：实现关系，三实三虚，新增渠道只需"多一条虚线 + 一个实现类"。

## 代码示例解析

下面的 Demo 以"电商结算选择支付方式"为场景，`PaymentContext` 在运行时先后切换三种支付策略。

### 1. 抽象策略接口

```java
/**
 * 支付策略接口（抽象策略角色 Strategy）
 * 上下文（PaymentContext）只依赖此接口，不关心具体实现。
 */
public interface PaymentStrategy {

    /**
     * 执行支付
     * @param amount 支付金额（单位：元）
     */
    void pay(double amount);
}
```

**解析**：接口只声明"做什么"（pay），不关心"怎么做"。这一个方法就是 Context 与所有算法之间唯一的耦合面——接口越窄，扩展越自由。

### 2. 三个具体策略

```java
/** 微信支付（具体策略角色） */
public class WechatPayStrategy implements PaymentStrategy {
    @Override
    public void pay(double amount) {
        System.out.printf("[微信支付] 使用微信扫码支付 %.2f 元，享受随机立减优惠%n", amount);
    }
}

/** 支付宝支付（具体策略角色） */
public class AlipayStrategy implements PaymentStrategy {
    @Override
    public void pay(double amount) {
        System.out.printf("[支付宝] 使用支付宝余额支付 %.2f 元，赠送 %.2f 元消费红包%n",
                amount, amount * 0.01);
    }
}

/** 银行卡支付（具体策略角色） */
public class BankCardStrategy implements PaymentStrategy {
    @Override
    public void pay(double amount) {
        System.out.printf("[银行卡] 使用银行卡网关支付 %.2f 元，单笔限额 50000 元%n", amount);
    }
}
```

**解析**：每个具体策略只实现自己的渠道细节，互不知晓彼此存在。真实的系统中，这些类内部会分别调用各自 SDK；但对外，它们的"形状"完全相同，因而可以互相替换。

### 3. 环境类（核心）

```java
/**
 * 支付上下文（环境角色 Context）
 * 持有一个策略引用，并在运行时允许替换策略。
 */
public class PaymentContext {

    /** 当前使用的支付策略 */
    private PaymentStrategy strategy;

    public PaymentContext(PaymentStrategy strategy) {
        this.strategy = strategy;
    }

    /** 运行时切换策略——策略模式最核心的扩展点 */
    public void setStrategy(PaymentStrategy strategy) {
        this.strategy = strategy;
    }

    /** 执行支付：算法的使用方（Context）不关心具体算法细节 */
    public void executePay(double amount) {
        if (strategy == null) {
            throw new IllegalStateException("尚未选择支付方式");
        }
        System.out.println("发起支付请求 ...");
        strategy.pay(amount);   // 纯委托，多态分派
        System.out.println("支付流程结束。");
    }
}
```

**解析**：注意 `executePay` 中只有一句 `strategy.pay(amount)`——Context 完全没有分支判断，把"用哪个算法"的选择权交给外部，把"何时执行"留给自己。

### 4. 客户端测试类

```java
public class StrategyDemo {
    public static void main(String[] args) {
        PaymentContext context = new PaymentContext(new WechatPayStrategy());
        context.executePay(199.00);

        System.out.println("---------- 用户切换支付方式 ----------");
        context.setStrategy(new AlipayStrategy());
        context.executePay(328.50);

        System.out.println("---------- 用户再次切换支付方式 ----------");
        context.setStrategy(new BankCardStrategy());
        context.executePay(12000.00);
    }
}
```

**运行输出**：

```text
发起支付请求 ...
[微信支付] 使用微信扫码支付 199.00 元，享受随机立减优惠
支付流程结束。
---------- 用户切换支付方式 ----------
发起支付请求 ...
[支付宝] 使用支付宝余额支付 328.50 元，赠送 3.29 元消费红包
支付流程结束。
---------- 用户再次切换支付方式 ----------
发起支付请求 ...
[银行卡] 使用银行卡网关支付 12000.00 元，单笔限额 50000 元
支付流程结束。
```

**解析**：三次支付调用的是**同一个** `executePay`，唯一的差别是注入的策略对象——这就是"算法可独立于使用它的客户而变化"的直接体现。

## 优缺点分析

| 维度 | 内容 |
| --- | --- |
| 优点 1 | **消除条件分支**：用多态取代成串的 if-else / switch，代码可读性、可维护性显著提升 |
| 优点 2 | **符合开闭原则**：新增算法只加实现类，不改 Context，回归测试范围大幅缩小 |
| 优点 3 | **算法可独立演化与复用**：策略类可被多个 Context 复用，也可独立进行单元测试 |
| 缺点 1 | **类数量膨胀**：每种算法一个类，策略维度多时类的数量会快速增长 |
| 缺点 2 | **客户端必须了解策略差异**：选择哪个策略的逻辑仍在客户端，客户端需要"知道所有可选项" |
| 缺点 3 | **增加通信开销**：Context 与策略之间多了一层间接调用；策略间如需共享状态，需额外传递参数 |

## 与其他模式的对比

### 策略模式 vs 状态模式

两者结构几乎一模一样（Context + 接口 + 多实现），差异在于**意图**：

| 对比项 | 策略模式 | 状态模式 |
| --- | --- | --- |
| 意图 | 封装"算法"，算法之间**平等、可互换** | 封装"状态"，状态之间**有流转规则** |
| 谁发起切换 | 通常由**客户端**主动 set | 通常由**状态对象自己**触发迁移 |
| 实现类是否知道彼此 | 完全不知 | 常需知道下一状态是谁（甚至互相引用） |
| 例子 | 选择支付方式 | 订单状态机（待支付→已支付→已发货） |

经验法则：客户端选、选完不再变 → 策略；对象内部随事件自动流转 → 状态。

### 策略模式 vs 模板方法模式

两者都是"把可变行为从骨架中抽出来"：

| 对比项 | 策略模式（对象行为型） | 模板方法模式（类行为型） |
| --- | --- | --- |
| 实现手段 | **组合**（注入接口实现） | **继承**（子类覆盖钩子方法） |
| 切换时机 | 运行时可换，同一个对象反复切换 | 编译期固定，子类决定实现 |
| 粒度 | 替换整个算法 | 只填充算法中的个别步骤 |
| 关系 | "整体算法换一个" | "固定流程，个别步骤换" |

二者可组合：模板方法里某个步骤的具体实现，本身就可以注入一个策略。

### 一个补充

策略接口若只有一个抽象方法（如本例的 `pay`），就是天然的 `@FunctionalInterface`，可直接用 Lambda 或方法引用提供策略——`Comparator.comparing(User::getAge)` 正是这种现代写法。

## 实际业务应用案例

### 1. JDK —— `java.util.Comparator`

`Comparator` 是 JDK 中最著名的策略接口：`Collections.sort(list, comparator)` 中，`list` 是 Context，`Comparator` 是策略。同一个集合传入不同的 Comparator 实例，即可按价格、销量、评分等不同维度排序；Java 8 之后更是直接用 Lambda 提供："按价格升序" 就是 `list.sort(Comparator.comparing(Goods::getPrice))`。排序算法（TimSort）完全不用关心比较规则——这正是策略模式"算法独立于客户变化"的教科书实现。

### 2. Spring Framework —— `Resource` 资源加载策略

Spring 按"资源位置"的不同封装了统一的 `Resource` 抽象（策略接口）与一系列具体策略：`ClassPathResource`、`FileSystemResource`、`UrlResource`、`ServletContextResource` 等。`ResourceLoader`（Context）根据传入的路径前缀（`classpath:`、`file:`、`http:`）选择并返回不同的 `Resource` 策略实现，调用方只面向 `getInputStream()` 这一统一契约编程，完全无感知底层加载细节。

### 3. 电商 / 支付业务 —— 支付方式与营销规则

几乎所有电商交易系统都有 `PaymentChannel` 抽象：`WechatPayChannel`、`AlipayChannel`、`UnionPayChannel` 等具体策略。结算页选中渠道时把对应策略注入下单 Context，退款、对账流程同理。另一个典型是**营销定价**：满减、满折、直减、买赠各自封装为 `PromotionStrategy`，运营按活动 ID 从注册表取策略——新增促销玩法只加一个实现类 + 一行注册，主干流程不动。

