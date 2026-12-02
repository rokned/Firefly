---
slug: design-pattern-22-template-method
title: 模板方法模式（Template Method）
description: 父类固定算法骨架，子类实现可变步骤，复用流程同时允许定制细节。
published: 2026-03-14
updated: 2026-03-14
tags:
  - 设计模式
  - Java
category: 设计模式
draft: false
---

# 模板方法模式（Template Method Pattern）

## 模式定义与核心概念

模板方法模式在一个抽象类中定义一个算法的**骨架**（固定流程），把骨架中某些步骤的具体实现**延迟到子类**。模板方法（Template Method）本身声明为 `final`，使流程顺序不可被篡改；子类通过覆盖钩子方法或抽象方法来定制个别步骤，而不必关心整体流程。

核心概念一览：

| 概念 | 说明 |
| --- | --- |
| 模板方法 | 定义算法骨架的方法，通常 `final`，写在抽象父类 |
| 抽象方法 | 必须由子类实现的可变步骤（"必须定制"） |
| 钩子方法（Hook） | 父类给出默认实现、子类可选覆盖的步骤（"可以定制"） |
| 具体模板 | 继承抽象类、填充可变步骤的子类 |

一句话概括：**"流程不变，步骤可变"**——父类管"怎么走"，子类管"每一步怎么干"。这是 GoF 23 个模式中唯一一个**类行为型**为主流的模式（依赖继承而非组合）。

## 模式分类

模板方法模式属于 **行为型模式（Behavioral Pattern）**。

行为型模式关注**对象间如何分配职责、如何通信**，回答"行为由谁承担、流程如何组织"的问题。模板方法模式把"算法的固定骨架"与"步骤的可变实现"分离：骨架留在抽象父类作为公共行为，可变步骤下沉到子类，让行为的变化点被精确定位到少数几个方法上。它是行为型模式中**基于类（继承）**而非基于对象（组合）的典型代表。

## 设计意图

GoF 原始意图：

> 定义一个操作中算法的骨架，而将一些步骤延迟到子类中。模板方法使得子类可以不改变一个算法的结构即可重定义该算法的某些特定步骤。

拆解为三个关键点：

1. **"算法的骨架"**——流程顺序由父类一次写死，复用给所有子类；
2. **"延迟到子类"**——可变步骤以抽象方法/钩子的形式留给子类；
3. **"不改变结构即可重定义步骤"**——子类只能填空，不能重排流程，符合开闭原则中"对扩展开放、对修改关闭"的精神。

## 解决的核心问题

**核心问题：多个类遵循完全相同的流程，却在个别步骤上各自不同。**

典型反例（复制粘贴式继承）：

```java
class CsvExporter {
    public void export() {
        connect();
        String[] rows = query();
        // ... 针对 CSV 的写出行逻辑
        close();
    }
}
class JsonExporter {
    public void export() {
        connect();          // 与 CsvExporter 完全重复
        String[] rows = query();   // 与 CsvExporter 完全重复
        // ... 针对 JSON 的写出行逻辑
        close();            // 与 CsvExporter 完全重复
    }
}
```

这种写法带来三大痛点：

- **代码重复**：connect、query、close 在每个子类里各抄一遍；
- **流程失控**：一旦需求要求"导出前增加校验步骤"，必须逐个修改所有类，且无法保证人人顺序一致；
- **修改风险高**：改公共逻辑时要在 N 个地方同步修改，遗漏即 Bug。

模板方法把公共流程**上收**到父类，把可变步骤**下放**给子类：

| 痛点 | 模板方法的解法 |
| --- | --- |
| 代码重复 | 公共步骤只在父类出现一次 |
| 流程失控 | 模板方法 `final`，顺序对子类不可见、不可改 |
| 修改风险 | 改公共逻辑只改父类一处，全子类自动继承新逻辑 |

## 适用场景

1. **数据导出 / 报表生成**：连接→查询→按格式写出→关闭，CSV / Excel / JSON 等格式只差"写出行"一步；
2. **框架回调流程**：Servlet 的 `service()` 固定流程后分发到 `doGet()`/`doPost()`，由开发者实现具体处理逻辑；
3. **数据库访问样板代码**：获取连接、开事务、提交/回滚、释放连接等步骤固定，只有 SQL 执行不同——Spring `JdbcTemplate` 的设计思想源头；
4. **生命周期钩子**：JUnit 3 的 `setUp()`/`tearDown()`、Android `Activity` 的 `onCreate()`/`onDestroy()`，框架固定生命周期顺序，开发者只填钩子；
5. **算法流程定制**：排序算法中比较函数、加密流程中填充方式、爬虫框架中页面解析逻辑等"大流程固定、小步骤可变"的场景。

