# UE5 + Blender AI 美术工作流程

> 整理日期：2026-12-26  
> 依据：Bilibili 教程《154-【UE5】使用AI操控Blender和UE5做出这个场景》（约 70 分钟），并对照官方开源 [Sensei Environment Workflow](https://github.com/UnrealSensei/sensei-environment-workflow)、[Marso Studio 文档](https://docs.m-xr.com/) 与 Blender Lab MCP 官方说明整理。  
> 适用：用 AI 辅助制作 PvP 游戏的 3D 场景、道具和材质，在 Blender 完成资产，再导入 UE5 组装、布光和验收。  
> 注意：视频里的模型名、软件版本、价格和额度都来自 2026 年 12 月，变化很快；请以各官网当前信息为准。

## 0. 先看结论

- **做法按物体选，不按工种选**：硬表面、尺寸精确、重复出现的物体 → 让 AI 通过 Blender MCP / bpy 脚本**建模**；有机形、雕刻感、细碎杂物 → 先出单物体参考图，再用 Tripo / Hunyuan / Meshy 等**3D 生成**；已有资产 → **先复用**，形状满意但材质不对时只做 **Retexture**。
- **先 2D，后 3D**：先准备并批准参考图（实拍、ChatGPT/Gemini 生图、概念设计均可），再进入 3D。不要反复直接“生成 3D”碰运气。
- **灰模定构图，PBR 定真实感，UE 定最终效果**：先做真实比例的灰模和参考相机；所有资产从第一版起就配好 PBR；最终灯光和性能以 UE5 实测为准，而不是 Blender 渲染图。
- **三次人工审核**：灰模布局、资产通过、灯光场景。默认都要停下来给人看；“一口气跑完”只适合出草案和探索。
- **工具链**：AI agent（Claude Code / Claude Desktop / ChatGPT Codex 桌面端）＋ Blender 5.2+ 和官方 Blender MCP ＋ 可选 Marso Studio（PBR、Retexture、3D 生成、个人资产库、UE 插件）＋ 可选 Sensei Environment Workflow（开源流程与检查点）＋ UE5。
- **对 PvP 游戏的红线**：渲染网格再精细，服务器碰撞和命中判定也只认简单碰撞体；破坏物要预碎成可同步的凸块；8 人规模下先量性能再加 Lumen/Nanite/植被；所有第三方和 AI 资产登记许可证与生成记录。

## 1. 工具链与安装

### 1.1 工具角色

| 角色 | 工具 | 说明 |
| --- | --- | --- |
| AI 操作者 | Claude Code / Claude Desktop、ChatGPT Codex 桌面端（视频中使用 “Work with ChatGPT” 模式） | 必须能读写本地文件、运行命令，并连接本机 MCP；浏览器里的普通聊天无法直接操作 Blender。复杂任务把推理强度调到高，简单任务用中/低档。 |
| 建模与场景 | Blender 5.2 LTS 或更新版本 | 视频使用 5.2.3 LTS。AI 通过 MCP 或 `bpy` 脚本操作 Blender；也可以让它在后台无界面运行并只返回渲染图。 |
| Blender ↔ AI 桥 | Blender Lab 官方 MCP server（blender.org/lab/mcp-server） | 在 Blender 偏好设置中启用并启动 server；先在场景里做“列出物体、移动立方体”的连通性测试。 |
| 材质/生成/库（可选） | Marso Studio（M-XR） | 提供 I2M PBR、Retexture、Image→3D、个人资产库和 UE 插件。需付费计划或试用、API Key、credits。官方文档写明：Blender 内的建模、布光、渲染不消耗 Marso credits；PBR、Retexture、重拓扑和生成新资产消耗 credits。 |
| 3D 生成器 | Marso 内可调用 Tripo、Hunyuan、Meshy | 视频中默认 Tripo，可开 Smart UV / Smart Remesh / Smart Topology；生成不理想时换 Hunyuan 或 Meshy。一次只生成单个物体，不是整个场景。 |
| 2D 参考图 | ChatGPT、Gemini、自己拍摄的照片 | 先生成多张候选，选一张批准后再转 3D；同一空间的多个角度照片可用于室内 1:1 重建。 |
| 环境流程（可选） | [Sensei Environment Workflow](https://github.com/UnrealSensei/sensei-environment-workflow)（MIT） | 把“参考图 → 灰模 → 资产 → 材质 → 灯光 → UE 导出”固化成 agent 可执行的阶段和审核门。可只用它的方法，不必安装。 |
| 最终落地 | UE5（版本按项目定）和 Marso UE 插件（若用 Marso） | UE 中完成材质重建、灯光、性能、碰撞与 PvP 联机验收。Marso UE 插件为 Windows 64-bit，支持的 UE 版本以官网下载页为准。 |

### 1.2 关键链接

- Blender Lab MCP：<https://www.blender.org/lab/mcp-server/>
- Marso 官网：<https://marso.app/>
- Marso 文档：<https://docs.m-xr.com/>
  - Blender：<https://docs.m-xr.com/marso-studio/integrations/blender.md>
  - Blender + agent：<https://docs.m-xr.com/marso-studio/integrations/blender/building-with-your-agent.md>
  - Unreal Engine：<https://docs.m-xr.com/marso-studio/integrations/unreal-engine.md>
- Marso Blender 仓库地址：`https://marso.app/plugins/blender/repo/index.json`
- Marso skills：<https://github.com/mxr-software/marso-skills>
- Marso UE 插件仓库（视频时可用，之后可能迁移到 Fab）：<https://github.com/mxr-software/virtuoso-add-on-unreal-engine>
- Sensei Environment Workflow：<https://github.com/UnrealSensei/sensei-environment-workflow>
- Sensei 流程交互图：<https://unrealsensei.github.io/sensei-environment-workflow/sensei/pipeline/workflow-graph.html>
- 官方总结文章：<https://marso.app/blog/ai-agent-game-environments>

### 1.3 安装顺序

1. **安装 AI 客户端并建项目**：在 ChatGPT Codex 桌面端或 Claude Code 里创建项目，把美术工作目录设为 agent 的工作目录，确认信任。每个对话不共享记忆，新对话要重新提供参考图和关键决定。
2. **安装并验证 Blender MCP**：按 Blender Lab 页面安装 add-on 和 MCP server；Blender 偏好设置里启用并启动 server；让 agent 列出场景物体并移动一个测试立方体，确认能读写场景。
3. **（可选但推荐）安装 Marso**：
   - 登录 marso.app 创建 API Key。
   - Blender：Preferences → System 打开 **Allow Online Access**；Preferences → Get Extensions → Repositories → **Add Remote Repository**，填入 `https://marso.app/plugins/blender/repo/index.json`（Access Token 留空），刷新后搜索 Marso 并安装；在插件设置里填 API Key、Cache Path、Downloads Path；3D 视图按 `N` 打开 Marso 面板。
   - 安装 Marso skills（每个 agent 分别安装）。Claude Code / Codex 在项目目录执行：
     ```sh
     npx skills add mxr-software/marso-skills --skill "*"
     ```
     Claude Desktop 可在 Customize → Plugins → Add → Add marketplace → Add from repository 中填 `mxr-software/marso-skills`。需要 Node.js 和 Git。即使不安装 Marso 插件，也建议装 skills，里面有从建模到导入 UE 的操作指引。
   - 验证提问：`Which version of Blender is running, and which file is open?`。
4. **（可选）安装 Marso UE 插件**：把插件文件夹解压到项目的 `Plugins/` 目录，启用插件并重启 UE，在 Editor Preferences → Plugins → Marso 中填同一个 API Key。插件提供 Marso 资产库、Image→3D、Retexture 和 MCP，可让 agent 修改 UE 中选中的资产。
5. **（可选）接入 Sensei 环境流程**：若要让 agent 按官方 9 阶段自动推进，可在项目根目录执行（先提交或备份当前工程）：
   ```sh
   git clone --depth 1 https://github.com/UnrealSensei/sensei-environment-workflow.git "$env:TEMP\sensei-workflow"
   python "$env:TEMP\sensei-workflow\sensei\scripts\install.py" .
   ```
   安装器会添加 `CLAUDE.md`/`AGENTS.md` 入口、`.claude/skills/blender-marso-bootstrap/`、`sensei/`、`environments/`、`library/` 等；它只添加，不删除或覆盖已有文件。更新时重跑安装器即可。注意区分：**Sensei 是流程和技能包，Marso 是材质/生成/库工具，两者都可以不用。**

## 2. 流程总览

```mermaid
flowchart TD
    A[参考图 + 美术简报] --> B[拆解：物体清单与做法分流]
    B --> C[灰模布局 + 参考相机]
    C --> G1{人工审核 1<br/>构图 / 尺度 / 分流}
    G1 -->|通过| D[试点：一个建模 + 一个生成]
    D --> E[批量资产生产]
    E --> E1[AI 建模<br/>硬表面 / 精确 / 重复]
    E --> E2[3D 生成<br/>有机 / 复杂 / 细碎]
    E --> E3[资产库复用<br/>必要时只 Retexture]
    E1 --> F[材质 / PBR / 修复]
    E2 --> F
    E3 --> F
    F --> G2{人工审核 2<br/>资产质量}
    G2 -->|通过| H[替换占位 + 组装 + 布景]
    H --> I[灯光 + 与参考对比]
    I --> G3{人工审核 3<br/>灯光 / 最终观感}
    G3 -->|通过| J[导入 UE5 + 材质重建]
    J --> K[性能 / 碰撞 / PvP 联机验收]
```

### 2.1 三种资产做法怎么选

| 物体特征 | 首选做法 | 具体工具 | 注意事项 |
| --- | --- | --- | --- |
| 硬表面、尺寸精确、重复出现：箱子、桌椅、门窗、梁柱、模块化建筑件 | **AI 建模** | Blender MCP 或 bpy 脚本；材质可交给 Marso Retexture | 先有参考裁图；真实尺寸；为主用四边面、加倒角、UV；模块件要做可拼接接口。 |
| 有机形、雕刻感、形状复杂、细碎杂物：雕像、食物、岩石、植物、装饰小件 | **3D 生成** | Marso 内的 Tripo / Hunyuan / Meshy，之后补 PBR | 先生成一张“白/浅灰背景、单物件、完整入画、3/4 视角”的干净参考图；不要直接拿复杂场景图去生成。一般最多重生成 2 次，之后改参考图或换生成器。 |
| 已有模型/素材，形状合适 | **库复用** | 个人库、Marso 库、CC0/CC-BY 素材库 | 不重复生成。只改颜色/磨损/材质时用 **Retexture**，不要重建几何。注意许可证和命名。 |
| 文字招牌、平面画、发光均匀的灯带、精确图案、透明玻璃等 | **程序化/手做材质**，必要时少量 AI 辅助 | Blender 节点、贴花、引擎材质 | 可读文字和平面画不要做成网格；生成器不擅长这类内容。 |
| 可破坏物、碰撞关键件、英雄武器 | **建模为主 + 人工把关** | Blender / DCC，再导入 UE | 预先切好凸块和碰撞；不要依赖运行时任意切割；联机同步规则另行设计。 |
| 成片植被 | **建模 + alpha 卡片混合**，生成仅做候选 | Blender + 生成器 + 手工整理 | 植被要按目标平台测 overdraw 和 WPO；Nanite 对带 WPO 的植被有限制，不能一概开启。 |

> 一个混合物体要拆分。例如“带金属箍的木桶”可以先作为一个带两种材质的模型；但“剑放在凳子上”应拆成两个资产。生成资产通常只有一张烘焙的基础色图，金属度、粗糙度、法线和 IOR 需要后续补；不要直接拿它进真实灯光。

## 3. 分阶段操作

### 阶段 0：项目接入与资产规范（正式开工前）

先定规则，否则 AI 会不断生成互相不兼容的尺寸、命名和材质。

- **目录建议**（可按项目调整）：
  ```text
  <项目根>/
    ArtSource/<env-id>/references/   # 批准后的参考图、候选图
    ArtSource/<env-id>/blender/      # .blend 源文件、灰模、资产场景
    ArtSource/<env-id>/textures/     # 贴图和缓存
    ArtSource/<env-id>/renders/      # 检查用渲染
    ArtSource/<env-id>/manifest.json # 物体清单、路由、预算、状态
    ArtLibrary/<类别>/<资产名>/       # 可复用资产：源文件、贴图、预览
    UE5PvpGame/                      # UE 项目
  ```
- **尺度**：UE 中 `1 uu = 1 cm`；Blender 中 `1 unit = 1 m`。角色身高约 180 cm、室内门约 210 × 90 cm 作为起点；每个场景在 manifest 里写真实尺寸。导入 UE 后用卷尺/参照物实测一次，不要盲信默认导入缩放。
- **命名**：进 UE 的资产用 ASCII 名，如 `SM_`（静态网格）、`SK_`（骨骼网格）、`M_`（母材质）、`MI_`（材质实例）、`T_`（贴图）；中文名放在文档和显示名里。参考图/生成记录留在 manifest，便于溯源。
- **轴与枢轴**：道具枢轴放在底部中心，正面朝向统一；导入 FBX/USD 时固定一套轴转换设置，并用 UE 实测校准朝向。不要在不同资产间随意改变轴。
- **命名碰撞**：简单盒碰撞用 `UBX_`，凸包用 `UCX_`，球体用 `USP_`；命名必须和渲染网格对应，否则 UE 不会自动生成碰撞。渲染网格本身不能默认当作碰撞体。
- **起步预算（建议值，按最低目标平台实测调整）**：
  - 小型道具：≤ 5k 三角面；普通场景件：≤ 20k；英雄道具/主体：≤ 50k；超过时说明理由并考虑 Nanite。  
  - 贴图：小件 1K，常规 2K，主角/近景 4K；植被/远景用 1K 或图集。  
  - 母材质数量尽量少；同材质资产共用材质实例。
- **许可证与 AI 记录台账**：资产名、来源（自建 / 生成 / 素材库）、生成器和模型版本、提示词或参考图、许可证（CC0 / CC-BY / 商用 / 不明）、日期。AI 生成内容也要确认服务条款是否允许商用，不要使用可识别的受版权保护角色或品牌。需要署名或限制商用的素材单独标记。
- **版本管理**：`.blend` 和贴图进入 Git LFS 或独立的版本化资产库；不要把中间生成文件当成最终资产。每轮批量生成前先提交一次。

### 阶段 1：参考图与美术简报

1. **简报**：场景用途（PvP 地图 / 大厅 / 展示区）、游戏相机高度与 FOV、昼夜和天气、目标平台和性能档、不可改动的地标、需要强调的可读性（队伍色、掩体、路线）。
2. **参考图**：
   - 用户给的照片/概念图优先使用，不要擅自重生成。
   - 没有参考时，让 ChatGPT/Gemini 生成多张候选。PvP 场景至少包括：一张接近实际玩法的相机视角、一张材质/光照近景、必要时一张俯视布局图。
   - 选一张作为**主参考**并锁定文件名（如 `ref-main.png`）；其余放 `references/candidates/`。新对话一定重新附图。
3. **验收**：参考图签字后才进入拆解和灰模；不要在没有唯一参考图的情况下同时推进多个风格。

> 对 PvP：先在 UE 里用最简单的灰盒验证可玩动线、掩体、出生点和视线，再让 AI 在 Blender 按同一尺度重建美术灰模。Sensei 的灰模从 Blender 开始；联网玩法验证不要等美术做完才做。

### 阶段 2：拆解与物体清单

让 agent 把参考图里所有物体列成一张表，并逐个决定做法。

- 每个物体记录：`id`、可见尺寸、数量、所在位置、是否可复用、路由、优先级、预算、状态、备注。
- 路由取值建议：`library`（库复用）、`model`（AI 建模）、`generate`（3D 生成）、`split`（拆分后再决定）、`manual`（人工/DCC）、`material-only`（只重做材质）。
- 混合体拆分；小物件合并成资产图集需先确认材质和碰撞规则；文字和平面画走贴花/材质。
- 统计“生成器需要做多少个不同物体”，一次性估算 credits、时间和失败余量；不要边生成边加费用。

示例 `manifest.json`：

```json
{
  "environment": "sushi_bar",
  "units": "meters",
  "reference": "references/ref-main.png",
  "camera": { "focal_mm": 28, "height_m": 1.6 },
  "objects": [
    { "id": "bar_counter", "route": "model", "size_m": [3.2, 0.8, 1.0], "priority": "P0", "budget_tris": 20000 },
    { "id": "wood_stool", "route": "library", "source": "ArtLibrary/urban/stool_wood", "retexture": "blue", "priority": "P1" },
    { "id": "daruma", "route": "generate", "size_m": [0.35, 0.3, 0.4], "priority": "P1" },
    { "id": "signboard_text", "route": "material-only", "note": "可读文字不要做网格", "priority": "P2" }
  ]
}
```

### 阶段 3：灰模与参考相机（审核点 1）

- 主结构（地面、墙、建筑体块、主柜台、大型家具）用真实尺寸的灰模，小物体先用简单方块占位，位置和比例要准。
- 建立与参考图匹配的相机：相机位置、焦距、传感器、水平线。保存相机并锁定。
- 只加一盏临时主光，够看清体积和构图即可；此时不要做细节、材质和灯光。
- **审核点 1**：对照参考图检查构图、尺度、物体是否漏项、分流是否合理。未通过不进入资产批量生产。
- 输出：`blender/blockout.blend`、参考相机截图、更新后的 manifest。

> Sensei 官方阶段：0 参考与简报 → 1 基础布局/参考相机 → 2 拆解 manifest → 2b 灰模占位 → 3 试点 → 4 资产 → 5 材质 → 6 模块化组装 → 7 布景 → 8 灯光 → 9 导出 UE。第 2b 步审核灰模，第 4 步后审核资产，第 8 步后审核灯光；可在设置中设 `review_mode: never-stop` 连续执行，但最终仍需人工验收。

### 阶段 4：试点（先跑通一个，再批量）

选一个**建模资产**和一个**生成资产**，完整走一遍：参考裁图 → 几何/生成 → UV/拓扑 → PBR → 审核 → 导入 UE → 在真实灯光和游戏相机下检查。

- 记录：每个资产耗时、生成次数、credits 消耗、三角面/贴图大小、失败原因。
- 试点通过后再按优先级批量推进其余资产；如果试点中生成器效果差，立刻换 Hunyuan/Meshy 或改成 AI 建模，不要等批量结束才换路线。
- PvP 场景优先做：可玩区域的掩体、门洞、二三层结构、可破坏物；纯装饰最后做。

### 阶段 5：批量资产生产

#### 5.1 AI 建模（硬表面 / 精确尺寸 / 重复件）

- 给 agent 提供参考图中的局部裁图、尺寸表和相邻物体关系（例如门洞宽 90 cm、吧台高 100 cm）。
- 要求分部件建模（每个部件独立命名，放同一父级下），先做 base color，几何阶段完成后给用户看，再进入 PBR。
- 基础质量要求：真实尺寸；枢轴在底部中心；法线朝外；添加倒角（如 0.5–2 cm，按物体定）；固定朝向；UV 展开；不要有不可见的重叠面。重复建筑件做成**模块化套件**，统一连接尺寸和贴图密度。
- AI 脚本可能一次改很多物体；批量操作前先保存/提交 `.blend`，要求 agent 汇报“修改了哪些对象、前后参数”。

#### 5.2 3D 生成（有机 / 复杂 / 细碎）

- 先生成**每个物体单独的参考图**：单物件、完整入画、3/4 视角、白或浅灰背景、柔和均匀光照，主体占画面约一半以上；一次生成多张再选。不要把整个场景图丢给生成器。
- 用 Marso 或官方接口选择生成器：
  - 默认 Tripo（可开 Smart UV / Smart Remesh / Smart Topology，适合游戏用拓扑）；
  - 不理想时换 Hunyuan 3D 或 Meshy；记录换用原因。
  - 视频中提到 Marso 默认用 Tripo，并可设置“最低面数 + 智能 UV/重拓扑”等选项；以你安装版本为准。
- 生成后检查：原始网格 vs 最终网格、线框预览、单件是否合理、底座/背面是否完整、比例是否与参考一致。
- 同一个物体最多重新生成 2 次左右；仍不满意就改参考图、换生成器，或拆小块分别生成，避免无限消耗 credits。
- 高模优先保留给 Nanite 静态网格；若目标平台需要低模/LOD，先重拓扑/减面并重新展 UV，再烘焙法线和 PBR。

#### 5.3 资产库复用

- 先查个人库、项目库、Marso 库、CC0/CC-BY 素材库；同形状只改材质时，用 Retexture 而不是重建模型。
- 复用资产必须检查：许可证、风格、粗略尺寸、枢轴/轴向、UV 和材质槽；需要时在 Blender 做一次适配并另存为新资产。
- 自己做的可复用模块件放回 `ArtLibrary/` 并附预览图、尺寸、许可证；告诉 agent 库路径，后续优先检索库。

#### 5.4 资产审核（审核点 2）

- 灰模占位已替换成最终资产，位置和比例没有漂移；没有悬空、穿地、明显穿插（检查碰撞和视觉，不只看渲染）。
- 三角面、贴图尺寸、材质槽、UV、枢轴、朝向符合项目规范；线框检查没有破面/法线翻转/重复顶点。
- 生成器只给了基础色的资产，已经补好粗糙度/金属度/法线等 PBR 通道。
- manifest 与实际场景对账：每个标记 `done` 的物体都真的在场景里；记录实际三角面数（官方模板中出现过“报告 68k、实际 654k”的偏差）。

### 阶段 6：材质与 PBR

**PBR 基础**：

- BaseColor（反照率）：sRGB，不包含烘焙阴影/高光；光照交给 UE 的 Lumen/光源。
- Metallic、Roughness、Ambient Occlusion、Normal：线性色彩空间；按项目约定打包（UE 常用 ORM：R=AO，G=Roughness，B=Metallic，具体以项目的母材质为准）。
- **法线贴图方向**：Blender/OpenGL 与 UE/DirectX 的法线绿通道方向相反，按导入路径决定是否需要 `Flip Green Channel`；导入后看一张有凹凸的墙面确认。
- 用 Marso / I2M 直接生成符合物理的 PBR，而不是只贴一张颜色图。只有烘焙光照、没有真实高光/粗糙度的资产，在 UE 动态灯光下会明显虚假。

**分材质类型的做法**：

| 材质 | 做法 |
| --- | --- |
| 建模资产（金属、木、布、陶、塑料） | 默认用 Marso Retexture 生成 PBR；提示中写明物体材质、年代、磨损和污渍位置；不要在不需要时重做几何。 |
| 大面积地板/墙面、重复纹理 | 用可平铺材质（tileable），按真实尺度做 UV；大面可叠加程序化破旧遮罩，避免重复感。 |
| 均匀发光、灯罩、屏幕、精确图案 | 用程序化/引擎材质；不要靠图像生成器“画”光。 |
| 透明/半透明 | 玻璃、窗、水面使用独立材质；若不需要折射，少用半透明避免排序开销。小型透明件在原型期可暂用不透明占位。 |
| 植被 | 双面材质 + alpha 遮罩/卡片；对比测试 overdraw，控制数量。 |
| 文字/招牌 | 贴花或材质；可读文字绝不转成高面数网格。 |

- **一致性**：同场景的木头、金属、布料保持相同色温和磨损逻辑；先用一张 2K 做风格试点，批量后统一检查。
- **变更范围**：让 AI 改材质时，指定“只改圈出的区域，其余保持”；Retexture 尽量保留原 UV 和网格。
- **贴图密度**：用棋盘格或引擎中的 texel density 视图检查；近景和远景可以采用不同档位，但同一材质集内保持一致。
- **审核**：在 UE 实际灯光和游戏相机下检查材质；Blender 里的 Cycles 渲染结果仅供参考。

### 阶段 7：组装、布景与复用

- 用最终资产替换灰模占位；同一个模块重复使用时用实例/实例化静态网格，避免复制出多份独立资产。
- 布景优先级：大体块 → 主要家具 → 小道具 → 地面细节/贴花 → 植被。保证可玩区域和掩体清晰，不在战斗动线上堆满纯装饰。
- 所有资产来自已审核清单；新加的物体要回写 manifest，并重新做一次路由和预算检查。
- 多层建筑（如果 PvP 地图有室内）：楼层、楼梯、门窗、屋顶分别可拆；各层碰撞和导航（Nav Mesh）在 UE 中单独验证，AI 只负责美术，不负责导航正确性。
- 模块化建筑（kit）建议先做一轮“L 形/直段/拐角/门洞”最少件数，确认可拼接再扩展；每个模块记录接口尺寸。

### 阶段 8：灯光与最终对比（审核点 3）

- 在 Blender 或 UE 中按参考图建立主光、补光、轮廓光、天空/HDRI；先匹配大致方向、色温和曝光，再补局部光。
- 每次只改一个变量，固定参考相机对比；记录“当前与参考的差异清单”。
- 最终观感以 **UE5 中游戏相机 + 实际运行光照**为准；如果只在 Blender 好看，需要在 UE 重建母材质、实例和灯光。
- 审核点 3 通过后，锁定场景和灯光，不再让 agent 顺手重生成资产。
- 若 PvP 支持昼夜/天气，至少验收白天、夜晚和一个极端天气；所有可交互物、掩体和可破坏物在不同光照下都要可辨认。

### 阶段 9：导入 UE5 与 PvP 上线验收

**导入与材质**：

- 使用统一的导出预设（FBX 或 USD，按项目定），一次导出资产类型/清单，保留 manifest。视频中用的是逐个/按类 FBX + manifest + headless 导入。
- UE 中先创建**母材质**（一个项目尽量少的母材质），再为每个资产建材质实例；不要每个资产复制一份母材质。ORM/法线方向/UV 命名要一致。
- 若用 Nanite：先关 Nanite 批量导入并处理材质/碰撞，确认稳定后再对合适的静态资产开启；带 WPO 的植被、半透明、蒙皮和可变形对象谨慎使用。PvP 的最低目标平台未定前，先保留传统 LOD 方案和对比数据。
- 重新导入大量资产时，先把 Nanite 关掉，最后统一开，避免长时间重建；重命名母材质父级会导致整场材质变灰，先做试点。
- **碰撞**：用简单碰撞（`UBX_`/`UCX_`/凸包）覆盖所有可碰撞/可阻挡视线/可站立的部位；检查楼梯、门洞、吧台、桌子边缘。碰撞体和渲染网格分开管理。
- **性能**：在打包版本中测帧时间、GPU/VRAM、Draw Call、材质和贴图流送；以最低目标平台为准，不能只看高端开发机。用性能分析工具确认是几何、材质、阴影、植被还是灯光导致。

**PvP 专属验收（美术流程之外，但必须在美术阶段就预留）**：

- **服务器权威**：移动、碰撞、命中、拾取和破坏由服务器或主机权威决定。客户端只负责显示和输入；不要用渲染网格做服务器碰撞/射线检测，服务器用简单胶囊/盒/凸包或物理资产。
- **可破坏物**：在 DCC 中预碎裂成少量凸块，设置凸包碰撞、质量、材质和伤害阈值；服务器同步“哪些块被移除”，碎片视觉可本地模拟。避免运行时任意切割复杂网格，控制碎片总数和生命周期。
- **8 人性能预算**：先定每个玩家、每个区域可接受的三角面、贴图内存、灯光/阴影数量、粒子上限；Nanite、Lumen、密集植被、全局破坏不能同时无上限堆叠。用 8 个真实客户端或等价压力测试验收。
- **命中与可读性**：角色轮廓、队伍色、枪口/近战特效不能遮住准星和敌人；发光材质和粒子不得干扰可读性；碰撞/头部的视觉比例与实际命中体一致，并保证服务器判定可复现。
- **网络与内容拆分**：装饰性小碎片、环境粒子可只在客户端表现；玩法相关的破坏、门、机关、掉落必须由服务器状态驱动。每条规则要写进设计文档并在原型期测试。
- **公平性与商业化**：如果售卖外观，只改美术表现，不改命中体、视野或可读性；所有玩家在同一画质档下看到的关键信息应一致。
- **许可证与合规**：生成内容的商用条款、参考图版权、素材署名、隐私（不要上传未公开项目或个人信息到云端模型）都要记录；上线前统一审计。
- **打包与更新**：检查打包后的资源引用、丢失贴图、着色器编译时间、更新包体积；美术改动也会影响补丁大小和加载时间。
- **仍需另行完成的事项**：本流程只覆盖 3D 美术。PvP 上线还需要玩法循环、网络同步、匹配/房间、服务器部署与运维、反作弊、账号/支付/退款（如果收费）、客服、隐私政策和版号/发行合规等。

## 4. 给 agent 的提示词模板

把尖括号内容替换掉；每条都先提交/备份当前工程。提示词没有写“不要停”时，agent 应在审核点停下。

### 4.1 验证 Blender MCP

```text
通过 Blender MCP 读取当前打开的场景：
1. 列出所有对象名称、位置和缩放；
2. 把名为 Cube 的对象沿 Z 轴向上移动 5 厘米，然后重新读取位置确认；
3. 不要删除或修改其他对象。
完成后报告修改前后的坐标。
```

### 4.2 生成参考图 / 让 agent 先出概念图

```text
为 <PvP 地图名称> 生成一张环境参考图：
- 玩法视角：<相机高度 / FOV / 朝向>，<游戏内的一天中的时间>；
- 风格：<风格和年代>，画面干净、可读，适合作为 3D 重建参考；
- 重点：<掩体、路线、队伍色、地标>；
- 不要文字、UI、水印和画面中的角色特写。
先出 3 张候选，不要直接开始建模；等我选一张后再启动 3D 流程。
```

### 4.3 灰模与清单

```text
读取 references/ref-main.png，为 <env-id> 建立环境：
1. 把参考图中所有物体列成清单：id、估计尺寸（米）、位置、优先级、建议做法（library / model / generate / manual / material-only）；
2. 在 Blender 中按真实尺寸搭建灰模：主结构用真实几何，小物体用方块占位；
3. 建立与参考图匹配的相机（相机高度 <x> m、焦距 <x> mm），保存为 blockout.blend 和参考相机截图；
4. 不要做细节、材质和灯光。完成后停下，向我汇报构图、漏项和需要我决定的物件。
```

### 4.4 试点资产

```text
按 manifest.json 启动试点，只为下面两个物体制作，不要扩展到其他资产：
- <建模物体，例如吧台>：用 Blender 建模（四边面为主、真实尺寸、底部中心枢轴、加倒角、展开 UV），完成后先给我看灰模/白模；
- <生成物体，例如达摩摆件>：先生成单物体、白/浅灰背景、3/4 视角的参考图，再通过 Marso 做 3D 生成，检查线框和原始 vs 最终效果。
材质阶段：建模物体用 Marso Retexture，生成物体补全金属度/粗糙度/法线和 IOR。每个资产完成后报告三角面、贴图大小、耗时和 credits。先不要替换其他占位物。
```

### 4.5 定向修改材质或几何

```text
只修改我截图里圈出的 <对象/区域>：
- 问题：<例如台面边缘没有倒角 / 金属太亮 / 木板颜色太浅 / 桶盖应该是金属>；
- 目标：<按参考图或材质要求描述>；
- 保持其他所有对象、位置、UV 和材质不变。不要重新生成整个模型，不要改动未圈出的区域。
修改后附上修改前后对比图，并报告具体改了哪些对象/参数。
```

### 4.6 灯光与 UE 导入

```text
场景和资产已通过审核。请在 Blender 中按 references/ref-main.png 匹配灯光和氛围，做以下检查：
- 主光方向、色温、曝光与参考图一致；
- 每个资产在真实灯光下没有塑料感、纯黑或过曝；
- 先给 Blender 对比图，再按项目的导出预设导出 FBX（或 USD）和 manifest。

导入 UE5 项目 <路径> 时：
- 先创建一个母材质，其余资产用材质实例替换；贴图的 sRGB/线性空间、法线绿通道按项目规范处理；
- 给所有可碰撞物体建立简单碰撞（UBX_/UCX_），不要用渲染网格当碰撞；
- 先不要开启 Nanite，导入并验证一轮后再对合适的静态资产试点开启。
完成后报告丢失材质/贴图、三角面、贴图内存和需要我人工处理的问题。
```

### 4.7 在 UE 中改选中资产的材质（需 Marso UE 插件 + MCP）

```text
用 Marso MCP 处理 UE 中当前选中的 <资产名>：
- 只把 <铁件> 改成 <金色/旧铜/其他>，保留其余部分和原 UV；
- 不要替换网格，不要修改其他 Actor；
- 完成后把该材质实例另存为 <名称>，并报告修改前后对比。
```

## 5. 验收清单

### 5.1 每轮资产（审核点 2）

- [ ] 参考图唯一且已批准；物体清单与场景实例一一对应。
- [ ] 真实尺寸、底部中心枢轴、朝向一致；没有悬空/穿地/严重穿插。
- [ ] 三角面、贴图尺寸在预算内；重复件实例化或模块化复用。
- [ ] UV 无严重拉伸；需要光照烘焙时有不重叠的光照 UV。
- [ ] BaseColor 无烘焙光影；金属/粗糙度/法线/AO 正确并已打包。
- [ ] 生成资产已经补全 PBR，不是只有一张颜色图；线框没有明显破面。
- [ ] 许可证、生成器/模型、提示词/参考图、日期已登记。
- [ ] `.blend`、贴图、预览图、manifest 已保存并可重建。

### 5.2 UE 与 PvP 验收

- [ ] 母材质和材质实例复用正确；无丢失贴图、无贴图色彩空间错误。
- [ ] 目标平台上帧时间、VRAM、Draw Call 在预算内；低配档可运行。
- [ ] 8 人压力测试下帧率稳定，进入/离开区域不卡顿。
- [ ] 服务器碰撞、命中、拾取与渲染一致；简单碰撞覆盖全部可交互区。
- [ ] 可破坏物服务器同步正确；碎片数量、物理和生命周期有上限。
- [ ] 昼夜/天气/战斗特效下目标可读，队伍色和敌人轮廓清晰。
- [ ] 打包版本可独立运行；更新包大小和加载时间可接受。
- [ ] 所有资产许可证与 AI 商用条款已审计。

## 6. 常见坑与经验

- **不要反复直接生成 3D**：先生成并批准 2D 参考图，再转 3D 更省时省钱；同一物体最多重试 2 次左右，之后改输入或换方法。
- **不要用生成器做所有东西**：硬表面和模块化建筑用 AI 建模更精确；有机/细碎物体才值得生成。
- **不要只改材质却重建模型**：形状合适时 Retexture 即可；能复用库资产就不要重新投入生成 credits。
- **新对话没有记忆**：重要参考图、风格、命名、已完成清单要重新提供；把决定写进项目文件/manifest，而不是只留在聊天里。
- **AI 会“看起来完成”**：它可能声称已经替换/导入，但实际场景里没有；必须用场景列表、实例数和渲染/UE 截图核对。
- **不要无限提高推理强度**：高推理强度更好但更慢、更耗额度；复杂搭建用高，重复整理和小修改用中/低。
- **Marso credits**：只对 PBR、Retexture、重拓扑和新生成计费；Blender 建模/布光/渲染不计费。先用小试点估算，再批量。
- **法线和 ORM**：Blender 与 UE 的法线绿通道和贴图打包方式不同；导入后要实际看，不要想当然。
- **Nanite 不是免费午餐**：它会增加显存/存储/构建时间，且并非所有材质/对象都合适；PvP 低配目标是底线。
- **Blender 好看 ≠ UE 好看**：材质、灯光、GI、曝光、阴影全都要在 UE 里重建和验证。
- **授权风险**：生成的资产可能包含与真实品牌/角色相似的元素；上线前人工审查并记录来源。

## 7. 时间与成本参考（仅来自视频案例）

- 视频作者表示：一把弩/一个凳子用一条提示词即可在 Blender 中生成并可导入 UE；简单物体约几分钟，具体取决于模型和推理强度。
- 作者用 Sensei 流程 + AI 制作一个完整场景约 **1.5 天**（作者估计手工至少一周），同时还能做其他工作；复用模块能进一步节省时间。
- 作者称录制时 OpenAI / Anthropic / Google 任一约 **20 美元/月**的订阅足够完成整个教程，且还剩约一周额度。这是作者当时的个人经验，不是固定价格或额度承诺。
- Marso 需要付费计划或试用；生成/PBR 消耗 credits（示例：生成一条三文鱼约 10 credits）。视频中的额度与价格都会变化，请以官网为准。

## 8. 视频章节速查

| 时间 | 内容 |
| --- | --- |
| 0:00–1:46 | 全 AI 场景演示；有 3D 基础者更有优势；本教程聚焦游戏美术 |
| 1:46–3:18 | Marso 赞助；模型排名每周变化，用最新可用模型 |
| 3:18–5:09 | ChatGPT Codex / Claude Code 项目目录设置；Blender + UE 分工 |
| 5:09–8:38 | 安装 Blender MCP；列出物体、移动立方体测试；MCP 与 bpy 两种控制方式 |
| 8:38–11:46 | 无界面生成雪人；迭代；推理强度与额度 |
| 11:46–14:16 | 先生成 2D 参考再转 3D；多张剑参考图选一张 |
| 14:16–18:37 | PBR 原理；纯图像生成的局限；Marso I2M 与 Retexture |
| 18:37–21:09 | 通过 agent 安装 Marso 和 skills；API Key |
| 21:09–24:47 | 材质迭代：换木色、加细节、截图圈改、新对话附参考 |
| 24:47–28:27 | 一条提示词生成弩→PBR→导入 UE；旋转看高光 |
| 28:27–31:36 | “AI 建模” vs “AI 生成”：按形状选路线 |
| 31:36–34:52 | Marso 内的 Tripo / Hunyuan / Meshy；生成资产修复；对话式修改 UE 资产 |
| 34:22–43:50 | Sensei Environment Workflow 全流程：参考图→拆解→灰模→分支→灯光→UE |
| 43:50–55:20 | 寿司店一次生成案例；小步修改；灯光/材质检查清单；UE 人工微调 |
| 55:20–59:48 | 资产库复用；Retexture 保留 UV；跨项目复用 |
| 59:48–67:20 | Marso UE 插件：生成、Retexture、库、MCP 修改选中资产 |
| 67:20–70:05 | 结语：AI 是放大器，资产仍可手工编辑 |

## 9. 参考来源

1. 视频：`154-【UE5】使用AI操控Blender和UE5做出这个场景.mp4`（Bilibili，约 70:05，含中文字幕）。本地转写见 `.video-analysis/transcript.txt`。
2. Unreal Sensei，*Sensei Environment Workflow*：<https://github.com/UnrealSensei/sensei-environment-workflow>（MIT；README、`sensei/WORKFLOW.md`、`sensei/pipeline/PIPELINE.md`、setup 与 settings 文档）。
3. Sensei 流程交互图：<https://unrealsensei.github.io/sensei-environment-workflow/sensei/pipeline/workflow-graph.html>。
4. Marso Studio 官方文档：<https://docs.m-xr.com/>（Blender、agent 建模、Unreal Engine 集成）。
5. Marso 官方文章《How Unreal Sensei builds game environments with an AI agent and Marso》（2026-12-10）：<https://marso.app/blog/ai-agent-game-environments>。
6. Blender Lab MCP server：<https://www.blender.org/lab/mcp-server/>。
7. Blender / Unreal Engine / Tripo / Hunyuan / Meshy / OpenAI / Anthropic / Google 的官方文档与当前模型列表（版本和价格以官网为准）。

> 本流程文档为团队内部操作指南，不替代各工具的许可协议、UE 官方性能指南和游戏的网络安全/合规评估。
