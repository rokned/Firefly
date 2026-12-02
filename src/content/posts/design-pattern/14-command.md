---
slug: design-pattern-14-command
title: 命令模式（Command）
description: 将请求封装为命令对象，使调用者与执行者解耦，支持排队、撤销与日志。
published: 2025-11-09
updated: 2025-11-09
tags:
  - 设计模式
  - Java
category: 设计模式
draft: false
---

# 命令模式（Command）

## 模式定义与核心概念

命令模式（Command Pattern）是一种**行为型**设计模式：它将一个请求（调用）**封装成一个对象**，使你可以在运行时用不同的请求对客户进行参数化、对请求排队或记录请求日志，以及支持**可撤销（undo）**的操作。

理解命令模式的三个关键词：

- **请求即对象**：把"调用某个方法 + 携带哪些参数"这件事打包成一个对象。对象可以被存储、传递、排序、序列化——于是"调用"就获得了数据才具备的一切能力。
- **调用者与执行者解耦**：调用者（Invoker）只面向抽象命令接口调用 `execute()`，完全不知道命令背后的接收者是谁、具体做了什么。
- **行为的历史化**：命令对象天然记录着"做过什么"，因此可以逐条回放（重做）、逆放（撤销）、持久化（日志/恢复）。

现实类比：餐厅点餐。服务员（调用者）不进后厨，只把顾客的要求写成订单（命令对象）递给窗口；厨师（接收者）看到订单才开始做菜。订单可以排队、可以插单、可以在下锅前撤掉——服务员和厨师互不认识，全靠订单这个"中间物"沟通。

## 模式分类

命令模式属于 GoF 23 种设计模式中的**行为型模式**。

行为型模式关注的是**对象之间的职责分配与通信方式**，回答"行为由谁承担、请求如何在对象间流动"。命令模式在行为上的贡献是：把"方法调用"这个转瞬即逝的**动作**升格为可保存、可传递的**对象**，从而让"请求的发起"与"请求的执行"在时间与空间上彻底分离——发起方可以立刻调用，也可以先存起来稍后再执行，甚至跨线程、跨进程执行。

行为型模式共 11 个：职责链、命令、解释器、迭代器、中介者、备忘录、观察者、状态、策略、模板方法、访问者。

## 设计意图

GoF 对命令模式的意图表述为：

> 将一个请求封装为一个对象，从而使你可用不同的请求对客户进行参数化；对请求排队或记录请求日志，以及支持可撤销的操作。

这段话包含四层递进的能力：

1. **封装请求**——调用信息（做什么、对谁做、带什么参数）全部固化在命令对象内部。
2. **参数化**——调用者接收"命令对象"作为参数，同一套调度逻辑可以驱动任意不同的行为。
3. **排队与日志**——命令既然是对象，就可以进队列延迟执行、写入日志事后重放。
4. **可撤销**——只要命令同时实现"逆操作"（`undo()`），配合一个历史栈即可实现撤销/重做。

## 解决的核心问题

- **调用方与执行方耦合过紧**：GUI 按钮的点击处理器、快捷键分发器，不该写死具体业务方法——否则每个按钮都要认识对应的业务对象。
- **需要把"要做的事"存起来延迟执行**：任务队列、线程池、消息队列都是"先打包请求，稍后再执行"的场景。
- **需要撤销/重做**：编辑器的 Ctrl+Z、数据库事务回滚，要求系统能记住并逆转每一步操作。
- **需要记录操作日志并在故障后恢复**：把每条命令落盘，系统崩溃后重放日志即可恢复状态。
- **回调的面向对象化**：函数式回调缺少状态与多方法契约（如同时要求执行与撤销），命令对象可以承载更丰富的语义。

## 适用场景