## 实现原理

### 关键角色与协作机制

- **AbstractClass（抽象模板，如 `DataExporter`）**：
  - 定义模板方法 `export()`，其中按固定顺序调用各步骤；
  - 公共步骤（connect / query / close）直接给出实现并声明为 `private`，杜绝子类误改；
  - 可变步骤声明为 `protected abstract`（如 `writeRow`）或钩子（如 `needHeader` / `writeHeader`），供子类定制；
- **ConcreteClass（具体模板，如 `CsvExporter` / `JsonExporter`）**：
  - 继承抽象模板，只实现"可变步骤"，不碰流程；
- **协作机制**：客户端只依赖抽象类型调用 `export()`，父类模板方法按骨架依次调用步骤；某些步骤解析到子类实现（**多态分派**），某些步骤使用父类公共实现。这就是"**父类向子类反向调用**"——好莱坞原则（Don't call us, we'll call you）的体现。

### 要点说明

- **模板方法加 `final`**：防止子类覆盖并打乱流程，这是本模式的灵魂约束；
- **公共步骤收窄为 `private`**：子类无法触及，保证"公共逻辑只有一处"；
- **钩子方法三段式**：`boolean needHeader()` 控制是否执行某步骤 + 默认空实现的 `writeHeader()` + 子类按需覆盖，兼顾灵活与"子类不写也能跑"；
- **钩子命名约定**：JDK/JUnit 中常见 `beforeXxx` / `afterXxx` / `onXxx` 前缀，一眼可辨。

## UML 类图说明

```mermaid
classDiagram
    class DataExporter {
        <<abstract>>
        +final export()*
        -connect()
        -query() String[]
        #needHeader() boolean
        #writeHeader()
        #writeRow(String)*
        -close()
    }
    class CsvExporter {
        #needHeader() boolean
        #writeHeader()
        #writeRow(String)
    }
    class JsonExporter {
        #needHeader() boolean
        #writeHeader()
        #writeRow(String)
    }
    DataExporter <|-- CsvExporter
    DataExporter <|-- JsonExporter
```

逐角色解释：

| 角色   | 类图中对应                           | 说明                                                                          |
| ---- | ------------------------------- | --------------------------------------------------------------------------- |
| 抽象模板 | `DataExporter`                  | `+final export()` 为模板方法（`*` 表示族内重点方法）；`-` 前缀的三个是私有公共步骤；`#` 前缀的是留给子类的钩子与抽象方法 |
| 具体模板 | `CsvExporter`                   | 覆盖钩子开启表头，`writeRow` 输出 CSV 行                                                |
| 具体模板 | `JsonExporter`                  | 覆盖 `needHeader()` 返回 false 关闭表头，`writeRow` 输出 JSON 对象                       |
| 继承关系 | `DataExporter < -- XxxExporter` | 空心三角指向父类，两个子类**只填空、不定义流程**                                                  |

类图上刻意体现的细节：模板方法 `export()` 在两个子类中**都不出现**——它只存在于父类，被两个子类原样继承。

## 代码示例解析

Demo 以"数据导出"为场景：流程固定为 **连接 → 查询 → 导出 → 关闭**，CSV 与 JSON 两个子类只定制"写出行"这一步。

### 1. 抽象模板类（核心）

```java
/**
 * 数据导出抽象类（抽象模板角色 AbstractClass）
 * 定义导出流程的骨架方法 export()，固定
 * "连接 → 查询 → 导出 → 关闭" 四个步骤的执行顺序。
 */
public abstract class DataExporter {

    /** 模板方法：定义导出的固定流程，声明为 final 防止子类篡改流程骨架 */
    public final void export() {
        connect();
        String[] data = query();
        if (needHeader()) {
            writeHeader();
        }
        for (String row : data) {
            writeRow(row);
        }
        close();
    }

    /** 步骤一：连接数据源（公共实现） */
    private void connect() {
        System.out.println("步骤 1：建立数据库连接（公共逻辑）");
    }

    /** 步骤二：查询数据（公共实现） */
    private String[] query() {
        System.out.println("步骤 2：执行 SQL 查询订单数据（公共逻辑）");
        return new String[]{"订单A,100", "订单B,250", "订单C,80"};
    }

    /** 步骤三（钩子）：是否需要写出表头，默认开启，子类可覆盖 */
    protected boolean needHeader() {
        return true;
    }

    /** 步骤三（钩子）：写出表头，默认无操作 */
    protected void writeHeader() {
    }

    /** 步骤三：按具体格式写出一行数据（抽象方法，子类必须实现） */
    protected abstract void writeRow(String row);

    /** 步骤四：关闭资源（公共实现） */
    private void close() {
        System.out.println("步骤 4：关闭连接、释放资源（公共逻辑）");
    }
}
```

