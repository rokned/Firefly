---
slug: design-pattern-15-interpreter
title: 解释器模式（Interpreter）
description: 为简单语言定义文法并用语法树解释求值，表达式一旦解析即可在不同上下文复用。
published: 2025-11-29
updated: 2025-11-29
tags:
  - 设计模式
  - Java
category: 设计模式
draft: false
---

# 解释器模式（Interpreter）

## 模式定义与核心概念

解释器模式（Interpreter Pattern）是一种**行为型**设计模式：它为某种**语言定义一套文法表示**，并定义一个解释器，该解释器使用该表示来**解释（执行）语言中的句子**。文法中的每条规则被建模成一个类，句子的解释过程就是这些类的对象**组合成语法树后的递归求值**过程。

理解解释器的三个关键词：

- **语言**：任何"按规则组合起来的符号序列"都是语言——算术表达式、正则表达式、SQL、XML 查询、领域规则 DSL。
- **文法即类**：每条语法规则（数字、变量、加法、减法）对应一个类；每个类都实现同一个求值契约，语法树上的每个节点就是一个对象。
- **递归求值**：句子被解析成树后，父节点把求值委托给子节点，自底向上算出结果——组合模式构建结构，解释器在其上定义行为。

现实类比：算术老师批改 "1 + 2 - 3"。她不会从头到尾扫一遍字符串，而是先在脑中画出结构：`(1+2)` 是一个整体，减 `3`——**先看清结构，再自底向上计算**。语法树就是"看清结构"的产物，求值就是"自底向上计算"。

## 模式分类

解释器模式属于 GoF 23 种设计模式中的**行为型模式**，也是 GoF 中**使用频率最低**的一个。

行为型模式关注的是**对象之间的职责分配与通信方式**，回答"行为由谁承担、请求如何在对象间流动"。解释器模式在行为上的贡献是：把"理解并执行一种语言"这一复杂行为**按语法规则分治**——一条规则一个类，句子的执行被分解为树上节点的协作求值，从而让新增语法（新运算符、新规则）不必改动既有解释逻辑。

行为型模式共 11 个：职责链、命令、解释器、迭代器、中介者、备忘录、观察者、状态、策略、模板方法、访问者。

## 设计意图

GoF 对解释器模式的意图表述为：

> 给定一个语言，定义它的文法的一种表示，并定义一个解释器，该解释器使用该表示来解释语言中的句子。

这段话包含三个要素：

1. **定义文法**——先用形式化规则（如 EBNF）描述语言的结构：什么算合法句子、各部分如何嵌套。
2. **文法的对象化表示**——每条规则对应一个表达式类，句子的"表示"就是这些类的实例组装成的**抽象语法树（AST）**。
3. **解释句子**——解释器 = `Parser`（把字符串变成语法树）+ 各表达式节点的 `interpret()`（在上下文中对树求值）。

GoF 同时给出了适用前提：**文法简单、规则不频繁变化**。若语言复杂或性能敏感，用解释器生成器（ANTLR、Yacc/Bison）或手写树遍历更合适。

## 解决的核心问题

- **一类频繁出现的相似问题需要一种"小语言"来表达**：如报表公式、规则条件、查询过滤条件，硬编码每种组合不现实，让使用者写表达式反而简洁。
- **非程序员需要描述业务逻辑**：运营配置促销规则（`满100 - 20`）、风控配置策略，DSL + 解释器让逻辑"数据化"，改规则不用改代码。
- **结构化文本的语义执行**：正则匹配、路径表达式求值、配置占位符解析——核心都是"解析成结构，再按结构解释"。
- **同一结构需要在不同环境下多次求值**：语法树解析一次即可缓存，换一组变量绑定（上下文）就能算出不同结果。

## 适用场景

- **算术/逻辑表达式求值**：公式引擎、计算器、Excel 单元格公式（`SUM(A1:B2) + C3`）。
- **规则引擎 / DSL**：营销促销条件、审批条件、风控策略由业务方以表达式配置，系统解析并解释执行。
- **正则表达式**：`java.util.regex.Pattern` 把正则串解析成 `Pattern` 对象树，`Matcher` 在不同输入上反复执行匹配。
- **查询/过滤语言**：SQL 解析器、`JXPath`/XPath、Spring 的 `@Query` 与 SpEL 筛选表达式。
- **模板与占位符解析**：配置文件 `${app.name}`、日志格式 `%d{HH:mm:ss}`、MyBatis 的 `${}`/`#{}` 替换。
- **协议/结构化数据解释**：JSONPath、XML DOM 树配合表达式查询。

