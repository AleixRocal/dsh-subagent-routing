<p align="center">
  <img src="assets/icon.svg" width="72" height="72" alt="插件图标：三个级别连接到同一条路由">
</p>

# dsh-subagent-routing

<p align="center">
  <a href="README.md">English</a> ·
  <a href="README.ca.md">Català</a> ·
  <a href="README.zh.md"><b>中文</b></a>
</p>

<p align="center">
  <a href="https://github.com/AleixRocal/dsh-subagent-routing/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/AleixRocal/dsh-subagent-routing/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/AleixRocal/dsh-subagent-routing/releases"><img alt="Latest release" src="https://img.shields.io/github/v/release/AleixRocal/dsh-subagent-routing?sort=semver&label=release&display_name=tag"></a>
  <a href="https://www.npmjs.com/package/dsh-subagent-routing"><img alt="npm package" src="https://img.shields.io/npm/v/dsh-subagent-routing"></a>
  <a href="https://www.npmjs.com/package/dsh-subagent-routing"><img alt="npm downloads per week" src="https://img.shields.io/npm/dw/dsh-subagent-routing"></a>
  <a href="https://www.npmjs.com/package/dsh-subagent-routing"><img alt="每月下载" src="https://img.shields.io/npm/dm/dsh-subagent-routing"></a>
  <a href="https://github.com/AleixRocal/dsh-subagent-routing/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/AleixRocal/dsh-subagent-routing"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/github/license/AleixRocal/dsh-subagent-routing"></a>
  <img alt="Node 22 or higher" src="https://img.shields.io/badge/node-%E2%89%A522-339933?logo=nodedotjs&logoColor=white">
  <img alt="DeepSeek Harness plugin" src="https://img.shields.io/static/v1?label=DSH&message=plugin&color=8957e5">
</p>

<p align="center"><b>为每个子代理选择用哪个模型运行，并确认会话允许这么做。</b></p>

插件在同一张路由表之上提供三个入口，外加一个用于编辑它的页面：

- **`dsh-subagent-driven` skill**，由插件提供，其中的路由表根据实时配置生成。
- **`/dsh-subagent-routing`**，用于查看状态、列出预设、按供应商目录校验路由，以及固定某个级别。
- **`subagent_route` 工具**，返回某类任务配置好的路由；会话授权是单独检查的。
- **配置页面**位于 *Settings → Plugins*，用于修改三个级别、预设与开关，并把路由表应用到子代理 gate。

同一条路由正是要传给每个 Agent Teams 成员的东西：没有显式的 `provider`/`model` 时，成员会继承父级的模型。

![路由流程](docs/images/zh/routing-flow.png)

<sub>**流程图**（为本 README 绘制，不是应用截图）：任务类型进入 `subagent_route`，返回级别、`provider/model` 与 `permitted`；路由再传给 `subagent`/`subagent_fork` 或每个 Agent Teams 成员。可编辑源文件：`docs/screenshots/src/zh/routing-flow.html`。</sub>

> **English:** a routing table for DSH subagents. Every task kind resolves to a level and a `provider/model` route; the plugin serves that table as a skill, a slash command and a `subagent_route` tool, and tells you whether the session's subagent gate allows the route.

如果你把工作委派给子代理（或一个 Agent Teams 团队），并且希望成本遵循 *plan strong, implement cheap, review strong* 的规则、无需在每次调用中重复模型，那么这个插件就是那张表与那个控制点：决策只做一次，从实时配置读取，并抵达 agent。

## 安装

### 从源码安装（当前唯一可用的方式）

```bash
git clone https://github.com/AleixRocal/dsh-subagent-routing.git
# Linux 与 macOS
dsh plugin --profile <配置档> add link:/路径/到/clone
# Windows
dsh plugin --profile <配置档> add link:C:/Users/<用户>/pluguins_dsh/dsh-subagent-routing
```

`dsh plugin` 会在配置档目录内把参数传给 pnpm，因此 `link:` 说明符会留下一个指向该 checkout 的依赖：代码改动无需重新安装即可看到。确认 bundle 已列入配置档的 `dsh.profile.bundles`（如果没有，请把 `dsh-subagent-routing` 加进去），然后打开一个**新会话**，让它重新组合并显示该命令、skill 与页面。

### 从 npm 安装

