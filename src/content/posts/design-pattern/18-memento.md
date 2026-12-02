---
slug: design-pattern-18-memento
title: 备忘录模式（Memento）
description: 在不破坏封装性的前提下捕获并保存对象内部状态，以便之后将该对象恢复到原状态。
published: 2025-12-28
updated: 2025-12-28
tags:
  - 设计模式
  - Java
category: 设计模式
draft: false
---

# 备忘录模式（Memento）

## 模式定义与核心概念

备忘录模式（Memento Pattern）是一种行为型设计模式，它在**不破坏封装性的前提下**，捕获一个对象的**内部状态**，并把这个状态**保存在该对象之外**；这样以后就可以将该对象**恢复到原先保存的状态**。

理解备忘录的三个关键词：

- **捕获状态**：把"某个时间点对象的完整内部状态"打包成一个快照对象（Memento）。
- **保存在外部**：快照由第三方（负责人 Caretaker）保管，原对象自己不持有历史——否则历史管理会污染业务类。
- **封装不破坏**：快照对外是"黑盒"——负责人只能存取它，不能查看/篡改其内容；只有原发器自己读得懂里面的字段。

现实类比：游戏存档。玩到某个关卡点一下"存档"（创建备忘录），存档文件放在外部（负责人），继续推进剧情，打输了就读档回到当时的状态——存档文件本身你不需要（也不能）手工编辑。又比如文字编辑器的撤销栈：每一次 `Ctrl+S` 生成一个版本，`Ctrl+Z` 取回上一个版本。

## 模式分类

备忘录模式属于 GoF 23 种设计模式中的**行为型模式**。

行为型模式关注的是**对象之间的职责分配与通信方式**，回答"对象之间如何交互、谁负责什么"。备忘录模式在行为上的贡献是：把"状态的保存"与"状态的恢复"这两个职责**从业务对象身上剥离出来**，同时用"窄接口"机制保证了剥离过程中封装性不被破坏。

行为型模式共 11 个：责任链、命令、解释器、迭代器、中介者、备忘录、观察者、状态、策略、模板方法、访问者。

## 设计意图

GoF 对备忘录模式的意图表述为：

> 在不破坏封装性的前提下，捕获一个对象的内部状态，并在该对象之外保存这个状态。这样以后就可以将该对象恢复到原先保存的状态。

换句话说，就是"**给我一份状态快照，但别让外人看懂它**"——既要能把对象内部细节搬出去存（将来还能原样搬回来），又不允许保管快照的第三方趁机绕过封装去读改这些细节。

## 解决的核心问题

- **撤销/回滚需要"存历史"**：编辑器撤销、事务回滚、游戏读档，都要求把对象拉回过去的某刻——但你不能为每个业务类都手写一份"保存历史"的代码。
- **直接 getter/setter 会破坏封装**：如果为了保存状态把所有内部字段都暴露成 public，外部就能任意篡改对象内部，违反封装原则。
- **历史管理不该污染业务类**：若让业务对象自己维护"历史版本列表"，撤销/重做逻辑会跟业务逻辑搅在一起，类迅速膨胀。
- **跨层传递状态**：状态可能需要持久化到磁盘、跨网络传输，必须以一个自包含、不可变的载体承载。

## 适用场景

- **编辑器撤销/重做（Undo/Redo）**：每次编辑动作产生一个快照压栈，`Ctrl+Z` 弹栈恢复——IDE、富文本编辑器、Photoshop 历史记录皆是如此。
- **游戏存档/读档**：把玩家角色的等级、金钱、位置打成一份存档文件，失败时读档重来。
- **数据库事务回滚**：事务修改数据前先记下旧值（undo log），失败时用日志把数据恢复到事务开始前。
- **工作流/审批流退回**：流程引擎在节点流转前保存上一节点状态，支持"退回到上一步"。
- **VM/容器快照**：虚拟机快照、K8s 副本回滚（`kubectl rollout undo`），本质都是"把系统某刻状态存起来以便回退"。
- **浏览器历史/会话恢复**：崩溃后恢复到关闭前的页面集合（把会话状态做成快照落盘）。

## 实现原理

备忘录模式的关键角色与协作机制：

| 角色              | 职责                                                            |
| --------------- | ------------------------------------------------------------- |
| Memento（备忘录）    | 原发器状态的快照：只存储数据、不可变、几乎不提供修改手段                                  |
| Originator（原发器） | 被保存/恢复的业务对象：负责 `createMemento()`（打快照）与 `restore(memento)`（还原） |
| Caretaker（负责人）  | 备忘录的保管者：持有/传递备忘录，但从不查看或修改其内容                                  |
| Client（客户端）     | 驱动流程：让原发器打快照、把快照交给负责人、之后决定恢复哪一份                               |

要点说明：

