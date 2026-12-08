---
slug: ai-collaborative-development-specifications
title: AI协作开发规范
description: 了解 SDD、ADD 和 TDD 的选用场景，以 GitHub Spec Kit、项目内 ADD Skill 和 Superpowers 演示从规格、资产变更到测试与验收的协作过程。
published: 2026-10-17
tags:
  - AI
  - AI 编程
  - SDD
  - ADD
  - TDD
category: 软件工程
draft: false
---

一个「取消导出」按钮，为什么还要读后台任务的代码？**SDD 规格驱动开发**明确用户何时能取消、如何验收。**ADD 资产驱动开发**提供现有状态流转、共享组件和工程约束。**TDD 测试驱动开发**把下一项行为写成测试，用测试结果推动实现和重构。

## SDD 规格驱动开发怎么做？

SDD（Spec-Driven Development）让经过评审的规格驱动设计、实现和验收。以取消导出为例，「支持取消」还需要展开为可观察的行为，例如「本人处于排队中的导出任务可以取消，已开始执行时返回状态冲突」。GitHub Spec Kit 将这套做法组织成规格、计划、任务和实现四个阶段。 [GitHub Spec Kit 实践介绍](https://github.blog/ai-and-ml/generative-ai/spec-driven-development-with-ai-get-started-with-a-new-open-source-toolkit/)

| 步骤    | 产物         | 要回答的问题                     |
| ----- | ---------- | -------------------------- |
| 定义规格  | `spec.md`  | 谁可以操作？允许哪些状态？失败时怎么响应？如何验收？ |
| 制订计划  | `plan.md`  | 接口、状态流转、并发和兼容性如何处理？        |
| 拆分任务  | `tasks.md` | 每个任务对应哪些验收条件？依赖什么？         |
| 实现与验证 | 代码、测试、运行记录 | 每项验收条件由哪个用例验证？执行结果是什么？     |

规格可以用 `AC-01` 之类的编号标识验收条件。产品、研发和测试先确认业务边界，AI 可以协助起草规格、拆分任务和补充用例。开发中发现需求有歧义时，先确认决策，再同步更新规格、计划和受影响的测试。单点变更可以把这几个部分放在一份文件里。

## ADD 资产驱动开发如何组织存量知识？

<a href="/downloads/skills.rar" download="skills.rar">下载 Skills</a>

这里的 ADD（Asset-Driven Development）采用荣耀团队在 AICon 公开介绍的实践。它把仓库内反复用到的技术约束和业务知识维护为两层资产，与代码同仓管理，并通过索引定位实现。 [荣耀 ADD 公开分享提纲](https://aicon.infoq.cn/2026/beijing/speaker/10874)

| 资产              | 内容                               | 报表导出示例                                 |
| --------------- | -------------------------------- | -------------------------------------- |
| Framework 层技术宪法 | 跨功能适用的技术约束，按 Web、数据访问、消息等领域维护    | 统一错误响应格式，任务状态写入使用带原状态条件的更新             |
| Endpoint 层四件套   | 从 API、消息消费或定时任务等入口梳理时序、规则、不变量和索引 | 描述导出任务如何被取走执行，记录任务归属和状态规则，索引到具体类、方法及测试 |

Endpoint 四件套的**时序**描述调用步骤和副作用，**规则**描述每个分支的条件与结果，**不变量**描述各入口和异常路径都必须遵守的约束，**索引**把这些描述连到接口、代码、数据和回归测试。比如「只有抢到 `QUEUED → RUNNING` 状态转换的 worker 才能开始导出」可以同时关联 `ExportWorker#claim` 和并发测试。稳定的模块路径与类名、方法名可以作为代码锚点，便于跨版本定位。

ADD 的三类工作流分别用于**工程初始化、端点梳理和日常开发**。单次需求依次经过资产检索、影响分析、资产变更评审、代码实现和双向校验，并归档各阶段产物。检索从相关端点及其共享依赖入手。资产由代码、契约和测试提供证据，历史规则的业务理由由熟悉领域的人确认。 [荣耀 ADD 工作流](https://aicon.infoq.cn/2026/beijing/speaker/10874) · [InfoQ 存量系统实践回顾](https://www.infoq.cn/article/tuGDftFkQW34dzqhZhYF)


## TDD 测试驱动开发怎么做？

TDD（Test-Driven Development）以一个小行为为单位，反复执行「红灯 → 绿灯 → 重构」。先列出测试场景，每次挑一个用例完成一轮。比如取消导出的场景可以从「取消排队中任务」起步，再覆盖重复取消、正在运行和任务归属。 [Martin Fowler 的 TDD 指南](https://martinfowler.com/bliki/TestDrivenDevelopment.html)

1. **红灯（Red）**。先写一个表达预期行为的自动化测试，运行并确认它因目标行为缺失而失败。环境或测试数据有问题时，先修好测试条件。
2. **绿灯（Green）**。写满足当前用例的最小实现，同时运行已有相关用例，确认新行为和历史行为都能通过。
3. **重构（Refactor）**。在测试通过的前提下调整代码结构，例如改善命名或消除重复。重新运行测试，确认可观察行为保持一致。

测试优先断言外部可见的结果，例如响应、任务状态和导出是否启动。用单元测试快速验证业务分支，用数据库集成测试验证事务与原子更新，用 API 测试验证调用方看到的契约。 [Agile Alliance 的 TDD 说明](https://agilealliance.org/glossary/tdd/)

## SDD、ADD 和 TDD 分别解决什么问题？

| 维度     | SDD 规格驱动开发            | ADD 资产驱动开发                         | TDD 测试驱动开发             |
| ------ | --------------------- | ---------------------------------- | ---------------------- |
| 核心问题   | 这次需求要交付什么行为？          | 变更会影响现有系统的哪些规则和依赖？                 | 下一个小行为怎样验证，再怎样实现？      |
| 开发输入   | 需求目标、范围、约束和验收条件       | Framework 约束、Endpoint 资产、代码锚点和既有测试 | 当前要实现的行为、可运行的测试环境      |
| 主要产物   | 变更规格、技术计划、任务和验收证据     | 可持续维护的工程资产、影响分析和资产变更记录             | 可执行的回归测试及通过测试的实现       |
| 优先采用场景 | 需求边界模糊、协作角色多、验收口径容易分歧 | 存量系统复杂、共享依赖多、历史规则难以定位              | 业务分支多、规则可明确断言、需要快速验证改动 |

先用 SDD 明确「主动取消」的验收条件，再用 ADD 找出与取消争用同一状态的 worker，并评审资产变更。实现时，用 TDD 逐条验证取消成功、幂等和状态冲突。遇到规则冲突时，把旧规则、期望行为与受影响的调用方一起提交评审。合入后，变更规格保存本次决策，端点资产反映当前行为，自动化测试用于后续回归。

## 平时遇到的情况，怎么用？

| 平时遇到的情况 | 怎么用 |
| --- | --- |
| 改文案、调样式，改动范围明确 | 直接改，做一次针对性验证。 |
| 修一个能稳定复现的 Bug，比如金额取整错误 | **用 TDD**。先写一个能复现问题的测试，确认失败，再修复并运行相关回归测试。 |
| 做一个新功能，产品和开发对边界理解不同 | **先用 SDD**。用几条验收条件把行为定下来，再对关键业务规则用 TDD。 |
| 排查老系统，想知道一个字段或状态被哪些地方使用 | **用 ADD**。从接口、消息或定时任务入口梳理调用和规则，把结论关联到代码和测试。 |
| 改存量系统的核心功能，涉及共享状态、并发或多个调用方 | **三种一起用**。用 SDD 定义目标行为，用 ADD 查清影响范围，用 TDD 逐步实现关键规则。 |

## 三种方法对应 Skill

### SDD 使用 GitHub Spec Kit

在业务仓库初始化 Spec Kit 时，选择对应的 AI 工具集成。把需求目标、用户场景、范围和已知规则交给 `speckit-specify` 生成 `spec.md`。规格有歧义时用 `speckit-clarify` 补齐。随后用 `speckit-plan` 形成技术方案，用 `speckit-tasks` 把方案拆成关联验收条件的任务。准备就绪后，可以用 `speckit-implement` 按所选任务范围实现。 [Spec Kit 工具集成](https://github.github.io/spec-kit/integrations/) · [Spec Kit 工作流](https://github.github.io/spec-kit/reference/agentic-sdd.html)

### ADD 使用项目内的三个 Skill

| Skill                     | 什么时候用              | 交给 AI 的材料                              | 主要产物                          |
| ------------------------- | ------------------ | -------------------------------------- | ----------------------------- |
| `project-asset-bootstrap` | 首次整理工程资产           | 仓库根目录、扫描范围、工程约定和现有架构资料                 | `framework/` 工程基线和端点建模所需的项目配置 |
| `endpoint-modeling`       | 为已有业务入口建立或补齐资产     | 端点名、触发方式、入口代码锚点和范围。已有相似端点可作为参考         | 端点索引、时序、规则和不变量。相关共享索引和契约随建模更新 |
| `endpoint-development`    | 基于资产新增端点、修改功能或修复缺陷 | 已确认的需求或 `spec.md`、目标端点、变更类型。可附需求编号用于归档 | 影响分析、资产变更、代码改动和双向校验记录，按需求归档   |

已有可用的工程基线和端点四件套时，可以从 `endpoint-development` 开始。需要补齐已有端点的四件套时，向 `endpoint-modeling` 提供入口并选择语义建模。参考项目把端点四件套放在 `endpoints/<端点>/`，用 `shared-components.md` 定位跨端点复用的代码锚点，并集中维护 API、数据与事件契约。

标准开发流程依次记录资产检索、影响分析、资产先行变更、代码实现和双向校验。资产检索先读工程约束、目标端点及共享索引。影响分析记录会波及的入口、契约和测试。确认资产变更后进入实现，最后把需求和五阶段记录归档到 `tasks/`。

### TDD 使用 Superpowers 的 `test-driven-development`

按 Superpowers 的上游说明为当前工具启用插件或加载该 Skill。提供一条可断言的行为、相关代码和已有测试，要求 AI 沿用项目的测试框架。交付时检查红灯的实际失败原因、绿灯的运行结果、重构后的回归结果。需要验证数据库事务或并发时，把真实的集成测试环境及执行命令一并交给 AI。 [Superpowers 上游安装说明](https://github.com/obra/superpowers#installation) · [TDD Skill 源码](https://github.com/obra/superpowers/blob/main/skills/test-driven-development/SKILL.md)

## 实战：用三种 Skill 修改报表导出取消接口

假设 `POST /export-jobs/{id}/cancel` 已支持取消排队任务。这次把本人任务处于 `RUNNING` 时的响应明确为 `409`，并补充取消操作与后台领取互斥的回归验证。路径、类名和需求编号均为示例。

### 1. 用 `speckit-specify` 确定验收条件

```text
请用 speckit-specify 为报表导出取消接口起草规格。
用户取消本人处于 RUNNING 的任务，接口返回 409，任务状态仍为 RUNNING。
本人处于 QUEUED 的任务可以取消，取消与 worker 领取竞争时只有一种状态转换能成功。
请分别写出状态冲突、排队取消和并发竞争的验收条件，标注需要确认的业务规则。
```

评审 `spec.md` 后，记下本例的三条验收编号。`AC-01` 对应运行中返回 `409`，`AC-02` 对应排队任务可取消，`AC-03` 对应并发状态转换互斥。把确认后的规格交给 ADD。

### 2. 用 ADD 定位改动并评审资产

先确认业务仓库已有 `framework/` 和 `endpoints/export-job-cancel/`。首次接入或资产缺失时，按需使用下面两条提示。已有可用资产时，从 `endpoint-development` 开始。

- **首次接入**。请读取 `/project-asset-bootstrap/SKILL.md`，以当前仓库为 `project_root`，整理接口响应、数据访问和后台任务相关的工程约定，生成 `framework/` 基线并汇报校验结果。
- **已有入口缺少四件套**。请读取 `/endpoint-modeling/SKILL.md`，选择语义建模。端点名为 `export-job-cancel`，入口锚点为 `ExportJobController#cancel`，触发接口为 `POST /export-jobs/{id}/cancel`。请生成四件套并记录共享状态更新方法。

```text
请读取 /endpoint-development/SKILL.md，并按其流程处理。
需求编号 REQ-EXPORT-01，需求说明见已确认的 spec.md。
target_endpoints 为 export-job-cancel，change_scope 为 modify。
请从端点索引和 shared-components.md 定位取消与领取共同依赖的状态更新逻辑，
核对错误响应契约和已有回归测试，记录影响范围并提交资产差异供评审。
```

评审 `02-impact-analysis.md` 是否覆盖 `ExportWorker#claim`，以及 `03-asset-changes.md` 是否记录了 `409` 契约与状态互斥约束。资产差异确认后，把受影响的锚点和契约交给 `speckit-plan` 和 `speckit-tasks`，在任务里写清对应的验收编号、测试类型和实现范围。

### 3. 在 ADD 实现阶段使用 TDD Skill

```text
请在 endpoint-development 的代码实现阶段使用 test-driven-development。
本轮处理 AC-01。先用项目的测试框架断言取消本人 RUNNING 任务返回 409，
并断言持久化状态仍为 RUNNING。运行测试，记录失败的原因。
再按已确认的资产差异做最小实现，重跑新用例和排队取消回归测试。
若调整了结构，请再次运行相关测试，并记录实际命令和结果。
```

评审时核对红灯是否来自 `409` 行为缺失，绿灯是否覆盖响应和持久化状态。再为 `AC-03` 使用数据库集成测试，分别让取消和领取先完成状态转换，验证只有获准领取时才启动导出。把代码差异与验收编号关联到 `04-code-changes.md`。

### 4. 用 ADD 核对交付物

```text
请继续 endpoint-development 的双向校验。
按验收编号核对 spec.md、端点资产、代码锚点和测试结果。
从代码差异反查受影响的时序、规则、不变量、索引及 API 契约。
将实际构建和测试命令、结果及待验证项写入 05-verification.md。
```

完成后，`spec.md` 保留本次验收口径，端点资产记录已合入的行为，`tasks/` 下的归档可追溯到资产差异、代码和测试证据。