- **GUI 按钮与菜单项绑定**：Swing 的 `Action`、IDE 工具栏——一个命令对象同时挂到按钮、菜单、快捷键上复用。
- **撤销/重做系统**：文本/图形编辑器的操作历史，每条命令实现 `execute()` 与 `undo()`，配合历史栈逐条回滚。
- **任务排队与异步执行**：线程池把 `Runnable`（命令对象）排队，由工作线程稍后消费执行；MQ 生产者把"要做的事"序列化后异步投递。
- **事务与操作日志**：数据库 WAL、命令日志型系统，崩溃后按序重放命令恢复状态。
- **宏录制**：把用户的一连串操作录制成命令序列，之后一键批量回放（Office 宏、PS 动作）。
- **系统开销大的请求排队/限流**：请求先封装入队，超过容量时给出明确反馈（如本文 Demo 中队列满则拒绝）。

## 实现原理

命令模式的关键角色与协作机制：

| 角色 | 职责 |
| ---- | ---- |
| Command（抽象命令） | 声明统一契约 `execute()`，撤销场景再补充 `undo()` |
| ConcreteCommand（具体命令） | 持有接收者引用与调用参数，`execute()` 中委托接收者完成动作；必要时保存撤销所需快照 |
| Invoker（调用者） | 持有命令对象并触发执行；配合历史栈可实现撤销，配合队列可实现排队 |
| Receiver（接收者） | 真正干活的对象，知道具体业务怎么做 |
| Client（客户端） | 创建具体命令并指派给调用者 |

要点说明：

1. **命令是"参数化了的接收者"**：具体命令同时持有"接收者引用"（对谁做）与"参数"（做什么），二者缺一不可。
2. **撤销的关键是状态回溯**：撤销的实现手法有两类——①**逆操作**：命令内记录足以逆转影响的数据（如追加文本的命令，撤销时按长度删除；删除文本的命令先保存被删内容，撤销时写回）；②**快照/备忘录**：执行前保存整个接收者的状态，撤销时整体还原，状态大但实现简单。
3. **排队依赖"请求即对象"**：命令进队后，`enqueue` 与 `execute` 在时间上分离——生产方只管投递，消费方按 FIFO 逐条执行，这正是线程池与消息中间件的思想雏形。
4. **Invoker 保持纯粹**：调用者只做"收命令、发命令、记账（历史栈）"，绝不掺和业务——它对具体命令一无所知，这正是解耦的落点。
5. **与回调的关系**：Java 8 之后 `Runnable`、lambda 让"函数对象"变得轻便，简单场景可直接用 lambda 充当轻量命令；但需要"执行 + 撤销"双方法契约、需要携带状态时，完整的命令类仍是首选。

## UML 类图说明

```mermaid
classDiagram
    class Command {
        <<interface>>
        +execute() void
        +undo() void
    }
    class AppendCommand {
        -editor: TextEditor
        -text: String
        +execute() void
        +undo() void
    }
    class DeleteCommand {
        -editor: TextEditor
        -length: int
        -removed: String
        +execute() void
        +undo() void
    }
    class TextEditor {
        -content: StringBuilder
        +append(text: String) String
        +delete(length: int) String
        +restore(text: String) void
    }
    class CommandHistory {
        -history: Deque~Command~
        +execute(command: Command) void
        +undo() void
    }
    class CommandQueue {
        -buffer: Command[]
        +enqueue(command: Command) void
        +executeAll() void
    }
    class CommandDemo {
        +main(args: String[]) void
    }

    Command <|.. AppendCommand : 实现
    Command <|.. DeleteCommand : 实现
    AppendCommand o-- TextEditor : 持有接收者
    DeleteCommand o-- TextEditor : 持有接收者
    CommandHistory o-- Command : 记录并触发
    CommandQueue o-- Command : 排队
    CommandDemo ..> CommandHistory : 使用
    CommandDemo ..> CommandQueue : 使用
    CommandDemo ..> TextEditor : 创建接收者
```

逐角色解释：

