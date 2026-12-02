---
slug: design-pattern-12-proxy
title: 代理模式（Proxy）
description: 为对象提供一个代理以控制对其访问，可附加延迟加载、权限校验等控制逻辑。
published: 2025-10-25
updated: 2025-10-25
tags:
  - 设计模式
  - Java
category: 设计模式
draft: false
---

# 代理模式（Proxy）

## 模式定义与核心概念

代理模式（Proxy Pattern）是一种结构型设计模式，它为其他对象提供一个**代理或占位符**，由代理对象控制对原对象的访问，并允许在访问前后附加额外处理逻辑。

理解代理的三个关键词：

- **同接口**：代理类与真实主题类实现**同一个接口**，客户端看不出自己握着的是代理还是真身（这正是一切 AOP 的基础）。
- **控制访问**：代理决定"能不能访问、何时访问、以什么方式访问"，常见的控制手段包括权限校验、延迟加载、缓存、远程转发、日志统计。
- **透明转发**：代理本身（通常）不实现业务逻辑，校验/增强完毕后把调用转交给真实主题。

现实类比：明星的经纪人。想找明星签合同，你不能直接联系本人，必须先过经纪人这一关——他帮你转达、把关，但唱歌演戏还是明星自己来。经纪人是代理，明星是真实主题，"艺人接口"双方都满足。

## 模式分类

代理模式属于 GoF 23 种设计模式中的**结构型模式**。

结构型模式关注的是**类与对象的组合方式**，回答"如何把零件装配成更大、更有用的结构"。代理模式在结构上的贡献是：在客户端与真实对象之间**插入一个同接口的中间层**，从而在不改变客户端代码的前提下改变"访问路径"上的行为。

结构型模式共 7 个：适配器、桥接、组合、装饰器、外观、享元、代理。

## 设计意图

GoF 对代理模式的意图表述为：

> 为其他对象提供一种代理以控制对这个对象的访问。

所谓"控制"，可以是**准入控制**（不满足条件就拒绝）、**时机控制**（用到才真正创建/加载）、**位置控制**（真实对象在远端，代理负责网络转发）或**增强控制**（在调用前后织入日志、事务、缓存）。代理追求的是"客户端无感地经由中间层访问目标对象"。

## 解决的核心问题

- **直接访问不安全**：真实对象不应被任意调用方直接触碰（如权限不足、参数不合法），需要在入口处统一校验。
- **直接访问不经济**：对象创建/加载成本极高（大文件、远程服务、重量级连接），希望在真正需要时才创建——延迟加载。
- **直接访问不可达**：真实对象在另一个进程、另一台机器上（RMI、RPC 客户端桩），需要代理把"本地方法调用"翻译成"远程通信"。
- **访问行为需要增强**：希望对一批方法统一附加日志、计时、事务、缓存，且不侵入原有实现。

## 适用场景

- **远程代理（Remote Proxy）**：为远程对象提供本地代表，如 RPC 框架的客户端桩、`java.rmi` 远程对象存根。
- **虚拟代理（Virtual Proxy）**：延迟创建开销大的对象，如图片在滚动到可视区域时才真正加载，Hibernate 的懒加载实体。
- **保护代理（Protection Proxy）**：基于角色/权限控制方法访问，如管理后台按角色拦截敏感操作。
- **缓存代理（Cache Proxy)**：为昂贵操作（报表计算、远端查询）加结果缓存，多见于 Web 应用的服务层。
- **智能引用（Smart Reference）**：在访问时附加计数、首次加载加锁等附加管理逻辑，如 COW 引用计数。
- **AOP 场景**：Spring 容器中业务 Bean 被代理包装，`@Transactional`、`@Cacheable` 等注解由代理统一拦截。

## 实现原理

代理模式的关键角色与协作机制：

| 角色                | 职责                                                    |
| ----------------- | ----------------------------------------------------- |
| Subject（主题接口）     | 定义 RealSubject 与 Proxy 的公共接口，客户端面向它编程                 |
| RealSubject（真实主题） | 真正实现业务逻辑的对象，即被代理的目标                                   |
| Proxy（代理）         | 持有 RealSubject 的引用，与 RealSubject 实现同一接口，按需在调用前后做校验/增强 |
| Client（客户端）       | 面向 Subject 接口调用，无感知握着的是代理                             |

要点说明：

1. **代理与真实主题实现同一接口**——这是代理区别于外观/适配器的本质特征，客户端代码无需修改即可在两者间切换。
2. **代理与装饰器的结构完全同构**，差别在意图：代理关注"控制访问"，装饰器关注"叠加功能"。
3. **静态代理**：手动编写代理类，直观但每个接口都要写一遍，接口方法一多就成样板代码。
4. **动态代理**：运行时按接口自动生成代理类。JDK 动态代理基于 `Proxy.newProxyInstance` + `InvocationHandler`，对接口方法做统一拦截；也可基于子类字节码（CGLIB）或字节码工具（ASM、ByteBuddy）生成。
5. **延迟持有**：代理可以持有一个尚未创建的真实主题引用，第一次真正调用时才实例化——这是虚拟代理的核心实现手法。

