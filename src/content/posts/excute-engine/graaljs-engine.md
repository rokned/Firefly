---
slug: graaljs-engine
title: GraalJS 引擎｜脚本执行、沙箱与宿主算子
description: 在 Java 中运行 GraalVM JavaScript，为订单脚本配置宿主访问与资源限制，并用 HostAccess.Export 注册算子。
published: 2026-09-27
tags:
  - Java
  - JavaScript
  - GraalVM
  - 执行引擎
category: Java
draft: false
---

GraalJS 可以在 Java 应用中运行 JavaScript。这里将订单 JSON 解析成 JavaScript 对象并绑定到 `response`，脚本通过 `utils.normalizeSku` 调用已导出的 Java 算子，再返回 SKU 和数量。 [GraalVM 22.3 JavaScript 互操作文档](https://www.graalvm.org/22.3/reference-manual/js/JavaInteroperability/)

## Maven 依赖

示例使用 Java 17 及以上和 GraalVM JavaScript `22.3.3`。该版本通过 `org.graalvm.js:js` 引入 JavaScript 引擎及所需的 Polyglot API。

```xml
<!-- GraalJS 22.3.3 引入 JavaScript 引擎与配套的 Polyglot API。 -->
<dependency>
    <groupId>org.graalvm.js</groupId>
    <artifactId>js</artifactId>
    <version>22.3.3</version>
</dependency>
```

## 执行脚本并取得 JSON 结果

运行 `GraalJsOrder.main`。每次转换都创建一个 `Context`。Java 将脚本正文包装成自执行函数，使正文可以用 `return` 返回业务对象。`Context.eval` 返回 `Value`，在关闭上下文之前用 `JSON.stringify` 把它转为普通 Java 字符串。 [GraalVM 22.3 语言嵌入文档](https://www.graalvm.org/22.3/reference-manual/embed-languages/)

```java
import org.graalvm.polyglot.Context;
import org.graalvm.polyglot.Engine;
import org.graalvm.polyglot.EnvironmentAccess;
import org.graalvm.polyglot.HostAccess;
import org.graalvm.polyglot.ResourceLimits;
import org.graalvm.polyglot.Source;
import org.graalvm.polyglot.Value;

import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

public class GraalJsOrder {
    // 脚本正文和序列化结果都按 UTF-8 字节数限制大小。
    private static final int MAX_SCRIPT_BYTES = 64 * 1024;
    private static final int MAX_RESULT_BYTES = 1024 * 1024;
    // 语句数由 Context 计数，执行超时由 Java 调度器触发。
    private static final long MAX_STATEMENTS = 100_000;
    private static final long TIMEOUT_MS = 500;

    public static void main(String[] args) {
        // 将这段 JSON 解析为 JavaScript 对象后，再绑定给脚本。
        String orderJson = """
                {"content":{"items":[{"sku":" sku-42 ","quantity":2}]}}
                """;
        String scriptBody = """
                // 从全局 response 中读取订单的第一条商品。
                const item = response.content.items[0];
                // 调用 Java 导出的算子处理 SKU，同时返回原数量。
                return {
                    sku: utils.normalizeSku(item.sku),
                    quantity: item.quantity
                };
                """;

        // 在执行脚本的线程之外安排超时取消任务。
        ScheduledExecutorService scheduler = Executors.newSingleThreadScheduledExecutor();
        // 创建 JavaScript 引擎，可供多次转换的独立 Context 复用。
        try (Engine engine = Engine.newBuilder("js")
                // 关闭仅解释执行时的提示日志。
                .option("engine.WarnInterpreterOnly", "false")
                .build()) {
            System.out.println(transform(engine, scheduler, orderJson, scriptBody));
        } finally {
            // 引擎由 try-with-resources 关闭，调度器在此释放。
            scheduler.shutdownNow();
        }
    }

    private static String transform(Engine engine, ScheduledExecutorService scheduler,
                                    String orderJson, String scriptBody) {
        // 先检查原始脚本正文，再包装为允许正文使用 return 的自执行函数。
        requireSize(scriptBody, MAX_SCRIPT_BYTES, "Script");
        String wrapped = "(function(){\n" + scriptBody + "\n})()";
        Source source = Source.newBuilder("js", wrapped, "order-transform.js").buildLiteral();

        // 仅开放带 @HostAccess.Export 注解的宿主成员。
        HostAccess exportsOnly = HostAccess.newBuilder()
                .allowAccessAnnotatedBy(HostAccess.Export.class)
                .build();
        // 给 Context 配置语句数上限，null 表示计数时无需筛选 Source。
        ResourceLimits limits = ResourceLimits.newBuilder()
                .statementLimit(MAX_STATEMENTS, null)
                .build();

        // 每次转换创建一个 Context，变量绑定和资源计数属于本次执行。
        try (Context context = Context.newBuilder("js")
                .engine(engine)
                .allowHostAccess(exportsOnly)
                .allowHostClassLookup(name -> false)             // 禁止查找 Java 类。
                .allowIO(false)                                  // 禁止脚本发起宿主 I/O。
                .allowEnvironmentAccess(EnvironmentAccess.NONE)  // 禁止读取环境变量。
                .allowCreateProcess(false)                       // 禁止创建子进程。
                .allowCreateThread(false)                        // 禁止创建线程。
                .allowNativeAccess(false)                        // 禁止原生访问。
                .resourceLimits(limits)                         // 应用语句数限制。
                .build()) {
            // 从 JS 全局绑定取出 JSON 对象，提前获得结果序列化函数。
            Value bindings = context.getBindings("js");
            Value json = bindings.getMember("JSON");
            Value stringify = json.getMember("stringify");
            // 用 JS 的 JSON.parse 生成普通 JS 对象，再分别绑定数据和算子实例。
            bindings.putMember("response", json.invokeMember("parse", orderJson));
            bindings.putMember("utils", new OrderUtils());

            // 初始化完成后重置语句计数，开始给订单脚本计时。
            context.resetLimits();
            // 到达 500 ms 时请求关闭 Context，并取消正在执行的脚本。
            ScheduledFuture<?> timeout = scheduler.schedule(
                    () -> context.close(true), TIMEOUT_MS, TimeUnit.MILLISECONDS);
            String result;
            try {
                // 就在当前 Context 内执行脚本和 JSON.stringify，得到 Java 字符串。
                result = stringify.execute(context.eval(source)).asString();
            } finally {
                // 本次求值结束后撤销尚未执行的超时任务。
                timeout.cancel(false);
            }
            // 对已经序列化的结果检查 UTF-8 字节数，再返回给调用方。
            requireSize(result, MAX_RESULT_BYTES, "Result");
            return result;
        }
    }

    private static void requireSize(String value, int limit, String label) {
        // 用 UTF-8 编码后的字节数检查大小，超限时立即报错。
        if (value.getBytes(StandardCharsets.UTF_8).length > limit) {
            throw new IllegalArgumentException(label + " exceeds " + limit + " UTF-8 bytes");
        }
    }

    public static final class OrderUtils {
        // 显式导出此方法，让脚本可以通过 utils.normalizeSku 调用。
        @HostAccess.Export
        public String normalizeSku(String sku) {
            // 去掉首尾空白，再按 Locale.ROOT 转成大写。
            return sku.strip().toUpperCase(Locale.ROOT);
        }
    }
}
```

输出结果如下。

```json
{"sku":"SKU-42","quantity":2}
```

## 沙箱配置

宿主访问策略用 `allowAccessAnnotatedBy(HostAccess.Export.class)` 逐个开放 Java 成员。宿主类查找、I/O、环境变量、创建进程与线程及原生访问均关闭。可跨请求复用 `Engine`，请求的输入、绑定和资源计数保存在各自的 `Context`。 [GraalVM 22.3 宿主访问与代码缓存](https://www.graalvm.org/22.3/reference-manual/embed-languages/)

| 限制 | 示例值 | 检查位置 |
| --- | --- | --- |
| 脚本正文大小 | 64 KiB | 创建 `Source` 前，按 UTF-8 字节数检查 |
| 执行语句数 | 100,000 | 调用 `resetLimits()` 后，由 `Context` 计数 |
| 执行超时 | 500 ms | 输入绑定完成后到脚本求值及结果序列化阶段，超时任务调用 `context.close(true)` |
| JSON 结果大小 | 1 MiB | 序列化后，按 UTF-8 字节数检查 |

超时任务结束上下文后，下一次执行使用新的 `Context`。语句数和超时主要约束 JavaScript 执行。宿主算子的 I/O 或长耗时任务需要各自的超时策略，结果字节数也只在序列化后检查。

## 注册和调用算子

在 `public` Java 方法上添加 `@HostAccess.Export`，再用 `bindings.putMember("utils", new OrderUtils())` 注册实例。脚本通过 `utils.normalizeSku(item.sku)` 调用。该策略下，公开但没有导出注解的方法对脚本不可见。使用字符串等简单类型作为入参和返回值，可以让宿主接口保持明确。 [GraalVM 22.3 宿主访问控制](https://www.graalvm.org/22.3/reference-manual/embed-languages/#host-access)