**解析**——三个关键设计：

1. `export()` 加 `final`：流程顺序（连接→查询→导出→关闭）对所有子类不可动摇；
2. 公共步骤 `private`：子类不能覆盖 connect/query/close，"公共"与"可变"被语法级别隔离；
3. 钩子组合拳：`needHeader()` 默认 true、`writeHeader()` 默认空——子类什么都不写也能正常运行，想定制时按需覆盖。

### 2. 两个具体模板

```java
/** CSV 导出器（具体模板角色） */
public class CsvExporter extends DataExporter {

    @Override
    protected boolean needHeader() { return true; }

    @Override
    protected void writeHeader() {
        System.out.println("写出表头：orderName,amount");
    }

    @Override
    protected void writeRow(String row) {
        System.out.println("[CSV] " + row);
    }
}

/** JSON 导出器（具体模板角色） */
public class JsonExporter extends DataExporter {

    @Override
    protected boolean needHeader() { return false; }   // JSON 不需要表头

    @Override
    protected void writeHeader() {
        System.out.println("[JSON] 输出：[");
    }

    @Override
    protected void writeRow(String row) {
        String[] parts = row.split(",");
        System.out.printf("[JSON]   {\"orderName\": \"%s\", \"amount\": %s}%n",
                parts[0], parts[1]);
    }
}
```

**解析**：两个子类都没有 `export()` 方法——流程完全继承自父类。`JsonExporter` 通过覆盖 `needHeader()` 关掉了表头这一步，展示了钩子方法"控制流程分支"的能力；而"按格式写出数据行"这一步，是唯一真正因格式而异的步骤，被声明为抽象方法强制子类实现。

### 3. 客户端测试类

```java
public class TemplateMethodDemo {
    public static void main(String[] args) {
        System.out.println("===== 使用 CSV 导出器 =====");
        DataExporter csvExporter = new CsvExporter();
        csvExporter.export();

        System.out.println();
        System.out.println("===== 使用 JSON 导出器 =====");
        DataExporter jsonExporter = new JsonExporter();
        jsonExporter.export();
    }
}
```

**运行输出**：

```text
===== 使用 CSV 导出器 =====
步骤 1：建立数据库连接（公共逻辑）
步骤 2：执行 SQL 查询订单数据（公共逻辑）
写出表头：orderName,amount
[CSV] 订单A,100
[CSV] 订单B,250
[CSV] 订单C,80
步骤 4：关闭连接、释放资源（公共逻辑）

===== 使用 JSON 导出器 =====
步骤 1：建立数据库连接（公共逻辑）
步骤 2：执行 SQL 查询订单数据（公共逻辑）
[JSON]   {"orderName": "订单A", "amount": 100}
[JSON]   {"orderName": "订单B", "amount": 250}
[JSON]   {"orderName": "订单C", "amount": 80}
步骤 4：关闭连接、释放资源（公共逻辑）
```

**解析**：两次调用执行的是**同一个**父类 `export()` 方法，因此步骤 1、2、4 的输出逐字相同；差异只出现在步骤 3——这正是模板方法"骨架复用、步骤定制"的直观验证。

## 优缺点分析

| 维度 | 内容 |
| --- | --- |
| 优点 1 | **消除重复代码**：公共流程只在父类出现一次，所有子类自动共享 |
| 优点 2 | **流程受控**：`final` 模板方法保证执行顺序统一，避免子类各自为政 |
| 优点 3 | **扩展聚焦**：新增一种格式只需继承并填几个钩子方法，改动范围极小且可预期 |
| 缺点 1 | **依赖继承，耦合较深**：父类私有实现一旦变化会波及所有子类；Java 单继承也限制了子类只能"是一种模板" |
| 缺点 2 | **父类对子类"反向调用"**：阅读子类代码时看不到完整流程，排查问题需同时翻阅父类（"控制反转"带来的理解成本） |
| 缺点 3 | **子类泛滥风险**：每种定制组合都要新建子类；步骤一多、组合一多，继承层次容易失控 |