- **`Command`（抽象命令）**：两方法契约 `execute()`/`undo()`，是调用者唯一认识的东西。
- **`AppendCommand`（具体命令：追加文本）**：持有接收者 `TextEditor` 与参数 `text`，撤销时按 `text.length()` 删除——逆操作无需额外快照。
- **`DeleteCommand`（具体命令：删除文本）**：执行删除前先把被删内容存入 `removed` 字段，撤销时写回——**命令内部保存撤销快照**是该类的看点。
- **`TextEditor`（接收者）**：真正维护文档内容的对象，提供追加/删除/恢复三个原语操作。
- **`CommandHistory`（调用者之一）**：执行命令并压栈，`undo()` 弹栈并调用命令的逆操作——撤销功能的宿主。
- **`CommandQueue`（调用者之二）**：把命令对象攒进队列后按 FIFO 逐条执行——排队功能的宿主。
- **`CommandDemo`（客户端）**：组装接收者与命令，分别驱动"历史栈"与"队列"两个调用者。

## 代码示例解析

以"文本编辑器的追加/删除 + 撤销 + 命令排队"为场景。首先是接收者——真正干活的对象：

```java
/**
 * 文本编辑器（接收者角色 Receiver）
 *
 * 真正执行"追加/删除"动作的对象。
 * 命令对象只负责"记录做什么"，具体怎么做由它完成。
 */
public class TextEditor {

    /** 当前文档内容 */
    private StringBuilder content = new StringBuilder();

    /**
     * 在文档末尾追加文本，并返回本次追加的内容（供撤销使用）
     */
    public String append(String text) {
        content.append(text);
        return text;
    }

    /**
     * 删除文档末尾指定长度的内容，并返回被删除的内容（供撤销使用）
     */
    public String delete(int length) {
        int start = Math.max(0, content.length() - length);
        String removed = content.substring(start);
        content.delete(start, content.length());
        return removed;
    }

    /**
     * 在文档末尾恢复（重新追加）文本
     */
    public void restore(String text) {
        content.append(text);
    }

    @Override
    public String toString() {
        return content.toString();
    }
}
```

抽象命令只有两个方法，却是整个模式的契约所在：

```java
/**
 * 抽象命令（Command）角色
 *
 * 定义命令的统一契约：执行 execute() 与撤销 undo()。
 * 每个具体命令对象内部记录"撤销所需要的状态快照"。
 */
public interface Command {

    /** 执行命令 */
    void execute();

    /** 撤销命令（恢复到执行前的状态） */
    void undo();
}
```

两个具体命令分别展示了撤销的两种实现手法。`AppendCommand` 用**逆操作**（撤销 = 删除等长文本）；`DeleteCommand` 则必须在执行前**保存快照**（被删内容），否则撤销时无从恢复：

```java
/**
 * 具体命令：向文档追加文本
 */
public class AppendCommand implements Command {

    private final TextEditor editor;
    private final String text;

    public AppendCommand(TextEditor editor, String text) {
        this.editor = editor;
        this.text = text;
    }

    @Override
    public void execute() {
        editor.append(text);
        System.out.println("执行[追加]：\"" + text + "\" -> 文档：\"" + editor + "\"");
    }

    @Override
    public void undo() {
        editor.delete(text.length());
        System.out.println("撤销[追加]：\"" + text + "\" -> 文档：\"" + editor + "\"");
    }
}

/**
 * 具体命令：删除文档末尾指定长度的文本
 */
public class DeleteCommand implements Command {

    private final TextEditor editor;
    private final int length;

    /** 撤销所需的快照：被删除的文本 */
    private String removed;

    public DeleteCommand(TextEditor editor, int length) {
        this.editor = editor;
        this.length = length;
    }

    @Override
    public void execute() {
        removed = editor.delete(length);
        System.out.println("执行[删除" + length + "字符]：\"" + removed + "\" -> 文档：\"" + editor + "\"");
    }

    @Override
    public void undo() {
        editor.restore(removed);
        System.out.println("撤销[删除]：\"" + removed + "\" -> 文档：\"" + editor + "\"");
    }
}
```

