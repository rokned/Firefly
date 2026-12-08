---
slug: aviator-engine
title: AviatorScript 引擎｜表达式执行、沙箱与算子注册
description: 在 Java 中编译和执行 AviatorScript，绑定订单数据，配置循环与超时限制，并注册 SKU 处理算子。
published: 2026-09-05
tags:
  - Java
  - AviatorScript
  - 执行引擎
category: Java
draft: false
---

AviatorScript 可在 Java 应用中编译并执行表达式。这里把订单 JSON 绑定到 `_RequestBody`，读取 `content.items[0]`，用自定义算子统一 SKU 格式，再返回 SKU 和数量。

## Maven 依赖

示例使用 Java 17 及以上、AviatorScript `5.4.3` 和 Fastjson2 `2.0.50`。Fastjson2 负责解析订单 JSON 和序列化结果。 [AviatorScript 5.4.3 发布说明](https://github.com/killme2008/aviatorscript/releases/tag/aviator-5.4.3)

```xml
<!-- AviatorScript 提供表达式编译器、执行器和函数注册 API。 -->
<dependency>
    <groupId>com.googlecode.aviator</groupId>
    <artifactId>aviator</artifactId>
    <version>5.4.3</version>
</dependency>
<!-- Fastjson2 将订单 JSON 转成脚本可读的数据，并序列化执行结果。 -->
<dependency>
    <groupId>com.alibaba.fastjson2</groupId>
    <artifactId>fastjson2</artifactId>
    <version>2.0.50</version>
</dependency>
```

## 编译并执行表达式

在 Maven 项目中加入上述依赖后，运行 `AviatorOrder.main`。`compile` 生成可重复执行的 `Expression`，`execute` 接收本次执行的变量表。表达式用 `seq.get` 取首个商品，用 `seq.map` 构造返回值。

```java
import com.alibaba.fastjson2.JSON;
import com.googlecode.aviator.AviatorEvaluator;
import com.googlecode.aviator.AviatorEvaluatorInstance;
import com.googlecode.aviator.Expression;
import com.googlecode.aviator.Options;
import com.googlecode.aviator.runtime.function.AbstractFunction;
import com.googlecode.aviator.runtime.function.FunctionUtils;
import com.googlecode.aviator.runtime.type.AviatorObject;
import com.googlecode.aviator.runtime.type.AviatorString;

import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

public class AviatorOrder {
    public static void main(String[] args) {
        // 输入保留 SKU 的首尾空白，用来观察算子的处理结果。
        String orderJson = """
                {"content":{"items":[{"sku":" sku-42 ","quantity":2}]}}
                """;
        String script = """
                ## 从 Java 绑定的 _RequestBody 中取出首个商品。
                let item = seq.get(_RequestBody.content.items, 0);
                ## 调用注册的 SKU 算子，按键值对构造返回对象。
                return seq.map('sku', demo.normalizeSku(item.sku),
                               'quantity', item.quantity);
                """;

        // 为订单转换创建独立实例，沙箱和函数注册只作用于该实例。
        AviatorEvaluatorInstance evaluator = AviatorEvaluator.newInstance();
        // 使用 COMPILE 优化级别，并让编译后的表达式支持序列化。
        evaluator.setOption(Options.OPTIMIZE_LEVEL, AviatorEvaluator.COMPILE);
        evaluator.setOption(Options.SERIALIZABLE, true);
        // 先应用沙箱预设，收紧 Java 类访问和脚本能力。
        evaluator.enableSandboxMode();
        // 覆盖预设的循环次数上限和表达式执行超时，超时单位为毫秒。
        evaluator.setOption(Options.MAX_LOOP_COUNT, 10_000);
        evaluator.setOption(Options.EVAL_TIMEOUT_MS, 500L);
        // 按 NormalizeSku.getName() 返回的名称注册算子。
        evaluator.addFunction(new NormalizeSku());

        // 第三个参数 true 启用编译缓存，order-transform 是缓存键。
        Expression expression = evaluator.compile("order-transform", script, true);
        // 为本次执行创建变量表，键名和脚本中的变量名一致。
        Map<String, Object> variables = new HashMap<>();
        variables.put("_RequestBody", JSON.parseObject(orderJson));
        // execute 返回脚本的 return 值，再由 Java 转成 JSON 文本。
        Object result = expression.execute(variables);
        System.out.println(JSON.toJSONString(result));
    }

    private static final class NormalizeSku extends AbstractFunction {
        @Override
        public String getName() {
            // 脚本调用 demo.normalizeSku 时，引擎用这个名称查找函数。
            return "demo.normalizeSku";
        }

        @Override
        public AviatorObject call(Map<String, Object> env, AviatorObject argument) {
            // 使用当前变量表求出实参对应的 Java 字符串。
            String sku = FunctionUtils.getStringValue(argument, env);
            // 去掉首尾空白，按 Locale.ROOT 转大写，再包装成 Aviator 字符串。
            return new AviatorString(sku.strip().toUpperCase(Locale.ROOT));
        }
    }
}
```

结果中的字段和值如下，JSON 对象的键顺序可能因 Map 迭代顺序而不同。

```json
{"sku":"SKU-42","quantity":2}
```

`compile("order-transform", script, true)` 使用 `order-transform` 作为编译缓存键。模板正文会更新时，给缓存键加上模板版本，或调用 `compile(script, false)` 关闭本次编译的缓存。 [AviatorScript 5.4.3 编译 API 源码](https://github.com/killme2008/aviatorscript/blob/aviator-5.4.3/src/main/java/com/googlecode/aviator/AviatorEvaluatorInstance.java)

## 沙箱配置

通过 `newInstance()` 为订单转换单独创建 evaluator，先启用沙箱，再覆盖沙箱预设的循环次数和超时。沙箱会关闭 Java 对象构造、静态方法调用、内部变量访问和模块加载等特性。 [AviatorScript 5.4.3 沙箱配置源码](https://github.com/killme2008/aviatorscript/blob/aviator-5.4.3/src/main/java/com/googlecode/aviator/AviatorEvaluatorInstance.java)

| 设置 | 示例值 | 作用 |
| --- | --- | --- |
| `enableSandboxMode()` | 启用 | 收紧脚本可用的语言特性与 Java 类访问 |
| `Options.MAX_LOOP_COUNT` | `10_000` | 设置引擎检查的循环次数阈值 |
| `Options.EVAL_TIMEOUT_MS` | `500L` | 设置表达式执行超时，单位为毫秒 |

5.4.3 的沙箱存在已知的 I/O 模块隔离问题。执行不受信任的表达式时，至少升级到修复该问题的 5.4.4，并在目标版本验证沙箱策略。算子在 Java 端执行，耗时操作需要在算子内部设置超时。 [AviatorScript 5.4.4 安全修复](https://github.com/killme2008/aviatorscript/releases/tag/aviator-5.4.4)

## 注册和调用算子

实现 `AbstractFunction` 并用 `getName()` 声明脚本名称。单参数算子覆盖 `call(env, argument)`，通过 `FunctionUtils.getStringValue(argument, env)` 解析参数，返回 `AviatorString` 给表达式。用 `evaluator.addFunction(...)` 注册后，脚本就能调用 `demo.normalizeSku(item.sku)`。

示例算子用 `strip()` 去除首尾空白，再用 `Locale.ROOT` 转大写，让输出与 JVM 的默认语言环境无关。