## UML 类图说明

```mermaid
classDiagram
    class ProxyDemo {
        +main(args: String[]) void
    }
    class UserService {
        <<interface>>
        +queryUser(name: String) String
        +updateUser(name: String) void
    }
    class UserServiceImpl {
        +queryUser(name: String) String
        +updateUser(name: String) void
    }
    class UserServiceStaticProxy {
        -target: UserService
        +UserServiceStaticProxy(target: UserService)
        +queryUser(name: String) String
        +updateUser(name: String) void
    }
    class AdminCheckHandler {
        -target: UserService
        +invoke(proxy: Object, method: Method, args: Object[]) Object
    }

    UserService <|.. UserServiceImpl : 实现
    UserService <|.. UserServiceStaticProxy : 实现同一接口
    UserServiceStaticProxy o-- UserServiceImpl : 持有并转发
    UserService <|.. AdminCheckHandler : JDK动态代理拦截
    AdminCheckHandler o-- UserService : 持有目标
    ProxyDemo ..> UserService : 面向接口调用
```

逐角色解释：

- **`UserService`（主题接口）**：客户端与代理、真实主题共同的契约，保证二者可以互换。
- **`UserServiceImpl`（真实主题）**：真正的业务实现，本身不含任何校验、日志逻辑。
- **`UserServiceStaticProxy`（静态代理）**：持有目标对象引用，方法签名与接口一致，在转发前打印日志、校验权限。
- **`AdminCheckHandler`（动态代理处理器）**：实现 `InvocationHandler`，配合 `Proxy.newProxyInstance` 在运行时生成代理类，`invoke()` 中统一做权限校验并反射调用目标方法——一个处理器即可拦截接口的全部方法。

## 代码示例解析

以"用户服务"为场景，同时演示**静态代理**与**JDK 动态代理**两种实现。

**主题接口与真实主题：**

```java
/**
 * 主题接口：代理与真实主题必须实现同一接口
 */
interface UserService {
    /** 查询用户，仅管理员可调用 */
    String queryUser(String name);
    /** 更新用户，仅管理员可调用 */
    void updateUser(String name);
}

/**
 * 真实主题：纯业务实现，不含任何校验/日志逻辑
 */
class UserServiceImpl implements UserService {
    @Override
    public String queryUser(String name) {
        return "用户【" + name + "】的信息";
    }

    @Override
    public void updateUser(String name) {
        System.out.println("[真实主题] 已更新用户：" + name);
    }
}
```

**静态代理**：手动编写，实现同一接口、持有目标引用、转发前增强。

```java
/**
 * 静态代理：与目标实现同一接口，转发前后附加权限校验与日志
 */
class UserServiceStaticProxy implements UserService {
    /** 被代理的目标对象 */
    private final UserService target;
    /** 当前操作者角色，用于权限校验 */
    private final String role;

    public UserServiceStaticProxy(UserService target, String role) {
        this.target = target;
        this.role = role;
    }

    @Override
    public String queryUser(String name) {
        System.out.println("[静态代理-前置] 角色=" + role + " 请求查询用户");
        if (!"admin".equals(role)) {
            System.out.println("[静态代理-拦截] 权限不足，拒绝访问");
            return null;
        }
        String result = target.queryUser(name); // 转发给真实主题
        System.out.println("[静态代理-后置] 查询完成，记录审计日志");
        return result;
    }

    @Override
    public void updateUser(String name) {
        System.out.println("[静态代理-前置] 角色=" + role + " 请求更新用户");
        if (!"admin".equals(role)) {
            System.out.println("[静态代理-拦截] 权限不足，拒绝访问");
            return;
        }
        target.updateUser(name);
        System.out.println("[静态代理-后置] 更新完成，记录审计日志");
    }
}
```

**JDK 动态代理**：一个 `InvocationHandler` 拦截接口全部方法，无需为每个方法写转发样板。

```java
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;

/**
 * 动态代理处理器：统一拦截目标接口的所有方法
 */
class AdminCheckHandler implements InvocationHandler {
    private final Object target;
    private final String role;

    public AdminCheckHandler(Object target, String role) {
        this.target = target;
        this.role = role;
    }

    @Override
    public Object invoke(Object proxy, Method method, Object[] args) throws Throwable {
        System.out.println("[动态代理-前置] 拦截方法：" + method.getName() + "，操作角色：" + role);
        if (!"admin".equals(role)) {
            System.out.println("[动态代理-拦截] 权限不足，拒绝执行 " + method.getName());
            return null;
        }
        Object result = method.invoke(target, args); // 反射调用真实主题
        System.out.println("[动态代理-后置] 方法 " + method.getName() + " 执行完成");
        return result;
    }
}
```

**客户端**：运行时用 `Proxy.newProxyInstance` 生成代理实例，客户端始终面向 `UserService` 接口编程。

