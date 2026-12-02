---
slug: design-pattern-01-singleton
title: 单例模式（Singleton）
description: 保证一个类在全局只有一个实例，并提供统一访问点，常见写法有饿汉式与双重检查锁。
published: 2025-08-02
updated: 2025-08-02
tags:
  - 设计模式
  - Java
category: 设计模式
draft: false
---

# 单例模式（Singleton）

## 模式定义与核心概念

单例模式（Singleton Pattern）是一种创建型设计模式，它保证一个类**在整个系统中只有一个实例**，并提供一个全局访问点来获取这个实例。

核心角色一句话概括：

- **单例类（Singleton）**：把构造器私有化、在自己内部创建唯一实例、通过静态方法向外提供该实例的"三位一体"角色。

## 模式分类

单例模式属于 GoF 23 种设计模式中的**创建型模式（Creational Pattern）**。

创建型模式关注的是"对象如何被创建"，其核心思想是**将对象的创建过程封装起来，让调用方不需要关心对象是怎么 new 出来的**，从而把创建逻辑与使用逻辑解耦。常见的创建型模式还包括工厂方法模式、抽象工厂模式、建造者模式和原型模式。

## 设计意图

GoF 在《设计模式：可复用面向对象软件的基础》中对单例模式的原始意图表述为：

> 保证一个类仅有一个实例，并提供一个访问它的全局访问点。

也就是说，单例模式解决的是"**实例数量控制 + 访问方式统一**"两个问题，而不是简单的"全局变量"。

## 解决的核心问题

如果不使用单例模式，会遇到以下痛点：

- **重复创建浪费资源**：重量级对象（数据库连接池、线程池、配置中心客户端）每次使用都重新创建，内存和 CPU 开销巨大；
- **状态不一致**：多个实例各自持有一份状态（如缓存、计数器），修改无法互通，出现数据"各说各话"；
- **全局变量污染**：用静态全局变量虽然能共享，但无法惰性创建、无法控制实例唯一性，也无法被继承和实现接口；
- **并发隐患**：多线程环境下随意的共享写法容易引发竞态条件，难以排查。

## 适用场景

- **数据库连接池 / 线程池**：创建和销毁成本极高，全局必须只有一份；
- **配置中心 / 配置管理器**：配置在应用启动时加载一次，各处读取必须一致；
- **日志框架的门面**（如 Log4j 的 Logger 上下文、SLF4J 的 LoggerFactory）：统一的日志输出控制；
- **缓存管理器**：本地缓存需要全进程共享一份；
- **Windows 任务管理器、文件系统**等操作系统级唯一资源（GoF 经典案例）；
- **Spring IoC 容器中的 Bean**：默认 scope 即 singleton（严格说是容器级单例）。

## 实现原理

单例的实现要点可以总结为"**私有构造 + 静态实例 + 全局访问点**"三要素：

| 要素 | 作用 |
| --- | --- |
| 私有构造器 `private Singleton()` | 禁止外部 `new`，从源头控制实例数量 |
| 静态私有实例字段 `private static Singleton instance` | 由类自己持有唯一实例 |
| 公有静态方法 `public static Singleton getInstance()` | 全局统一访问点 |

两种最经典的实现：

- **饿汉式**：类加载时就直接 `new`。利用 JVM 类加载机制天然保证线程安全，代价是不管用不用都会占内存。
- **懒汉式 DCL（双重检查锁）**：第一次使用时才创建，通过 `volatile` + 两次判空，做到"线程安全 + 高性能"。第一次检查避免不必要的加锁，第二次检查防止多线程依次进入同步块后重复创建。

DCL 中 `volatile` 的作用：防止 `new Singleton()` 这三步（分配内存 → 初始化对象 → 赋值引用）发生**指令重排序**，避免其他线程拿到"半初始化"对象。

此外还有两种更简洁的写法值得了解：**静态内部类**（利用类加载惰性初始化，兼具饿汉的线程安全与懒加载）和**枚举**（《Effective Java》推荐，天然防反射与防反序列化破坏）。

## UML 类图说明

```mermaid
classDiagram
    class Singleton {
        -Singleton singleton$
        -Singleton()
        +getInstance()$ Singleton
        +doSomething() void
    }
    note for Singleton "私有构造器禁止外部 new\n静态字段持有唯一实例\n静态方法提供全局访问点"
    Client ..> Singleton : getInstance()
```

- **Singleton**：单例类本身。`-` 表示私有（构造器与实例字段），`+` 表示公有（访问点），`$` 表示静态；
- **Client**：任意调用方，只能通过 `Singleton.getInstance()` 获取实例，无法通过 `new` 创建。

## 代码示例解析

### 饿汉式单例

```java
public class EagerSingleton {

    /** 私有静态实例：类加载阶段即完成初始化，由 JVM 类加载机制保证线程安全 */
    private static final EagerSingleton INSTANCE = new EagerSingleton();

    /** 私有构造器：禁止外部通过 new 创建实例 */
    private EagerSingleton() {
        this.id = 1;
        System.out.println("[饿汉式] 实例已创建（类加载时）");
    }

    /** 全局访问点：返回唯一实例 */
    public static EagerSingleton getInstance() {
        return INSTANCE;
    }

    /** 业务方法示例 */
    public void doSomething() {
        System.out.println("[饿汉式] 使用实例 id=" + id + "，hash=" + this.hashCode());
    }
}
```

**解析**：

