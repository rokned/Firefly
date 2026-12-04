---
slug: spring-boot-4
title: Spring Boot 4 新特性与迁移指南
description: 按 Spring Boot 4.0–4.2 梳理模块化 Starter、Jackson 3、API 版本、可观测性和迁移要点。
published: 2026-08-22
updated: 2026-11-30
category: Spring Boot
tags:
  - Spring Boot
  - Spring Boot 4
  - 版本特性
series: Spring Boot 版本演进
seriesOrder: 2
draft: false
---

本文按 Spring Boot 4.0–4.2 的正式版本梳理核心特性、API、性能、安全与配置变化。各版本末尾列出迁移时需要检查的行为差异。Spring Boot 4.2.0 于 2026 年 11 月正式发布。 [4.2.0 发布公告](https://spring.io/blog/2026/11/19/spring-boot-4-2-0-available-now/)

[Spring Boot 3 新特性与迁移指南](../spring-boot-3/)

## 版本导航

| 版本 | 参考补丁版 | Spring Framework | 主要变化 |
| --- | --- | --- | --- |
| [4.0](#spring-boot-40) | 4.0.10 | 7.0 | 模块化与 Jackson 3、HTTP API 版本、HTTP 服务客户端、Security 7 |
| [4.1](#spring-boot-41) | 4.1.3 | 7.0 | 延迟 JDBC 连接、JWT 嵌套声明、OpenTelemetry 开关 |
| [4.2](#spring-boot-42) | 4.2.0 | 7.1 | 配置绑定默认值、严格迁移、LDAPS、OpenTelemetry 约定、JAR 启动优化、AMQP 1.0 |

## Spring Boot 4.0

### 模块化 Starter 与 Jackson 3

**机制与场景。** Boot 4 按技术领域拆分自动配置和测试依赖。MVC 应用可以按需选择 `spring-boot-starter-webmvc`、`spring-boot-starter-restclient` 与 `spring-boot-starter-security`，并采用技术专用的测试 Starter。Jackson 3 默认提供面向 JSON 的 `tools.jackson.databind.json.JsonMapper`，API 字段命名可通过 `spring.jackson.property-naming-strategy` 统一配置。

**版本对比。** 3.5 通常使用 `spring-boot-starter-web` 与 `spring-boot-starter-test`，JSON 核心类型常用 `com.fasterxml.jackson.databind.ObjectMapper`。4.0 的 Jackson 3 主要使用 `tools.jackson`，注解包保留 `com.fasterxml.jackson.annotation`。JSON 读写开关迁至 `spring.jackson.json.read.*` 与 `spring.jackson.json.write.*`。迁移时，可用契约测试判断现有接口是否暂时需要 `spring.jackson.use-jackson2-defaults=true` 或兼容模块。

```xml
<dependencies>
    <dependency>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-webmvc</artifactId>
    </dependency>
    <dependency>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-webmvc-test</artifactId>
        <scope>test</scope>
    </dependency>
</dependencies>
```

```yaml
spring:
  jackson:
    property-naming-strategy: SNAKE_CASE
```

例如 Java 属性 `productCode` 会序列化为 `product_code`。

### MVC HTTP API 版本

**机制与场景。** 同一路径可通过映射注解的 `version` 属性区分契约。`spring.mvc.apiversion.use.header` 指定读取版本的请求头，`spring.mvc.apiversion.default` 为未明确请求版本的客户端指定默认版本。统一版本规则适合逐步迁移客户端，也要将版本头纳入代理与缓存策略。

**版本对比。** 3.5 常依赖路径前缀、自定义 Header 条件或网关分流。Spring Framework 7 提供版本感知映射，Boot 4.0 通过属性集成。服务端选择策略不会自动成为客户端设置。 [Boot 4.0 MVC 参考](https://docs.spring.io/spring-boot/4.0/reference/web/servlet.html#web.servlet.spring-mvc.api-versioning)

```java
@RestController
class ProductController {

    @GetMapping(path = "/products/{sku}", version = "1.0")
    ProductV1 findV1(@PathVariable("sku") String sku) {
        return new ProductV1(sku);
    }

    @GetMapping(path = "/products/{sku}", version = "2.0")
    ProductV2 findV2(@PathVariable("sku") String sku) {
        return new ProductV2(sku, "CNY");
    }

    record ProductV1(String sku) {}
    record ProductV2(String sku, String currency) {}
}
```

```yaml
spring:
  mvc:
    apiversion:
      default: "1.0"
      use:
        header: X-Version
```

### 按组注册 HTTP 服务客户端

**机制与场景。** 用 `@GetExchange` 等注解声明远程契约，再通过 `@ImportHttpServices` 按组注册可注入的代理。`spring.http.serviceclient.<group>.*` 配置各组的基础 URL 和超时，适合同一个应用访问多个基础地址或不同传输策略的下游。

**版本对比。** Framework 6 已支持 HTTP 服务接口，3.5 下应用通常自行配置 `HttpServiceProxyFactory`。4.0 标准化分组注册和 Boot 属性映射。 [Boot 4.0 HTTP 客户端参考](https://docs.spring.io/spring-boot/4.0/reference/io/rest-client.html)

```java
import org.springframework.web.service.registry.ImportHttpServices;

@Configuration(proxyBeanMethods = false)
@ImportHttpServices(group = "inventory", types = InventoryApi.class)
class InventoryClientConfiguration {
}

interface InventoryApi {

    @GetExchange("/inventory/{sku}")
    Stock find(@PathVariable("sku") String sku);

    record Stock(String sku, int quantity) {}
}
```

```yaml
spring:
  http:
    serviceclient:
      inventory:
        base-url: "${INVENTORY_BASE_URL}"
        connect-timeout: 2s
        read-timeout: 5s
```

### Spring Security 7 路径匹配与 Lambda DSL

**机制与场景。** 采用 Lambda DSL 配置 `HttpSecurity`，并用 `PathPatternRequestMatcher` 定义路径规则。迁移多 Servlet 路径、网关前缀或不同 context path 时，检查每条匹配规则相对应用上下文的路径及过滤链顺序。

**版本对比。** Boot 3.5 所用的 Spring Security 6.5 可提前切换到 Lambda DSL 和 PathPattern。Security 7 移除了旧的 `and()` 链式写法和 `AntPathRequestMatcher`、`MvcRequestMatcher`。 [Spring Security 7 变化](https://docs.spring.io/spring-security/reference/7.0/whats-new.html)

```java
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;

@Bean
SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
    var paths = PathPatternRequestMatcher.withDefaults();
    return http.authorizeHttpRequests(auth -> auth
                    .requestMatchers(paths.matcher("/management/**")).hasRole("OPS")
                    .anyRequest().authenticated())
            .httpBasic(Customizer.withDefaults())
            .build();
}
```

### 4.0 迁移检查

先在 3.5 清理弃用 API，与第三方依赖和部署团队对齐 Jakarta EE 11、Servlet 6.1 后再切换。4.0 移除了嵌入式 Undertow 支持和部分旧组件，可执行包仍可使用 `java -jar`。检查 `@WebMvcTest` 等测试注解包路径、单独使用第三方 JAR 时需要的 Starter、Jackson 自定义器及旧属性，并对版本请求头、授权和错误响应重跑契约测试。 [4.0 发布说明](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Release-Notes) · [4.0 迁移指南](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide)

## Spring Boot 4.1

### 延迟获取 JDBC 物理连接

**机制与场景。** `spring.datasource.connection-fetch=lazy` 为自动配置的池化 DataSource 加上 `LazyConnectionDataSourceProxy`。事务开始时可先取得逻辑代理，首次执行需要 JDBC Statement 的工作时才使用池内物理连接。事务方法存在缓存命中、提前返回或查询前计算时，这有助于缩短物理连接占用时间。

**版本对比。** 4.0 可以手动配置该代理。4.1 增加 `eager` 与 `lazy` 的配置选择，改用 `lazy` 后还应验证事务管理器、读写路由和连接池指标。

```yaml
spring:
  datasource:
    connection-fetch: lazy
```

### JWT 嵌套声明提取权限

**机制与场景。** `spring.security.oauth2.resourceserver.jwt.authorities-claim-expressions` 接受 SpEL 表达式列表，以 JWT 的 claims Map 为根对象读取嵌套权限。`authority-prefix` 可控制生成的权限前缀，用于匹配应用的授权规则。指定表达式时不可同时设置 `authorities-claim-name` 或 `authorities-claim-delimiter`。表达式只读取已经解码的声明，签名和令牌校验仍由 Decoder 处理。

**版本对比。** 4.0 可通过 Spring Security 的 `ExpressionJwtGrantedAuthoritiesConverter` 手动组装嵌套映射，3.x 到 4.0 的 Boot 属性主要面向单层声明。4.1 才为表达式列表提供 Boot 自动配置。 [4.1 配置属性](https://docs.spring.io/spring-boot/4.1/appendix/application-properties/index.html)

```yaml
spring:
  security:
    oauth2:
      resourceserver:
        jwt:
          issuer-uri: "${JWT_ISSUER_URI}"
          authorities-claim-expressions:
            - "['realm_access']['roles']"
          authority-prefix: "ROLE_"
```

以上表达式把 `realm_access.roles` 中的 `ops` 映射为 `ROLE_ops`，可用于 `hasRole('ops')` 规则。

### OpenTelemetry 自动配置开关

**机制与场景。** 应用使用 `spring-boot-starter-opentelemetry`。`management.opentelemetry.enabled=false` 停用 Boot 的 SDK 信号配置并保留传播器配置入口。这个属性适合本地和测试环境关闭 SDK 实际采集链路，同时复用业务代码。部署时应检查信号是否导出以及自身注册的 SDK、自定义 exporter 或 Java Agent 是否有独立配置。

**版本对比。** 4.0 引入 OpenTelemetry Starter，禁用信号通常需要单独调整各信号的配置。4.1 增加 SDK 开关。应用可以继续注入 OpenTelemetry API，Boot 的自动配置不会注册正常启用时的 tracing provider 和 exporter。

```yaml
management:
  opentelemetry:
    enabled: false
```

### 4.1 迁移检查

替换 `layertools`，并清理在 4.0 已弃用且于此版本移除的 API。Maven 的 `-DskipTests` 只跳过常规测试执行，若同时需要跳过 Boot 测试 AOT 处理则使用 `-Dmaven.test.skip=true`。依赖以前隐式延迟连接行为的服务要基于实际版本和数据源定义验证。 [4.1 发布说明](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.1-Release-Notes) · [4.1 配置变化](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.1-Configuration-Changelog)

## Spring Boot 4.2

### 配置绑定的默认值可以引用属性

**机制与场景。** Boot 在绑定 `@ConfigurationProperties` 构造参数时解析 `@DefaultValue` 中的占位符。如果业务专用配置缺省，记录可先读取全局默认值，再用占位符内的回退。显式绑定的配置值优先于注解给出的默认值。适合各模块共享默认区域、超时或租户配置。

**版本对比。** 4.1 的注解默认值通常使用字面量，复用另一配置项时可把占位符放在外部配置，或由应用构造回退。4.2 允许在绑定过程内解析注解默认值。

```java
@ConfigurationProperties("shipping")
record ShippingProperties(
        @DefaultValue("${platform.defaults.region:local}") String region) {
}
```

```yaml
platform:
  defaults:
    region: eu-west
```

将 `ShippingProperties` 注册为配置属性 Bean 后，未设置 `shipping.region` 时会绑定为 `eu-west`。

### 配置迁移器可在启动时失败

**机制与场景。** 临时引入 `spring-boot-properties-migrator`，设置 `spring.properties.migrator.fail`。`never` 是默认行为，`on-error` 遇到已不支持的属性时失败，`on-warning` 也会因改名属性而失败。适合在升级分支和 CI 的配置验证阶段把迁移诊断变成可重复的约束。

**版本对比。** 4.1 的迁移器可记录诊断与尝试兼容改名项。4.2 提供明确的失败级别。迁移完成后应从应用移除工具依赖。 [Spring Boot 升级文档](https://docs.spring.io/spring-boot/upgrading.html)

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-properties-migrator</artifactId>
    <scope>runtime</scope>
</dependency>
```

```yaml
spring:
  properties:
    migrator:
      fail: on-warning
```

### LDAP 客户端与内嵌 LDAPS

**机制与场景。** 外部 LDAP 使用 `ldaps://` 和 `spring.ldap.ssl.bundle` 配置 TLS 信任材料。内嵌测试目录配置 `spring.ldap.embedded.ssl.bundle` 时，Boot 4.2 可用同一 bundle 自动配置服务器和本地客户端。适合把需要加密链路的目录查询加入集成测试。

**版本对比。** 4.1 已支持给内嵌 LDAP 服务器启用 LDAPS。4.2 增加客户端 SSL bundle 支持，并为自动配置的内嵌服务补齐客户端连接。

连接外部目录时，客户端引用包含信任材料的 SSL Bundle。

```yaml
spring:
  ldap:
    urls: "ldaps://directory.example.org:636"
    base: "dc=example,dc=org"
    ssl:
      bundle: directory-client
```

使用内嵌目录时，通过 `embedded.ssl.bundle` 指定包含服务端密钥和客户端信任材料的 SSL Bundle。

```yaml
spring:
  ldap:
    base: "dc=example,dc=org"
    embedded:
      base-dn: "dc=example,dc=org"
      port: 0
      ssl:
        bundle: directory
```

### OpenTelemetry 语义约定

**机制与场景。** `management.observations.conventions=open-telemetry` 可选择已稳定的 OTel 语义约定。HTTP 服务器时长指标改用如 `http.server.request.duration` 的名称，并使用如 `http.request.method`、`http.route` 的键。迁移监控时要配合更新看板、查询与告警，并核对导出后端的度量名称转换。

**版本对比。** 4.1 默认以 Spring 和 Micrometer 的约定提供如 `http.server.requests` 的 HTTP 指标。4.2 默认仍可沿用现有约定，选择 OTel 后部分原有重命名属性不再生效。

```yaml
management:
  observations:
    conventions: open-telemetry
```

### 可执行 JAR 启动

**机制与场景。** 4.2 优化了可执行 JAR 内嵌依赖中的类和资源查找，以及压缩条目和缓存资源读取。加载器可以直接查找嵌套 JAR，减少启动阶段的 URL 连接和内存分配。可用同一业务负载对照高频扩缩容、批处理或短生命周期进程的收益。

**版本对比。** 4.1 的启动路径涉及更多嵌套 JAR 查找开销。4.2 的改善幅度取决于应用、JDK 与运行环境。

加载器优化随可执行 JAR 生效。对比启动时间时，可让应用在完成上下文刷新后退出，并保持 JDK 和应用配置一致。

```bash
time java -Dspring.context.exit=onRefresh -jar application.jar
```

### AMQP 1.0 自动配置

**机制与场景。** `spring-boot-starter-amqp` 使用 Qpid ProtonJ2，为通用 AMQP 1.0 的 broker 自动配置 `AmqpConnectionFactory` 与 `AmqpClient`。`spring.amqp.host`、`spring.amqp.port` 声明连接目标，应用可用 `to(...).body(...).send()` 与 `from(...).receiveAndConvert()` 异步收发。适合需要接入 Artemis 或其他支持 AMQP 1.0 的消息服务。部署前应按所选 broker 核对地址规范、认证与 TLS。

**版本对比。** Boot 4.1 已有 RabbitMQ 0.9.1 的自动配置。4.2 加入通用 AMQP 1.0 Starter 及 RabbitMQ 专用的 `spring-boot-starter-amqp-rabbitmq`，原有 RabbitMQ 0.9.1 可继续通过 `spring-boot-starter-rabbitmq` 使用。 [AMQP 参考文档](https://docs.spring.io/spring-boot/reference/messaging/amqp.html)

```yaml
spring:
  amqp:
    host: "${AMQP_HOST}"
    port: 5672
    username: "${AMQP_USERNAME}"
    password: "${AMQP_PASSWORD}"
```

```java
CompletableFuture<Boolean> publishOrder(AmqpClient client, String orderId) {
    return client.to("orders.created").body(orderId).send();
}

CompletableFuture<String> receiveOrder(AmqpClient client) {
    return client.from("orders.created")
            .receiveAndConvert()
            .thenApply(String.class::cast);
}
```

### 4.2 迁移检查

4.2 将若干 Tomcat Servlet 配置移入 `server.tomcat.servlet.*`，相对重定向默认开启。使用重定向和代理头的应用应验收实际的 `Location`。`RestTemplate` 和 `TestRestTemplate` 的 Boot 支持已进入弃用阶段，应用 HTTP 调用可迁移到 `RestClient`，HTTP 测试可迁移到 `RestTestClient`。接入 AMQP 或更换 Buildpacks 基础镜像时，按自身 broker 协议和镜像基线核对官方发布说明中的依赖和默认值。 [4.2 发布说明](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.2-Release-Notes) · [4.2 配置变化](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.2-Configuration-Changelog)

## 从 Spring Boot 3.5 迁移到 4.x

| 维度 | 升级变化 |
| --- | --- |
| Java | 最低仍为 Java 17，GraalVM Native Image 最低 25 |
| Web 运行时 | Jakarta EE 11，要求 Servlet 6.1，Tomcat 11 或兼容容器 |
| 安全与序列化 | Spring Security 7，默认 Jackson 3 |
| 依赖组织 | 优先用 `spring-boot-starter-webmvc` 和对应测试 starter |
| 升级前检查 | 升到最新可用 3.5.x，修复弃用 API，检查第三方 starter 与 JSON 契约 |

1. 先升级到最新可用的 3.5.x，清理弃用 API，记录 HTTP 与 JSON 契约、权限规则、Actuator 暴露范围和部署基线。
2. 先处理 4.0 的 Servlet 容器、Starter、Jackson 与安全变更，再应用 4.1 和 4.2 的配置及运行时变化。
3. 核对可执行 JAR、部署镜像和生产环境的安全策略，以及配置迁移诊断、启动表现和观测指标。

[Spring Boot 4.0 迁移指南](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide) · [Spring Boot 升级文档](https://docs.spring.io/spring-boot/upgrading.html)
