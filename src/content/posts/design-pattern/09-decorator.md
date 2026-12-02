---
slug: design-pattern-09-decorator
title: 装饰器模式（Decorator）
description: 动态地给对象添加额外职责，比继承更灵活，可多层叠加装饰而不改变原接口。
published: 2025-09-27
updated: 2025-09-27
tags:
  - 设计模式
  - Java
category: 设计模式
draft: false
---

# 装饰器模式（Decorator）

## 模式定义与核心概念

装饰器模式（Decorator Pattern）是一种结构型设计模式，它**动态地给一个对象添加一些额外的职责**。就增加功能来说，装饰器模式比生成子类更为灵活——它不改变原对象的接口，而是把原对象"包一层"，在转发调用前后附加自己的增强逻辑，并且可以**层层嵌套、任意叠加**。

核心隐喻是"俄罗斯套娃"或"穿衣服"：一个人穿上 T 恤再套上外套，他还是那个人（接口不变），但"描述"和"价格"（行为）变了；衣服还可以再叠加大衣、帽子，数量与顺序都由运行期决定。

模式涉及的核心概念：

| 概念 | 说明 |
| ---- | ---- |
| 抽象构件（Component） | 装饰器与被装饰对象共用的接口 |
| 具体构件（ConcreteComponent） | 被装饰的原始对象，提供基础实现 |
| 抽象装饰器（Decorator） | 实现 Component 并**持有**一个 Component 引用，默认把调用转发给它 |
| 具体装饰器（ConcreteDecorator） | 在转发的基础上添加自己的增强职责 |

## 模式分类

装饰器模式属于 **结构型模式**。

结构型模式关注**如何组装类与对象以获得更强大的结构**。装饰器的组装方式是"**同接口包裹**"：装饰器与被装饰者实现同一接口，通过组合形成一条包裹链，从而在不使用继承的情况下实现功能的动态叠加。它与其他结构型模式的显著区别在于：适配器会**改变**接口，外观会**简化**接口，而装饰器**完全保留**原接口——对客户端而言，装饰前与装饰后是同一种东西。

## 设计意图

GoF 给出的意图是：

> 动态地给一个对象添加一些额外的职责。就增加功能而言，Decorator 模式相比生成子类更为灵活。

其本质是解决"**功能组合爆炸**"：若用继承为对象增加 N 种可选功能，需要 `2^N` 个子类；而装饰器只需 N 个装饰类，运行期自由组合。同时，装饰过程是**运行期**的、可撤销的（换一个未装饰的引用即可），继承则是编译期固定的。

## 解决的核心问题

- **继承导致的子类爆炸**：`加奶咖啡`、`加糖咖啡`、`加奶加糖咖啡`……每种组合一个子类，无法维护。
- **运行期动态增强**：功能叠加在程序运行时才能确定（按用户选择、按配置），继承无法做到。
- **不能修改原类**：原始构件来自第三方或被多方共用，不允许为每种增强场景修改它。
- **职责的可插拔与顺序无关**：增强逻辑彼此独立，应当像积木一样自由拆装。

## 适用场景

- 需要**动态、透明**地给对象增加职责，且不能（或不宜）用继承扩展。
- 功能增强项较多且**可自由组合**：如 `java.io` 流的"缓冲 + 编码 + 数据类型"任意叠加。
- 需要**运行期增减**职责，或需要在若干装饰器间**切换顺序**。
- 类的继承体系被 `final` 限制，无法子类化，但仍需扩展（如 String 的包装类思路）。
- 希望把"核心功能"与"横切增强"（日志、计时、重试、缓存）分离成可插拔件。
- 作为**代理模式以外的轻量替代**：当增强逻辑简单且无需控制生命周期时，装饰器更直观。

## 实现原理

关键角色的协作机制：

1. 客户端构造 **ConcreteComponent**（基础对象）；
2. 依据需要的职责依次创建 **ConcreteDecorator**，每次都把"上一个对象"作为构造参数传入，形成包裹链：
   `Sugar(Milk(SimpleCoffee))`；
3. 客户端调用最外层的接口方法；**请求沿链层层内转**，途经每一层装饰器都附加自己的增强（改描述、加价格）；
4. 内层返回结果逐层**回传并叠加**，最终回到客户端——整个过程对客户端完全透明。

要点说明：

| 要点 | 说明 |
| ---- | ---- |
| 接口一致性 | Decorator 必须**实现与构件相同的接口**，这是"透明"的前提 |
| 组合优于继承 | Decorator 持有 Component 引用而非继承 Component 子类 |
| 单向包裹链 | 每个装饰器只持有 1 个被装饰对象（区别于组合模式的一对多） |
| 抽象装饰器的价值 | 集中编写"默认转发"，具体装饰器只覆盖关心的方法，避免重复代码 |
| 叠加顺序 | 不同顺序会形成不同链（`Milk(Sugar(x))` 与 `Sugar(Milk(x))` 行为可能不同） |

