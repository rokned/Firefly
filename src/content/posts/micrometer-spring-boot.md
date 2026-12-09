---
slug: micrometer-spring-boot
title: Micrometer 入门｜用 Spring Boot 和 Prometheus 监控订单接口
description: 用一个可运行的订单接口理解 Micrometer 的 Counter、Gauge、Timer、DistributionSummary 和 LongTaskTimer，并通过 Actuator 和 PromQL 查询吞吐量、失败率与 P95 延迟。
published: 2026-11-07
tags:
  - Java
  - Spring Boot
  - Micrometer
  - Prometheus
  - 可观测性
category: Java
draft: false
---

订单接口突然变慢时，每秒处理多少单？有多少单失败？较慢的请求要等多久？**Micrometer 是 JVM 应用用来采集指标的库**。用它记录订单的处理结果和耗时，再让 Prometheus 定时抓取，便能用曲线回答这些问题。[Micrometer 官方文档](https://docs.micrometer.io/micrometer/reference/)

## 1. 一笔订单怎样变成指标？

在订单代码里调用 `Timer` 可以记录一次处理耗时。每个 `Timer` 都要注册到 `MeterRegistry`，也就是应用的指标注册表。注册时给它一个名称和若干标签（tag）。例如，`orders.submission` 表示订单处理耗时，`channel=web` 和 `outcome=success` 表示 Web 渠道处理成功。同名指标按标签组合分别统计，因此你可以比较 Web 和 App 的表现。[Micrometer 指标命名与标签](https://docs.micrometer.io/micrometer/reference/concepts/naming.html)

```mermaid
sequenceDiagram
    participant C as 订单客户端
    participant A as Spring Boot 应用
    participant M as MeterRegistry
    participant P as Prometheus
    C->>A: POST /orders
    A->>M: 记录处理结果与耗时
    P->>A: GET /actuator/prometheus
    A-->>P: 返回当前样本
    Note over P: 保存时间序列，用 PromQL 查询
```

Spring Boot Actuator 提供 HTTP 端点。应用运行时可以访问 `/actuator/metrics` 检查指标和标签，Prometheus 则定时抓取 `/actuator/prometheus`。抓取到的数值带采样时间，连续样本组成时间序列。Grafana 可以查询 Prometheus，把这些时间序列画成面板。[Spring Boot Actuator 指标文档](https://docs.spring.io/spring-boot/4.2/reference/actuator/metrics.html)

## 2. 五种 Meter 怎么选？

先想清楚要问什么。要看“刚才发生了多少次”，要保留事件的累计次数；要看“此刻有多少”，采样时读当前状态就够了。

| 想回答的问题            | Meter                 | 订单示例                      | 读取时能看到什么                 |
| ----------------- | --------------------- | ------------------------- | ------------------------ |
| 有多少请求因为载荷不合规被拒绝？  | `Counter`             | `orders.payload.rejected` | 累计拒绝数。可以用 `rate()` 算每秒速率 |
| 现在有多少订单请求正在处理？    | `Gauge`               | `orders.inflight`         | 抓取时的并发请求数，可以升降           |
| 处理了多少次，耗时多少？      | `Timer`               | `orders.submission`       | 完成次数、累计耗时。开启直方图后还能计算 P95 |
| 通过校验的请求体有多大？      | `DistributionSummary` | `orders.payload.size`     | 样本数、累计字节数和窗口最大值          |
| 对账任务还在运行吗，已经跑了多久？ | `LongTaskTimer`       | `orders.reconcile`        | 活跃任务数，以及活跃任务的总耗时和最大耗时    |

`Timer` 和 `DistributionSummary` 自带样本数。同一批订单已经计时，就可以用 `Timer` 的 `COUNT` 算处理量。这里的拒绝计数器专门记录进入处理流程前被拒绝的请求体。普通 `Timer` 在任务结束后记录耗时，`LongTaskTimer` 在任务运行期间提供数据，结束后该任务会从活跃统计里移除。[Counter](https://docs.micrometer.io/micrometer/reference/concepts/counters.html) · [Timer](https://docs.micrometer.io/micrometer/reference/concepts/timers.html) · [DistributionSummary](https://docs.micrometer.io/micrometer/reference/concepts/distribution-summaries.html) · [LongTaskTimer](https://docs.micrometer.io/micrometer/reference/concepts/long-task-timers.html)

## 3. 在 Spring Boot 中接入 Micrometer

下面的示例使用 **JDK 21、Maven 3.9、Spring Boot 4.2.0 和 Micrometer 1.18.0**。Spring Boot 的父 POM 统一管理依赖版本。Web MVC 用于接收请求，Actuator 提供注册表与管理端点，`micrometer-registry-prometheus` 负责把指标转换成 Prometheus 的抓取格式。[Spring Boot 管理的依赖版本](https://docs.spring.io/spring-boot/4.2/appendix/dependency-versions/coordinates.html)

在新建的 Maven 项目里保存 `pom.xml`。

```xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
    <modelVersion>4.0.0</modelVersion>
    <parent>
        <!-- 由 Spring Boot 统一管理 Micrometer、Prometheus 客户端和 Maven 插件版本。 -->
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>4.2.0</version>
        <relativePath/>
    </parent>

    <groupId>example.micrometer</groupId>
    <artifactId>micrometer-demo</artifactId>
    <version>1.0.0</version>
    <properties>
        <java.version>21</java.version>
    </properties>

    <dependencies>
        <!-- 提供 Spring MVC 和内嵌 Tomcat，用于接收示例请求。 -->
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-webmvc</artifactId>
        </dependency>
        <!-- 提供 MeterRegistry 自动配置、JVM/HTTP 指标和 Actuator 管理端点。 -->
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-actuator</artifactId>
        </dependency>
        <!-- 把 MeterRegistry 中的指标转换成 Prometheus 可抓取的数据。 -->
        <dependency>
            <groupId>io.micrometer</groupId>
            <artifactId>micrometer-registry-prometheus</artifactId>
        </dependency>
    </dependencies>

    <build>
        <plugins>
            <!-- 支持 mvn spring-boot:run，并在打包时生成包含依赖的可执行 JAR。 -->
            <plugin>
                <groupId>org.springframework.boot</groupId>
                <artifactId>spring-boot-maven-plugin</artifactId>
            </plugin>
        </plugins>
    </build>
</project>
```

将下面的内容保存为 `src/main/resources/application.yml`。其中 `server.address` 让服务只监听本机，`exposure.include` 选择对 HTTP 开放的管理端点，`management.metrics.tags.application` 给指标附上应用名。

```yaml
spring:
  application:
    name: micrometer-orders

server:
  # 教程中的业务与管理端点供同一台机器上的客户端访问。
  address: 127.0.0.1
  port: 8080

management:
  endpoints:
    web:
      exposure:
        include: health,metrics,prometheus
  metrics:
    tags:
      application: ${spring.application.name}
    distribution:
      # 只为订单处理 Timer 导出可跨实例合并的直方图。
      percentiles-histogram:
        orders.submission: true
      minimum-expected-value:
        orders.submission: 1ms
      maximum-expected-value:
        orders.submission: 5s
      # 300ms 的桶可以直接用于计算满足延迟目标的请求比例。
      slo:
        orders.submission: 100ms,300ms,1s
```

配置里的 `slo` 可以为服务等级目标（Service Level Objective，SLO）增加累计桶。例如 300 ms 桶会统计耗时 **小于或等于** 300 ms 的请求。开启 `percentiles-histogram` 会在预期范围内增加更多桶，便于估算 P95。桶越多，每个标签组合需要保存的时间序列越多，因此这里把直方图应用在订单处理耗时上。预期值范围用于控制桶的范围，超过上界的样本仍会计入总数和总耗时。[Micrometer 直方图和百分位](https://docs.micrometer.io/micrometer/reference/concepts/histogram-quantiles.html) · [Spring Boot 指标分布配置](https://docs.spring.io/spring-boot/4.2/reference/actuator/metrics.html#actuator.metrics.customizing.per-meter-properties)

## 4. 在订单代码里记录指标

`POST /orders` 先校验渠道、模拟耗时和请求体。校验通过后记录载荷字节数，然后模拟一次库存调用。成功返回 HTTP `202`，指定 `fail=true` 会返回 `503`，让我们可以重复生成两类耗时样本。`POST /orders/reconcile` 模拟一笔独立的对账任务。

把启动类保存为 `src/main/java/example/micrometer/OrderApplication.java`。

```java
package example.micrometer;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/** 启动订单示例，Spring Boot 会扫描同包的控制器，并自动配置 Actuator 和指标注册表。 */
@SpringBootApplication
public class OrderApplication {
    public static void main(String[] args) {
        SpringApplication.run(OrderApplication.class, args);
    }
}
```

把控制器保存为 `src/main/java/example/micrometer/OrderController.java`。

```java
package example.micrometer;

import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.DistributionSummary;
import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.LongTaskTimer;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
public class OrderController {
    private final MeterRegistry registry;
    private final Counter payloadRejected;
    private final DistributionSummary payloadSize;
    private final Map<String, SubmissionTimers> submissionTimers;
    private final LongTaskTimer reconciliation;

    // Spring MVC 的请求线程共享这个状态。字段让采样对象在控制器存活期间保持强引用。
    private final AtomicInteger inFlight = new AtomicInteger();

    public OrderController(MeterRegistry registry) {
        this.registry = registry;
        this.payloadRejected = Counter.builder("orders.payload.rejected")
                .description("Order payloads rejected before processing")
                .register(registry);
        this.payloadSize = DistributionSummary.builder("orders.payload.size")
                .description("Size of order payloads accepted for processing")
                .baseUnit("bytes")
                .register(registry);

        // 采集时读取当前值。两个抓取时刻之间出现又结束的请求可能不会出现在这条曲线上。
        Gauge.builder("orders.inflight", inFlight, AtomicInteger::get)
                .description("Order submissions currently being processed")
                .register(registry);

        // 在启动时注册全部 2 × 2 个组合，避免热路径创建 Meter，也限制标签基数。
        this.submissionTimers = Map.of(
                "web", new SubmissionTimers(newTimer("web", "success"), newTimer("web", "error")),
                "app", new SubmissionTimers(newTimer("app", "success"), newTimer("app", "error")));
        this.reconciliation = LongTaskTimer.builder("orders.reconcile")
                .description("Order reconciliation tasks currently running")
                .register(registry);
    }

    @PostMapping(path = "/orders", consumes = MediaType.TEXT_PLAIN_VALUE)
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void submit(
            @RequestParam(defaultValue = "web") String channel,
            @RequestParam(defaultValue = "120") int delayMs,
            @RequestParam(defaultValue = "false") boolean fail,
            @RequestBody(required = false) byte[] payload) throws InterruptedException {
        SubmissionTimers timers = submissionTimers.get(channel);
        if (timers == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "channel must be web or app");
        }
        validateDelay(delayMs);
        if (payload == null || payload.length == 0 || payload.length > 1024) {
            // 自定义业务指标只增加拒绝 Counter。Spring MVC 仍会记录这次 HTTP 请求。
            payloadRejected.increment();
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "payload must contain 1 to 1024 bytes");
        }

        // byte[].length 是字节数。通过校验的载荷都会记录，包括之后处理失败的请求。
        payloadSize.record(payload.length);
        Timer.Sample sample = Timer.start(registry);
        Timer resultTimer = timers.error();
        inFlight.incrementAndGet();
        try {
            // 可控的等待时间模拟一次库存调用，便于重复产生快请求、慢请求和失败。
            Thread.sleep(delayMs);
            if (fail) {
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "simulated inventory failure");
            }
            resultTimer = timers.success();
        } finally {
            // 成功和异常都恢复并发数，并且按最终结果记录一次耗时。
            inFlight.decrementAndGet();
            sample.stop(resultTimer);
        }
    }

    @PostMapping("/orders/reconcile")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void reconcile(@RequestParam(defaultValue = "3000") int delayMs) throws InterruptedException {
        validateDelay(delayMs);
        LongTaskTimer.Sample sample = reconciliation.start();
        try {
            // 用同步等待模拟一次耗时的对账，另一个客户端可以在等待期间抓取指标。
            Thread.sleep(delayMs);
        } finally {
            // 任务完成或失败后都要移出活跃集合，否则后续采集会继续计算它的耗时。
            sample.stop();
        }
    }

    private Timer newTimer(String channel, String outcome) {
        return Timer.builder("orders.submission")
                .description("Time spent processing validated order submissions")
                .tags("channel", channel, "outcome", outcome)
                .register(registry);
    }

    private static void validateDelay(int delayMs) {
        if (delayMs < 0 || delayMs > 5000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "delayMs must be between 0 and 5000");
        }
    }

    private record SubmissionTimers(Timer success, Timer error) {}
}
```

看 `submit()` 时，可以沿着一次失败请求读代码。请求体通过校验后先记一条字节数样本。开始处理时同时启动 `Timer.Sample` 并增加并发数。库存调用抛出异常后，`finally` 恢复并发数，并用 `outcome=error` 对应的计时器记下这次耗时。这样 `503` 的请求也能进入延迟和失败率统计。[Micrometer 的 Timer.Sample 用法](https://docs.micrometer.io/micrometer/reference/concepts/timers.html)

`Gauge` 会在采集时调用 `AtomicInteger::get`。这里用字段持有计数对象的强引用，并用原子操作处理并发更新。假设两次抓取都读到 `0`，期间仍可能有请求进入和完成，只是峰值没有被采到。要知道完成了多少次，可以看 `Timer` 的计数。[Micrometer Gauge 的采样与对象引用](https://docs.micrometer.io/micrometer/reference/concepts/gauges.html)

## 5. 在本机检查指标

运行应用，再另开终端发送请求。以下命令用 `curl`，Windows PowerShell 中可以用 `curl.exe`。

```bash
mvn spring-boot:run
```

```bash
# 202，web 渠道成功，耗时约 80 ms。
curl -i -H 'Content-Type: text/plain' --data-binary 'SKU-001' 'http://127.0.0.1:8080/orders?channel=web&delayMs=80'

# 503，app 渠道处理失败，耗时约 400 ms。
curl -i -H 'Content-Type: text/plain' --data-binary 'SKU-002' 'http://127.0.0.1:8080/orders?channel=app&delayMs=400&fail=true'

# 400，请求体为空，在业务处理前被拒绝。
curl -i -X POST -H 'Content-Type: text/plain' http://127.0.0.1:8080/orders
```

在全新实例里各执行一次，下面三个查询分别得到成功处理次数 `1`、载荷样本数 `2` 和累计大小 `14` 字节、载荷拒绝次数 `1`。`orders.submission` 的 `TOTAL_TIME` 以秒为单位，约 80 ms 会显示为约 `0.08`。Actuator 可以通过多个 `tag=键:值` 同时筛选，查询用的是 Java 里注册的点分名称。[Actuator 指标查询方式](https://docs.spring.io/spring-boot/4.2/reference/actuator/metrics.html#actuator.metrics.endpoint)

```bash
curl 'http://127.0.0.1:8080/actuator/metrics/orders.submission?tag=channel:web&tag=outcome:success'
curl http://127.0.0.1:8080/actuator/metrics/orders.payload.size
curl http://127.0.0.1:8080/actuator/metrics/orders.payload.rejected
```

要观察对账的活跃状态，在一个终端启动 5 秒的任务，并立即在另一个终端执行查询。执行期间 `ACTIVE_TASKS` 为 `1`，`DURATION` 随时间增长。任务结束后再查，`ACTIVE_TASKS` 回到 `0`。同样可以将提交请求的 `delayMs` 改成 `5000`，在处理期间查询 `/actuator/metrics/orders.inflight`，观察 `VALUE` 从 `1` 回到 `0`。

```bash
# 终端一
curl -i -X POST 'http://127.0.0.1:8080/orders/reconcile?delayMs=5000'

# 终端二预先准备好这条命令，在对账持续期间执行。
curl http://127.0.0.1:8080/actuator/metrics/orders.reconcile
```

最后访问抓取端点，核对 Prometheus 使用的名称。例如，`orders.submission` 对应 `orders_submission_seconds_count`、`orders_submission_seconds_sum` 和 `orders_submission_seconds_bucket`。在本例的导出格式中，`orders_reconcile_seconds_count` 表示**当前**活跃的对账任务数，即使名称带 `_count`，也要按瞬时值读取。[Micrometer 的 Prometheus 指标映射](https://docs.micrometer.io/micrometer/reference/implementations/prometheus.html)

```bash
curl http://127.0.0.1:8080/actuator/prometheus
```

## 6. 让 Prometheus 抓取并用 PromQL 查询

把以下配置保存为 `prometheus.yml`，在应用所在机器上用 Prometheus 二进制程序加载它。`scrape_interval: 5s` 表示每 5 秒抓取一次。

```yaml
global:
  scrape_interval: 5s

scrape_configs:
  - job_name: micrometer-orders
    metrics_path: /actuator/prometheus
    static_configs:
      # Prometheus 和 Spring Boot 应用直接运行在同一台机器上。
      - targets: ["127.0.0.1:8080"]
```

```bash
prometheus --config.file=prometheus.yml --web.listen-address=127.0.0.1:9090
```

Windows PowerShell 中，若可执行文件在当前工作目录，使用 `./prometheus.exe`。打开浏览器中的 `http://127.0.0.1:9090/targets`，确认 `micrometer-orders` 为 `UP`。先等 Prometheus 抓到一轮基线，再间隔几秒重复发送上面的成功和失败请求，最后打开 `http://127.0.0.1:9090/query` 执行下面的查询。`rate(...[5m])` 至少需要窗口内有两个样本。[Prometheus 下载](https://prometheus.io/download/) · [抓取配置](https://prometheus.io/docs/prometheus/latest/configuration/configuration/) · [PromQL rate](https://prometheus.io/docs/prometheus/latest/querying/functions/#rate)

### 每秒处理多少订单？

`_count` 是已经处理结束的请求累计数。先对每条时间序列算速率，再汇总到渠道，Prometheus 就能分别处理各实例重启造成的计数器重置。下面的结果单位是次/秒。[PromQL rate](https://prometheus.io/docs/prometheus/latest/querying/functions/#rate)

```text
sum by (channel) (
  rate(orders_submission_seconds_count{application="micrometer-orders"}[5m])
)
```

### 失败率是多少？

在相同时间窗口里，用失败处理速率除以总处理速率。下面返回 `0` 到 `1` 的比例，`0.1` 代表 10%。它的统计范围是通过请求校验、进入模拟库存调用的请求。窗口内没有完成任何处理时，分母为零，结果没有可解释的比例。

```text
sum(rate(orders_submission_seconds_count{application="micrometer-orders",outcome="error"}[5m]))
/
sum(rate(orders_submission_seconds_count{application="micrometer-orders"}[5m]))
```

### P95 延迟是多少？

P95 是约 95% 的样本能够在该时间内完成的延迟阈值。这里聚合各实例的直方图桶，计算成功请求的 P95，结果单位为秒。聚合经典直方图时要保留 `le`，它表示每个桶的上界。桶里保存的是计数，Prometheus 会在桶边界之间插值，所以请求样本较少或桶较宽时，读数只能作为估算。[PromQL histogram_quantile](https://prometheus.io/docs/prometheus/latest/querying/functions/#histogram_quantile)

```text
histogram_quantile(
  0.95,
  sum by (le) (
    rate(orders_submission_seconds_bucket{application="micrometer-orders",outcome="success"}[5m])
  )
)
```

### 成功请求里有多少在 300 ms 内完成？

用 `le="0.3"` 这一桶的速率除以成功请求总速率，可以得到满足 300 ms 延迟目标的比例。这条查询直接使用桶边界的计数，适合观测一个已知阈值。[Prometheus 直方图实践](https://prometheus.io/docs/practices/histograms/)

```text
sum(rate(orders_submission_seconds_bucket{application="micrometer-orders",outcome="success",le="0.3"}[5m]))
/
sum(rate(orders_submission_seconds_count{application="micrometer-orders",outcome="success"}[5m]))
```

## 7. 业务指标接入时容易遇到哪些问题？

**标签的取值会不断增长。** `channel` 允许两个值，`outcome` 也有两个值，所以一个实例只有四种订单计时组合。直方图会为每种组合再增加一组桶和统计序列。若把订单号、用户 ID、完整 URL 或异常消息放进标签，序列数会随流量增长。用渠道、结果、HTTP 路由模板这类有界值做聚合维度，把单笔订单的上下文留在日志或链路中。接入第三方指标时，还可以用 `MeterFilter.maximumAllowableTags` 为指定指标的标签设置取值数上限。[Micrometer 标签命名](https://docs.micrometer.io/micrometer/reference/concepts/naming.html) · [MeterFilter](https://docs.micrometer.io/micrometer/reference/concepts/meter-filters.html)
```java
registry.config()
    .meterFilter(MeterFilter.maximumAllowableTags(
        "order_duration_seconds", // 指标名前缀
        "order_id",               // 需要限制的标签键
        100,                      // 允许的最大不同取值数
        MeterFilter.deny()        // 超出上限后的行为：拒绝注册新的 Meter
    ));
```

**平均耗时看起来正常，部分用户仍然很慢。** 平均耗时可以用窗口内的 `_sum` 速率除以 `_count` 速率得到。它会被大量快请求拉低。想看慢请求就观察 P95，想衡量是否达标就查指定 SLO 桶。多实例场景应先合并桶再算百分位，各实例的 P95 直接取平均无法得到整体 P95。[Micrometer 直方图和百分位](https://docs.micrometer.io/micrometer/reference/concepts/histogram-quantiles.html)

**业务耗时与 HTTP 耗时不同。** Spring MVC 会通过 Observation 记录 HTTP 请求指标，本例的 `orders.submission` 从载荷校验通过后开始计时。HTTP 指标适合排查接口整体表现，业务计时器可以定位到订单处理阶段。需要给某段业务同时接入指标和链路追踪时，可以用 `Observation` 描述它的生命周期，通过不同的 handler 生成指标和 span。低基数键值可以进入指标标签，高基数上下文可按追踪配置进入 span。[Spring Boot 可观测性](https://docs.spring.io/spring-boot/4.2/reference/actuator/observability.html) · [Micrometer Observation 组件](https://docs.micrometer.io/micrometer/reference/observation/components.html)

**抓取端点可访问，查询却没有数据。** 先看 `/actuator/metrics` 是否存在指标和标签，再看 `/actuator/prometheus` 是否导出了对应序列。应用端有数据时，到 Prometheus 的 Targets 页面检查地址、路径和最近抓取结果。查询带标签过滤时，用导出的标签值核对表达式。管理端点部署到共享环境后，应通过内网和访问控制开放给采集端。[Actuator 端点暴露与安全](https://docs.spring.io/spring-boot/4.2/reference/actuator/endpoints.html)
