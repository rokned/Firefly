---
slug: spring-framework-6
title: Spring Framework 6 新特性与迁移指南
description: 按 6.0–6.2 梳理 Jakarta、HTTP 客户端、虚拟线程、容器配置与升级要点。
published: 2026-08-09
category: Spring Framework
tags:
  - Spring Framework
  - Spring Framework 6
  - 版本特性
series: Spring Framework 版本演进
seriesOrder: 1
draft: false
---

本文覆盖 Spring Framework 6.0–6.2。Spring Boot 可以在这些框架 API 上提供 Starter 和自动配置。本文的 Java 与配置片段使用 Spring Framework 的入口。

[Spring Framework 7 新特性与迁移指南](../spring-framework-7/) · [Spring Boot 3 新特性与迁移指南](../spring-boot-3/)

## 版本导航

| 版本 | 参考补丁版 | 主要变化 |
| --- | --- | --- |
| [6.0](#spring-framework-60) | 6.0.23 | Jakarta、Problem Details、HTTP 接口、AOT、Observation |
| [6.1](#spring-framework-61) | 6.1.21 | RestClient、JdbcClient、虚拟线程、声明式绑定、MVC 方法校验 |
| [6.2](#spring-framework-62) | 6.2.19 | Bean 候选与后台初始化、MockitoBean、MockMvcTester、SpEL 索引 |

## Spring Framework 6.0

### Jakarta Servlet 与 Problem Details

**机制与场景。** Java 17 和 Jakarta EE 9+ 成为代际基线。MVC 控制器使用 `jakarta.servlet.http.HttpServletRequest` 等 Jakarta 类型。`ProblemDetail` 自带 HTTP 状态、标题和说明，可附加业务字段，适合为 REST 客户端提供可机器读取的错误。Spring MVC 会根据错误对象设置响应状态，并用 JSON 转换器输出 `application/problem+json`。

**版本对比。** 5.3 使用 `javax.servlet`，各应用往往自行约定错误 JSON。6.0 将 Jakarta 类型和 Problem Details 纳入框架。部署到 Servlet 5.0 或 6.0 容器时，应同时核对容器和第三方库的 Jakarta 版本，MVC 测试所用的 Servlet Mock 需要 Servlet 6.0 API。 [Spring Framework 6.x 迁移说明](https://github.com/spring-projects/spring-framework/wiki/Upgrading-to-Spring-Framework-6.x)

```java
import jakarta.servlet.http.HttpServletRequest;

@GetMapping("/products/retired")
ProblemDetail retiredProduct(HttpServletRequest request) {
    var problem = ProblemDetail.forStatusAndDetail(
            HttpStatus.GONE, "This product has been retired.");
    problem.setProperty("requestPath", request.getRequestURI());
    return problem;
}
```

### HTTP 接口与 WebClient 代理

**机制与场景。** 把下游契约写成接口，用 `@GetExchange` 等注解声明请求，然后由 `HttpServiceProxyFactory` 生成代理。6.0 的 `WebClientAdapter` 接入 WebClient 的基础地址、编解码、超时和过滤器。返回普通值适合命令式调用，返回反应式类型可保持调用链的反应式语义。

**版本对比。** 5.3 已有 WebClient，调用方通常自行拼装请求。6.0 加入 HTTP 接口代理，6.1 再扩展到同步的 RestClient 等适配器。下面的工厂调用使用 6.0 的签名。

```java
interface CatalogClient {
    @GetExchange("/catalog/name")
    String name();
}

WebClient client = WebClient.builder().baseUrl(catalogBaseUrl).build();
CatalogClient catalog = HttpServiceProxyFactory
        .builder(WebClientAdapter.forClient(client))
        .build()
        .createClient(CatalogClient.class);
```

### 容器 AOT 与 RuntimeHints

**机制与场景。** `ApplicationContextAotGenerator` 分析 Spring 容器并生成初始化代码。反射、资源、序列化或代理等动态访问，可通过 `RuntimeHintsRegistrar` 提供构建工具需要的元数据。适合部署配置稳定、希望在构建阶段生成容器初始化逻辑，或需要进行 GraalVM Native Image 构建的服务。

**版本对比。** 5.3 的 Native 支持主要由 Spring Native 提供。6.0 把容器 AOT 和提示 API 纳入框架。应用应按实际访问范围声明提示，并对影响 Bean 图的 profile 或条件分别生成产物。 [Spring AOT 与 Native 支持](https://github.com/spring-projects/spring-framework/wiki/Spring-AOT-and-native-support)

```java
@Configuration(proxyBeanMethods = false)
@ImportRuntimeHints(ReportHints.class)
class ReportConfiguration {
}

class ReportHints implements RuntimeHintsRegistrar {
    @Override
    public void registerHints(RuntimeHints hints, ClassLoader classLoader) {
        var method = ReflectionUtils.findMethod(ReportFormatter.class, "format", String.class);
        hints.reflection().registerMethod(Objects.requireNonNull(method), ExecutableMode.INVOKE);
    }
}
```

### RestTemplate 的 Micrometer Observation

**机制与场景。** 框架给 HTTP 客户端提供 Observation 钩子。将 `ObservationRegistry` 注入 `RestTemplate` 后，请求开始和结束时可由注册的处理器记录结果。指标适合使用请求方法、状态码、URI 模板等低基数字段，具体请求标识可按观测系统的约定另行处理。

**版本对比。** 5.3 的 RestTemplate 常借助拦截器或框架之外的集成采集指标。6.0 提供统一的 Micrometer Observation 接口。纯 Framework 应用需要设置注册表并安装处理器，Spring Boot 的自动配置可接管这一步。 [Spring Framework 可观测性参考](https://docs.spring.io/spring-framework/reference/integration/observability.html)

```java
ObservationRegistry registry = ObservationRegistry.create();
registry.observationConfig().observationHandler(new ObservationHandler<Observation.Context>() {
    @Override
    public boolean supportsContext(Observation.Context context) {
        return context instanceof ClientRequestObservationContext;
    }

    @Override
    public void onStop(Observation.Context context) {
        log.info("Completed observation {}", context.getName());
    }
});

RestTemplate client = new RestTemplate();
client.setObservationRegistry(registry);
```

### 6.0 迁移检查

升级时一起核对 Servlet、Validation、JPA、容器与第三方组件的 Jakarta 类型，保留 Java SE 自身的 `javax.sql` 等包。旧的 Hessian 与 HTTP Invoker 等远程调用支持已移除。还应验收末尾斜杠、错误 JSON 和反射访问的实际行为。 [官方 6.0 发布说明](https://github.com/spring-projects/spring-framework/wiki/Spring-Framework-6.0-Release-Notes)

## Spring Framework 6.1

### 同步 HTTP 客户端 RestClient

**机制与场景。** `RestClient` 提供同步流式 API。可先设置基础地址、消息转换器与请求工厂，再复用客户端于多个调用。`retrieve().body(...)` 使用指定类型解码结果，配合 `onStatus` 可把下游失败转换成应用自己的异常。

**版本对比。** 6.0 的常见阻塞客户端是 RestTemplate。6.1 的 RestClient 复用 Spring 的请求工厂、拦截器和消息转换器体系，并支持用 MockRestServiceServer 绑定构建器来测试请求。

```java
RestClient catalog = RestClient.builder().baseUrl(catalogBaseUrl).build();

String description = catalog.get()
        .uri("/products/{sku}", sku)
        .retrieve()
        .body(String.class);
```

### JdbcClient 与参数绑定

**机制与场景。** `JdbcClient` 为 JDBC 查询和更新提供流式门面。`param` 可绑定命名或位置参数，`query(...).optional()` 适合期望零行或一行的查询。它沿用 Spring JDBC 的异常转换和事务资源管理。

**版本对比。** 6.0 常用 JdbcTemplate 或 NamedParameterJdbcTemplate。6.1 用一个入口组织常见的 SQL、参数和结果映射。批处理仍可调用模板，7.1 增加 JdbcClient 的流式批处理。

```java
JdbcClient jdbc = JdbcClient.create(dataSource);
Optional<Integer> quantity = jdbc.sql("select quantity from inventory where sku = :sku")
        .param("sku", sku)
        .query(Integer.class)
        .optional();
```

### VirtualThreadTaskExecutor

**机制与场景。** JDK 21 上可以用 `VirtualThreadTaskExecutor` 为每个任务启动虚拟线程，减少大量等待 I/O 的任务对平台线程的占用。也可以给 `SimpleAsyncTaskExecutor` 开启虚拟线程模式来保留它额外提供的配置项。数据库连接数、下游限流和 CPU 开销仍需独立管理。

**版本对比。** 6.0 没有这个专用执行器。6.1 将 JDK 21 的虚拟线程接入 Spring 的任务执行 API。应用可以按执行器选择线程模型，整个框架的 Java 基线仍为 17。

```java
var executor = new VirtualThreadTaskExecutor("inventory-");
boolean virtual = CompletableFuture
        .supplyAsync(() -> Thread.currentThread().isVirtual(), executor)
        .get(5, TimeUnit.SECONDS);
```

### DataBinder 声明式绑定

**机制与场景。** 把绑定范围限定为构造参数和明确允许的属性。对于可变表单对象，可以同时设置 `declarativeBinding` 与 `allowedFields`。此机制适合从 Web 表单接收数据，避免意外改写模型中与表单无关的内部属性。

**版本对比。** 6.0 已可使用允许字段列表。6.1 新增显式声明式开关，并提供构造器绑定入口。开启后，setter 绑定需要声明允许的字段，专用输入 DTO 也便于控制输入面。 [DataBinder 6.1 API](https://docs.spring.io/spring-framework/docs/6.1.0/javadoc-api/org/springframework/validation/DataBinder.html)

```java
var binder = new DataBinder(new CustomerForm());
binder.setDeclarativeBinding(true);
binder.setAllowedFields("displayName");
binder.bind(new MutablePropertyValues(formInput));
```

### MVC 方法参数校验

**机制与场景。** 在 Spring MVC 可用 Bean Validation 时，可直接在控制器参数上放置约束。输入参数校验失败，框架用 `HandlerMethodValidationException` 归集问题并返回 400。适合查询参数、路径变量及控制器调用的一致性校验。

**版本对比。** 6.0 的请求体校验已经可由 `@Valid` 触发，直接约束处理方法参数时常用类级 `@Validated` 和 AOP。6.1 将方法校验集成到 MVC 调用流程。采用 MVC 内建流程时，检查并移除控制器上的类级 `@Validated`，同时保留服务层需要的 AOP 校验。 [Spring MVC 校验参考](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-validation.html)

```java
@GetMapping("/stock")
String stock(@RequestParam("quantity") @Min(1) int quantity) {
    return Integer.toString(quantity);
}
```

### 6.1 迁移检查

Maven 编译时启用 `-parameters`。6.1 不再从字节码的局部变量表推断参数名，依赖参数名的注入、绑定与表达式应一起回归。升级时也要区分请求体校验与方法参数校验的异常类型，并核对 Jackson 与 SnakeYAML 基线。 [官方 6.1 发布说明](https://github.com/spring-projects/spring-framework/wiki/Spring-Framework-6.1-Release-Notes)

## Spring Framework 6.2

### Fallback Bean 与默认候选

**机制与场景。** `@Fallback` 为同类型 Bean 提供兜底选项。有一个常规候选时，容器优先选用常规 Bean。`@Bean(defaultCandidate = false)` 可使 Bean 退出无限定符的默认匹配，同时通过 `@Qualifier` 显式注入。它们适合通用默认实现和只面向特定调用方的同类型组件并存。

**版本对比。** 6.1 常通过自定义条件、限定符或 `@Primary` 管理同类型 Bean。6.2 补充了兜底和排除默认候选的表达方式。多个普通候选仍需符合单一候选规则，必要时使用明确的限定符。

```java
@Bean
@Fallback
ShippingRates backupRates() {
    return () -> "backup";
}

@Bean
ShippingRates standardRates() {
    return () -> "standard";
}

@Bean(defaultCandidate = false)
ShippingRates auditRates() {
    return () -> "audit";
}
```

### 显式配置 Bean 后台初始化

**机制与场景。** 在容器中注册名为 `bootstrapExecutor` 的执行器，再把适合拆开的 Bean 标记为 `@Bean(bootstrap = Bean.Bootstrap.BACKGROUND)`。适合可以重叠执行的启动工作。主线程上的消费者可通过 `ObjectProvider` 推迟获取，避免在单例预实例化阶段同步等待或提前触发后台 Bean。

**版本对比。** 6.1 通常由应用自行编排初始化任务。6.2 支持在 Bean 定义上声明后台初始化。纯 Framework 需要提供执行器，Spring Boot 3.5 可另外为满足条件的应用提供自动配置。

```java
@Bean("bootstrapExecutor")
SimpleAsyncTaskExecutor bootstrapExecutor() {
    return new SimpleAsyncTaskExecutor("catalog-bootstrap-");
}

@Bean(bootstrap = Bean.Bootstrap.BACKGROUND)
CatalogIndex catalogIndex() {
    return new CatalogIndex(Thread.currentThread().getName());
}
```

### MockitoBean 测试覆盖

**机制与场景。** `@MockitoBean` 在 Spring TestContext 中注册 Mockito 替身。`enforceOverride = true` 要求目标已经存在，适合回归 Bean 接线或替换外部网关，同时保持其余组件正常参与测试。相同接口的多个 Bean 需要用名称或限定符选择。

**版本对比。** 6.1 没有 Spring Test 自带的这套覆盖注解，项目常依赖测试配置或 Boot 的 `@MockBean`。6.2 将覆盖入口放进 Framework 的 `spring-test`，纯 Framework 项目即可使用。

```java
@SpringJUnitConfig(CatalogBeans.class)
class CatalogContractTest {

    @MockitoBean(enforceOverride = true)
    CatalogService catalog;

    @Autowired
    CatalogController controller;

    @Test
    void returnsCatalogTitle() {
        when(catalog.title()).thenReturn("Spring Catalog");
        assertEquals("Spring Catalog", controller.title());
    }
}
```

### MockMvcTester 的 AssertJ 断言

**机制与场景。** `MockMvcTester` 将 MockMvc 的 MVC 路由与响应适配给 AssertJ。适合希望用流式断言检查响应状态、头和正文的 Servlet 应用。可选择绑定一个控制器，或接入 WebApplicationContext 让 MVC 基础设施一起参与。

**版本对比。** 6.1 常用 `perform().andExpect(...)` 与 Hamcrest matcher。6.2 同时提供 AssertJ 风格入口，已有 MockMvc 用例可以按需迁移。

```java
var mvc = MockMvcTester.of(new CatalogController(() -> "Spring Catalog"));
assertThat(mvc.get().uri("/catalog"))
        .hasStatusOk()
        .hasBodyTextEqualTo("Spring Catalog");
```

### SpEL 空安全索引

**机制与场景。** `?.[]` 可对可能为 null 的数组、列表或映射进行空安全索引。配合 Elvis 运算符可为缺失配置设定默认值。读取非空容器时仍遵循相应容器的索引规则，如列表下标必须有效。

**版本对比。** 6.1 的空安全导航主要用于属性和方法调用。6.2 扩展到索引等操作，应用可以在表达式中为可空容器提供回退，无需重复判空。 [SpEL 空安全导航](https://docs.spring.io/spring-framework/reference/core/expressions/language-ref/operator-safe-navigation.html)

```java
var context = SimpleEvaluationContext.forReadOnlyDataBinding().build();
context.setVariable("labels", labels);
String first = new SpelExpressionParser()
        .parseExpression("#labels?.[0] ?: 'standard'")
        .getValue(context, String.class);
```

### 6.2 迁移检查

回归依赖注入时核对泛型匹配和同类型候选。参数名或匹配 Bean 名称的限定符可以先于 `@Priority` 参与选择，`@Primary` 仍具有优先级。后台初始化要额外检查执行器生命周期，以及以后才会使用的 Bean 依赖。 [官方 6.2 发布说明](https://github.com/spring-projects/spring-framework/wiki/Spring-Framework-6.2-Release-Notes)

## 从 Spring Framework 5.3 迁移到 6.x

1. 先对齐 Java 17 和 Jakarta EE 依赖，选择与 Servlet 版本兼容的容器。按库逐个核对 `javax.*` 到 `jakarta.*` 的迁移。
2. 在应用的 Maven BOM 或 Spring Boot 依赖管理中统一 Spring 家族版本。回归 Servlet 请求映射、认证授权、JSON 和 Bean Validation 行为。
3. 升到 6.1 后保留参数名元数据，再逐步用新的客户端、校验和任务执行 API 验证迁移。6.2 上重点检查同类型候选、泛型签名和启动生命周期。

```xml
<properties>
    <maven.compiler.release>17</maven.compiler.release>
    <maven.compiler.parameters>true</maven.compiler.parameters>
</properties>
```

[Spring Framework 版本支持与迁移入口](https://github.com/spring-projects/spring-framework/wiki/Spring-Framework-Versions)