## UML 类图说明

```mermaid
classDiagram
    class Coffee {
        <<interface>>
        +description() String
        +cost() double
    }
    class SimpleCoffee {
        +description() String
        +cost() double
    }
    class CoffeeDecorator {
        <<abstract>>
        #delegate: Coffee
        +description() String
        +cost() double
    }
    class MilkDecorator {
        +description() String
        +cost() double
    }
    class SugarDecorator {
        +description() String
        +cost() double
    }
    class DecoratorDemo

    Coffee <|.. SimpleCoffee
    Coffee <|.. CoffeeDecorator
    CoffeeDecorator <|-- MilkDecorator
    CoffeeDecorator <|-- SugarDecorator
    CoffeeDecorator o--> Coffee : 委托被装饰对象（可多层嵌套）
    DecoratorDemo ..> Coffee : 面向接口，逐层包装
```

- **Coffee（Component）**：抽象构件，装饰链上所有对象共同的接口，保证"装饰后仍是咖啡"。
- **SimpleCoffee（ConcreteComponent）**：具体构件，提供基础实现，是链的起点。
- **CoffeeDecorator（Decorator）**：抽象装饰器，实现 Coffee 并持有 `delegate` 引用；`description()`/`cost()` 默认原样转发，为子类省去重复代码。
- **MilkDecorator / SugarDecorator（ConcreteDecorator）**：具体装饰器，在转发结果上追加自己的职责（拼接描述、增加价格），各自只关心自己的增强。
- **DecoratorDemo（Client）**：负责组装包裹链，并始终通过 `Coffee` 接口操作最外层对象。

## 代码示例解析

场景：咖啡订单系统，饮品可自由叠加"牛奶""糖"等配料，价格与描述随之累加。

抽象构件与具体构件：

```java
/**
 * 抽象构件（Component）：装饰器与被装饰对象共用的接口。
 */
public interface Coffee {
    String description();
    double cost();
}

/**
 * 具体构件（ConcreteComponent）：基础款"原味咖啡"，被装饰的原始对象。
 */
public class SimpleCoffee implements Coffee {
    @Override
    public String description() {
        return "原味咖啡";
    }

    @Override
    public double cost() {
        return 15.0;
    }
}
```

**解析**：`Coffee` 是整个体系的公共契约——装饰链上的每个节点（无论基础款还是装饰器）都是 `Coffee`，客户端因此可以无感叠加。`SimpleCoffee` 只提供最朴素的能力。

抽象装饰器：

```java
/**
 * 抽象装饰器（Decorator）：实现 Coffee 接口并持有 Coffee 引用，
 * 默认把所有方法"原样转发"给被装饰对象。
 */
public abstract class CoffeeDecorator implements Coffee {
    protected final Coffee delegate;   // 被装饰对象（可能是基础款，也可能是其他装饰器）

    protected CoffeeDecorator(Coffee delegate) {
        this.delegate = delegate;
    }

    @Override
    public String description() {
        return delegate.description();
    }

    @Override
    public double cost() {
        return delegate.cost();
    }
}
```

**解析**：这一层是减少样板代码的关键——"默认转发"集中写在基类中，具体装饰器只需覆盖自己关心的方法；`delegate` 的类型是 `Coffee` 而非 `SimpleCoffee`，因此它可以包裹基础款，也可以包裹另一个装饰器，这正是"多层叠加"得以实现的原因。

具体装饰器（可多层叠加）：

```java
/** 具体装饰器 A：加牛奶 */
public class MilkDecorator extends CoffeeDecorator {
    public MilkDecorator(Coffee delegate) {
        super(delegate);
    }

    @Override
    public String description() {
        return delegate.description() + " + 牛奶";
    }

    @Override
    public double cost() {
        return delegate.cost() + 3.0;   // 先转发，再增强
    }
}

/** 具体装饰器 B：加糖 */
public class SugarDecorator extends CoffeeDecorator {
    public SugarDecorator(Coffee delegate) {
        super(delegate);
    }

    @Override
    public String description() {
        return delegate.description() + " + 糖";
    }

    @Override
    public double cost() {
        return delegate.cost() + 1.0;
    }
}
```

**解析**：每个具体装饰器只表达"我这一层增加什么"，先调用 `delegate` 拿到被装饰对象的结果，再在其上叠加。装饰器之间彼此独立、互不知晓。

客户端组装多层装饰链：

```java
public class DecoratorDemo {
    public static void main(String[] args) {
        Coffee order = new SimpleCoffee();
        System.out.printf("%s = %.1f 元%n", order.description(), order.cost());

        order = new MilkDecorator(order);    // 第一层：加牛奶
        System.out.printf("%s = %.1f 元%n", order.description(), order.cost());

        order = new SugarDecorator(order);   // 第二层：再加糖，形成 Sugar(Milk(Simple))
        System.out.printf("%s = %.1f 元%n", order.description(), order.cost());

        // 反向顺序：Milk(Sugar(Simple))
        Coffee another = new MilkDecorator(new SugarDecorator(new SimpleCoffee()));
        System.out.printf("%s = %.1f 元%n", another.description(), another.cost());
    }
}
```