调用者有两个，分别承载撤销与排队两种能力。`CommandHistory` 执行命令并压栈，`undo()` 弹栈逆放：

```java
/**
 * 命令调用者（Invoker）角色：命令历史管理器
 */
public class CommandHistory {

    /** 已执行命令的历史栈（后进先出，用于逐条撤销） */
    private final java.util.Deque<Command> history = new java.util.ArrayDeque<>();

    /**
     * 执行一条命令，并将其压入历史栈
     */
    public void execute(Command command) {
        command.execute();
        history.push(command);
    }

    /**
     * 撤销最近执行的一条命令；栈空时给出提示
     */
    public void undo() {
        if (history.isEmpty()) {
            System.out.println("没有可撤销的命令了");
            return;
        }
        history.pop().undo();
    }
}

/**
 * 命令队列：命令先入队，再统一按序执行（排队执行能力的宿主）
 */
public class CommandQueue {

    private final Command[] buffer;
    private int size;

    public CommandQueue(int capacity) {
        buffer = new Command[capacity];
    }

    public void enqueue(Command command) {
        if (size == buffer.length) {
            throw new IllegalStateException("命令队列已满");
        }
        buffer[size++] = command;
    }

    /** 按先进先出的顺序依次执行队列中的所有命令 */
    public void executeAll() {
        for (int i = 0; i < size; i++) {
            buffer[i].execute();
        }
    }
}
```

客户端把各角色串起来，依次验证执行、撤销、排队三件事：

```java
public class CommandDemo {

    public static void main(String[] args) {
        TextEditor editor = new TextEditor();
        CommandHistory history = new CommandHistory();

        // 1. 依次执行三条追加命令
        history.execute(new AppendCommand(editor, "Hello, "));
        history.execute(new AppendCommand(editor, "Command "));
        history.execute(new AppendCommand(editor, "Pattern!"));

        // 2. 连续撤销两条
        history.undo();
        history.undo();

        // 3. 删除命令与撤销
        history.execute(new DeleteCommand(editor, 7));
        history.undo();

        // 4. 命令排队执行：命令先入队，再统一执行
        CommandQueue queue = new CommandQueue(3);
        queue.enqueue(new AppendCommand(editor, " Java "));
        queue.enqueue(new AppendCommand(editor, "Command "));
        queue.enqueue(new DeleteCommand(editor, 8));
        queue.executeAll();
        System.out.println("最终文档：\"" + editor + "\"");
    }
}
```

运行输出：

```text
===== 1. 依次执行命令 =====
执行[追加]："Hello, " -> 文档："Hello, "
执行[追加]："Command " -> 文档："Hello, Command "
执行[追加]："Pattern!" -> 文档："Hello, Command Pattern!"
当前文档："Hello, Command Pattern!"

===== 2. 连续撤销（undo） =====
撤销[追加]："Pattern!" -> 文档："Hello, Command "
撤销[追加]："Command " -> 文档："Hello, "
当前文档："Hello, "

===== 3. 删除命令与撤销 =====
执行[删除7字符]："Hello, " -> 文档：""
当前文档：""
撤销[删除]："Hello, " -> 文档："Hello, "
当前文档："Hello, "

===== 4. 命令排队执行 =====
---- 开始批量执行队列中的 3 条命令 ----
执行[追加]：" Java " -> 文档："Hello,  Java "
执行[追加]："Command " -> 文档："Hello,  Java Command "
执行[删除8字符]："Command " -> 文档："Hello,  Java "
---- 队列执行完毕 ----
最终文档："Hello,  Java "
```

重点观察两处：撤销时文档精确回到执行前的状态（追加的逆是删除、删除的逆是写回快照）；排队段中命令在 `enqueue()` 时并未执行，直到 `executeAll()` 才按 FIFO 一次性消费——"调用被推迟"这件事肉眼可见。

## 优缺点分析