- `INSTANCE` 被声明为 `static final`，在类加载的初始化阶段即被赋值，JVM 保证此过程线程安全，因此无需任何锁；
- 构造器私有，任何外部 `new EagerSingleton()` 都会在编译期报错；
- `getInstance()` 只是简单返回字段，调用零开销。

### 懒汉式 DCL 单例

```java
public class LazySingleton {

    /**
     * volatile 关键字禁止指令重排序，
     * 防止其他线程拿到"未完全初始化"的半成品对象。
     */
    private static volatile LazySingleton instance;

    /** 私有构造器：禁止外部 new */
    private LazySingleton() {
        System.out.println("[懒汉式 DCL] 实例已创建（首次调用时）");
    }

    /** 全局访问点：双重检查锁，既保证线程安全又避免每次都加锁 */
    public static LazySingleton getInstance() {
        // 第一次检查：实例已存在时直接返回，避免不必要的加锁
        if (instance == null) {
            synchronized (LazySingleton.class) {
                // 第二次检查：防止多个线程依次获得锁后重复创建实例
                if (instance == null) {
                    instance = new LazySingleton();
                }
            }
        }
        return instance;
    }
}
```

**解析**：

- `volatile` 是 DCL 在 JDK 1.5 之后正确性的前提，缺了它，`new LazySingleton()` 可能被重排为"先赋值引用后初始化"，其他线程会拿到半成品；
- 第一次 `if (instance == null)` 挡住了绝大多数调用，实例就绪后不再进入同步块；
- 第二次检查在获取到锁之后进行，防止两个线程同时通过第一次检查后先后创建两个实例。

### 客户端验证

```java
public class SingletonDemo {

    public static void main(String[] args) throws InterruptedException {
        // 饿汉式：多次获取一定是同一实例
        EagerSingleton s1 = EagerSingleton.getInstance();
        EagerSingleton s2 = EagerSingleton.getInstance();
        System.out.println("饿汉式两次获取是否为同一实例：" + (s1 == s2));

        // 懒汉式 DCL：10 个线程并发获取，验证只创建一个实例
        Thread[] threads = new Thread[10];
        final LazySingleton[] results = new LazySingleton[10];
        for (int i = 0; i < threads.length; i++) {
            final int idx = i;
            threads[i] = new Thread(() -> results[idx] = LazySingleton.getInstance());
            threads[i].start();
        }
        for (Thread t : threads) {
            t.join();
        }
        boolean allSame = true;
        for (int i = 1; i < results.length; i++) {
            if (results[i] != results[0]) {
                allSame = false;
                break;
            }
        }
        System.out.println("10 个线程拿到的实例是否全部相同：" + allSame);
    }
}
```

**验证结果**：饿汉式两次获取 `==` 为 `true`；10 个线程并发调用 DCL 的 `getInstance()`，只打印一次"实例已创建"，且所有线程拿到的实例全部相同。

## 优缺点分析

**优点**：

1. **严格控制实例数量**：内存中只存在一份，对重量级对象节约显著；
2. **全局一致的状态与访问点**：避免多实例状态分裂，调用方式统一；
3. **按需创建（懒汉式）**：可实现延迟初始化，避免不必要的启动开销。

**缺点**：

1. **隐藏的依赖关系**：单例像一个"合法的全局变量"，调用方与单例强耦合，不利于单元测试（无法 mock 替换）；
2. **不利于扩展**：没有抽象层，无法多态；需要"一个类两个实例"或"每线程一个实例"时要改动类本身；
3. **实现细节易踩坑**：DCL 忘加 `volatile`、可被反射强制 `new`、可被反序列化重建实例，都有破坏唯一性的风险（枚举写法可规避后两者）。

## 与其他模式的对比

| 对比项 | 单例模式 | 静态工具类（全静态方法） |
| --- | --- | --- |
| 是否有对象状态 | 有，是真正的堆上对象，可有状态 | 无实例，仅方法集合 |
| 惰性加载 | 可实现（懒汉式/静态内部类） | 类加载即加载全部静态成员 |
| 能否实现接口、被继承 | 可以，可参与多态 | 不建议继承，无法多态 |
| 能否作为参数传递、被 mock | 可以 | 不行，测试不友好 |

- **单例 vs 工厂方法模式**：工厂方法负责"创建一组同类产品"，单例负责"只创建一份"。两者常组合使用——把工厂类本身实现为单例，避免重复建厂（如 Spring 的 `BeanFactory` 既是工厂又是容器单例）。
- **单例 vs 建造者模式**：建造者用于分步构建复杂对象，通常每次构建产出**新的**对象；单例则约束对象只能有一份。当"复杂的构建过程"只需要执行一次时，可以先用建造者组装好，再以单例形式对外提供。

## 实际业务应用案例

1. **Spring Framework 的 Bean 默认作用域**：Spring IoC 容器中的 Bean 默认 `scope="singleton"`，容器负责保证每个 `beanDefinition` 只有一个共享实例，并对并发访问进行管理——这是单例思想在企业级框架中最典型的落地。
2. **`java.lang.Runtime`**：JDK 中每个 Java 应用启动后都有一个唯一的 `Runtime` 实例，通过 `Runtime.getRuntime()` 获取，用于执行外部命令、查看 JVM 内存等，其内部实现就是饿汉式单例。
3. **数据库连接池（如 Druid、HikariCP 的 Pool 实例）**：连接池的初始化（建连、预热、参数校准）成本很高，业务系统普遍以单例方式持有唯一的池对象，所有请求共享池中的连接，这也是"重量级对象必须单例"的经典业务场景。