1. **双向窄化接口**：备忘录对负责人"窄接口"（只能原样存取，读不到内容），对原发器"宽接口"（能读能写）——Java 中常见做法是把 `Originator` 与 `Memento` 放同一包内，用包级私有方法实现宽接口。
2. **备忘录不可变**：字段 `final`、只提供 getter，一旦生成永不修改——保证快照在保管期间的真实性。
3. **职责分离**：原发器知道"什么算我的状态"，负责人知道"有哪些历史版本"，二者互不越界。
4. **多快照支持**：负责人用列表/栈存多个备忘录，即可支持"多级撤销""回到任意存档点"。
5. **成本提示**：每份快照都是完整状态副本，对象很大或快照很频繁时要注意内存开销（可用增量快照、写字时复制等手段优化）。

## UML 类图说明

```mermaid
classDiagram
    class MementoDemo {
        +main(args: String[]) void
    }
    class EditorState {
        <<Memento>>
        -content: String
        +EditorState(content: String)
        +getContent() String
    }
    class TextEditor {
        <<Originator>>
        -content: String
        +write(text: String) void
        +getContent() String
        +save() EditorState
        +restore(state: EditorState) void
    }
    class EditorHistory {
        <<Caretaker>>
        -checkpoints: List~EditorState~
        +addCheckpoint(state: EditorState) void
        +get(index: int) EditorState
        +size() int
    }

    TextEditor ..> EditorState : 创建 / 读取（宽接口）
    EditorHistory o-- EditorState : 保管多个存档点（窄接口，不读内容）
    MementoDemo ..> TextEditor : 驱动
    MementoDemo ..> EditorHistory : 驱动
```

逐角色解释：

- **`EditorState`（备忘录）**：保存文本内容的不可变快照，仅有一个只读 `getContent()`——负责人拿到它也改不了内容。
- **`TextEditor`（原发器）**：真正被编辑的业务对象。`save()` 负责把当前内容打包成 `EditorState`，`restore()` 负责把快照内容覆盖回来——"怎么存、怎么还原"只有它自己知道。
- **`EditorHistory`（负责人）**：按顺序维护多个存档点的列表，提供 `addCheckpoint()` 与 `get(index)`。它对快照内容的结构一无所知（也不需要知道），只是个历史账本。
- **`MementoDemo`（客户端）**：先让编辑器在几个时间点各存一份，随后按需要指定"恢复到第几份"——恢复逻辑被演示为可在任意存档点之间跳转。

## 代码示例解析

以"文本编辑器多存档点"为场景：演示保存两版内容后，从误写的第三版一路恢复到第二版、第一版，再跳回第二版。

**备忘录（Memento）**：不可变快照。

```java
/**
 * 备忘录（Memento）
 * 原发器状态的快照。只存储文本内容，不提供任何修改方法，
 * 是一个不可变对象，保证快照在被保管期间不被篡改。
 */
public class EditorState {
    /** 快照保存的文本内容（不可变） */
    private final String content;

    /** 只有构造时能写入内容，之后只读 */
    public EditorState(String content) {
        this.content = content;
    }

    /** 读取快照内容：只有 getter，没有 setter */
    public String getContent() {
        return content;
    }
}
```

**原发器（Originator）**：负责"打快照"与"还原"两个动作。

```java
/**
 * 原发器（Originator）
 * 需要被保存/恢复状态的对象：文本编辑器。
 */
public class TextEditor {
    /** 编辑器当前文本内容 */
    private String content = "";

    /** 修改文本（演示用：直接整体覆盖） */
    public void write(String text) {
        this.content = text;
        System.out.println("[编辑器] 当前内容：" + content);
    }

    /** 创建备忘录：把当前内容打包成一个不可变快照 */
    public EditorState save() {
        System.out.println("[编辑器] 保存存档点：" + content);
        return new EditorState(content);
    }

    /** 从备忘录恢复状态：用快照内容覆盖当前内容 */
    public void restore(EditorState state) {
        this.content = state.getContent();
        System.out.println("[编辑器] 恢复到存档点：" + content);
    }
}
```

**负责人（Caretaker）与客户端**：

```java
import java.util.ArrayList;
import java.util.List;

/**
 * 负责人（Caretaker）
 * 备忘录的保管者：维护多个存档点的历史列表，
 * 但从不查看或修改备忘录的内容，只负责存取。
 */
public class EditorHistory {
    /** 按保存顺序排列的存档点历史 */
    private final List<EditorState> checkpoints = new ArrayList<>();

    /** 新增一个存档点 */
    public void addCheckpoint(EditorState state) {
        checkpoints.add(state);
    }

    /** 取出指定下标的存档点（下标从 0 开始） */
    public EditorState get(int index) {
        return checkpoints.get(index);
    }

    /** 当前存档点数量 */
    public int size() {
        return checkpoints.size();
    }
}

/**
 * 客户端测试类：编辑器在三个时间点各保存一个存档点，
 * 随后先恢复到第二个存档点，再恢复到第一个存档点。
 */
public class MementoDemo {
    public static void main(String[] args) {
        TextEditor editor = new TextEditor();
        EditorHistory history = new EditorHistory();

        editor.write("第一版：Hello, Memento!");
        history.addCheckpoint(editor.save());      // 存档点 0

        editor.write("第二版：Hello, Design Patterns!");
        history.addCheckpoint(editor.save());      // 存档点 1

        editor.write("第三版：这行字马上会被撤销……");  // 不保存，模拟误操作

        System.out.println("----------------------------------------");

        editor.restore(history.get(1));            // 恢复到第二版
        editor.restore(history.get(0));            // 恢复到第一版
        editor.restore(history.get(1));            // 也可以“redo”：再回到第二版
    }
}
```

