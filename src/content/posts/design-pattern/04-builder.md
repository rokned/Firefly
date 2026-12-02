---
slug: design-pattern-04-builder
title: 建造者模式（Builder）
description: 将复杂对象的分步构建过程封装起来，链式调用逐步设置参数，最终产出不可变的完整对象。
published: 2025-08-23
updated: 2025-08-23
tags:
  - 设计模式
  - Java
category: 设计模式
draft: false
---

# 建造者模式（Builder）

## 模式定义与核心概念

建造者模式（Builder Pattern）将一个复杂对象的**构建过程**与其**表示**分离，使同样的构建过程可以创建不同的表示。在日常 Java 开发中，它最常见的形态是"链式调用（Fluent API）+ 最终 `build()`"的静态内部类写法。

核心角色一句话概括：

- **建造者（Builder）**：提供一系列按序设置零部件的方法（返回自身以支持链式调用），并在最后一步组装出完整产品；
- **产品（Product）**：由多个部件（字段）组成的复杂对象，通常被设计成不可变对象。

## 模式分类

建造者模式属于 GoF 23 种设计模式中的**创建型模式（Creational Pattern）**。

创建型模式的核心使命是隐藏对象创建的细节。建造者聚焦其中最特殊的场景：**当对象创建不是"一句话 new 出来"，而是一个需要分步装配的过程时**，把过程封装起来。同家族还包括单例模式、工厂方法模式、抽象工厂模式与原型模式。

## 设计意图

GoF 对建造者模式的原始意图表述为：

> 将一个复杂对象的构建与它的表示分离，使得同样的构建过程可以创建不同的表示。

"表示"指的是最终产出的字段组合形态：同样的 `Builder` 流程，设置不同的部件值，就能产出配置各异的对象。GoF 原始版本还包含一个 Director（指挥者）角色，负责规定装配顺序；现代简化版（如 Lombok `@Builder`、IDEA 生成的 Builder）通常把指挥职责交给客户端链式调用本身。

## 解决的核心问题

不用建造者模式时会遇到的痛点：

- **构造函数重载地狱**：可选参数一多就得写 4-5 个重载构造器（且容易组合爆炸），或者被迫用一个超长的"万能构造器"；
- **可读性差、易传错参**：`new Computer("i9", "32GB", "2TB", null, true, false)` 一串位置参数，调用方根本分不清哪个是哪个，两个相邻同类型参数传反了编译器也不报错；
- **对象状态不一致**：先 `new` 出半成品再逐个 setter，对象在填充完成前处于"残缺"状态，多线程下尤其危险；
- **对象可变性带来的风险**：纯 setter 风格要求字段可变，对象创建后随时可能被改，难以安全共享。

## 适用场景

- **配置类对象构建**：HTTP 客户端、连接池、SDK 选项等有大量可选项的配置；
- **DTO / 领域对象**：字段多于 4 个、含布尔或可空字段时，用 Builder 保证不传错参数；
- **不可变对象**：希望对象创建后字段全部 `final`（天然线程安全）；
- **HTML/SQL 文本拼装**：把标签/子句作为部件分步拼接（`StringBuilder` 本质上就是字符建造者）；
- **多步装配有顺序约束**：必须先做 A 再做 B 才合法的复杂装配流程；
- **文档序列化器**：不同输出格式（XML/JSON）复用同一套装配流程。

## 实现原理

现代 Builder 的协作机制：

1. **产品类 `Computer`** 的构造器声明为 `private`，且字段全部 `final`——外界无法直接构造，构造出来就不可变；
2. **静态内部类 `Builder`** 与产品共存，持有同名字段：
   - **必填项**放在 `Builder` 的构造器参数中，漏配在**编译期**即可发现；
   - **可选项**提供同名方法，方法内赋值后 `return this`，从而支持无限链式调用；
3. **`build()` 方法**是装配终点：调用产品的私有构造器，把 Builder 中暂存的部件一次性灌入产品；
4. 客户端代码形如 `new Computer.Builder(必填...).可选项(...).build()`，阅读时每个参数前都有方法名自解释。

