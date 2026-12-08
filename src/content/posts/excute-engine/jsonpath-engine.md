---
slug: jsonpath-engine
title: 自定义 JSONPath 引擎｜字段映射、路径沙箱与算子流水线
description: 用 Fastjson2 读取订单字段，限制可用路径，注册 Java 算子，并通过 JSON 配置串联转换步骤。
published: 2026-10-07
tags:
  - Java
  - JSONPath
  - 执行引擎
category: Java
draft: false
---

自定义 JSONPath 引擎用 `defaultMappings` 描述如何从输入取值并组装输出。Fastjson2 的 `JSONPath.eval` 负责读取字段，映射规则和算子流水线由 Java 实现。下文将订单中的 `content.items[0].sku` 和 `content.items[0].quantity` 映射到输出对象的 `content` 下。 [Fastjson2 JSONPath 文档](https://alibaba.github.io/fastjson2/JSONPath/jsonpath_en)

## Maven 依赖

示例使用 Java 17 及以上和 Fastjson2 `2.0.50`。

```xml
<!-- Fastjson2 提供 JSON 读写和 JSONPath 字段读取 API。 -->
<dependency>
    <groupId>com.alibaba.fastjson2</groupId>
    <artifactId>fastjson2</artifactId>
    <version>2.0.50</version>
</dependency>
```

## 配置字段映射与算子调用

把输入和映射配置分别保存为 `order-input.json` 和 `order-mapping.json`，然后运行下文的 `JsonPathOrder.main`，依次传入两个文件名。

`order-input.json` 保存待转换的订单。

```json
{
  "content": {
    "items": [
      { "sku": " sku-42 ", "quantity": 2 }
    ]
  }
}
```

`order-mapping.json` 为 SKU 设置了两步转换，数量字段直接写入目标位置。阅读带注释的版本后，可复制「标准 JSON」保存并运行。

::: code-group labels=[带注释, 标准 JSON]

```jsonc
{
  // 每个条目定义一个输出字段，数组顺序也是映射执行顺序。
  "defaultMappings": [
    {
      "mappingId": "sku", // 这条映射的标识。
      "sourceNodeId": "original", // 从原始订单读取。
      "sourcePath": { "fullPath": "content.items[0].sku" }, // 首个商品的 SKU。
      "targetPath": { "fullPath": "content.sku" }, // 流水线结果的写入位置。
      "transformPipeline": {
        // 按数组顺序执行，最后一步的返回值写入目标字段。
        "operations": [
          {
            "executeFunction": "string.trim", // 调用已注册的去空白算子。
            "args": [
              {
                "type": "FIELD_REF", // 从原始输入取字段值作为参数。
                // filedReference 是配置使用的字段名，保留此拼写。
                "filedReference": {
                  "sourceNodeId": "original",
                  "fieldPath": { "fullPath": "content.items[0].sku" }
                }
              }
            ]
          },
          {
            "executeFunction": "demo.normalizeSku", // 调用 SKU 标准化算子。
            "args": [
              // 下标从 0 开始，取本条流水线第一步的返回值。
              { "type": "STEP_RESULT", "stepIndex": 0 }
            ]
          }
        ]
      }
    },
    {
      // 省略 sourceNodeId 时从原始订单取值，省略流水线时直接复制源值。
      "mappingId": "quantity",
      "sourcePath": { "fullPath": "content.items[0].quantity" },
      "targetPath": { "fullPath": "content.quantity" }
    }
  ]
}
```

```json
{
  "defaultMappings": [
    {
      "mappingId": "sku",
      "sourceNodeId": "original",
      "sourcePath": { "fullPath": "content.items[0].sku" },
      "targetPath": { "fullPath": "content.sku" },
      "transformPipeline": {
        "operations": [
          {
            "executeFunction": "string.trim",
            "args": [
              {
                "type": "FIELD_REF",
                "filedReference": {
                  "sourceNodeId": "original",
                  "fieldPath": { "fullPath": "content.items[0].sku" }
                }
              }
            ]
          },
          {
            "executeFunction": "demo.normalizeSku",
            "args": [
              { "type": "STEP_RESULT", "stepIndex": 0 }
            ]
          }
        ]
      }
    },
    {
      "mappingId": "quantity",
      "sourcePath": { "fullPath": "content.items[0].quantity" },
      "targetPath": { "fullPath": "content.quantity" }
    }
  ]
}
```

:::

`sourceNodeId` 省略时也读取原始输入。`executeFunction` 填已注册的算子名，`args` 按顺序传入参数。每条映射独立保存前序结果，流水线最后一步的返回值写入 `targetPath`。源字段读取为 `null` 时跳过整条映射。流水线为空或省略时直接写入源值。

| `args[].type` | 取值方式                                                                        |
| ------------- | --------------------------------------------------------------------------- |
| `FIELD_REF`   | 按 `filedReference.fieldPath.fullPath` 从原始输入取值。配置属性使用 `filedReference` 这一拼写。 |
| `CONSTANT`    | 读取当前参数的 `value`，可传入 JSON 字面值。                                               |
| `STEP_RESULT` | 按从 `0` 开始的 `stepIndex` 引用当前流水线已经执行完的某一步。                                    |

第一步从原始输入读到 `" sku-42 "`，`string.trim` 返回 `"sku-42"`。第二步通过 `stepIndex: 0` 拿到该结果，`demo.normalizeSku` 返回 `"SKU-42"`，最终输出如下。

```json
{"content":{"sku":"SKU-42","quantity":2}}
```

## Java 实现与算子注册

注册时扫描宿主显式指定的提供类，将带 `@Operator` 的 `public static` 方法登记为 `名称 → 方法`。示例统一使用一个 `List<Object>` 入参，方法名由注解的值决定。重复注册名和不符合签名的方法在注册阶段报错。

```java
import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONObject;
import com.alibaba.fastjson2.JSONPath;

import java.io.IOException;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

public class JsonPathOrder {
    // 字段名以 ASCII 字母或下划线开头，后续还可以使用数字。
    private static final String FIELD = "[A-Za-z_][A-Za-z0-9_]*";
    // 读路径的每一段最多附带一个数组下标，取值范围为 0 到 9999。
    private static final String READ_SEGMENT = FIELD + "(?:\\[(?:0|[1-9][0-9]{0,3})\\])?";
    // 源字段和 FIELD_REF 都使用读路径规则，段与段之间用点连接。
    private static final Pattern READ_PATH = Pattern.compile(READ_SEGMENT + "(?:\\." + READ_SEGMENT + ")*");
    // 写路径只允许点分字段，因为输出由嵌套 JSON 对象组成。
    private static final Pattern WRITE_PATH = Pattern.compile(FIELD + "(?:\\." + FIELD + ")*");

    public static void main(String[] args) throws IOException, ReflectiveOperationException {
        // 按命令行参数顺序读取订单数据和映射配置。
        if (args.length != 2) {
            throw new IllegalArgumentException("Expected the order JSON and mapping JSON files");
        }
        JSONObject order = JSON.parseObject(Files.readString(Path.of(args[0])));
        JSONObject config = JSON.parseObject(Files.readString(Path.of(args[1])));
        // 由 Java 指定算子提供类，映射配置通过名称选择已注册的算子。
        Map<String, Method> operators = registerOperators(OrderOperators.class);
        // 遍历配置生成新的输出对象，再序列化为 JSON。
        System.out.println(JSON.toJSONString(applyMapping(config, order, operators)));
    }

    private static Map<String, Method> registerOperators(Class<?> provider) {
        Map<String, Method> operators = new HashMap<>();
        for (Method method : provider.getDeclaredMethods()) {
            // 只收录当前提供类中带 @Operator 注解的方法。
            Operator annotation = method.getAnnotation(Operator.class);
            if (annotation == null) {
                continue;
            }
            // 固定公开静态方法签名，执行时可以统一传入一个参数列表。
            int modifiers = method.getModifiers();
            if (!Modifier.isPublic(modifiers) || !Modifier.isStatic(modifiers)
                    || method.getParameterCount() != 1 || method.getParameterTypes()[0] != List.class) {
                throw new IllegalArgumentException("Expected a public static operator with one List argument: " + method);
            }
            // 将注解值作为注册名，发现重名时让注册失败。
            if (operators.putIfAbsent(annotation.value(), method) != null) {
                throw new IllegalArgumentException("Duplicate operator: " + annotation.value());
            }
        }
        // 执行阶段使用不可变的注册表。
        return Map.copyOf(operators);
    }

    private static JSONObject applyMapping(JSONObject config, JSONObject input, Map<String, Method> operators)
            throws ReflectiveOperationException {
        JSONObject output = new JSONObject();
        for (JSONObject mapping : config.getJSONArray("defaultMappings").toList(JSONObject.class)) {
            // 检查来源并读取原始订单字段，再验证写入位置。
            requireOriginalSource(mapping);
            Object value = read(input, fullPath(mapping, "sourcePath"));
            String target = fullPath(mapping, "targetPath");
            validatePath(target, WRITE_PATH);
            // 源字段值为 null 时跳过整条映射及其流水线。
            if (value == null) {
                continue;
            }
            // 有流水线时使用转换后的值，否则将源值直接写入目标路径。
            JSONObject pipeline = mapping.getJSONObject("transformPipeline");
            if (pipeline != null) {
                value = executePipeline(pipeline, input, operators, value);
            }
            write(output, target, value);
        }
        return output;
    }

    private static Object executePipeline(JSONObject pipeline, JSONObject input,
                                          Map<String, Method> operators, Object sourceValue)
            throws ReflectiveOperationException {
        // 每条流水线单独记录前序结果，索引与 operations 的顺序对应。
        List<Object> results = new ArrayList<>();
        for (JSONObject step : pipeline.getJSONArray("operations").toList(JSONObject.class)) {
            // 用 executeFunction 查找已注册的算子，未知名称立即报错。
            String name = step.getString("executeFunction");
            Method operator = operators.get(name);
            if (operator == null) {
                throw new IllegalArgumentException("Unregistered operator: " + name);
            }

            // 按配置顺序解析实参，保持算子收到的参数位置一致。
            List<Object> arguments = new ArrayList<>();
            for (JSONObject arg : step.getJSONArray("args").toList(JSONObject.class)) {
                arguments.add(switch (arg.getString("type")) {
                    case "FIELD_REF" -> {
                        // 字段引用使用配置约定的 filedReference 键，并复用读路径校验。
                        JSONObject reference = arg.getJSONObject("filedReference");
                        requireOriginalSource(reference);
                        yield read(input, fullPath(reference, "fieldPath"));
                    }
                    // 直接传入 JSON 字面值。
                    case "CONSTANT" -> arg.get("value");
                    // 引用当前流水线中已执行步骤的结果。
                    case "STEP_RESULT" -> previousResult(results, arg.getInteger("stepIndex"));
                    default -> throw new IllegalArgumentException("Unsupported argument type: " + arg.get("type"));
                });
            }
            // 静态方法的调用目标为 null，返回值加入本条流水线的结果列表。
            results.add(operator.invoke(null, arguments));
        }
        // 没有步骤时保留源值，有步骤时使用最后一次调用的结果。
        return results.isEmpty() ? sourceValue : results.get(results.size() - 1);
    }

    private static Object previousResult(List<Object> results, Integer index) {
        // 只允许访问已经执行完的步骤，当前步骤还没有结果。
        if (index == null || index < 0 || index >= results.size()) {
            throw new IllegalArgumentException("Invalid previous step index: " + index);
        }
        return results.get(index);
    }

    private static String fullPath(JSONObject object, String key) {
        // sourcePath、targetPath 和 fieldPath 都用 fullPath 保存实际路径。
        return object.getJSONObject(key).getString("fullPath");
    }

    private static void requireOriginalSource(JSONObject object) {
        // 省略 sourceNodeId 或显式写 original 都指向同一份原始输入。
        String source = object.getString("sourceNodeId");
        if (source != null && !"original".equals(source)) {
            throw new IllegalArgumentException("Unsupported source node: " + source);
        }
    }

    private static Object read(JSONObject input, String path) {
        // 先限制路径语法，再补上根前缀并交给 Fastjson2 读取。
        validatePath(path, READ_PATH);
        return JSONPath.eval(input, "$." + path);
    }

    private static void validatePath(String path, Pattern grammar) {
        // 同时检查空值、512 字符上限、读写语法和 32 段字段上限。
        if (path == null || path.length() > 512 || !grammar.matcher(path).matches()
                || path.split("\\.").length > 32) {
            throw new IllegalArgumentException("Invalid field path: " + path);
        }
    }

    private static void write(JSONObject output, String path, Object value) {
        // 按目标路径逐级定位父对象，缺少的中间对象按需创建。
        String[] fields = path.split("\\.");
        JSONObject current = output;
        for (int i = 0; i < fields.length - 1; i++) {
            current = (JSONObject) current.computeIfAbsent(fields[i], key -> new JSONObject());
        }
        // 最后一段是实际写入值的字段名。
        current.put(fields[fields.length - 1], value);
    }

    // 注解只用于方法，并保留到运行期供注册逻辑读取。
    @Retention(RetentionPolicy.RUNTIME)
    @Target(ElementType.METHOD)
    private @interface Operator {
        String value();
    }

    public static final class OrderOperators {
        // 用注解声明映射配置中的 executeFunction 名称。
        @Operator("string.trim")
        public static String trim(List<Object> args) {
            // 取第一个字符串参数并去掉首尾空白，返回给后续步骤。
            return ((String) args.get(0)).strip();
        }

        @Operator("demo.normalizeSku")
        public static String normalizeSku(List<Object> args) {
            // 去除首尾空白并按 Locale.ROOT 转为大写，由映射引擎写入目标字段。
            return ((String) args.get(0)).strip().toUpperCase(Locale.ROOT);
        }
    }
}
```

## 沙箱配置

沙箱由 Java 层实现，先校验字段路径，再交给 Fastjson2 取值或由 Java 写入。算子调用只在不可变的注册表中查找，映射配置可以选择已注册的名称。路径限制也适用于 `FIELD_REF` 中的字段引用。

| 限制           | 实现                                                          |
| ------------ | ----------------------------------------------------------- |
| 读路径          | 允许点分字段，每段可附一个 `0` 到 `9999` 的数组下标，例如 `content.items[0].sku`。 |
| 写路径          | 允许点分字段，例如 `content.sku`。写入时按路径创建需要的中间对象。                    |
| 字段名与路径长度     | 字段名以 ASCII 字母或下划线开头，后续可含数字。每条路径最多 512 个字符和 32 个字段段。         |
| JSONPath 选择器 | 通配符、过滤、切片、递归扫描和函数都不在允许的路径语法内。传入的路径由 Java 校验通过后统一添加 `$.`。    |
| 算子与步骤引用      | 只执行注册表中存在的算子，步骤索引必须落在已经产生的结果范围内。                            |

配置目标路径时，避免把同一路径同时用作标量字段和其他字段的父级。这套规则限制字段访问和可调用算子，映射条目数、流水线长度和总执行时间由应用按需求设限。