| 优点 | 说明 |
| ---- | ---- |
| 调用者与执行者彻底解耦 | Invoker 只面向 `Command` 接口，新增行为只需新增命令类，符合开闭原则 |
| 天然支持撤销/重做 | 命令对象自带"怎么做"与"怎么逆"，配合历史栈即可实现 Ctrl+Z |
| 请求可排队、可日志、可序列化 | "调用"升格为对象后获得存储与传递能力，是任务队列、事务日志的基础 |
| 命令可组合 | 多条命令可拼成宏命令（复合命令），一键批量回放 |

| 缺点 | 说明 |
| ---- | ---- |
| 类数量膨胀 | 每个操作一个命令类，操作多时类的数量急剧增长（lambda 可部分缓解） |
| 撤销实现复杂且状态开销大 | 复杂操作要么精心设计逆操作，要么保存大快照，内存与正确性都有成本 |
| 调试链路变长 | 行为分散在大量小命令对象里，出错时需要沿"调用者 → 命令 → 接收者"追查 |
| 简单场景显啰嗦 | 一对一的直接调用套上命令模式纯属过度设计 |

## 与其他模式的对比

| 对比项 | 命令 | 策略 | 职责链 |
| ---- | ---- | ---- | ---- |
| 封装的是什么 | 一个**请求/动作**（含参数与接收者） | 一种**算法**（完整策略可替换） | 一个**处理节点**（含判断与转发） |
| 关注点 | 请求的"何时/如何"被触发：排队、撤销、日志 | 算法的"用哪种"：运行时切换 | 请求的"归谁管"：沿链流动 |
| 参与者协作 | Invoker → Command → Receiver 一条龙 | Context 持有一个 Strategy 并委托 | 请求逐跳传递，命中即止 |
| 是否可回滚 | 支持（undo） | 不涉及 | 不涉及 |
| 典型实现 | `Runnable`、编辑器撤销、MQ 消息 | `Comparator`、支付渠道 | Servlet Filter、审批流 |

命令 vs 观察者：两者都实现"发起方不认识响应方"。区别在于**耦合拓扑**——命令是**点对点**：一个命令对象对应一个明确的接收者，调用者要求它被执行；观察者是**点对面**：事件发布后所有订阅者各自响应，发布方既不知道有谁订阅，也不关心是否有人处理。

命令 vs 备忘录：两者常配合实现撤销。命令负责记录"**做了什么操作**"并定义逆操作，轻量但要求每个操作都能可逆；备忘录负责记录"**当时的状态**"，撤销时整体还原，通用但状态体积大。复杂的编辑器往往混合使用：命令定义粒度与顺序，备忘录兜底不可逆操作。

## 实际业务应用案例

- **`Runnable` 与线程池**：`Runnable` 是 JDK 内置的最轻量命令接口——`execute()` 即 `run()`。提交给 `ExecutorService` 后，任务对象进入队列，由工作线程**稍后异步**消费执行；`ScheduledThreadPoolExecutor` 更是直接用命令队列实现延迟/周期执行。调用方与执行方在不同线程、不同时刻完成交接，全靠"请求即对象"。
- **GUI 操作与撤销/重做**：Swing 的 `javax.swing.Action` 把按钮/菜单/快捷键的触发统一为可配置的命令对象；IDE 与文本编辑器（如 IntelliJ、VS Code 的 undo stack）为每个用户操作生成一条命令压入历史栈，Ctrl+Z 弹栈逆放。Office 宏、Photoshop 动作则是命令序列的录制与回放。
- **事务与操作日志**：数据库的 WAL（Write-Ahead Log）把每个变更封装为日志记录（命令）顺序落盘，崩溃后**重放日志**即可恢复状态；CQRS 架构中"事件溯源（Event Sourcing）"同样把状态变化表达为不可变事件序列，当前状态 = 初始状态 + 事件回放——都是命令模式"记录请求、事后重放"思想的极致应用。
