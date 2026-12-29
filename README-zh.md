<p align="center">
  <img src="assets/icon.svg" width="72" height="72" alt="插件图标：三个级别连接到同一条路由">
</p>

# @aleixrocal/dsh-subagent-routing

<p align="center">
  <a href="README.md">English</a> ·
  <a href="README-ca.md">Català</a> ·
  <a href="README-zh.md"><b>中文</b></a>
</p>

<p align="center">
  <a href="https://github.com/AleixRocal/dsh-subagent-routing/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/AleixRocal/dsh-subagent-routing/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/AleixRocal/dsh-subagent-routing/releases"><img alt="Latest release" src="https://img.shields.io/github/v/release/AleixRocal/dsh-subagent-routing?sort=semver&label=release&display_name=tag"></a>
  <a href="https://www.npmjs.com/package/@aleixrocal/dsh-subagent-routing"><img alt="npm 版本" src="https://img.shields.io/npm/v/@aleixrocal/dsh-subagent-routing"></a>
  <a href="https://www.npmjs.com/package/@aleixrocal/dsh-subagent-routing"><img alt="npm 每周下载量" src="https://img.shields.io/npm/dw/@aleixrocal/dsh-subagent-routing?label=%E4%B8%8B%E8%BD%BD%2F%E5%91%A8"></a>
  <a href="https://www.npmjs.com/package/@aleixrocal/dsh-subagent-routing"><img alt="npm 每月下载量" src="https://img.shields.io/npm/dm/@aleixrocal/dsh-subagent-routing?label=%E4%B8%8B%E8%BD%BD%2F%E6%9C%88"></a>
  <a href="https://github.com/AleixRocal/dsh-subagent-routing/stargazers"><img alt="GitHub Star" src="https://img.shields.io/github/stars/AleixRocal/dsh-subagent-routing"></a>
  <a href="LICENSE"><img alt="MIT 许可证" src="https://img.shields.io/github/license/AleixRocal/dsh-subagent-routing"></a>
  <img alt="Node 22 或更高" src="https://img.shields.io/badge/node-%E2%89%A522-339933?logo=nodedotjs&logoColor=white">
  <img alt="DeepSeek Harness 插件" src="https://img.shields.io/static/v1?label=DSH&message=plugin&color=8957e5">
</p>

<p align="center"><b>为每个子代理选择用哪个模型运行，并确认会话允许这么做。</b></p>

`@aleixrocal/dsh-subagent-routing` 把模型选择集中在一张表里：八种任务类型、三个级别（`flash`、`strong`、`premium`），以及每个级别的一个推理强度。插件把这张表以 skill、斜杠命令和 `subagent_route`、`subagent_team_plan` 两个工具的形式交给 agent，并在 *Settings → Plugins* 下提供配置页面，同时在 Settings 侧边栏有独立入口。

- `dsh-subagent-driven` skill 携带根据实时配置生成的表，每次 skill 加载时重建。
- `/dsh-subagent-routing` 输出状态、列出预设、按供应商目录校验路由，并可固定某个级别。
- `subagent_route` 返回某类任务的级别、`provider/model` 与推理强度。它回答 `permitted: "unknown"`，因为会话授权是另一个问题。
- `subagent_team_plan` 编译 Agent Teams 计划：为每个成员指定路由，生成工作 DAG 与质量门禁任务；它校验契约，且从不批准计划。
- 配置页面用于编辑级别、预设、推理强度和开关，并能把整张表写入子代理 gate。

## 文档与开发