## 实现原理

解释器模式的关键角色与协作机制：

| 角色 | 职责 |
| ---- | ---- |
| AbstractExpression（抽象表达式） | 声明统一求值契约 `interpret(Context)`，所有语法节点实现它 |
| TerminalExpression（终结符表达式） | 对应文法中**不能再分解**的单位（数字、变量），`interpret()` 直接返回值或查上下文 |
| NonterminalExpression（非终结符表达式） | 对应**组合型规则**（加法、减法、与、或），持有子表达式引用，`interpret()` 先递归求子节点再做运算 |
| Context（上下文） | 保存解释期间的全局状态，典型是**变量绑定表**；与语法树解耦，使同一棵树可在不同上下文求值 |
| Parser（语法分析器，非 GoF 正式角色） | 按文法把字符串句子解析成语法树，是解释器的"前置流水线" |
| Client（客户端） | 调用 Parser 得到语法树，准备上下文，触发解释 |

要点说明：

1. **结构与组合模式同构**：非终结符"持有子表达式"正是组合模式的树枝节点，终结符是树叶节点。可以说解释器 = 组合模式的结构 + 每个节点上的 `interpret()` 行为。
2. **终结符/非终结符的划分来自文法**：先写 EBNF，再逐条规则映射成类——本例文法为 `expression := term (('+'|'-') term)*`，`term := NUMBER | VARIABLE | '(' expression ')'`，映射出 `NumberExpression`、`VariableExpression`（终结符）与 `AddExpression`、`SubtractExpression`（非终结符）。
3. **语法树可复用**：解析（构树）与求值是两个阶段。树一旦建好可以缓存，换不同 Context 反复求值——规则引擎的"规则编译一次、多次执行"正是这一能力。
4. **左结合与优先级**：`1 + 2 - 3 + 4` 被逐个折叠成 `(((1+2)-3)+4)`，括号通过递归下降天然获得更高优先级——优先级编码在文法分层里，而不是运行时的判断里。
5. **规模是硬约束**：一条规则一个类，文法庞大时类的数量爆炸；且递归解释效率不高。复杂语言请转向 Parser Generator（ANTLR 等）。

## UML 类图说明

```mermaid
classDiagram
    class Expression {
        <<interface>>
        +interpret(context: Context) int
    }
    class NumberExpression {
        -value: int
        +interpret(context) int
    }
    class VariableExpression {
        -name: String
        +interpret(context) int
    }
    class AddExpression {
        -left: Expression
        -right: Expression
        +interpret(context) int
    }
    class SubtractExpression {
        -left: Expression
        -right: Expression
        +interpret(context) int
    }
    class Context {
        -variables: Map~String,Integer~
        +assign(name: String, value: int) void
        +lookup(name: String) int
    }
    class Parser {
        -text: String
        -pos: int
        +parse() Expression
        -parseExpression() Expression
        -parseTerm() Expression
    }
    class InterpreterDemo {
        +main(args: String[]) void
    }

    Expression <|.. NumberExpression : 终结符
    Expression <|.. VariableExpression : 终结符
    Expression <|.. AddExpression : 非终结符
    Expression <|.. SubtractExpression : 非终结符
    AddExpression o-- Expression : left/right 子表达式
    SubtractExpression o-- Expression : left/right 子表达式
    VariableExpression ..> Context : 查询变量
    Parser ..> Expression : 产出语法树
    Parser ..> NumberExpression : 创建叶子
    Parser ..> AddExpression : 创建分支
    Parser ..> SubtractExpression : 创建分支
    InterpreterDemo ..> Parser : 解析句子
    InterpreterDemo ..> Context : 准备变量绑定
```

逐角色解释：

