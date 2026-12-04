---
slug: spring-framework-7
title: Spring Framework 7 新特性与迁移指南
description: 按 7.0–7.1 梳理 JSpecify、API 版本、韧性、Jackson 3 与迁移检查。
published: 2026-08-22
category: Spring Framework
tags:
  - Spring Framework
  - Spring Framework 7
  - 版本特性
series: Spring Framework 版本演进
seriesOrder: 2
draft: false
---

本文覆盖 Spring Framework 7.0–7.1。7.0 延续 Java 17 基线，将 Web 运行基线推进到 Jakarta EE 11。7.1 在此基础上扩展 JDBC 和 HTTP 能力。

[Spring Framework 6 新特性与迁移指南](../spring-framework-6/) · [Spring Boot 4 新特性与迁移指南](../spring-boot-4/)

## 版本导航

| 版本 | 参考补丁版 | 主要变化 |
| --- | --- | --- |
| [7.0](#spring-framework-70) | 7.0.11 | JSpecify、BeanRegistrar、重试与并发限制、API 版本、HTTP 服务组、Jackson 3、RestTestClient |
| [7.1](#spring-framework-71) | 7.1.0 | JdbcClient 批处理、HTTP QUERY、错误响应、资源合并、转发头 |

## Spring Framework 7.0

### JSpecify 空值契约

**机制与场景。** Framework 的公共 API 使用 JSpecify 标注空值语义。应用也可以用 `@NullMarked` 给包或类型建立非空默认值，再用类型位置上的 `@Nullable` 标出例外。IDE、Java 静态分析器和 Kotlin 可利用这些信息发现错误，框架代码也可以用 `Nullness` 查询方法或字段的空值声明。

**版本对比。** 6.x 使用 `org.springframework.lang` 下的空值注解及其包级默认约定。7.0 采用 JSpecify，能够表达泛型元素等类型内部的位置。迁移时需按注解的实际位置检查类型语义。 [Spring 空值安全参考](https://docs.spring.io/spring-framework/reference/core/null-safety.html)

```java
import org.jspecify.annotations.NullMarked;
import org.jspecify.annotations.Nullable;

@NullMarked
class ProductNames {
    String defaultName() {
        return "Catalog";
    }

    @Nullable String find(String sku) {
        return "BOOK-1".equals(sku) ? "Spring Catalog" : null;
    }
}
```

### BeanRegistrar 程序化注册

**机制与场景。** 用 `BeanRegistrar` 描述一组 Bean 的注册规则。`BeanRegistry` 提供类型、名称、作用域与实例供应器等配置，`Environment` 可参与条件或参数选择。适合需要根据应用配置选择实现、集中注册多个组件或编写可复用注册扩展的场景。

**版本对比。** 6.2 可通过 ImportBeanDefinitionRegistrar 或 GenericApplicationContext 编程注册。7.0 加入面向这一场景的类型化入口，通过 `@Import` 即可纳入配置。

```java
@Import(PricingRegistrar.class)
@Configuration(proxyBeanMethods = false)
class PricingConfiguration {
}

class PricingRegistrar implements BeanRegistrar {
    @Override
    public void register(BeanRegistry registry, Environment environment) {
        String currency = environment.getProperty("pricing.currency", "CNY");
        registry.registerBean(Pricing.class, spec -> spec.supplier(context -> new Pricing(currency)));
    }

    record Pricing(String currency) {}
}
```

### 框架内置重试与并发限制

**机制与场景。** `@EnableResilientMethods` 启用基于代理的方法韧性。`@Retryable` 可以按异常类型选择瞬时故障并控制重试次数，`@ConcurrencyLimit` 对同时执行的方法调用施加上限，可选择等待或拒绝。读取或支持幂等键的请求适合重试，昂贵任务可用并发上限保护下游。

**版本对比。** 6.2 通常使用 Spring Retry 或其他外部韧性库。7.0 将基础重试策略和并发限制纳入框架。迁移时应逐项核对注解包名、异常类型，以及 `maxRetries` 表示的额外重试次数。方法调用经过由容器创建的代理后生效。 [Spring Framework 韧性参考](https://docs.spring.io/spring-framework/reference/core/resilience.html)

```java
@Configuration(proxyBeanMethods = false)
@EnableResilientMethods
class CatalogConfiguration {
    @Bean
    CatalogOperations catalogOperations(RemoteCatalog remote) {
        return new CatalogOperations(remote);
    }
}

class CatalogOperations {
    private final RemoteCatalog remote;

    CatalogOperations(RemoteCatalog remote) {
        this.remote = remote;
    }

    @Retryable(includes = CatalogUnavailable.class, maxRetries = 2, delay = 200)
    public String readName() {
        return remote.fetchName();
    }

    @ConcurrencyLimit(limit = 1, policy = ConcurrencyLimit.ThrottlePolicy.REJECT)
    public void rebuildIndex(Runnable task) {
        task.run();
    }
}
```

### MVC HTTP API 版本协商

**机制与场景。** 同一路径上的两个处理方法可以声明不同 `version`。`WebMvcConfigurer.configureApiVersioning` 定义请求头、查询参数或其他版本来源，还可设置默认值。适合在保留旧客户端契约的同时逐步推出新版字段，并集中处理不支持的版本。

**版本对比。** 6.2 通常用 URL 前缀、普通 Header 条件等实现版本分流。7.0 新增版本感知的匹配与版本解析，可统一处理默认版本、受支持版本和版本淘汰策略。

```java
@Override
public void configureApiVersioning(ApiVersionConfigurer configurer) {
    configurer.useRequestHeader("X-API-Version").setDefaultVersion("1.0");
}
```

```java
@GetMapping(path = "/products/BOOK-1", version = "1.0")
ProductV1 getV1() {
    return new ProductV1("BOOK-1");
}

@GetMapping(path = "/products/BOOK-1", version = "2.0")
ProductV2 getV2() {
    return new ProductV2("BOOK-1", "CNY");
}
```

### HTTP 服务接口按组注册

**机制与场景。** `@ImportHttpServices` 把接口代理注册为可注入的 Bean。`RestClientHttpServiceGroupConfigurer` 可以按组设置基础地址、头和底层客户端选项，适合同一进程对接多套独立的下游服务。

**版本对比。** 6.2 已支持 HTTP 接口，应用往往自行构建 `HttpServiceProxyFactory` 并暴露各个代理。7.0 的组配置把批量注册与客户端选项集中放在一个入口。Spring Boot 4 在这一机制上进一步提供属性绑定。

```java
@Configuration(proxyBeanMethods = false)
@ImportHttpServices(group = "inventory", types = InventoryApi.class,
        clientType = HttpServiceGroup.ClientType.REST_CLIENT)
class InventoryClients {

    @Bean
    RestClientHttpServiceGroupConfigurer configureInventory(Environment environment) {
        String baseUrl = environment.getRequiredProperty("inventory.base-url");
        return groups -> groups.filterByName("inventory").forEachClient((group, builder) ->
                builder.baseUrl(baseUrl).defaultHeader("X-Client", "inventory-reader"));
    }
}

interface InventoryApi {
    @GetExchange("/inventory")
    String status();
}
```

### Jackson 3 与统一消息转换器配置

**机制与场景。** `HttpMessageConverters.ServerBuilder` 提供针对 JSON 等用途的转换器入口。可构造 Jackson 3 的 `JsonMapper`，把字段命名、日期或模块策略集中到 MIME 类型对应的转换器。适合跨多个控制器维持稳定的序列化契约。

**版本对比。** 6.2 的 MVC 集成主要使用 Jackson 2 的 `MappingJackson2HttpMessageConverter`。7.0 提供 Jackson 3 集成，核心类型改用 `tools.jackson`，Jackson 注解仍然沿用 `com.fasterxml.jackson.annotation`。升级时需要检查自定义序列化模块和 JSON 字段兼容性。

```java
import tools.jackson.databind.PropertyNamingStrategies;
import tools.jackson.databind.json.JsonMapper;

@Override
public void configureMessageConverters(HttpMessageConverters.ServerBuilder builder) {
    var mapper = JsonMapper.builder()
            .propertyNamingStrategy(PropertyNamingStrategies.SNAKE_CASE)
            .build();
    builder.withJsonConverter(new JacksonJsonHttpMessageConverter(mapper));
}
```

### 同步端到端断言 RestTestClient

**机制与场景。** `RestTestClient` 使用 RestClient 进行同步请求，支持绑定真实 HTTP 服务，也能绑定 Spring MVC 或单独控制器。可以在同一条链上断言状态、头部和响应体，适合同步 Servlet 系统的契约测试。

**版本对比。** 6.2 可以使用 MockMvcTester 或 WebTestClient 等入口。7.0 增加 RestTestClient，让同步项目能够在端口测试和 MVC 模拟测试中使用同一种断言风格。

```java
var client = RestTestClient.bindToApplicationContext(webContext).build();

client.get().uri("/products/status").exchange()
        .expectStatus().isOk()
        .expectHeader().valueEquals("Cache-Control", "no-store")
        .expectBody(String.class).isEqualTo("ready");
```

### 7.0 迁移检查

Java 17 基线仍然适用，Servlet 升级为 6.1，JPA 升级为 3.2。检查容器、Validation 提供方、测试工具和或直接声明的依赖版本。迁移旧的 `spring-jcl` 依赖与日志桥接配置，核对 JSpecify 标注、Jackson 模块，以及 `HttpMessageConverters` 的配置入口。 [官方 7.0 发布说明](https://github.com/spring-projects/spring-framework/wiki/Spring-Framework-7.0-Release-Notes)

## Spring Framework 7.1

### JdbcClient 流式批处理

**机制与场景。** `batch()` 可对同一条 SQL 批量绑定多个参数对象。`entries(...)` 可以接受记录或 JavaBean，`update()` 返回各条目的更新结果。适合批量写入、导入和减少多次 JDBC 往返的更新。需要批次原子性时，使用数据库事务覆盖整个批处理。

**版本对比。** 6.1 起 JdbcClient 可以处理单条查询和更新，7.0 的批量写入通常保留 JdbcTemplate 的批处理入口。7.1 增加 JdbcClient 的流式批处理。

```java
record Stock(String sku, int quantity) {}

int[] updated = jdbc.sql("insert into inventory (sku, quantity) values (:sku, :quantity)")
        .batch()
        .entries(List.of(new Stock("BOOK-1", 12), new Stock("BOOK-2", 5)))
        .update();
```

### 带请求体的 HTTP QUERY

**机制与场景。** `RequestMethod.QUERY` 支持以请求体传递复合查询条件，适合筛选字段较多或结构化的检索。处理方法应保持查询语义并符合幂等要求。上线前要验证客户端、代理和网关是否允许该 HTTP 方法。

**版本对比。** 7.0 的接口通常采用 GET 查询参数，或用 POST 承载复杂检索条件。7.1 为 RFC 10008 的 QUERY 增加基础支持，使用 `@RequestMapping(method = RequestMethod.QUERY)` 声明。 [RFC 10008](https://www.rfc-editor.org/rfc/rfc10008)

```java
@RequestMapping(path = "/inventory/search", method = RequestMethod.QUERY,
        consumes = MediaType.APPLICATION_JSON_VALUE)
List<Product> search(@RequestBody SearchCriteria criteria) {
    return inventory.find(criteria.category());
}
```

### 未处理异常统一渲染为 Problem Details

**机制与场景。** `WebMvcConfigurer.configureProblemDetails` 可让 Spring MVC 把未被应用异常处理器接管的错误渲染成 Problem Details。框架会按异常类型保留适用的状态信息。普通内部错误生成通用 500 响应，异常消息留在服务端诊断链路。

**版本对比。** 6.0 已有 `ProblemDetail` 类型，7.0 仍常通过全局异常处理器组织错误响应。7.1 增加 MVC 层的显式开关，可与现有 `@ExceptionHandler` 共存。

```java
@Override
public void configureProblemDetails(ProblemDetailsConfigurer configurer) {
    configurer.renderUnhandledExceptions(true);
}
```

### ResourceLoader 合并同名资源

**机制与场景。** 用 `classpath*:` 和一个完整资源路径调用 `ResourceLoader.getResource`，可得到能够流式读取多个同名资源的合并句柄。适合模块分别提供属性或消息定义，而消费者只接收单一资源入口的场景。配置同名属性时，应先定义并验证优先级。

**版本对比。** 7.0 常用 `ResourcePatternResolver.getResources` 找出多个 URL 并自行合并。7.1 为完整路径上的同名文件增加单句柄能力。通配模式和需要分别处理文件的场景仍适合枚举资源。

```java
Resource resource = new DefaultResourceLoader()
        .getResource("classpath*:settings/features.properties");
var properties = new Properties();
try (var stream = resource.getInputStream()) {
    properties.load(stream);
}
```

### 显式选择代理转发头

**机制与场景。** Servlet 应用用 `ForwardedHeaderFilter(boolean)` 选择标准 `Forwarded` 或 `X-Forwarded-*` 头。反向代理负责剥离客户端提交的转发头，再生成应用信任的值。若需要前缀，单独设置 `setUseForwardedPrefix(true)`，并验证上下文路径和重定向。

**版本对比。** 历史无参构造会尝试两类头，并默认使用 `X-Forwarded-Prefix`。7.1 弃用无参构造，要求迁移时显式对齐代理发送的头类别。带参数构造已回移到部分维护版本。 [ForwardedHeaderFilter API](https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/web/filter/ForwardedHeaderFilter.html)

```java
ForwardedHeaderFilter forwardedHeaders = new ForwardedHeaderFilter(true);
// true 选用标准 Forwarded 头。
```

### 7.1 迁移检查

`RestTemplate` 在 7.1 正式弃用，盘点调用点并按契约迁移到 RestClient。检查静态资源位置，使用专用目录而非 classpath 根目录。回归代理头、CORS、MIME 类型、请求默认错误响应，以及 `@Nested` 测试载入的上下文。 [官方 7.1 发布说明](https://github.com/spring-projects/spring-framework/wiki/Spring-Framework-7.1-Release-Notes)

## 从 Spring Framework 6.2 迁移到 7.x

1. 先升级到可用的 6.2 维护版本并清理弃用调用，记录 JSON、错误响应、授权规则、启动行为和数据库事务基线。
2. 更新到 Servlet 6.1 容器，如 Tomcat 11 或 Jetty 12.1，并核对 JPA 3.2、Bean Validation 3.1、Jackson 与 JUnit 6 等依赖。使用 Spring Boot 的项目通过相应的 Boot 版本管理依赖组合。
3. 分别验收消息转换、HTTP 版本、CORS 和代理头。在高并发服务中，同时验证重试次数、并发限制、连接池占用和对下游造成的请求压力。
4. 在 7.1 部署前，确认网关对 QUERY 的支持、旧 HTTP 客户端的迁移计划，以及部署配置的静态资源安全边界。

[Spring Framework 7.0 迁移与基线](https://github.com/spring-projects/spring-framework/wiki/Spring-Framework-7.0-Release-Notes#upgrading-from-spring-framework-62) · [Spring Framework 版本支持](https://github.com/spring-projects/spring-framework/wiki/Spring-Framework-Versions)