该包以 [`dsh-subagent-routing`](https://www.npmjs.com/package/dsh-subagent-routing) 发布：

```bash
dsh plugin --profile <配置档> add dsh-subagent-routing
```

确认 bundle 已列入配置档的 `dsh.profile.bundles`（如果没有，请把 `dsh-subagent-routing` 加进去），然后打开一个**新会话**，让它重新组合并显示该命令、skill 与页面。

### 从市场安装

插件已收录进 DSH 市场目录，因此会出现在 *Settings → Plugins → Discover* 中：搜索 `dsh-subagent-routing` 并从那里安装。目录条目从 npm 解析版本，所以 Discover 始终提供已发布的版本。

需要具备 `skills`、`commands` 与 `webServer` 服务的 DSH（若有 `tools`，还会加入 `subagent_route` 工具），以及 Node ≥ 22。插件没有运行时依赖。

## 路由表

| 任务类型（`kind`） | 包含什么 | 级别 | 路由 |
|---|---|---|---|
| `explore` | 探索仓库、搜索、阅读 | `flash` | `opencode-go/deepseek-v4.1-flash` |
| `implement` | 范围有限的机械式编辑 | `flash` | `opencode-go/deepseek-v4.1-flash` |
| `test` | 编写或修复测试 | `flash` | `opencode-go/deepseek-v4.1-flash` |
| `refactor` | 多文件重构 | `strong` | `opencode-go/deepseek-v4-pro` |
| `debug` | 细微的 bug 或未知原因 | `strong` | `opencode-go/deepseek-v4-pro` |
| `plan` | 规划与设计 | `strong` | `opencode-go/deepseek-v4-pro` |
| `review` | diff 审查或关键决策 | `premium` | `opencode-go/kimi-k3` |
| `migrate` | 高风险迁移或第二意见 | `premium` | `opencode-go/kimi-k3` |

以及三个级别：

| 级别 | 模型 | 成本 | 用途 |
|---|---|---|---|
| `flash` | DeepSeek V4.1 Flash | 低 / 走量 | 探索、简单编辑、测试、样板代码 |
| `strong` | DeepSeek V4 Pro | 中 | 重构、细微 bug、规划 |
| `premium` | Kimi K3 | 高 / 精选 | 终审、第二意见、卡住的问题 |

这是**默认**配置（即 `cordis.patch.yml` 中的那份）。真正生效的是实时配置：改动某个级别会改变所有使用该级别的 `kind` 的路由，而 skill 中的路由表会在 skill 加载时重新生成。

## 自定义级别与角色

除三个固定级别外，你还可以声明**自定义级别**（`customLevels`）与指向它们的**命名角色**（`roles`）。这是两个有序映射，与按任务类型的预设分开：

- `customLevels` — *名称 → `provider/model`* 映射：在惯用的三个级别（`flash`/`strong`/`premium`）之外新增的级别；它们不能删除也不能重命名（但可以改路由）。
- `roles` — *角色名 → 级别名* 映射：一个用于选择路由预设的名称。被引用的级别可以是三个固定级别之一，也可以是自定义级别。

`subagent_route` 工具接受 `kind` **或** `role`（不能同时给两者）：给出 `role` 时，它把角色解析为其级别并返回路由。两个区块都以**整体替换**方式保存：省略某个键会删除该条目，空映射 `{}` 会删除整个区块——删除在重启后依然存在，即使 `cordis.patch.yml` 声明了同一个键。任何会导致角色指向不存在的级别（`dangling-level-reference`）、删除仍被角色引用的级别（`level-in-use`）、使用不安全或保留名称（`invalid-name`）、与固定级别/`kind` 冲突，或路由格式错误（`malformed-route`）的编辑，API 都会以 `400` 和错误列表（`invalid`）拒绝。级别名与角色名以小写字母开头，最多 64 个字符：小写字母、数字、连字符和下划线；`__proto__` 及其同类被排除在外。

## 配置

![插件配置页面](docs/images/zh/settings-panel.png)

<sub>**组件渲染图，不是运行中应用的截图：**图形来自 `lib/client.js` 的真实 CSS 与文本，数值取自配置档中声明的值。源文件：`docs/screenshots/src/zh/settings-panel.html`。</sub>

| 控件 | 作用 |
|---|---|
| 各层级路由 | `flash` / `strong` / `premium` 各级别使用的模型，形式为 `provider/model` |
| 自定义层级 | 添加名称与路由、修改路由，或在没有任何角色使用时删除该级别 |
| 角色 | 添加名称、选择固定或自定义级别、更改级别，或删除角色 |
| 各任务类型的预设 | 探索、实现、测试、重构、调试、规划、审查与迁移分别对应哪个级别 |
| 向 skill、命令和工具提供路由表 | skill、命令与工具是返回该路由表，还是保持中性 |
| 在 skill 内生成路由表 | skill 是否在加载时嵌入生成的路由表 |
| 允许写入模型 gate | *应用到 gate* 按钮能否改动配置档的子代理策略 |

路由选择器保留目录中的所有模型，并接受手写的路由，包括带斜杠的 id（`custom/org/model`）。删除正在使用的级别之前，请先重新分配或删除相关角色。*保存* 会持久化这两个完整映射；*应用到 gate* 会包含固定路由与自定义路由，且不重复。按任务类型的预设仍只指向三个固定级别。

更改会以用户覆盖的形式保存在 `~/.local/state/dsh-subagent-routing/settings.json` 中，覆盖 `cordis.patch.yml` 中声明的 `config`。*丢弃我的更改* 按钮会删除该文件。目录可以通过 `DSH_SUBAGENT_ROUTING_STATE` 修改。

保存以原子方式替换配置文件。如果写入或替换失败，会保留原有内容，API/命令返回错误，页面不会宣称「已保存」。失败的 reset 同样返回错误。只有 `ENOENT` 会初始化空配置：读取错误（`EACCES`、`EIO`）、文件位置上是一个目录、无效 JSON，或不是对象的 JSON 值，都会阻止读取与合并，而不会覆盖未知数据。没有 patch 的显式 reset 可以删除损坏的文件；带 patch 的 reset 需要先恢复之前的状态。

`verify` 会区分被宣告的路由（`✓`）、不在已宣告目录中的模型（`✗`，不排除精确查找的可能），以及无法校验的供应商/目录（`?`）。这些结果都不证明会话权限。

### 命令

```text
/dsh-subagent-routing — 子代理路由状态
  （无参数）           当前状态
  presets            任务 → 级别 → 路由表
  verify             按实时目录校验固定路由与自定义路由
  set <级别> <路由>    把 flash|strong|premium 固定为 provider/model
  role <名称> <级别>   把一个角色固定到已存在的级别
  gate               子代理 gate 的状态以及如何修改
  reset              丢弃我的覆盖
```

使用默认配置、且 gate 允许全部三条路由时的输出示例：

```text
$ /dsh-subagent-routing
路由: 已启用
  flash    opencode-go/deepseek-v4.1-flash
  strong   opencode-go/deepseek-v4-pro
  premium  opencode-go/kimi-k3
子代理 gate: 已启用 · 3 条路由: opencode-go/deepseek-v4.1-flash, opencode-go/deepseek-v4-pro, opencode-go/kimi-k3
Presets: explore=flash implement=flash test=flash refactor=strong debug=strong plan=strong review=premium migrate=premium
```

```text
$ /dsh-subagent-routing presets
任务        级别     路由
  explore    flash    opencode-go/deepseek-v4.1-flash
  implement  flash    opencode-go/deepseek-v4.1-flash
  test       flash    opencode-go/deepseek-v4.1-flash
  refactor   strong   opencode-go/deepseek-v4-pro
  debug      strong   opencode-go/deepseek-v4-pro
  plan       strong   opencode-go/deepseek-v4-pro
  review     premium  opencode-go/kimi-k3
  migrate    premium  opencode-go/kimi-k3
```

## 子代理 gate

![子代理 gate 如何被读取](docs/images/zh/gate-read.png)

<sub>**gate 示意图**（为本 README 绘制，不是应用截图）：四个读取面、每个取值的含义，以及写入路径。源文件：`docs/screenshots/src/zh/gate-read.html`。</sub>

路由存在与会话允许它是两回事。决定后者的是 `subagent-model-selection` 策略（`{ enabled, allowedModels }`），它是另一个插件的一行配置：

- 如果被停用，子代理只能用父级的模型运行。
- 如果被启用，只能使用它枚举出的路由。
- 如果在该配置档中无法读取，插件会说明这一点，而不是猜测：`permitted: "unknown"`。
- **gate 改动只影响新会话。**页面会提醒这一点，`/dsh-subagent-routing gate` 也会解释。

插件通过四个途径读取 gate，从最可靠到最不可靠：settings 注册表（其中命名空间是**行 id**，不是插件名）、实时服务 `subagentModelSelection`、配置编辑器的扁平行列表，最后是对 loader 树的宽容遍历。*读取自：* 一行用不同标签区分这四个读取面（`settings 注册表`、`实时服务`、`组合行` 和 `loader 树`）。当 *允许写入 gate* 启用时，*应用到 gate* 按钮会通过配置档的配置编辑器保存它；如果配置档没有编辑器，页面会报告原因，且不会手工改动任何配置档文件。

```text
$ /dsh-subagent-routing gate
子代理 gate: 已启用 · 3 条路由: opencode-go/deepseek-v4.1-flash, opencode-go/deepseek-v4-pro, opencode-go/kimi-k3
读取自: 配置档的 settings 注册表
此路由表想要的路由: opencode-go/deepseek-v4.1-flash, opencode-go/deepseek-v4-pro, opencode-go/kimi-k3
请到 Settings → Plugins → Plugin configuration → Subagent 修改，或启用「manageGate」并从本插件页面操作。
gate 改动应用于新会话。
```

*读取自：* 一行说明四个读取面中哪一个做出了回应。如果都没有回应，gate 会显示为 *在此配置档中不可读*，页面还会列出存在哪些服务，让下一步显而易见。

## Agent Teams

![Agent Teams：每个成员的路由](docs/images/zh/agent-teams.png)

<sub>**继承示意图**（为本 README 绘制，不是应用截图）：没有显式 `provider`/`model` 的成员会继承父级路由，即使路由表写着别的。源文件：`docs/screenshots/src/zh/agent-teams.html`。</sub>

如果 Agent Teams 成员没有收到显式模型，它会**继承父级路由**：创建团队不会查询这张表。要让路由真正生效，需要两步：

1. 用该成员的工作类型向 `subagent_route` 请求路由。
2. 把显式的 `provider` 和 `model` 传给 `agent_teams_add_member`，或传给每个 `plan.members`（如果团队是按计划创建的话）。

| 成员常见角色 | 工作类型（`kind`） | 级别 |
|---|---|---|
| 探索者、调查者 | `explore` | `flash` |
| 实现者、修复者 | `implement` | `flash` |
| 编写或修复测试的人 | `test` | `flash` |
| 计划设计者 | `plan` | `strong` |
| 细微 bug 的调试者 | `debug` | `strong` |
| 审查者、第二意见 | `review` | `premium` |

如果 `subagent_route` 返回 `permitted: "unknown"`，请查阅 `list_subagent_models` 以确认会话授权。如果你无法确认确切路由，不要强行指定：让成员保留父级模型，并在报告中说明。

## 校验与开发

```bash
npm run check   # 对 lib/index.js、client.js、config.js、store.js 与 gate.js 执行 node --check
npm test        # config-smoke、gate-smoke、store-smoke、skill-smoke 与 client-smoke
```

测试不需要任何运行中的 Harness：

- `config-smoke` — 纯路由逻辑：默认值、格式错误的路由、预设解析、按伪造目录校验，以及 skill 路由表。
- `gate-smoke` — gate 的四个读取面、诊断信息，以及通过编辑器写入（使用伪造服务）。
- `store-smoke` — 在临时目录中测试覆盖与部分合并，不触碰真实状态。
- `skill-smoke` — skill 提供包内的 Markdown，替换表标记，并跟随配置。
- `client-smoke` — 配置页 bundle 通过桩模块加载器载入，用伪造的 React 与 Cordis 上下文固定组合区徽标、其类型菜单与注册契约。

发布之前，看看包里会带上什么：

```bash
npm pack --dry-run
```

tarball 应列出 `lib/`、`skills/`、`locale/`、`assets/`（bundle 用的 `icon.svg` 与 catalog 用的 **384×384** `icon.png`）、`cordis.patch.yml`、`README.md`、`README.ca.md`、`README.zh.md`、`CHANGELOG.md`、`LICENSE`，以及 `docs/images/` 中的 12 张图片（`docs/images/`、`docs/images/en/` 与 `docs/images/zh/` 各四张）：如果 README 引用的图片没有随包发布，它在 npm 的插件详情页与 Discover 中就会显示为破图。

## 目录与授权

插件的选择器会通过 `llm.listProviders()` 枚举已注册的适配器，并通过 `llm.listModels(provider)` 枚举它们宣告的所有模型；它不按预设或 gate 过滤。`listConfigurableProviders()` 目录只会补充尚未注册的可配置供应商。这些供应商没有可用于枚举模型的适配器。失败的目录会与空目录区分开，其他供应商仍然可用。如果 `listProviders()` 失败或不可用，仅由目录得知的条目其 `registered` 为 `null`（注册状态未知），而不是 `false`；只有成功的枚举才能确认某个供应商未注册。

id 会原样保留：在 `custom/org/model` 中，供应商是 `custom`，模型是 `org/model`。你可以写适配器支持但未宣告的自定义路由；校验只确认目录中存在，不证明不存在，也不证明可执行。注册适配器同样不能证明凭据有效。

`list_subagent_models` 只显示会话被授权的路由，**不是**完整目录。页面显示的是配置档的 gate，而不是当前会话权限的证明。为避免误报，只要插件没有可靠的会话授权读取，`subagent_route` 就返回 `permitted: "unknown"`；在显式委派之前，请用 `list_subagent_models` 核实路由。选择或保存路由不会修改 gate。写入 gate 仍然需要 `manageGate` 与宿主的编辑器。

契约已与 DSH `0.2.2-rc.5` 安装核对：`@deepseek-ai/dsh-llm/lib/index.js`（`listProviders`、`listConfigurableProviders`、`listModels`）与 `@deepseek-ai/dsh-tool-subagent/lib/index.js`（会话投影中的策略与过滤后的发现）。查阅的上游 `master` 读取的是实时 gate，而此安装把策略保存在会话投影中。其他版本可能以不同方式应用 gate；插件不会替代宿主的决定。此差异只影响插件的路由选择器，不影响 DSH 原生选择器。

## 已知限制

- 模型目录来自已配置的供应商；如果配置档没有暴露任何供应商，页面接受手写的路由。
- *校验* 只确认路由**已在目录中宣告**；它不会真正调用模型。真正的火线测试是用该路由启动一个 `subagent`，看它是否会以 `is not allowed for this Session` 失败。
- 在该配置档中无法读取 gate 是事实，不是错误：`permitted` 保持 `unknown`，插件永远不会去猜。
- 在此安装中 `kimi-k3` 的零保留尚未验证：请把它当作非 ZDR 处理。

## 仓库结构

```text
lib/
  index.js    宿主：skill、命令、页面 API 与 subagent_route 工具
  client.js   配置页面（plugins.row.config 与 plugins.bundle.config 插槽）
  config.js   纯逻辑：级别、预设、路由、skill 路由表、校验
  gate.js     子代理 gate 的读取与写入
  store.js    用户覆盖
  skill.js    skill 提供者，带生成的路由表
skills/dsh-subagent-driven/  skill 正文与 REFERENCE.md
locale/        显示元数据（en、ca）
assets/        SVG 图标（bundle）与位图 PNG（目录）
docs/images/   README 图片，使用相对路径
docs/screenshots/src/  渲染源的 HTML
test/          无需 Harness 的 smoke 测试
cordis.patch.yml  loader 行与默认配置
```

## 贡献

- 提交 PR 之前先运行 `npm run check && npm test`。
- 路由逻辑只存在于 `lib/config.js`：如果某个改动影响路由表、预设或判定，它必须能在没有服务的情况下由 smoke 测试验证。
- 页面文案成对出现：`lib/client.js` 中的加泰罗尼亚语键，以及 `locale/` 中的翻译；元数据位于 `locale/en.json` 与 `locale/ca.json`。
- README 图片由 `docs/screenshots/src/` 生成；命令见 `docs/screenshots/README.md`。不要手工编辑 PNG。

## 许可证

MIT（`package.json` 的 `license` 字段）。问题与建议：[github.com/AleixRocal/dsh-subagent-routing/issues](https://github.com/AleixRocal/dsh-subagent-routing/issues)。
