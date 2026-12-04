---
slug: spring-boot-3
title: Spring Boot 3 新特性与迁移指南
description: 从 Jakarta、虚拟线程到结构化日志和配置导入，按 Spring Boot 3.0–3.5 梳理新特性与迁移。
published: 2026-08-09
updated: 2026-08-09
category: Spring Boot
tags:
  - Spring Boot
  - Spring Boot 3
  - 版本特性
series: Spring Boot 版本演进
seriesOrder: 1
draft: false
---

本文按 Spring Boot 3.0–3.5 的正式版本梳理核心特性、API、性能、安全与配置变化。各版本末尾列出迁移时需要检查的行为差异。Spring Boot 3.5.16 是 3.5.x 的最后一个开源维护版本。 [3.5.16 发布公告](https://spring.io/blog/2026/06/25/spring-boot-3-5-16-available-now/)

[Spring Boot 4 新特性与迁移指南](../spring-boot-4/)

## 版本导航

| 版本                     | 参考补丁版  | Spring Framework | 主要变化                                         |
| ---------------------- | ------ | ---------------- | -------------------------------------------- |
| [3.0](#spring-boot-30) | 3.0.13 | 6.0              | Jakarta 与错误响应、Security 6、Observation、JVM AOT |
| [3.1](#spring-boot-31) | 3.1.12 | 6.0              | 服务连接信息与 SSL Bundles                          |
| [3.2](#spring-boot-32) | 3.2.12 | 6.1              | 虚拟线程、`RestClient`、`JdbcClient`               |
| [3.3](#spring-boot-33) | 3.3.13 | 6.1              | 可执行 JAR 的 CDS、进程信息、JWT 权限配置                  |
| [3.4](#spring-boot-34) | 3.4.13 | 6.2              | JSON 结构化日志、`@MockitoBean`、Actuator 操作级访问     |
| [3.5](#spring-boot-35) | 3.5.16 | 6.2              | 多行环境变量导入、Bean 后台初始化、`heapdump` 默认关闭          |

## Spring Boot 3.0

### Jakarta API 与 Problem Details

**机制与场景。** Spring Boot 3.0 将基线升至 Java 17，并随 Spring Framework 6 切换到 Jakarta API。MVC 控制器使用 `jakarta.servlet.http.HttpServletRequest` 和 `jakarta.validation.Valid`。打开 `spring.mvc.problemdetails.enabled=true` 后，MVC 的标准异常处理可用 `application/problem+json` 返回 `ProblemDetail`。客户端可以按 `status`、`type` 等字段处理错误，业务错误可在异常处理器中统一补充字段。

**版本对比。** 2.7 仍使用 `javax.servlet`、`javax.validation` 和 Spring Framework 5.3。Boot 2.7 的默认错误响应通常由 `BasicErrorController` 生成，迁移后应保留客户端依赖的字段与状态码。Java SE 自带的 `javax.sql` 等包继续沿用原名。

```java
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;

@RestController
class OrderValidationController {

    @PostMapping("/orders/validate")
    OrderRequest validate(@Valid @RequestBody OrderRequest order) {
        return order;
    }

    record OrderRequest(@NotBlank String productCode) {}
}
```

```yaml
spring:
  mvc:
    problemdetails:
      enabled: true
```

### Spring Security 6 的请求授权

**机制与场景。** 应用可以按请求范围定义多条有顺序的 `SecurityFilterChain`。`securityMatcher` 决定一条过滤链是否适用，链内的 `requestMatchers` 细分授权规则。探活、运维接口和业务接口可据此采用不同的访问策略。

**版本对比。** 2.7 所用的 Security 5.7 已可声明 `SecurityFilterChain`，可先在原项目中完成此项迁移。Security 6 移除了 `WebSecurityConfigurerAdapter` 和 Java DSL 的 `antMatchers`。微服务同时服务于探活和运维请求时，可用两条链分别验证授权。

```java
@Configuration(proxyBeanMethods = false)
class SecurityConfiguration {

    @Bean
    @Order(1)
    SecurityFilterChain actuatorChain(HttpSecurity http) throws Exception {
        return http.securityMatcher("/actuator/**")
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/actuator/health").permitAll()
                        .anyRequest().hasRole("OPS"))
                .httpBasic(Customizer.withDefaults())
                .build();
    }

    @Bean
    @Order(2)
    SecurityFilterChain applicationChain(HttpSecurity http) throws Exception {
        return http.authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
                .httpBasic(Customizer.withDefaults())
                .build();
    }
}
```

### Micrometer Observation

**机制与场景。** Boot 自动装配 `ObservationRegistry`。代码围绕创建订单的操作声明 Observation，停止时由处理器记录指标。类别等低基数字段适合作为指标标签，订单号等数量随流量增长的值会明显增加时间序列数量。增加相应 Tracing 处理器后，同一 Observation 还可用于生成 span。

**版本对比。** 2.7 有 Micrometer 指标，常见做法是在业务代码直接记录 `Timer`，链路追踪通常另行接入。3.0 引入 Observation 自动装配。

```java
Observation.createNotStarted("orders.create", observationRegistry)
        .lowCardinalityKeyValue("operation", "create")
        .observe(() -> orderService.create(request));
```

### JVM AOT 与 Native Image 起点

**机制与场景。** `spring-boot:process-aot` 在构建期生成上下文初始化代码和提示。部署环境稳定、关注启动或计划构建 Native Image 时，可以先验证 JVM AOT，再决定是否引入 GraalVM 构建。影响 Bean 图的条件、profile 和依赖在 AOT 分析时确定，部署变体应分别验证。

**版本对比。** Boot 2.7 的 Native 方案来自实验性的 Spring Native。3.0 将 AOT 与 Native Image 支持集成进框架和构建插件。JVM AOT 生成的初始化代码可以在标准 JVM 中运行。构建 Native Image 需要该版本支持的 GraalVM 和对应工具链。 [3.0.13 系统要求](https://docs.spring.io/spring-boot/docs/3.0.13/reference/html/getting-started.html)

```xml
<plugin>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-maven-plugin</artifactId>
    <executions>
        <execution>
            <id>process-aot</id>
            <goals>
                <goal>process-aot</goal>
            </goals>
        </execution>
    </executions>
</plugin>
```

打包后，用 JVM 参数启用生成的 AOT 初始化代码。

```bash
java -Dspring.aot.enabled=true -jar application.jar
```

### 3.0 迁移检查

从最新可用的 2.7.x 开始，把运行环境、依赖与源码一起升级。检查 Servlet、Validation、JPA 及其第三方 starter 的 Jakarta 版本，回归 MVC 错误响应和不同 dispatcher type 的授权。把 `server.max-http-header-size` 迁移到 `server.max-http-request-header-size`，并单独检验曾依赖 Tomcat 响应头限制的服务。 [3.0 发布说明](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.0-Release-Notes) · [3.0 迁移指南](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.0-Migration-Guide)

## Spring Boot 3.1

### ConnectionDetails 服务连接

**机制与场景。** 自动配置可读取技术专用的 `ConnectionDetails` Bean。应用声明 `JdbcConnectionDetails` 后，自动配置优先使用该 Bean 的 JDBC URL、用户名、密码，池容量等行为参数仍由原配置控制。临时数据库、测试容器或开发环境部署的地址由外部系统动态分配时，可以把连接信息以类型安全方式注入。3.1 的 Testcontainers `@ServiceConnection` 和 Docker Compose 集成也通过这一机制提供适用服务的连接信息。

**版本对比。** 3.0 通常通过 `spring.datasource.*` 或测试中的 `@DynamicPropertySource` 把运行时地址写回环境。3.1 增加 Bean 优先级，旧属性仍可作为默认来源。

```java
@Bean
JdbcConnectionDetails inventoryConnectionDetails(
        @Value("${inventory.jdbc.url}") String url,
        @Value("${inventory.jdbc.username}") String username,
        @Value("${inventory.jdbc.password}") String password) {
    return new JdbcConnectionDetails() {
        @Override
        public String getJdbcUrl() {
            return url;
        }

        @Override
        public String getUsername() {
            return username;
        }

        @Override
        public String getPassword() {
            return password;
        }
    };
}
```

### 命名 SSL Bundle

**机制与场景。** 使用 `spring.ssl.bundle.jks.<name>.*` 配置 JKS/PKCS12，或使用 `spring.ssl.bundle.pem.<name>.*` 配置 PEM 证书及密钥。嵌入式服务器通过 `server.ssl.bundle` 选择 bundle，程序也可注入 `SslBundles` 查找命名材料。服务器证书与客户端信任材料适合独立管理，复用时按组件分别引用所需 bundle。

**版本对比。** 3.0 的服务器密钥参数通常直接写在 `server.ssl.*` 下，客户端使用各自的配置接口。3.1 把材料组织成可按名称引用的 bundle。3.2 在受支持的消费者上加入证书材料变更后的重载能力。

```yaml
spring:
  ssl:
    bundle:
      jks:
        web:
          keystore:
            location: "file:${TLS_KEYSTORE_PATH}"
            password: "${TLS_KEYSTORE_PASSWORD}"
            type: PKCS12

server:
  port: 8443
  ssl:
    bundle: web
```

### 3.1 迁移检查

在启用开发服务或容器连接详情后，回归连接信息的优先级和连接池配置。采用 SSL Bundle 时迁移实际使用的客户端和服务器，分别检查证书链、私钥访问权限及主机名。对同时提供连接属性与连接详情 Bean 的应用，确认各部署环境实际使用的配置来源。 [3.1 发布说明](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.1-Release-Notes) · [3.1 配置变化](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.1-Configuration-Changelog)

## Spring Boot 3.2

### 虚拟线程

**机制与场景。** JDK 21 上设置 `spring.threads.virtual.enabled=true`，Boot 会配置嵌入式 Tomcat 或 Jetty 使用虚拟线程处理请求，同时调整默认任务执行和调度组件。阻塞 HTTP 或 JDBC 的并发服务可借此降低线程开销。数据库连接池容量、CPU 密集代码和下游限流仍需要测量。只有守护线程的非 Web 进程可根据生命周期需求设置 `spring.main.keep-alive=true`。

**版本对比。** Boot 3.1 默认以平台线程运行，应用可自行集成试验方案。3.2 提供开关，框架最低 Java 17 保持不变，使用 Boot 的虚拟线程支持要求 Java 21 或更高版本。 [3.2 发布说明](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.2-Release-Notes)

```yaml
spring:
  threads:
    virtual:
      enabled: true
```

可以在实际处理请求或异步任务的线程中读取线程类型。

```java
boolean virtual = Thread.currentThread().isVirtual();
```

### 同步 RestClient

**机制与场景。** Spring Framework 6.1 引入流式同步 `RestClient`。Boot 提供预配置的原型 `RestClient.Builder`，客户端在构造时指定基础 URL 后构建并复用 `RestClient`。`retrieve().body(...)` 将响应转换为 DTO，非成功响应可用 `onStatus` 声明业务错误映射。

**版本对比。** Boot 3.1 的同步方案常用 `RestTemplateBuilder` 和 `RestTemplate`，使用 Reactor 的项目可继续使用 `WebClient`。3.2 为命令式代码提供流式调用方式。

```java
@Component
class CatalogClient {

    private final RestClient client;

    CatalogClient(RestClient.Builder builder,
            @Value("${catalog.base-url}") String baseUrl) {
        this.client = builder.baseUrl(baseUrl).build();
    }

    Product findProduct(String sku) {
        return client.get()
                .uri("/products/{sku}", sku)
                .retrieve()
                .body(Product.class);
    }

    record Product(String sku, String name) {}
}
```

### JdbcClient

**机制与场景。** `JdbcClient` 为阻塞 JDBC 提供流式门面。Boot 可在相应 JDBC 模板和候选 Bean 条件满足时自动配置它。`param` 支持参数绑定，查询可以映射为 `Optional`，便于在服务层处理单值查询的空结果。

**版本对比。** 3.1 通常调用 `JdbcTemplate` 或 `NamedParameterJdbcTemplate`。3.2 的 `JdbcClient` 复用底层模板。复杂批处理等场景仍常直接使用 JDBC 模板。

```java
Optional<Integer> findQuantity(String sku) {
    return jdbcClient.sql("""
            select quantity
            from inventory
            where sku = :sku
            """)
            .param("sku", sku)
            .query(Integer.class)
            .optional();
}
```

### 3.2 迁移检查

开启虚拟线程前后分别记录吞吐量、尾延迟与下游连接等待。升级到 Framework 6.1 时确认编译器保留参数名元数据（`-parameters`），尤其关注 MVC 隐式参数名和通过形参名选择 Bean 的代码。回归客户端超时、错误响应与数据库事务行为。 [3.2 发布说明](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.2-Release-Notes) · [3.2 配置变化](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.2-Configuration-Changelog)

## Spring Boot 3.3

### 可执行 JAR 与 CDS

**机制与场景。** CDS（Class Data Sharing）是 HotSpot 的类元数据共享能力。Boot 3.3 的 `tools` jarmode 可以提取带外部依赖目录的布局，训练运行用 `-XX:ArchiveClassesAtExit=application.jsa` 生成归档，运行时用 `-XX:SharedArchiveFile=application.jsa` 装载。JDK、依赖、应用代码或提取布局变更后应重新生成归档。适合频繁拉起实例或共享同一镜像的服务。

**版本对比。** 3.2 的 Boot 打包常用 `layertools` 拆层。3.3 的 `tools extract` 提供适合 CDS 的应用 JAR 与 `lib` 布局。Java 25 及之后还可评估 JVM AOT Cache。 [3.3 CDS 文档](https://docs.spring.io/spring-boot/3.3/reference/packaging/class-data-sharing.html) · [JVM AOT Cache 文档](https://docs.spring.io/spring-boot/reference/packaging/aot-cache.html)

```bash
java -Djarmode=tools -jar application.jar extract --destination extracted
cd extracted
java -XX:ArchiveClassesAtExit=application.jsa -Dspring.context.exit=onRefresh -jar application.jar
java -XX:SharedArchiveFile=application.jsa -jar application.jar
```

### Actuator 进程信息

**机制与场景。** `management.info.process.enabled=true` 打开进程信息贡献者，`management.endpoints.web.exposure.include` 显式纳入 `info` 后可通过 HTTP 读取。进程 PID 等信息便于把容器内实例与现场诊断对应起来。

**版本对比。** 3.2 若需要同类字段，通常要自己提供 `InfoContributor`。3.3 引入内置的进程信息贡献者，默认需显式开启。

```yaml
management:
  info:
    process:
      enabled: true
  endpoints:
    web:
      exposure:
        include: [health, info]
```

### JWT 权限前缀与主体配置

**机制与场景。** `authorities-claim-name` 指定读取权限的顶层声明，`authority-prefix` 控制生成权限名称的前缀，`principal-claim-name` 指定用于身份名称的声明。这三项均属于 `spring.security.oauth2.resourceserver.jwt`。它适合对接声明字段不同的身份提供方，并能让应用权限保留清晰的命名边界。

**版本对比。** 3.2 常通过自定义 `JwtAuthenticationConverter` 设置这些策略。3.3 在设置相关属性时提供自动配置。需要从嵌套声明提取权限时可参阅 [4.1 的 JWT 权限映射说明](../spring-boot-4/#jwt-嵌套声明提取权限)。

```yaml
spring:
  security:
    oauth2:
      resourceserver:
        jwt:
          issuer-uri: "${JWT_ISSUER_URI}"
          authorities-claim-name: permissions
          authority-prefix: "PERM_"
          principal-claim-name: preferred_username
```

### 3.3 迁移检查

构建模板使用 `tools list-layers` 和 `tools extract` 后应回归镜像层次和入口点。禁用 JAR 工具需要单独设置 `includeTools`，禁用分层设置有自己的用途。验证 `info` 的发布范围及调用方权限，避免将内部进程信息加入公开探活接口。 [3.3 发布说明](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.3-Release-Notes) · [3.3 配置变化](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.3-Configuration-Changelog)

## Spring Boot 3.4

### 原生结构化日志

**机制与场景。** `logging.structured.format.console=logstash` 启用控制台 JSON，文件日志用 `logging.structured.format.file` 独立配置。Boot 内置 `ecs`、`gelf` 和 `logstash`。`Logger.atInfo().addKeyValue(...)` 可以把事件上下文作为可查询字段输出，适合容器标准输出收集与集中检索。

**版本对比。** Boot 3.3 通常通过日志后端配置或第三方 encoder 输出 JSON。3.4 提供内置格式，3.5 又补充堆栈控制并调整 ECS 的嵌套结构。

```yaml
logging:
  structured:
    format:
      console: logstash
```

```java
log.atInfo()
        .addKeyValue("operation", "orders.create")
        .addKeyValue("channel", channel)
        .log("Order created");
```

### Spring Framework 的 MockitoBean

**机制与场景。** Spring Framework 6.2 的 `@MockitoBean` 可替换测试上下文中的 Bean。`enforceOverride=true` 将错误的 Bean 选择或漏配变成测试启动错误。多个同型 Bean 时使用限定符，端到端测试仍可保留其他真实组件。

**版本对比。** 3.3 常用 Boot 的 `@MockBean` 和 `@SpyBean`。3.4 将它们标记为弃用，迁移到 Framework 的 `@MockitoBean` 和 `@MockitoSpyBean`。使用字段声明时应把原来写在 `@Configuration` 中的替换移动到测试类或采用框架支持的测试类级形式。

```java
import org.springframework.test.context.bean.override.mockito.MockitoBean;

@SpringBootTest
class OrderPricingTest {

    @MockitoBean(enforceOverride = true)
    PricingGateway pricingGateway;

    @Autowired
    OrderPricing orderPricing;

    @Test
    void usesPriceFromGateway() {
        var price = new BigDecimal("19.90");
        when(pricingGateway.priceFor("BOOK-1")).thenReturn(price);

        assertThat(orderPricing.quote("BOOK-1")).isEqualByComparingTo(price);
    }
}
```

### Actuator 操作级访问

**机制与场景。** `management.endpoint.<id>.access` 支持 `none`、`read-only` 和 `unrestricted`，也有全局默认及上限设置。端点被允许访问后，还需要配置 HTTP 或 JMX 暴露。对公网、内部运维网、认证角色的请求授权由额外的安全策略执行。

**版本对比。** 3.3 使用 `management.endpoint.<id>.enabled` 表示启停。3.4 将访问细化到操作。`read-only` 让运维客户端可读取信息而写操作不进入公开接口。

```yaml
management:
  endpoints:
    web:
      exposure:
        include: [health, loggers]
  endpoint:
    loggers:
      access: read-only
```

该配置保留日志级别的读取操作，HTTP 请求级别的授权仍由安全配置决定。

### 3.4 迁移检查

将旧的 `management.endpoints.enabled-by-default` 与端点 `.enabled` 复核为 `access` 模型，并独立跑认证和暴露回归。既有日志管道要检查字段名称、类型和堆栈处理。3.4 将嵌入式服务器的优雅停机设为默认，发布流程可回归容器终止时间窗口。 [3.4 发布说明](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.4-Release-Notes) · [3.4 配置变化](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.4-Configuration-Changelog)

## Spring Boot 3.5

### 从单个环境变量导入配置文档

**机制与场景。** `spring.config.import` 支持通过 `env:` 前缀读取含多行属性的环境变量，并加入 Config Data。默认按 properties 解析，YAML 可以指定扩展名提示，如 `env:<变量名>[.yaml]`。变量由平台注入时，适合按组件打包一组配置，需要允许缺失时可使用 `optional:env:...`。

**版本对比。** 3.4 支持逐个绑定环境变量、多键 JSON 或导入配置文件。3.5 可直接导入环境变量中的配置文档。普通环境变量和带 `env:` 的导入是不同输入方式，迁移时应检验配置优先级。

```yaml
spring:
  config:
    import: "env:SERVICE_CONFIGURATION"
```

将多行属性作为 `SERVICE_CONFIGURATION` 的值注入进程环境。

```bash
export SERVICE_CONFIGURATION="$(cat <<'EOF'
inventory.region=eu-west
inventory.page-size=50
EOF
)"
```

### Bean 后台初始化

**机制与场景。** Boot 3.5 可从自动配置的 `applicationTaskExecutor` 暴露名为 `bootstrapExecutor` 的执行器。耗时且能独立初始化的 Bean 可声明 `@Bean(bootstrap = Bean.Bootstrap.BACKGROUND)`。主启动线程中的依赖者通过 `ObjectProvider` 延迟取用，避免在 eager 单例初始化期间直接请求后台 Bean。

**版本对比。** Boot 3.4 使用的 Framework 6.2 已支持后台初始化，需要应用为类似场景提供 bootstrap 执行器。3.5 加入自动装配，自定义执行器或多个执行器并存时应确认实际注册的 Bean 名称和选择结果。

```java
@Configuration(proxyBeanMethods = false)
class CatalogConfiguration {

    @Bean(bootstrap = Bean.Bootstrap.BACKGROUND)
    ProductIndex productIndex(ProductRepository repository) {
        return new ProductIndex(repository.findAll());
    }
}

@Component
class CatalogSearch {

    private final ObjectProvider<ProductIndex> index;

    CatalogSearch(ObjectProvider<ProductIndex> index) {
        this.index = index;
    }

    List<Product> search(String query) {
        return index.getObject().search(query);
    }
}
```

### 默认收紧 Actuator heapdump

**机制与场景。** 3.5 把 `heapdump` 默认访问级别设为 `none`。把它加入 Web 暴露列表仍不会打开它。执行受控诊断时需要显式调整 `management.endpoint.heapdump.access`，同时维持独立认证和部署环境访问限制。堆转储可能含会话或敏感数据。

**版本对比。** 3.4 要使默认可用的 `heapdump` 出现在 Web 上，通常只需显式暴露。3.5 要同时允许端点访问及 Web 暴露。

```yaml
management:
  endpoint:
    heapdump:
      access: none
  endpoints:
    web:
      exposure:
        include: [health, info]
```

### 3.5 迁移检查

规范 `.enabled` 等布尔值为 `true` 或 `false`。ECS 结构化日志从此前的扁平表示调整为嵌套 JSON 时应检查索引模板和日志查询。准备升到 4.0 的项目可在 3.5 完成弃用 API 替换、权限和属性回归。 [3.5 发布说明](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.5-Release-Notes) · [3.5 配置变化](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.5-Configuration-Changelog)

## 从 Spring Boot 2.7 迁移到 3.x

| 维度      | 升级变化                                            |
| ------- | ----------------------------------------------- |
| Java    | 最低 Java 17                                      |
| Web 运行时 | Jakarta EE 10 相关 API，Tomcat 10.1 使用 Servlet 6.0 |
| 安全与序列化  | Spring Security 6，Jackson 2                     |
| 依赖组织    | `spring-boot-starter-web` 与通用测试 starter         |
| 升级前检查   | 升到最新可用 2.7.x，检查 `javax.*` 依赖和弃用 API             |

1. 先升级到最新可用的 2.7.x，并记录 HTTP 状态码、JSON 格式、权限规则、Actuator 暴露范围和部署基线。
2. 切换到 Java 17 或更高版本及兼容 Jakarta 的依赖，清理弃用 API，逐项回归 Servlet、Validation、JPA 和安全配置。
3. 按目标次版本核对配置项与第三方 Starter。可以临时引入 `spring-boot-properties-migrator` 来发现旧配置键，完成迁移后移除。

[Spring Boot 3.0 迁移指南](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.0-Migration-Guide) · [Spring Boot 升级文档](https://docs.spring.io/spring-boot/upgrading.html)