> 补充：缺点 1、3 可以通过"模板方法 + 策略/组合"改造来缓解——Spring `JdbcTemplate` 就没有用继承，而是用回调接口（`RowMapper` 等）把可变部分注入到固定流程中，这被视为模板方法思想的"组合化演进版"。

## 与其他模式的对比

### 模板方法 vs 策略模式

两者都在解决"流程固定、部分实现可变"，但实现机制截然不同：

| 对比项 | 模板方法模式 | 策略模式 |
| --- | --- | --- |
| 分类 | 类行为型（**继承**） | 对象行为型（**组合**） |
| 变化粒度 | 替换流程中的**个别步骤** | 替换**整个算法** |
| 切换时机 | 编译期决定（选择哪个子类） | 运行期可切换（setStrategy） |
| 控制权 | 父类控制流程，反向调用子类 | Context 纯委托，控制权在策略内部 |
| 骨架数量 | 一份骨架、多个填充 | 没有共享骨架，每个策略自含完整算法 |
| 副作用 | 受单继承限制、类爆炸 | 类数量也多，但可用 Lambda/枚举/注册表缓解 |

一句话选择：**只想换"其中一步"用模板方法；想换"整套做法"用策略**。

### 模板方法 vs 工厂方法模式

结构上两者极像——都是"父类定义流程、子类实现某个被调用的方法"，差异在**意图**：

| 对比项 | 模板方法模式 | 工厂方法模式 |
| --- | --- | --- |
| 意图 | 固化**算法流程**，子类定制步骤 | 把**对象创建**延迟到子类 |
| 被子类实现的方法 | 业务步骤（writeRow 等） | 创建方法（createXxx），返回产品对象 |
| 关注点 | 行为（"怎么做"） | 创建（"造什么"） |
| 联系 | 工厂方法常常就是模板方法中的一个步骤 | |

实际代码中二者经常同时出现：`AbstractList` 的骨架 `iterator()` 配合 `Itr` 内部类，既有模板方法的流程复用，也有工厂方法的创建延迟。

### 模板方法 vs 观察者模式

都可实现"框架在固定时点通知用户代码"：模板方法通过**继承钩子**接收通知，时机由父类硬编码且顺序确定；观察者通过**注册监听器**接收事件，多观察者可动态增删。JDBC 连接池（如 Druid 的 `init()` 钩子）是前者，Spring 的 `ApplicationEvent` 是后者。

## 实际业务应用案例

### 1. Servlet 规范 —— `HttpServlet.service()` 的方法分发

`javax.servlet.http.HttpServlet` 是模板方法最经典的 JDK 级案例：`service(ServletRequest, ServletResponse)` 作为模板方法，完成请求类型判断后按 HTTP 动词分发到 `doGet()` / `doPost()` / `doPut()` / `doDelete()` 等钩子方法。开发者继承 `HttpServlet` 并只覆盖关心的钩子，请求解析、响应封装、错误处理等流程由父类统一负责。Spring MVC 的 `DispatcherServlet`、`FrameworkServlet` 在此之上又叠加了多层模板方法（如 `onRefresh` / `doService` / `doDispatch`），层层定制而不破坏流程。

### 2. `java.util.AbstractList` / `AbstractMap` —— 骨架实现类

JDK 集合框架大量使用模板方法：`AbstractList` 只要求子类实现 `get(int)` 和 `size()`，就自动获得 `iterator()`、`indexOf()`、`equals()`、`hashCode()` 等全部派生方法的公共实现；`AbstractMap` 只需子类实现 `entrySet()`，即免费获得 `get`/`put`/`toString` 等流程。这是"骨架类（skeleton class）"式的模板方法：流程复用达到极致——写一个最小集合子类只需两三个方法。

### 3. Spring `JdbcTemplate` —— 样板代码的终结者

`JdbcTemplate` 把"获取连接 → 创建语句 → 执行 → 处理结果集 → 释放资源 → 异常转换"这套固定样板收进 `execute()` 模板方法（配合 `PreparedStatementCreator` / `RowMapper` 等回调接口），用户只提供 SQL 与结果映射逻辑。它解决的正是传统 JDBC 中大量重复的 try/finally 样板代码问题，也把模板方法从"继承"演进为"组合 + 回调"，是模板方法思想在现代框架中的最佳实践（同类设计还有 `RedisTemplate`、`TransactionTemplate`、Hibernate `HibernateTemplate`）。