```java
public class ProxyDemo {
    public static void main(String[] args) {
        UserService realSubject = new UserServiceImpl();

        System.out.println("========== 静态代理 ==========");
        // admin 角色可以正常访问
        UserService adminProxy = new UserServiceStaticProxy(realSubject, "admin");
        adminProxy.updateUser("张三");
        System.out.println();
        // guest 角色被拦截
        UserService guestProxy = new UserServiceStaticProxy(realSubject, "guest");
        guestProxy.updateUser("李四");

        System.out.println();
        System.out.println("========== JDK 动态代理 ==========");
        // 运行时生成代理类：基于接口 + 类加载器 + InvocationHandler
        UserService dynamicProxy = (UserService) Proxy.newProxyInstance(
                UserService.class.getClassLoader(),
                new Class[]{UserService.class},
                new AdminCheckHandler(realSubject, "admin"));
        System.out.println(dynamicProxy.queryUser("王五"));
        dynamicProxy.updateUser("赵六");

        System.out.println();
        System.out.println("代理类：" + dynamicProxy.getClass().getName());
    }
}
```

解析：

- **同接口**：`UserServiceStaticProxy`、动态代理实例、`UserServiceImpl` 都满足 `UserService`，客户端代码完全一致，"透明替换"由此而来。
- **静态代理的样板成本**：`queryUser` / `updateUser` 两个方法都要重复"前置日志 + 权限校验 + 转发 + 后置日志"，接口方法越多，样板越重——这正是动态代理要解决的问题。
- **动态代理一处拦截所有方法**：`AdminCheckHandler.invoke()` 中只写一遍校验逻辑，`Proxy.newProxyInstance` 生成的 `$Proxy0` 类（最后一行打印）会把接口所有方法都路由到 `invoke()`，反射 `method.invoke(target, args)` 完成转发。
- **真实主题保持纯净**：`UserServiceImpl` 中没有任何日志、权限代码，横切逻辑全部外移到代理层——Spring AOP 的实现原理与此完全一致。

## 优缺点分析

优点：

1. **访问控制集中化**：权限、懒加载、缓存、审计等横切逻辑集中在代理层，真实主题保持纯净（单一职责）。
2. **对客户端透明**：代理与目标同接口，客户端无感知，可以随时增删代理层而不改调用代码（开闭原则）。
3. **动态代理可批量处理**：一个 `InvocationHandler` 即可拦截任意接口的任意方法，是 AOP、声明式事务、RPC 客户端桩等框架能力的基石。

缺点：

1. **增加间接层**：请求经过一层转发，调用链变长，产生轻微性能开销（动态代理的反射成本更高）。
2. **静态代理的样板代码**：接口方法多时每个方法都要写转发模板，接口变更时代理类也要同步修改。
3. **增加系统复杂度**：调试时调用栈中夹着代理层（尤其动态代理生成的 `$Proxy` 类），排查问题需要理解代理机制；JDK 动态代理还要求目标必须实现接口。

## 与其他模式的对比

| 对比项     | 代理模式                 | 装饰器模式                                      | 适配器模式                    |
| ------- | -------------------- | ------------------------------------------ | ------------------------ |
| 意图      | **控制**对对象的访问         | **增强**对象的功能（可叠加）                           | **转换**不兼容的接口             |
| 接口关系    | 与目标实现**同一接口**        | 与被装饰者**同一接口**                              | 与目标接口**不同**（转换成客户端期望的形态） |
| 包裹层数    | 通常一层                 | 可多层叠加（如 `BufferedReader` 套 `FileReader`）   | 一层                       |
| 目标对象可替换 | 代理内目标通常固定            | 装饰器包装任意同接口实例                               | 被适配者固定                   |
| 典型场景    | Spring AOP、RPC 桩、懒加载 | `java.io` 流、`Collections.unmodifiableList` | 旧系统复用、第三方 SDK 兼容         |

其他相关区别：

- **代理 vs 外观**：代理与目标**一对一**且接口相同，控制单个对象的访问；外观面向**一组子系统**且接口不同，提供新的粗粒度入口。
- **代理 vs 中介者**：代理是"客户端—目标"之间的单向中间层；中介者是多个同事对象之间**双向交互**的中心枢纽。

## 实际业务应用案例

1. **Spring AOP / `@Transactional`**：Spring 容器启动时为包含切面逻辑的 Bean 生成代理（接口用 JDK 动态代理，类用 CGLIB），`@Transactional`、`@Async`、`@Cacheable` 全部经由代理拦截实现——不开代理，注解不生效（同类内部自调用失效正是这个原因）。
2. **MyBatis Mapper 接口**：你只定义 `UserMapper` 接口和 SQL 映射，运行时 MyBatis 用 JDK 动态代理生成实现类，`invoke()` 把方法调用翻译成对应的 `SQLSession.selectOne / insert` 执行，是"无实现类却能调用"的经典示范。
3. **RPC 客户端桩与 Feign**：Feign 声明的 `@FeignClient` 接口在运行时被动态代理接管，`invoke()` 把本地方法调用转成 HTTP 请求发往远端服务；Dubbo、gRPC Stub 同理——远程代理让"调用远程方法"在写法上与本地无异。
4. **JDK 与常用库中的懒加载代理**：`java.rmi` 远程存根、Hibernate 懒加载实体（首次访问才发 SQL）、`WeakReference` 相关的临时对象代理等，都借助虚拟代理把昂贵初始化推迟到真正需要时。
