---
slug: design-pattern-02-factory-method
title: 工厂方法模式（Factory Method）
description: 定义创建对象的接口，把实例化延迟到子类，新增产品无需修改既有代码，符合开闭原则。
published: 2025-08-09
updated: 2025-08-09
tags:
  - 设计模式
  - Java
category: 设计模式
draft: false
---

# 工厂方法模式（Factory Method）

## 模式定义与核心概念

工厂方法模式（Factory Method Pattern）定义一个用于创建对象的接口（工厂方法），但**让子类决定实例化哪一个产品类**。对象的生产过程被延迟到具体工厂子类中完成。

核心角色一句话概括：

- **抽象创建者（Creator）**：声明工厂方法，返回抽象产品；
- **具体创建者（Concrete Creator）**：重写工厂方法，产出具体产品；
- **抽象产品（Product）**：定义产品的公共接口；
- **具体产品（Concrete Product）**：产品的具体实现。

## 模式分类

工厂方法模式属于 GoF 23 种设计模式中的**创建型模式（Creational Pattern）**。

创建型模式的共同目标是**封装对象创建的具体细节**，使调用方只面向抽象（接口/父类）编程。除工厂方法外，本家族还包括单例模式、抽象工厂模式、建造者模式和原型模式。工厂方法是其中"通过继承实现多态创建"的代表。

## 设计意图

GoF 对工厂方法模式的原始意图表述为：

> 定义一个用于创建对象的接口，让子类决定实例化哪一个类。工厂方法使一个类的实例化延迟到其子类。

注意两点：一是"延迟到子类"意味着创建逻辑由**继承体系**承担，具体建什么由具体工厂说了算；二是调用方拿到的永远是抽象产品类型，与具体类解耦。

## 解决的核心问题

不用工厂方法模式时会遇到的痛点：

- **调用方与具体类强耦合**：业务代码里到处是 `new ConsoleLogger()`、`new FileLogger()`，更换实现要改动所有调用点；
- **违反开闭原则**：新增一种产品就要修改既有分支逻辑（简单工厂的 `switch` 判断），既有代码面临回归风险；
- **创建逻辑分散**：如果创建产品还伴随初始化、资源登记等复杂过程，散落各处的 `new` 无法统一管控；
- **难以测试**：调用方直接 `new` 具体类，单元测试时无法注入 mock 实现。

## 适用场景

- **日志框架**：按环境选择控制台、文件、远程等不同的日志器实现；
- **数据访问层**：同一套业务代码运行在 MySQL、Oracle、PostgreSQL 等不同数据库之上；
- **支付/消息渠道**：微信、支付宝、短信、邮件等渠道实现可插拔；
- **框架的 SPI 扩展点**：框架定义抽象工厂，由插件方提供具体工厂实现（如 JDBC `Driver` 的注册机制）；
- **对象创建伴随复杂准备过程**：如需要读取配置、建立连接后才返回产品；
- **不希望调用方知道确切 concrete 类型**：只暴露接口，隐藏实现细节。

## 实现原理

四个角色的协作机制如下：

1. **抽象创建者** `LoggerFactory` 中声明工厂方法 `createLogger()`，并实现一段"模板化"业务流程 `getLogger()`：先调用工厂方法拿到产品，再执行通用逻辑（如初始化日志）。这其实是工厂方法与[模板方法模式](23-template-method)思想的天然结合；
2. **具体创建者** `ConsoleLoggerFactory` / `FileLoggerFactory` 各自重写 `createLogger()`，分别返回 `ConsoleLogger` 与 `FileLogger`；
3. **调用方**只持有 `LoggerFactory` 与 `Logger` 两个抽象类型，需要切换产品时**只需换一个具体工厂**，业务代码零改动；
4. **扩展新产品**（如 `RedisLogger`）时，只需新增 `RedisLogger` 与 `RedisLoggerFactory` 两个类，完全符合"对扩展开放、对修改关闭"。

## UML 类图说明

```mermaid
classDiagram
    class LoggerFactory {
        <<abstract>>
        +getLogger() Logger
        #createLogger()* Logger
    }
    class ConsoleLoggerFactory {
        #createLogger() Logger
    }
    class FileLoggerFactory {
        #createLogger() Logger
    }
    class Logger {
        <<interface>>
        +log(String message) void
    }
    class ConsoleLogger {
        +log(String message) void
    }
    class FileLogger {
        +log(String message) void
    }

    LoggerFactory <|-- ConsoleLoggerFactory
    LoggerFactory <|-- FileLoggerFactory
    Logger <|.. ConsoleLogger
    Logger <|.. FileLogger
    ConsoleLoggerFactory ..> ConsoleLogger : createLogger()
    FileLoggerFactory ..> FileLogger : createLogger()
    LoggerFactory ..> Logger : 依赖抽象产品
```

- **LoggerFactory（抽象创建者）**：`getLogger()` 是对外业务方法，`createLogger()`（`#` 表示 protected 抽象方法）是工厂方法，留给子类实现；
- **ConsoleLoggerFactory / FileLoggerFactory（具体创建者）**：各自只负责生产一种产品；
- **Logger（抽象产品）**：所有日志器的统一接口，调用方只认识它；
- **虚线依赖 `..>`**：具体工厂创建具体产品，但工厂方法签名返回的仍是抽象类型。

## 代码示例解析

### 抽象产品与具体产品

```java
/**
 * 产品接口：日志记录器（抽象产品）
 */
public interface Logger {
    /** 记录一条日志 */
    void log(String message);
}

/** 具体产品：控制台日志记录器 */
public class ConsoleLogger implements Logger {
    @Override
    public void log(String message) {
        System.out.println("[CONSOLE] " + message);
    }
}

/** 具体产品：文件日志记录器 */
public class FileLogger implements Logger {
    @Override
    public void log(String message) {
        System.out.println("[FILE]（写入 app.log）" + message);
    }
}
```