- **`Expression`（抽象表达式）**：唯一的求值契约 `interpret(Context) -> int`，是语法树上所有节点的公共类型——正因如此，非终结符才能以"持有两个 `Expression`"的方式组合子节点，而不关心子节点具体是什么。
- **`NumberExpression`（终结符：数字）**：对应文法中的 `NUMBER`，求值时直接返回字面值，不看上下文。
- **`VariableExpression`（终结符：变量）**：对应 `VARIABLE`，求值时到 `Context` 中查绑定值。
- **`AddExpression` / `SubtractExpression`（非终结符）**：对应 `expression := term + term` 等组合规则，持有左右子表达式；`interpret()` 先递归求左右子树再相加/相减——**递归解释发生在这一层**。`toString()` 负责反向输出语法树形状，便于观察解析结果。
- **`Context`（上下文）**：变量名到值的绑定表（`assign`/`lookup`），与语法树完全解耦。
- **`Parser`（语法分析器）**：递归下降解析器。`parseExpression()` 处理 `term ((+|-) term)*` 并从左向右折叠成左结合树；`parseTerm()` 处理数字、变量与括号（括号内递归调 `parseExpression()`，天然实现优先级）。
- **`InterpreterDemo`（客户端）**：解析表达式得到语法树，构造上下文并绑定变量，最后触发 `interpret()` 求值；并用两个不同上下文验证"一棵树、多次解释"。

## 代码示例解析

实现一个支持**数字、变量、括号、加减法**的表达式解释器。首先是抽象表达式与上下文——契约与全局状态：

```java
/**
 * 抽象表达式（AbstractExpression）角色
 *
 * 解释器模式的核心契约：interpret() 方法对"上下文"求值，
 * 终结符表达式与非终结符表达式都必须实现它。
 */
public interface Expression {

    /**
     * 对表达式求值
     *
     * @param context 变量绑定表（变量名 -> 值）
     * @return 表达式的计算结果
     */
    int interpret(Context context);
}

/**
 * 上下文（Context）角色：保存解释器运行期间的全局信息
 */
public class Context {

    /** 变量名 -> 数值的绑定表 */
    private final java.util.Map<String, Integer> variables = new java.util.HashMap<>();

    /** 定义（绑定）一个变量 */
    public void assign(String name, int value) {
        variables.put(name, value);
    }

    /** 查询变量值；未定义则抛出异常 */
    public int lookup(String name) {
        Integer value = variables.get(name);
        if (value == null) {
            throw new IllegalArgumentException("未定义的变量：" + name);
        }
        return value;
    }
}
```

两个终结符表达式，对应文法中不可再分的最小单元：

```java
/**
 * 终结符表达式：数字字面量
 */
public class NumberExpression implements Expression {

    private final int value;

    public NumberExpression(int value) {
        this.value = value;
    }

    @Override
    public int interpret(Context context) {
        return value; // 直接返回字面值，不依赖上下文
    }
}

/**
 * 终结符表达式：变量引用
 */
public class VariableExpression implements Expression {

    private final String name;

    public VariableExpression(String name) {
        this.name = name;
    }

    @Override
    public int interpret(Context context) {
        return context.lookup(name); // 到上下文中查询变量值
    }
}
```

非终结符表达式是模式的灵魂所在——`interpret()` 把求值**递归委托**给左右子表达式，自身只负责"合并"：

```java
/**
 * 非终结符表达式：加法
 */
public class AddExpression implements Expression {

    private final Expression left;
    private final Expression right;

    public AddExpression(Expression left, Expression right) {
        this.left = left;
        this.right = right;
    }

    @Override
    public int interpret(Context context) {
        return left.interpret(context) + right.interpret(context);
    }

    @Override
    public String toString() {
        return "(" + left + " + " + right + ")";
    }
}

// SubtractExpression 结构完全相同，仅把 + 换成 -
```

解析器负责"字符串 → 语法树"。`parseExpression()` 从左向右把 `(± term)` 不断折叠到左侧结果上（左结合），括号分支递归调用自身（优先级）：