对照 GoF 原版：`build()` 之前的链式调用序列就是 Director 的"装配剧本"，只不过剧本由调用方编写，Builder 只负责收纳部件。

## UML 类图说明

```mermaid
classDiagram
    class Computer {
        <<final fields>>
        -String cpu
        -String memory
        -String disk
        -String gpu
        -boolean bluetooth
        -boolean wifi
        -Computer(Builder builder)
        +toString() String
    }
    class Builder {
        -String cpu
        -String memory
        -String disk
        -String gpu
        -boolean bluetooth
        -boolean wifi
        +Builder(cpu, memory, disk)
        +gpu(String gpu) Builder
        +bluetooth(boolean bluetooth) Builder
        +wifi(boolean wifi) Builder
        +build() Computer
    }

    Computer ..> Builder : 私有构造器从 Builder 取值
    Builder ..> Computer : build() 组装产品
    Builder o-- Computer : 嵌套静态类
```

- **Computer（产品）**：字段全 `final`，构造器私有，是链式装配的终点产物；
- **Builder（静态内部建造者）**：`Builder(cpu, memory, disk)` 构造器强制必填项；`gpu()` / `bluetooth()` / `wifi()` 返回 `Builder` 自身以支持链式调用；`build()` 返回组装完成的产品；
- **依赖方向**：产品与建造者互相持有对方引用，但对外只暴露 `Computer.Builder` 一个入口，形成封闭的装配流水线。

## 代码示例解析

### 产品与建造者

```java
public class Computer {

    private final String cpu;        // 必填：CPU
    private final String memory;     // 必填：内存
    private final String disk;      // 必填：硬盘
    private final String gpu;       // 可选：显卡
    private final boolean bluetooth;// 可选：蓝牙
    private final boolean wifi;     // 可选：无线网卡

    /**
     * 私有构造器：只能由建造者调用，
     * 保证产品必须经过 Builder 有序组装，字段全部 final，天然线程安全。
     */
    private Computer(Builder builder) {
        this.cpu = builder.cpu;
        this.memory = builder.memory;
        this.disk = builder.disk;
        this.gpu = builder.gpu;
        this.bluetooth = builder.bluetooth;
        this.wifi = builder.wifi;
    }

    /** 静态内部建造者：链式（Fluent）调用风格 */
    public static class Builder {

        private final String cpu;
        private final String memory;
        private final String disk;
        private String gpu = "集成显卡";   // 可选项提供合理默认值
        private boolean bluetooth = false;
        private boolean wifi = false;

        /** 必填参数在此强制传入，漏配在编译期即可发现 */
        public Builder(String cpu, String memory, String disk) {
            this.cpu = cpu;
            this.memory = memory;
            this.disk = disk;
        }

        /** 设置独立显卡（可选），返回 this 以支持链式调用 */
        public Builder gpu(String gpu) {
            this.gpu = gpu;
            return this;
        }

        public Builder bluetooth(boolean bluetooth) {
            this.bluetooth = bluetooth;
            return this;
        }

        public Builder wifi(boolean wifi) {
            this.wifi = wifi;
            return this;
        }

        /** 组装并返回最终产品对象 */
        public Computer build() {
            return new Computer(this);
        }
    }
}
```

**解析**：

- 三个必填字段在 `Builder` 中也声明为 `final`，只能在 `Builder` 构造器中赋值——**必填/可选的约束直接用编译器规则表达**，而不是靠运行时校验或注释提醒；
- 可选方法与字段同名，调用处形成 `.gpu("RTX 4090").bluetooth(true)` 的自解释链；
- `build()` 是唯一的"出口"，产品构造器私有，保证了**任何 Computer 都必然经由 Builder**，不存在半成品。

### 客户端