**解析**：两个具体产品只依赖 `Logger` 接口做同一件事的不同实现。将来再新增 `RedisLogger` 也不会触碰这里的代码。

### 抽象创建者与具体创建者

```java
public abstract class LoggerFactory {

    /**
     * 工厂方法：由子类决定具体创建哪种日志器。
     * 这正是工厂方法模式与简单工厂的本质区别所在。
     */
    protected abstract Logger createLogger();

    /**
     * 模板化的业务流程：创建日志器并记录一条系统日志。
     */
    public Logger getLogger() {
        Logger logger = createLogger();
        logger.log("日志器初始化完成");
        return logger;
    }
}

/** 具体创建者：控制台日志器工厂 */
public class ConsoleLoggerFactory extends LoggerFactory {
    @Override
    protected Logger createLogger() {
        return new ConsoleLogger();
    }
}

/** 具体创建者：文件日志器工厂 */
public class FileLoggerFactory extends LoggerFactory {
    @Override
    protected Logger createLogger() {
        return new FileLogger();
    }
}
```

**解析**：

- 工厂方法 `createLogger()` 用 `protected abstract` 声明，明确"只许子类实现，不许外界直接调用"；
- `getLogger()` 中"创建 + 初始化"的通用流程在抽象创建者中写死，具体创建者无须重复，这是工厂方法优于简单工厂的关键：**创建逻辑通过多态分发，而不是 if/else 集中判断**；
- 每个具体工厂职责单一，新增产品时只是平行地加一个子类。

### 客户端

```java
public class FactoryMethodDemo {

    public static void main(String[] args) {
        LoggerFactory consoleFactory = new ConsoleLoggerFactory();
        Logger consoleLogger = consoleFactory.getLogger();
        consoleLogger.log("服务启动成功");

        LoggerFactory fileFactory = new FileLoggerFactory();
        Logger fileLogger = fileFactory.getLogger();
        fileLogger.log("订单已落库");
    }

    /** 通用业务方法：接收任意工厂，体现"依赖抽象而非实现" */
    private static void useAnyLogger(LoggerFactory factory, String message) {
        Logger logger = factory.getLogger();
        logger.log(message);
    }
}
```

**解析**：`main` 方法中变量全部声明为抽象类型 `LoggerFactory` / `Logger`；`useAnyLogger()` 更是极端——它连用的是哪种日志器都不知道，把"选哪种实现"完全交给外部注入。

## 优缺点分析

**优点**：

1. **符合开闭原则**：新增产品只需新增一对"具体产品 + 具体工厂"类，不修改任何既有代码；
2. **调用方只依赖抽象**：产品类型的耦合被消除，切换实现零成本，测试时可注入 mock 工厂；
3. **单一职责**：每个具体工厂只负责创建一种产品，创建逻辑不再堆在一个大 `switch` 里。

**缺点**：

1. **类的数量成对增加**：每加一种产品就要加两个类，小项目里反而显得冗余；
2. **层次固定、灵活性有限**：一个具体工厂只对应一种产品，产品线变多时类图会迅速膨胀（此时更适合抽象工厂模式）；
3. **客户端仍需选择工厂**：虽然"选产品"变成了"选工厂"，选择这个动作没有消失，只是被推到了边界处。

## 与其他模式的对比

| 对比项 | 工厂方法模式 | 简单工厂 |
| --- | --- | --- |
| 结构 | 工厂抽象父类 + 多个具体工厂子类 | 一个工厂类 + 集中式 if/switch |
| 新增产品 | 新增子类，符合开闭原则 | 必须修改工厂方法，违反开闭原则 |
| 适用规模 | 产品种类稳定增长 | 产品少且几乎不扩展 |

- **工厂方法 vs 抽象工厂模式**：工厂方法生产**一种**产品（一个工厂方法）；抽象工厂生产**一族**产品（多个工厂方法），强调"配套"。本文的日志器案例如果再引入"加密日志器"这一同族维度，就自然演进为抽象工厂——可参考下一篇抽象工厂模式。
- **工厂方法 vs 建造者模式**：工厂方法"一步到位"地返回一个现成产品，调用方不关心构造细节；建造者用于"分多步装配"复杂对象，强调构造过程本身。产品简单且创建无脑选工厂方法，产品字段多、装配有顺序约束时用建造者。
- **工厂方法 vs 单例模式**：单例约束实例数量唯一，工厂方法不做数量约束。两者常组合：具体工厂本身实现为单例，避免反复建厂的开销。

## 实际业务应用案例

1. **JDBC `java.sql.DriverManager` / `Connection`**：`DriverManager` 作为入口，不同数据库厂商（MySQL、Oracle）各自注册驱动实现，应用通过统一的 `getConnection()` 拿到不同数据库的 `Connection` 产品，是工厂方法思想的经典体现。
2. **Java 集合框架的 `List.iterator()`**：`AbstractList` 声明了 `iterator()` 这个工厂方法，各具体容器子类（`ArrayList`、`LinkedList`）各自返回自己专属的 `Iterator` 实现产品——GoF 原著在 Java 集合上的活例子。
3. **Spring 的 `FactoryBean` 接口**：Spring 允许开发者实现 `FactoryBean<T>`，把复杂对象的创建逻辑交给 `getObject()` 这个工厂方法，容器调用它来决定生产哪种 Bean，大量用于框架内部（如 `SqlSessionFactoryBean`）与中间件集成。