```java
/**
 * 语法分析器（Parser）
 *
 * 把中缀表达式字符串解析为一棵抽象语法树（AST）。
 * 文法（EBNF）：
 *   expression := term (('+' | '-') term)*
 *   term       := NUMBER | VARIABLE | '(' expression ')'
 */
public class Parser {

    /** 去掉所有空白后的表达式 */
    private final String text;
    /** 当前扫描位置 */
    private int pos;

    public Parser(String text) {
        this.text = text.replaceAll("\\s+", "");
        this.pos = 0;
    }

    /** 解析入口 */
    public Expression parse() {
        return parseExpression();
    }

    /**
     * 解析一条（子）表达式：一个项后跟零个或多个 (+|-) 项。
     * 供 parse() 与括号分支复用。
     */
    private Expression parseExpression() {
        Expression result = parseTerm();
        while (pos < text.length() && (text.charAt(pos) == '+' || text.charAt(pos) == '-')) {
            char op = text.charAt(pos);
            pos++; // 跳过运算符
            Expression next = parseTerm();
            result = (op == '+')
                    ? new AddExpression(result, next)
                    : new SubtractExpression(result, next);
        }
        return result;
    }

    /**
     * 解析一个项：NUMBER | VARIABLE | '(' expression ')'
     */
    private Expression parseTerm() {
        if (pos >= text.length()) {
            throw new IllegalArgumentException("表达式不完整");
        }
        char c = text.charAt(pos);
        if (c == '(') {
            pos++;                                  // 跳过 '('
            Expression inner = parseExpression();   // 递归解析括号内的子表达式
            expect(')');
            // 括号整体是一个项，继续消费它后面跟随的 (+|-) 运算
            return parseExpressionTail(inner);
        }
        if (Character.isDigit(c)) {
            return parseNumber();
        }
        if (Character.isLetter(c)) {
            return parseVariable();
        }
        throw new IllegalArgumentException("非法字符：" + c);
    }

    /**
     * 以 base 为左操作数，继续解析其后零个或多个 (+|-) 项
     */
    private Expression parseExpressionTail(Expression base) {
        Expression result = base;
        while (pos < text.length() && (text.charAt(pos) == '+' || text.charAt(pos) == '-')) {
            char op = text.charAt(pos);
            pos++;
            Expression next = parseTerm();
            result = (op == '+')
                    ? new AddExpression(result, next)
                    : new SubtractExpression(result, next);
        }
        return result;
    }

    // parseNumber / parseVariable / expect 略：连续取数字或字母拼成叶子节点
}
```

一个值得注意的细节：`(10 - 2) - (3 + 1)` 中，第一个括号解析完 `)` 后**并没有结束**——它后面还跟着 `- (3 + 1)`，所以括号分支要调用 `parseExpressionTail(inner)` 把后续运算继续合并到自己身上，否则解析会提前中断。

最后是客户端：解析一次，用两个不同上下文解释同一棵树：

```java
public class InterpreterDemo {

    public static void main(String[] args) {
        // 纯数字表达式
        evaluate("1 + 2 - 3 + 4", null);

        // 带括号的表达式
        evaluate("(10 - 2) - (3 + 1)", null);

        // 含变量的表达式：同一棵语法树，两组上下文
        Expression ast = new Parser("a + b - (c - d)").parse();
        System.out.println("语法树：" + ast);

        Context ctx1 = new Context();
        ctx1.assign("a", 100);
        ctx1.assign("b", 20);
        ctx1.assign("c", 50);
        ctx1.assign("d", 10);
        System.out.println("上下文1{a=100,b=20,c=50,d=10} 求值：" + ast.interpret(ctx1));

        Context ctx2 = new Context();
        ctx2.assign("a", 8);
        ctx2.assign("b", 2);
        ctx2.assign("c", 5);
        ctx2.assign("d", 1);
        System.out.println("上下文2{a=8,b=2,c=5,d=1}   求值：" + ast.interpret(ctx2));
    }
}
```

运行输出：

```text
===== 1. 纯数字表达式 =====
表达式：1 + 2 - 3 + 4
语法树：(((1 + 2) - 3) + 4)
求值结果：4

===== 2. 带括号的表达式 =====
表达式：(10 - 2) - (3 + 1)
语法树：((10 - 2) - (3 + 1))
求值结果：4

===== 3. 含变量的表达式（同一棵语法树，两组上下文） =====
语法树：((a + b) - (c - d))
上下文1{a=100,b=20,c=50,d=10} 求值：80
上下文2{a=8,b=2,c=5,d=1}   求值：6
```

输出印证了两个关键点：其一，`1 + 2 - 3 + 4` 的语法树是 `(((1 + 2) - 3) + 4)`——左结合通过"从左向右折叠"自然形成，括号通过递归下降获得优先级；其二，第 3 组只解析了一次，同一棵 `((a + b) - (c - d))` 在上下文 1 中求值得 80、在上下文 2 中求值得 6——**语法树可复用、上下文可替换**，这正是规则引擎"规则编译一次、多次执行"的雏形。

