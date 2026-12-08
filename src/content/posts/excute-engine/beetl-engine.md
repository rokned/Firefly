---
slug: beetl-engine
title: Beetl 引擎｜脚本执行、沙箱与算子注册
description: 在 Java 中用 Beetl Script 转换订单，配置 Java 原生调用策略，并注册模板函数。
published: 2026-09-13
tags:
  - Java
  - Beetl
  - 执行引擎
category: Java
draft: false
---

Beetl 的 `Script` API 可以执行带有 `return` 的脚本。这里把订单 JSON 绑定到 `_RequestBody`，取首个商品，用自定义算子处理 SKU，并返回包含 SKU 和数量的结构化结果。

## Maven 依赖

示例使用 Java 17 及以上、Beetl `3.9.1.RELEASE` 和 Fastjson2 `2.0.50`。加入以下依赖即可运行 Java 示例。

```xml
<!-- Beetl 提供脚本加载、数据绑定和模板函数注册 API。 -->
<dependency>
    <groupId>com.ibeetl</groupId>
    <artifactId>beetl</artifactId>
    <version>3.9.1.RELEASE</version>
</dependency>
<!-- Fastjson2 用于读取订单 JSON 和输出转换结果。 -->
<dependency>
    <groupId>com.alibaba.fastjson2</groupId>
    <artifactId>fastjson2</artifactId>
    <version>2.0.50</version>
</dependency>
```

## 绑定数据并读取脚本返回值

运行 `BeetlOrder.main`。`GroupTemplate` 使用 `StringTemplateResourceLoader` 从字符串加载脚本，`Script.binding` 设置本次输入。依次调用 `execute()` 和 `getReturnValue()`，取得脚本 `return` 的对象。`getScript` 接收的字符串直接写 Beetl 脚本语句。

```java
import com.alibaba.fastjson2.JSON;
import org.beetl.core.Configuration;
import org.beetl.core.GroupTemplate;
import org.beetl.core.Script;
import org.beetl.core.resource.StringTemplateResourceLoader;

import java.io.IOException;
import java.util.Locale;
import java.util.Map;

public class BeetlOrder {
    public static void main(String[] args) throws IOException {
        // SKU 首尾带有空白，便于观察模板函数的处理结果。
        String orderJson = """
                {"content":{"items":[{"sku":" sku-42 ","quantity":2}]}}
                """;
        String scriptText = """
                // 从本次绑定的 _RequestBody 取出首个商品。
                var item = _RequestBody.content.items[0];
                // 规范化 SKU，保留原数量，通过 return 将对象交还 Java。
                return {
                    "sku": demo.normalizeSku(item.sku),
                    "quantity": item.quantity
                };
                """;

        // 先加载默认配置，再按需设置模板语法和允许的能力。
        Configuration config = Configuration.defaultConfiguration();
        // 设置普通模板的语句定界符。getScript 接收的正文直接写语句。
        config.setStatementStart("<%");
        config.setStatementEnd("%>");
        // 关闭脚本直接调用 Java 方法的语法。
        config.setNativeCall(false);
        // 关闭 HTML 标签扩展。
        config.setHtmlTagSupport(false);
        // 清空预设函数和函数包，由应用显式注册业务函数。
        config.setFnMap(Map.of());
        config.setFnPkgMap(Map.of());
        // 清空预设标签和标签工厂。
        config.setTagMap(Map.of());
        config.setTagFactoryMap(Map.of());

        // 使用字符串加载器，让 GroupTemplate 直接接收脚本正文。
        GroupTemplate group = new GroupTemplate(new StringTemplateResourceLoader(), config);
        try {
            // 原生调用安全检查统一返回 false，拒绝这类调用。
            group.setNativeSecurity((resource, type, target, method) -> false);
            // 把 Beetl 执行错误抛回调用方，便于应用统一处理。
            group.setErrorHandler((error, template, writer) -> {
                throw error;
            });
            // 注册名与脚本调用名一致，arguments 按调用顺序保存参数。
            group.registerFunction("demo.normalizeSku", (arguments, context) -> {
                String sku = (String) arguments[0];
                // Java 返回的字符串直接成为脚本函数的结果。
                return sku.strip().toUpperCase(Locale.ROOT);
            });

            // 加载脚本并把当前订单绑定到 _RequestBody。
            Script<?> script = group.getScript(scriptText);
            script.binding("_RequestBody", JSON.parseObject(orderJson));
            // 先执行脚本，再读取 return 返回的对象并输出 JSON。
            script.execute();
            System.out.println(JSON.toJSONString(script.getReturnValue()));
        } finally {
            // 运行结束或发生异常时都释放模板组资源。
            group.close();
        }
    }
}
```

输出结果如下。

```json
{"sku":"SKU-42","quantity":2}
```

## 沙箱配置

在创建 `GroupTemplate` 前收紧 `Configuration`，在加载脚本前安装原生调用策略和错误处理器。

| 配置 | 作用 |
| --- | --- |
| `setNativeCall(false)` | 关闭脚本中的 Java 原生调用 |
| `setNativeSecurity((...) -> false)` | 在原生调用安全检查点拒绝所有调用 |
| `setHtmlTagSupport(false)` | 关闭 HTML 标签扩展 |
| `setFnMap`、`setFnPkgMap` | 清空默认函数和函数包配置，按需显式注册 |
| `setTagMap`、`setTagFactoryMap` | 清空默认标签和标签工厂配置 |

错误处理器会将错误抛回应用。调用方应在 `execute()` 和 `getReturnValue()` 两个步骤处理 `BeetlException`，原生调用被拒绝时可通过异常的 `detailCode` 识别。上述设置主要限制脚本可调用的能力，执行时长和内存需要由宿主环境控制。

## 注册和调用算子

使用 `group.registerFunction("demo.normalizeSku", function)` 注册。Beetl 会把参数按调用顺序放入 `arguments`，Java 返回的 `String` 会直接成为脚本里的函数结果。脚本用 `demo.normalizeSku(item.sku)` 调用算子，注册名须与模板调用名一致。

新增算子时，为函数指定稳定名称，并按约定检查参数数量和类型。本例只接收一个 SKU 字符串，依次去除首尾空白并转为大写。