运行输出（节选）：

```text
[编辑器] 当前内容：第一版：Hello, Memento!
[编辑器] 保存存档点：第一版：Hello, Memento!
[编辑器] 当前内容：第三版：这行字马上会被撤销……
----------------------------------------
[编辑器] 恢复到存档点：第二版：Hello, Design Patterns!
[编辑器] 恢复到存档点：第一版：Hello, Memento!
```

解析：

- **封装不破坏**：`TextEditor.content` 是私有字段，外部想保存它的状态，不需要把它 public 出去——`save()`/`restore()` 是原发器自己暴露的窄通道。
- **备忘录不可变**：`EditorState` 只有 final 字段 + getter，负责人 `EditorHistory` 虽然持有所有快照，却**读不出也改不了内部任何字段结构**，只是按顺序保管。
- **多存档点**：负责人用 `List` 保存快照，客户端可以恢复到任意下标——这就是"多级撤销""跳回任意历史版本"的实现雏形。
- **职责彻底分离**：编辑器类里没有一行"历史管理"代码；历史类里也没有一行"业务"代码；两者只通过 `EditorState` 这张快照耦合。

## 优缺点分析

优点：

1. **保持封装完整**：把"内部状态保存"职责抽出对象外部的同时，无需暴露内部字段——这是备忘录相对"直接字段拷贝"的根本优势。
2. **职责分离清晰**：原发器管业务、负责人管历史，撤销/回滚逻辑可独立演进，不污染业务类。
3. **支持多版本恢复**：配合列表/栈即可实现多级撤销、redo、任意存档点跳转。

缺点：

1. **内存开销大**：每份备忘录都是一次完整状态副本，状态庞大或快照频繁时内存消耗显著（需考虑增量快照、频率控制）。
2. **维护成本**：原发器新增字段时，备忘录的快照/还原逻辑必须同步扩展，字段多了容易出现"漏存某个字段"的隐性 Bug。
3. **间接层带来的理解成本**：宽/窄接口在不同语言里实现方式各异（包私有、内部类、闭包），初次阅读代码的人往往需要一点上下文才能看懂"谁有权看备忘录内容"。

## 与其他模式的对比

| 对比项 | 备忘录模式 | 命令模式 | 原型模式 |
| ---- | ---- | ---- | ---- |
| 意图 | 保存**状态快照**，支持恢复 | 把**请求本身**封装成对象，支持撤销/排队 | 通过**克隆**快速复制对象 |
| 撤销的实现方式 | 直接"取回旧状态"覆盖回去（快照回滚） | 反向执行命令（`undo()` 逆操作补偿） | 不负责撤销，只负责创建副本 |
| 状态数据归属 | 存在备忘录里，由负责人保管 | 存在命令对象里（含原发器引用/参数） | 副本即新对象，与本体独立 |
| 性能特征 | 简单直接，但完整快照可能较大 | 通常更省内存（只记增量/参数），但每个命令都要写逆操作 | 取决于克隆深度（浅/深拷贝） |

其他相关区别：

- **备忘录 vs 命令**：两者都常用于撤销，但实现思路不同——备忘录"存快照、整体恢复"，命令"记录操作、反向补偿"。大状态+少量改动适合命令式（如只记修改的 SQL）；小状态+改动频繁适合备忘录式（如文本编辑器整段覆盖）。
- **备忘录 vs 原型**：备忘录与原型都会"复制数据"，但备忘录的复制是为了"以后还原"，原型的复制是为了"以此为基础创建新对象"；两者意图不同，不可互替。

## 实际业务应用案例

1. **游戏存档/读档**：把角色等级、金钱、任务进度、地图位置打包成一份 SaveFile，失败或退出时读档回到存档点；RPG、开放世界游戏的存档系统几乎都是备忘录的直译。
2. **文本编辑器撤销/重做**：IDE 与富文本编辑器每次修改前把文档状态（或增量）压入历史栈，`Ctrl+Z` 弹栈恢复——配合栈结构天然支持多级撤销与重做。
3. **数据库事务回滚**：InnoDB 的 undo log 在修改行数据前记下旧值，事务失败时通过回滚日志把数据页恢复到事务前的状态——本质是引擎在"业务对象之外"保管的系列化状态快照。
4. **JDK 中的 `java.util.Date` 序列化 / `Serializable`**：把对象状态序列化成字节流外部保存（磁盘/网络），之后反序列化"恢复对象"，是备忘录思想在持久化场景的典型变体。