```java
public class BuilderDemo {

    public static void main(String[] args) {
        // 全配置
        Computer gaming = new Computer.Builder("i9-14900K", "32GB", "2TB SSD")
                .gpu("RTX 4090")
                .bluetooth(true)
                .wifi(true)
                .build();

        // 只填必填项，其余走默认值
        Computer office = new Computer.Builder("i5-13400", "16GB", "512GB SSD")
                .build();

        // 部分可选项
        Computer dev = new Computer.Builder("Ryzen 9 7950X", "64GB", "1TB NVMe")
                .wifi(true)
                .build();

        System.out.println(gaming);
        System.out.println(office);
        System.out.println(dev);
    }
}
```

**解析**：三台配置不同的电脑复用同一条"Builder 流程"，只是装配的部件值不同——这正是 GoF 所说"同样的构建过程创建不同的表示"。运行输出中，办公主机自动得到默认的"集成显卡"，未设置的可选项都持有合理默认值。

## 优缺点分析

**优点**：

1. **参数自解释**：每个可选参数都有方法名标注，彻底杜绝位置参数传错位；
2. **产品不可变**：字段全 `final`、构造后只读，天然线程安全，也利于做值对象；
3. **必填约束前置**：必填项放在 Builder 构造器中，漏配直接编译失败，问题左移。

**缺点**：

1. **样板代码多**：字段在产品与 Builder 中各写一遍，需要借助 Lombok `@Builder` 或 IDE 生成来减负；
2. **代码量约翻倍**：简单对象（1-3 个参数）用它纯属杀鸡用牛刀；
3. **对象创建多一层间接**：先建 Builder 再 build，产生一个中间对象，极端热点路径有轻微开销。

## 与其他模式的对比

| 对比项 | 建造者模式 | 工厂方法模式 |
| --- | --- | --- |
| 关注点 | 复杂对象的**分步装配过程** | 单个对象的**多态创建** |
| 产品可见性 | 客户端参与到装配过程中 | 客户端对创建过程零感知 |
| 参数形态 | 多个可选参数、灵活组合 | 通常一个工厂方法无参/少参 |
| 典型场景 | 配置对象、不可变值对象 | 实现可插拔的组件体系 |

- **建造者 vs 工厂方法/抽象工厂**：工厂系模式"一步到位"给你一个现成对象，你不知道也不关心它怎么组装的；建造者把装配过程摊开给你，让你**按需定制每一部分**再合龙。前者换实现，后者调参数。
- **建造者 vs 重叠构造器/JavaBean(setter)**：重叠构造器可读性差且参数易错；JavaBean 模式（先 new 再逐个 set）会产生"半成品窗口期"，且对象必须可变。建造者两者兼顾——可读性与一致性兼得，这也是《Effective Java》第 2 条的结论。
- **建造者 vs 单例模式**：单例约束"只要一个"，建造者每次 build 产出新对象，两者语义相反；但可以把"用建造者组装复杂配置"和"配置对象全局唯一"组合起来：build 一次后交给[单例模式](01-singleton)管理。

## 实际业务应用案例

1. **OkHttpClient**：`OkHttpClient` 的构造完全采用 Builder——`new OkHttpClient.Builder().connectTimeout(...).addInterceptor(...).build()`，超时、拦截器、连接池等十余项配置全部链式设置，且构造后不可变，是工业级 Builder 的教科书实现。
2. **`java.lang.StringBuilder` / `StringBuffer`**：JDK 中的 StringBuilder 本身就是一个字符建造者，`append()` 链式追加一个个"字符部件"，最后 `toString()` 组装出最终字符串；`StringBuffer` 在此基础上加了同步。
3. **Android `AlertDialog` / Spring Security 配置**：Android 经典的 `new AlertDialog.Builder(context).setTitle(...).setMessage(...).setPositiveButton(...).create()`，以及 Spring Security 5.7+ 的 `SecurityFilterChain` 链式 DSL，都是"必填进构造器、可选项链式、末尾收口"的同一套建造者思路在 UI 与安全配置领域的落地。