| 指南 | 内容 |
|---|---|
| [使用](https://github.com/AleixRocal/dsh-subagent-routing/blob/main/docs/usage.md) | 架构与接口、路由配置、Agent Teams 角色与计划、poteto 模式及限制 |
| [维护](https://github.com/AleixRocal/dsh-subagent-routing/blob/main/docs/maintenance.md) | DSH 兼容性、发布与发布流程、CI 门禁、文件与工作流同步、升级 |
| [验证](https://github.com/AleixRocal/dsh-subagent-routing/blob/main/docs/verification.md) | 离线、组合、真实运行时与 GUI 检查；临时配置档；测试证明什么、不证明什么 |
| [开发](https://github.com/AleixRocal/dsh-subagent-routing/blob/main/docs/development.md) | 模块地图、配置流、DSH 0.3 工具契约、客户端插槽、扩展级别/推理强度/任务类型与测试 |

这四份指南是仓库内的英文文档，不包含在 npm tarball 中。[CONTRIBUTING.md](https://github.com/AleixRocal/dsh-subagent-routing/blob/main/CONTRIBUTING.md) 是人工贡献流程；[AGENTS.md](https://github.com/AleixRocal/dsh-subagent-routing/blob/main/AGENTS.md) 是面向 agent 的不变量。

![已启用路由的配置页面](docs/images/en/settings-panel.png)

<sub>dsh-subagent-routing 0.6.0 在 DeepSeek Harness 0.3.0-rc.4 Web 中的实时截图，界面为英文。*Settings → Subagent routing* 已启用路由：三行级别各带模型与推理强度选择器，分别保存为 `low`、`high`、`high`。本 README 用到的每张截图及其内容说明都列在 [docs/images/MANIFEST.md](docs/images/MANIFEST.md) 中。</sub>

## 思考级别

每个级别可以带一个推理强度。目录为 `opencode-go/deepseek-v4.1-flash` 公布 `off`、`low`、`high` 与 `max`，该页面上的选择器列出模型默认值、`low`、`high` 与 `max`。插件保存的是 id，不是显示文字。在上面的页面里，三个级别分别保存为 `low`、`high` 和 `high`，`GET /api/subagent-routing/config` 会把它们读回来：

```json
{ "enabled": true, "efforts": { "flash": "low", "strong": "high", "premium": "high" } }
```

这就是 *保存* 按钮写入 `~/.local/state/dsh-subagent-routing/settings.json` 的内容，覆盖在 `cordis.patch.yml` 声明的那一行之上。推理强度在三处到达调用方：`subagent_route` 结果里的 `reasoning_effort`、生成 skill 表里的 Effort 列，以及组合区菜单里的提示（`opencode-go/deepseek-v4.1-flash · low`）。把它交给模型是调用方的事，插件并不校验该模型是否接受：`verify` 只检查路由。

![每个级别的推理强度选择器](docs/images/en/settings-efforts.png)

<sub>实时截图，界面为英文：同一页面滚动到 *Routes per level*，每个模型行显示已保存的推理强度与宿主公布的 id。</sub>

## 安装

### 从源码

```bash
git clone https://github.com/AleixRocal/dsh-subagent-routing.git
# Linux 与 macOS
dsh plugin --profile <配置档> add link:/路径/到/clone
# Windows
dsh plugin --profile <配置档> add link:C:/Users/<用户>/pluguins_dsh/dsh-subagent-routing
```

`dsh plugin` 会在配置档目录内把参数传给 pnpm，因此 `link:` 说明符留下一个指向该 checkout 的依赖，代码改动无需重新安装即可看到。确认 bundle 已列入配置档的 `dsh.profile.bundles`（如果没有，请把 `@aleixrocal/dsh-subagent-routing` 加进去），然后打开一个**新会话**，让命令、skill 与页面完成组合。

![已安装插件页面](docs/images/en/plugins-installed.png)

<sub>实时截图，界面为英文：同一宿主的 *Plugins → Installed plugins*，其中 Subagent routing 行与 AgentTeams 并列显示。</sub>

### 从 npm

该包已发布到 npm：[`@aleixrocal/dsh-subagent-routing`](https://www.npmjs.com/package/@aleixrocal/dsh-subagent-routing)，顶部的徽章直接从 registry 读取版本号与下载量：

```bash
dsh plugin --profile <配置档> add @aleixrocal/dsh-subagent-routing
```

要求：DeepSeek Harness `0.3.0-rc.4` 或 `0.4.0-rc.1`（两者均已验证；manifest 声明 `engines.dsh: "^0.3.0-rc.4 || ^0.4.0-rc.1"`），具备 `skills`、`commands` 与 `webServer` 服务（若有 `tools`，会加入 `subagent_route` 与 `subagent_team_plan` 两个工具），以及 Node ≥ 22。已针对 Agent Teams `0.1.34` 验证。插件没有运行时依赖，也没有构建步骤。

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

| 级别 | 默认模型 | 成本 | 何时划算 |
|---|---|---|---|
| `flash` | DeepSeek V4.1 Flash | 低，按调用量 | 探索、机械式编辑、测试 |
| `strong` | DeepSeek V4 Pro | 中 | 重构、细微 bug、规划 |
| `premium` | Kimi K3 | 高，按需使用 | 终审、第二意见、卡住的问题 |

这是默认配置，也就是 `cordis.patch.yml` 中声明的那份。真正生效的是实时配置：改动某个级别会改变所有使用它的任务类型的路由，而 skill 表会在 skill 加载时重新生成。

![按任务类型的预设](docs/images/en/settings-presets.png)

<sub>实时截图，界面为英文：配置页面上的 *Presets per task kind* 表，每种任务类型指向三个级别之一。</sub>

## 配置页面

| 控件 | 作用 |
|---|---|
| 各层级路由 | `flash`、`strong` 与 `premium` 的 `provider/model`，以及各自的推理强度 |
| 自定义层级 | 添加名称与路由、修改路由，或在没有角色使用时删除该级别 |
| 角色 | 添加名称、指向固定或自定义级别、更改级别，或删除角色 |
| 各任务类型的预设 | 探索、实现、测试、重构、调试、规划、审查与迁移分别对应哪个级别 |
| 向 skill、命令和工具提供路由表 | skill、命令与工具是返回该表，还是保持中性 |
| 在 skill 内生成路由表 | skill 是否在加载时嵌入生成的表 |
| 提供 poteto 模式 skill | 提供者是否同时列出 `dsh-poteto-mode`，即带路由感知的 poteto 摘要 |
| 允许写入成员路由到团队 | *应用路由* 能否把 `provider`、`model` 与推理强度写入 `agent-teams` 行 |
| 允许写入模型 gate | *Apply to the gate* 能否改动配置档的子代理策略 |
| 语言 | `Automatic` 跟随 DSH 界面语言；`Catalan` 与 `English` 只强制此页面的文案 |

路由选择器保留目录中的所有模型，并接受手写的路由，包括带斜杠的 id（`custom/org/model`）。*保存* 会持久化这两个完整映射；*Apply to the gate* 会包含固定路由与自定义路由，且不重复。

语言随其余配置一起保存（`language`：`auto`、`ca` 或 `en`）。`auto` 跟随页面所绑定的 DSH 界面语言；`ca` 强制使用加泰罗尼亚语原文，`en` 提供面板自带的英文文案，未翻译的字符串回退为加泰罗尼亚语。该选择只影响此页面：命令仍输出加泰罗尼亚语，DSH 其余界面不受影响。选择器一变更页面就重绘；该选择在保存配置时写入。保存值缺失或未知时按 `auto` 读取；POST 中给出其他值会以 `invalid-language` 被拒绝。

同一个页面挂载在三个位置：`plugins.row.config`（Plugins 列表中插件行上的配置）、`plugins.bundle.config`（bundle 页面）与 `settings.section`（Settings 侧边栏中的独立分区，标签为 *Subagent routing*，与其他分区一起排序）。所有槽位挂载都经过 `mountSlot`：当宿主提供 `slots.inject` 时，实际注册会推迟到宿主声明该槽位之后；宿主始终不声明的槽位只是不会渲染。页面在 `window.__dshSubagentRouting` 上公布挂载报告（`mounted`、`skipped`、`failures`）：只要 `inject`（或直接 `register`）接受请求，该界面就记为已挂载；只有 `slots.inject` 或其注册回调抛出异常时才记为 `skipped`；没有 `slots.inject` 时，直接 `register` 失败会记入 `failures`。组合区徽章单独挂载在 `conversation.input.left`。DSH 已没有 `settings.plugin.item` 插槽，因此页面不再使用它。

保存会以原子方式替换覆盖文件。如果写入或替换失败，原有内容保留，API 返回错误；页面不会宣称「已保存」。只有 `ENOENT` 会初始化空配置，而读取错误（`EACCES`、`EIO`）、文件位置上是一个目录、无效 JSON，或不是对象的 JSON 值，都会阻止读取与合并，且不会覆盖未知数据。*丢弃我的更改* 会删除该文件；目录可通过 `DSH_SUBAGENT_ROUTING_STATE` 更改。

![选项与配置档 gate](docs/images/en/settings-options.png)

<sub>实时截图，界面为英文：同一页面上的选项开关与配置档 gate 区块。</sub>

![按实时目录校验路由](docs/images/en/settings-verification.png)

<sub>实时截图，界面为英文：*Verification* 区块，在这里按宿主公布的目录检查三条路由。</sub>

`verify` 会区分被公布的路由（`✓`）、不在已公布目录中的模型（`✗`，但不排除精确查找的可能），以及无法校验的供应商或目录（`?`）。这些结果都不证明会话权限。

## 自定义级别与角色

除三个固定级别外，你还可以声明自定义级别（`customLevels`）与指向它们的命名角色（`roles`）。这是两个有序映射，与按任务类型的预设分开：

- `customLevels` 把名称映射到 `provider/model`，在三个内置级别之外新增级别。当没有角色或推理强度再引用它时，省略该条目即可删除。
- `roles` 把角色名映射到级别名，因此一个名称就能选择一套路由预设。

`subagent_route` 接受 `kind` 或 `role`，不能同时给两者：给出 `role` 时，它把角色解析为其级别并返回路由。两个区块都以整体替换方式保存，因此省略某个键会删除该条目，`{}` 会清空整个区块，而且即使 `cordis.patch.yml` 声明了同一个键，删除在重启后依然存在。任何会导致角色指向不存在的级别（`dangling-level-reference`）、删除仍被角色使用的级别（`level-in-use`）、使用不安全或保留名称（`invalid-name`）、与固定级别或任务类型冲突，或带有格式错误路由（`malformed-route`）的编辑，API 都会以 `400` 和 `invalid` 列表拒绝。级别名与角色名以小写字母开头，允许小写字母、数字、连字符与下划线，最长 64 个字符。

### 导入 Agent Teams 角色

Agent Teams 声明的角色可以直接导入，不必重新输入。它们以只读方式取自本配置文件的 `agent-teams` 行 — `profiles.<配置文件>.members[].role` — 那是另一个插件的配置，本插件从不写入。该行按宿主提供的几层来源查找，可信度从高到低：`settings.describe()`（行 id 即命名空间）、配置编辑器，最后是对 loader 树的容错遍历。`source` 字段说明是哪一层作答：`settings`、`config` 或 `loader`。

每个声明的角色都会规范化为本插件能够保存的角色 id：去掉首尾空白、转成小写、把 `[a-z0-9]` 之外的连续字符合并成一个连字符、去掉首尾连字符、截断到 64 个字符，并且必须以小写字母开头。无法通过这一步、或会遮蔽其他标识符的角色会记录到 `skipped`，永远不会被导入：

| 原因 | 含义 |
|---|---|
| `empty-role` | 成员没有声明角色 |
| `invalid-name` | 规范化后没有可用字符 |
| `reserved-name` | 该 id 是原型键（`__proto__`、`constructor` 等） |
| `builtin-collision` | 该 id 是内置级别或任务类型 |

多个成员声明同一角色时合并为一行，并保留所有声明作为来源（`配置文件:角色`）。

建议级别取自规范化后的名称，取第一个命中的分组，都不命中时为 `strong`：

| 角色 id 中的关键词 | 建议级别 |
|---|---|
| `review`、`qa`、`test`、`verif`、`secur`、`audit` | `premium` |
| `plan`、`architect`、`design`、`debug`、`refactor`、`migrat` | `strong` |
| `research`、`explore`、`docs`、`data`、`analys`、`write` | `flash` |
| 其他 | `strong` |

`GET /api/subagent-routing/teams` 以只读方式公开发现结果（`200` JSON，`cache-control: no-store`；其他方法返回 `405`）。它返回的是已按当前配置规划好的角色：`configured` 是本配置文件已给该角色的级别（没有则为 `null`），该行的 `source` 为 `configured` 或 `new`，`suggested` 是按关键词给出的建议：

```json
{
  "ok": true,
  "source": "settings",
  "profiles": [{ "name": "coding", "members": [{ "name": "Aleix", "role": "Backend engineer" }] }],
  "roles": [
    { "name": "backend-engineer", "configured": null, "suggested": "strong", "source": "new",
      "sources": [{ "profile": "coding", "role": "Backend engineer" }] }
  ],
  "skipped": [{ "profile": "coding", "role": "review", "reason": "builtin-collision" }],
  "levels": ["flash", "strong", "premium"]
}
```

当读不到任何 `agent-teams` 行时，顶层 `source` 为 `null`，所有列表为空；不可读的行与不存在的行故意表现一致。

命令暴露同样的内容：

| 子命令 | 作用 |
|---|---|
| `roles` | 已配置的角色，然后是 Agent Teams 声明的角色，附带状态、建议级别与声明来源；只读 |
| `import` | 导入所有尚无级别的已发现角色，使用建议级别 |
| `import <角色> <级别>` | 导入单个角色（已发现的，或插件允许的任意名称），使用已存在的级别 |

`import` 与 `role` 一样通过 `validatePatch` 和 `writeOverrides` 写入。无参数的批量 `import` 只在角色尚无级别时按建议级别加入，不会改动已有角色；`import <角色> <级别>` 与 `role <名称> <级别>` 会把指定角色设为给定的已存在级别，并可能替换其当前级别。所有形式都会拒绝本配置不认识的级别（`dangling-level-reference`）。没有可读的行时，批量导入会报错，而不是猜测。

配置页面在角色编辑器之后用同样的名单显示一个 *Agent Teams roles* 区块（加泰罗尼亚语界面为 *Rols d'Agent Teams*），并有一行来源说明该行读自哪里、包含哪些配置文件。每个角色要么是草稿中已有的级别（显示 *already defined* 标记，不能在这里编辑），要么是一个默认取建议值的级别下拉框加一个 *Import* 按钮；*Import the suggested* 一次加入所有仍缺的角色，被跳过的角色会连同原因列出。该区块只向草稿添加内容：页面保存时再校验并写入，草稿中已有的角色绝不覆盖。导入不会创建级别——下拉框只提供本草案知道的级别，当建议指向未知级别时回退到这些级别。没有该路由的宿主会隐藏整个区块，页面其余部分照常工作。

## 命令

该命令在当前构建中输出加泰罗尼亚语文本，只接受一个词：

| 子命令 | 作用 |
|---|---|
| （无参数） | 当前状态 |
| `presets` | 任务、级别与路由表 |
| `verify` | 按实时目录校验固定路由与自定义路由 |
| `set <级别> <路由>` | 把 flash、strong 或 premium 固定为 provider/model |
| `role <名称> <级别>` | 把一个角色固定到已存在的级别 |
| `roles` | 已配置的角色以及 Agent Teams 声明的角色，只读 |
| `import` | 导入所有已发现的角色，使用建议级别 |
| `import <角色> <级别>` | 导入单个角色（已发现的或插件允许的任意名称），使用已存在的级别 |
| `team [<配置档>]` | Agent Teams 配置档的已路由名册，或可读取的配置档列表 |
| `gate` | 子代理 gate 的状态以及如何修改 |
| `reset` | 丢弃我的覆盖 |

在默认路由、且 gate 允许它们时，状态块输出：

```text
Routing: actiu
  flash    opencode-go/deepseek-v4.1-flash
  strong   opencode-go/deepseek-v4-pro
  premium  opencode-go/kimi-k3
Gate de subagents: activat · 3 ruta(es): opencode-go/deepseek-v4.1-flash, opencode-go/deepseek-v4-pro, opencode-go/kimi-k3
Presets: explore=flash implement=flash test=flash refactor=strong debug=strong plan=strong review=premium migrate=premium
```

## 子代理 gate

![配置页面上的 gate 区块](docs/images/en/gate-read.png)

<sub>实时截图，界面为英文：页面上的 gate 区块，包含 gate 取值、说明读取来源的标签，以及 *Apply to the gate* 控件。</sub>

路由是否存在，与会话是否允许它，是两个不同的问题。第二个问题由 `subagent-model-selection` 策略（`{ enabled, allowedModels }`）回答，它是另一个插件拥有的一行配置：

- 停用时，子代理只能用父级的模型运行；
- 启用时，只能使用它枚举出的路由；
- 在该配置档中无法读取时，插件会说明这一点，并返回 `permitted: "unknown"`，而不是猜测；
- gate 改动只影响新会话，页面与 `/dsh-subagent-routing gate` 都会说明这一点。

插件通过四个读取面读取 gate，从最可靠到最不可靠：settings 注册表（其中命名空间是行 id，不是插件名）、实时 `subagentModelSelection` 服务、配置编辑器的扁平行列表，以及对 loader 树的宽容遍历。每个值旁边的标签说明是哪个读取面回答了：settings 中保存的值、实时服务值、行中声明的值，或 loader 树。开启 *允许写入模型 gate* 后，*Apply to the gate* 会通过配置档的配置编辑器保存；如果配置档没有编辑器，页面会报告原因，而不会手工修改配置档文件。

## 委派

![组合区里的路由徽标](docs/images/en/composer-badge.png)

<sub>实时截图，界面为英文：真实会话的组合区，工具行里有路由徽标。</sub>

![组合区的路由菜单](docs/images/en/composer-menu.png)

<sub>实时截图，界面为英文：徽标展开后的八种任务类型，各带级别、路由与推理强度提示（`opencode-go/deepseek-v4.1-flash · low`）。</sub>

只有调用方传入路由时，子代理才会用上它。先按工作类型向 `subagent_route` 要路由，再把 `provider`、`model` 与 `reasoning_effort` 传给 `subagent`、`subagent_fork` 或 `agent_teams_add_member`。没有显式模型时，子代理与每个 Agent Teams 成员都用父级的模型运行：创建团队并不查询这张表。

| 成员常见角色 | 工作类型 | 级别 |
|---|---|---|
| 探索者、调查者 | `explore` | `flash` |
| 实现者、修复者 | `implement` | `flash` |
| 编写或修复测试的人 | `test` | `flash` |
| 计划设计者 | `plan` | `strong` |
| 细微 bug 的调试者 | `debug` | `strong` |
| 审查者、第二意见 | `review` | `premium` |

如果 `subagent_route` 返回 `permitted: "unknown"`，在显式委派之前先查 `list_subagent_models`。无法确认路由时，让成员保留父级模型，并在报告中说明。

## Agent Teams 计划

`subagent_team_plan` 根据本表编译一份 Agent Teams 计划：每个成员按角色（或按任务类型）路由，带上 `provider`、`model` 与 `reasoning_effort`，普通工作的名册与 DAG 交给 `agent_teams_create({ approval: "required", plan })`，质量门禁任务交给 `agent_teams_create_task`。传入 `team`，再传 `members` 或一个可读取的 `profile`。

- create 载荷只包含 `work` 任务。Agent Teams 只通过 `create_task` 接受质量类型，且需要 `objective` 与 `acceptance`；implementation 与 repair 还需要 `verify` 与 `inScope`。缺少契约的门禁在到达 Agent Teams 之前就会被拒绝。
- 质量任务用本地 id 记录在 `dependsOn`、`reviewed` 与 `source`。`create` 之后，本地 id 就是已创建任务的 `seed_id`，其 `task_id` 才是质量调用要用的值。
- 已配置的角色优先于成员行里已声明的路由，分歧以 `declared-overridden` 报告，而不是静默覆盖。没有任何配置覆盖的成员会得到与角色导入相同的关键词建议，标记为 `suggested`。
- 计划始终是 staged。工具从不批准，也从不写入其他插件的行；批准由用户完成。
- 开启 `manageTeams` 后，*应用路由*（以及 `team apply <配置档>`）会把已路由成员经配置编辑器写入该配置档的 `members[]`，因此从该配置档创建的团队会继承路由。只改动该行已声明的成员；缺失的配置档会报告，不会创建，Agent Teams 在重新挂载时生效。
- `permitted` 仍是 `unknown`：委派前用 `list_subagent_models` 核对。

`GET /api/subagent-routing/teams` 的 `plans` 返回同一份答案：每个可读取的配置档及其已路由成员，因此无需模型即可查看名册。`/dsh-subagent-routing team <配置档>` 会在命令里打印它。

### poteto 模式

`potetoMode` 从同一个提供者提供第二个 skill，`dsh-poteto-mode`：选择 playbook，用 strong 规划，用 flash 以可验证单元实现，在真实产物上验证，用 premium 审查，然后把 Agent Teams 当作带每成员路由的 staged DAG 运行。该方法改编自 pstack-dsh 的 poteto 模式（MIT，参考版本 0.2.5）；完整 playbook 库留在 pstack，这个 skill 只带路由感知的摘要与当前表。

## 状态

可以在这个 checkout 上重新核对的事实：

| 事实 | 出处 |
|---|---|
| 版本 0.6.2 | `package.json` |
| 已发布到 npm | `npm view @aleixrocal/dsh-subagent-routing version` 返回 `0.6.2` |
| 每次 push 与 pull request 都跑 CI | `.github/workflows/ci.yml`：Node 22、`npm run check`、`npm test`，然后按 `npm pack --dry-run --json` 校验 tarball |
| 八个 smoke 套件 | `npm test`：`config-smoke`、`gate-smoke`、`store-smoke`、`skill-smoke`、`client-smoke`、`teams-smoke`、`team-smoke`、`compat-smoke`，都不需要运行中的 Harness |
| Tarball | `npm pack --dry-run`：35 个文件，打包后约 1.6 MB，包含九张截图与 `docs/images/MANIFEST.md` |
| 导出 | `.` 指向 `lib/index.js`、`./client` 指向 `lib/client.js`、`./locale/*.json`、`./icon` 指向 `assets/icon.png`、`./package.json` |
| 脚本 | `check` 与 `test`，二者都在 `package.json` 中声明 |

顶部的 npm 计数来自 npm 自己的数据：`npm/dw` 统计最近一周，`npm/dm` 统计最近一月。npm 的下载统计 API 在首次发布后约一天才开始索引新包，在此之前两个徽章显示 `package not found or too new`，之后即跟随 registry。

## 开发

```bash
npm run check        # 对 lib/index.js、client.js、config.js、store.js、gate.js、teams.js、team.js 执行 node --check
npm test             # 八个套件，串联执行
npm pack --dry-run   # 实际发布的产物
```

这些套件不需要运行中的 Harness，也不需要网络：

- `config-smoke` 覆盖纯路由层：默认值、格式错误的路由、预设解析、按伪造目录校验，以及 skill 表。
- `gate-smoke` 覆盖 gate 的四个读取面、诊断信息，以及通过编辑器写入（使用伪造服务）。
- `store-smoke` 在临时目录中覆盖覆盖文件与部分合并，不触碰真实状态。
- `skill-smoke` 证明 skill 提供包内 Markdown、替换表标记，并跟随配置。
- `client-smoke` 通过桩模块加载器载入配置页 bundle，并用伪造的 React 与 Cordis 上下文固定组合区徽标、其类型菜单与注册契约。
- `teams-smoke` 固定只读的 Agent Teams 角色读取器：三层读取来源及其标签、规范化、去重与跳过原因，以及任何写入都不会落到其他插件的行上。
- `team-smoke` 固定计划编译器与宿主接线：路由来源与偏差、工作与质量任务的拆分、契约与依赖图的校验、同一提供者的两个 skill、注册的计划工具，以及 teams 路由的 `plans` 字段。
- `compat-smoke` 固定 DSH 工具与客户端契约（已在 0.3.0-rc.4 与 0.4.0-rc.1 上验证）：工具的 `ValueSchemaSpec` 编写映射、注册表接受的编译后原始 schema、两个已注册工具及其 renderer、不再含退役注入的客户端 manifest，以及 `engines.dsh`。

tarball 会带上 `lib/`、`skills/`、`locale/`、`assets/`（bundle 用的 `icon.svg` 与目录用的 384×384 `icon.png`）、`cordis.patch.yml`、`README.md`、`README-ca.md`、`README-zh.md`、`CHANGELOG.md`、`LICENSE`，以及 `docs/images/en/` 的九张截图和 `docs/images/MANIFEST.md`。README 展示但 tarball 没有的图片，会在插件详情页显示为破图。

## 仓库结构

```text
lib/
  index.js     宿主：skill、命令、页面 API 与 subagent_route、subagent_team_plan 工具
  client.js    配置页面（plugins.row.config、plugins.bundle.config 与 settings.section 插槽）、面板语言、组合区徽标与菜单
  config.js    纯逻辑：级别、任务类型、预设、角色、推理强度、skill 表、校验
  gate.js      子代理 gate 的读取与写入
  teams.js     只读的 Agent Teams 角色读取器
  team.js      计划编译器：每成员路由、工作 DAG、质量门禁契约
  store.js     用户覆盖
  skill.js     skill 提供者：路由 skill，启用时再加 poteto 模式
skills/dsh-subagent-driven/  路由 skill 正文与 REFERENCE.md
skills/dsh-poteto-mode/      poteto 方法，potetoMode 开启时提供
locale/        显示元数据（en、ca）
assets/        bundle 用的 SVG 图标，目录用的 384×384 PNG
docs/images/en/  九张实时截图，列在 docs/images/MANIFEST.md
test/          无需 Harness 的 smoke 测试
cordis.patch.yml  loader 行与默认配置
```

## 贡献

提交 pull request 之前，先运行 `npm run check && npm test`。[CONTRIBUTING.md](CONTRIBUTING.md) 是人的流程，[AGENTS.md](AGENTS.md) 是 agent 最容易破坏的不变量：manifest 形态、宽容读取与严格写入、整体替换区块、推理强度规则，以及路由表的唯一来源。

## 许可证

MIT，即 `package.json` 的 `license` 字段。问题与建议：[github.com/AleixRocal/dsh-subagent-routing/issues](https://github.com/AleixRocal/dsh-subagent-routing/issues)。

<p align="center">
  <a href="https://github.com/deepseek-ai/deepseek-harness"><img src="https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white" alt="powered by dsh"></a>
</p>