**解析**：`order` 的引用类型始终是 `Coffee`——每包一层，客户端代码的写法不变。调用 `cost()` 时，请求从最外层的 `SugarDecorator` 出发，途经 `MilkDecorator`，抵达 `SimpleCoffee`，再逐层带着增量返回。运行输出：

```text
原味咖啡 = 15.0 元
原味咖啡 + 牛奶 = 18.0 元
原味咖啡 + 牛奶 + 糖 = 19.0 元

== 反向顺序叠加（先糖后奶）==
原味咖啡 + 糖 + 牛奶 = 19.0 元
```

两个方向价格相同但描述顺序不同，直观展示了"装饰顺序 = 链的顺序"。

## 优缺点分析

| 优点                                      | 缺点                                  |
| --------------------------------------- | ----------------------------------- |
| 比继承灵活得多：N 个装饰类即可表达 `2^N` 种功能组合，且支持运行期组装 | 产生大量小对象（每包一层多一个对象），加重内存与 GC 负担      |
| 符合开闭原则：新增装饰器不影响任何既有代码，原类零修改             | 包裹链较长时，排查问题、调试跟踪的链路变长，可读性下降         |
| 职责高度内聚：每个装饰器只负责一种增强，符合单一职责原则            | 实例化顺序（装配顺序）代表不同的行为语义，错误顺序可能造成隐蔽 bug |
| 可动态撤销/替换某层职责，比继承的静态结构灵活                 | 不能约束客户端绕过装饰器直接持有被装饰对象，"漏装饰"风险由约定保证  |
| 抽象装饰器统一转发样板，扩展成本极低                      | 接口方法很多时，即便大多数方法无需增强，具体装饰器也需理解全部方法   |

## 与其他模式的对比

| 对比维度 | 装饰器（Decorator） | 适配器（Adapter） | 代理（Proxy） |
| ---- | ---- | ---- | ---- |
| 接口是否改变 | **不改变**接口，装饰前后类型一致 | **改变**接口，把旧接口翻译成新接口 | 不改变接口（与目标实现同一接口） |
| 包裹数量 | 一对一（可链式多层） | 一对一（通常一层） | 一对一 |
| 主要意图 | 动态**增强**职责 | 兼容**不匹配**的接口 | **控制访问**（延迟加载、权限、远程、计数） |
| 对象关系 | 客户端通常自己组装装饰链 | 客户端面向 Target 使用现成适配器 | 客户端拿到代理即可用，代理常隐式生成 |
| 典型例子 | `BufferedInputStream`、`Collections.unmodifiableList` | `InputStreamReader`、`HandlerAdapter` | JDK 动态代理、MyBatis Mapper 接口 |

**装饰器 vs 代理**：两者结构几乎相同（都实现同一接口并持有目标引用），区分靠意图——装饰器强调"给对象**加功能**"，由客户端主动组装；代理强调"**控制对对象的访问**"，生命周期与访问控制由代理方接管，客户端往往感知不到代理的存在。

**装饰器 vs 组合**：结构同为"同接口 + 持有引用"，但装饰器是一对一的纵向包裹链，组合是一对多的横向聚合树（详见组合模式一篇的对比表）。

## 实际业务应用案例

1. **`java.io` 流体系**：最经典的装饰器应用——`FileInputStream`（具体构件）可被 `BufferedInputStream`（缓冲装饰）包裹，再被 `DataInputStream`（类型读取装饰）包裹：`new DataInputStream(new BufferedInputStream(new FileInputStream(file)))`；`InputStreamReader` / `BufferedReader` 在字符流一侧同理层层叠加。`java.util.Collections` 的 `unmodifiableList()`、`synchronizedList()` 则是"可撤销职责"的轻量装饰器。

2. **Spring 的缓存与事务包装**：`org.springframework.cache.Cache` 接口有 `TransactionAwareCacheDecorator`，为任意 Cache 实现增加"事务提交后再写入"的增强而不改变 `Cache` 接口；`HttpServletRequestWrapper` / `ResponseWrapper`（Servlet 规范、Spring 广泛使用）允许在过滤器链中包装请求响应对象以增强 header 读取、body 缓存等能力，是 Web 层最常用的装饰器。类似的还有 Spring Security 的 `DelegatingPasswordEncoder`。

3. **业务系统中的"订单增强链"**：典型电商场景——下单金额计算可用装饰器组织"会员折扣 → 满减 → 优惠券 → 运费"的叠加链，每一层实现统一的 `PriceCalculator` 接口、包裹上游计算器，营销规则按配置动态装配、随时增删；同理还有"风控审批链""日志/计时/重试中间件"对 RPC 客户端的层层包装（Dubbo Filter、OkHttp Interceptor 本质都是装饰器思想的链式变体）。