## 优缺点分析

| 优点 | 说明 |
| ---- | ---- |
| 文法与解释逻辑同构、易扩展 | 每条规则一个类，新增一种语法（如乘法）只需新增一个表达式类和一个解析分支，符合开闭原则 |
| 规则"数据化"，业务可配置 | 业务逻辑从 Java 代码下沉为可存储/传输的表达式文本，改规则不发版 |
| 语法树可缓存、上下文可替换 | 解析与求值两阶段分离，一棵树配多个上下文反复解释 |
| 结构清晰、贴近文法 | 类图几乎就是文法图的翻译，会读 EBNF 就能读懂实现 |

| 缺点 | 说明 |
| ---- | ---- |
| 类数量随文法膨胀 | 一条规则一个类，语法稍复杂（乘除、函数、优先级层）类就成倍增加 |
| 执行效率低 | 每个节点一次虚方法调用、整树递归求值，高频/大数据量场景性能吃紧 |
| 不适合复杂文法 | 文法复杂时维护成本急剧上升，业界普遍改用 ANTLR 等解释器生成器 |
| 调试门槛较高 | 出错时需要沿"字符串 → token → 语法树 → 递归求值"整条链路排查 |

## 与其他模式的对比

| 对比项 | 解释器 | 访问者 |
| ---- | ---- | ---- |
| 关注点 | **定义并执行**一种语言的语义（求值、匹配） | 在**不改变**节点类的前提下为其**新增操作** |
| 对树的角色 | 树是"主角"：语法树本身就是要解释的句子 | 树是"载体"：树结构稳定，变化的是施加其上的操作 |
| 方法分发方向 | 节点自解释：`node.interpret(ctx)` | 双分派：`node.accept(visitor)` 再回调 `visitor.visit(node)` |
| 扩展方向 | 扩展**语法**（新增节点类型）容易，加操作要改所有节点 | 扩展**操作**（新增 Visitor）容易，加节点类型要改所有 Visitor |
| 典型实现 | SpEL、正则、规则引擎 | 编译器 AST 优化遍历、报告生成 |

解释器 vs 组合模式：两者结构完全同构（树叶/树枝 vs 终结符/非终结符），关系是"**组合提供骨架，解释器赋予语义**"。组合模式重点在"客户端可以像操作单个对象一样操作整棵树"；解释器重点在"树上每个节点都实现同一个解释契约"。解释器通常**借助**组合来搭建语法树。

解释器 vs 策略模式：两者都可能封装"一段可替换的逻辑"。区别在于**逻辑的形态**——策略封装的是一个**完整算法**（有输入有输出，黑盒替换）；解释器处理的是**结构化的语言句子**（先解析成树，再逐节点解释，白盒递归）。当"逻辑"简单到一个对象就能装下时用策略；当它复杂到需要一门文法来描述时，才是解释器的领地。

## 实际业务应用案例

- **Spring SpEL（Spring Expression Language）**：`@Value("#{order.amount * 8}")`、`@Cacheable(key="#user.id")` 中的表达式，由 `SpelExpressionParser` 解析成 AST（`OpPlus`、`PropertyOrFieldReference` 等节点类），`getValue(expressionContext)` 时结合上下文（根对象、变量）递归求值——与本文 Demo 的"同一棵树、不同上下文"结构如出一辙。
- **`java.util.regex.Pattern`**：`Pattern.compile("(\\d{4})-(\\d{2})")` 把正则串解析成节点树（字符序列、量词、分组），编译一次即可对任意输入串反复执行匹配；`Matcher` 相当于携带匹配状态的 Context。正则引擎是解释器模式最广为人知的工业级应用。
- **规则引擎与 DSL**：Drools 的 DRL 文法、Aviator/QLExpress 表达式引擎（电商风控、营销促销规则配置）、MyBatis 的动态 SQL `<if>`/`<foreach>` 标签解析，走的都是同一条流水线：**文本 → 解析成结构（AST/脚本树）→ 结合上下文解释执行**，规则由业务人员以表达式文本维护，无需改代码发版。
