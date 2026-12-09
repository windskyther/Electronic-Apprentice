# Electronic Apprentice（电子徒弟）项目计划文档

> **项目定位**：面向学生的开源 AI 逆向费曼学习工具（Web + Windows 轻量化桌面端），兼顾开源社区作品与学科/创新竞赛参赛。  
> **目标仓库**：`https://github.com/windskyther/Electronic-Apprentice`  
> **一句话愿景**：反转“AI 教人”为“人教 AI”——养一个**严格只知道你教过它的知识**的电子徒弟，用它的考场翻车和逻辑盲区，倒逼你真正把知识学透。

---

## 1. 背景、痛点与核心差异

### 1.1 现有 AI+学习工具的局限
当前市面上的 AI 学习产品高度同质化（PDF/视频总结、AI 闪卡、拍照搜题、通用答疑助手），存在三个核心问题：
1. **停留在信息搬运，未触发认知重构**：AI 替学生总结、替学生答题，导致“看懂了”的流畅性错觉（Illusion of Competence），一上考场或实操就写不出来。
2. **现有“费曼工具”容易穿帮且枯燥**：简单用 Prompt 让大模型“扮演学生”，模型往往会忍不住泄露预训练知识（答对你不曾教过的题），或者只是机械打分，缺乏互动趣味与真实反馈。
3. **部署重、门槛高**：依赖后端数据库与账号体系，学生部署或线下演示成本高。

### 1.2 本项目的核心创新与差异点
* **理论扎实（学习科学驱动）**：基于教育心理学中的 **门徒效应（Protégé Effect）** 与 **概念转变（Conceptual Change）** 理论，以“教”促“学”。
* **核心技术创新（防知识泄露的显式大脑机制）**：提出 **Explicit Belief Graph（显式认知图谱） + Grounded CoT（受限引用推理）** 架构，强制 AI 徒弟在考试时只能调用学生亲口教过的规则节点，杜绝“大模型偷偷作弊”。
* **可视化错因溯源（强演示效果）**：徒弟大脑实时以知识图谱呈现；一旦考场答错，系统直接**反向高亮定位到“你在第几轮讲的哪句话含糊或讲错了”**。
* **极致轻量化与双端协同**：Local-First（纯前端本地优先、零后端），一套代码同时产出 Web 版和 **Tauri 2 Windows 桌面版（安装包 < 10 MB）**，支持**置顶伴学迷你窗**与本地模型（Ollama）离线运行。

---

## 2. 目标用户与典型使用场景

* **核心用户**：中学生、大学生、备考/自学人群（理工科概念理解、编程基础、外语语法、文科概念辨析）。
* **核心场景**：
  1. **课后/网课实时复述**：打开 Windows 置顶伴学小窗，边看网课/PDF 边用自己的话给徒弟讲刚学完的小节。
  2. **考前自查“假懂”**：把错题或教材知识点粘贴进系统自动出题，派徒弟去考试——徒弟答错的地方，就是自己没真正讲透的盲区。
  3. **开箱即用体验（比赛/开源演示）**：内置 3 个典型学科关卡，2 分钟内可完整展示“讲得含糊 → 徒弟误解 → 考场翻车 → 溯源纠偏 → 通关”全流程：
     * 物理：《牛顿运动定律与惯性》（经典生活直觉误区）
     * 计算机：《递归与调用栈》（理工科高频难点）
     * 英语/通识：《虚拟语气》或《边际效应与沉没成本》（展示跨学科通用性）

---

## 3. 功能规划（按优先级分级）

### P0：MVP 核心学习闭环（Web 端优先跑通）
- [x] **学习主题与徒弟创建**：支持选择内置学科副本，或粘贴任意课本/笔记/错题文本一键生成本轮考核题库。
- [x] **师徒听课对话**：徒弟根据当前脑内盲区主动发问（而非泛泛夸奖），暴露学生跳步和模糊表述。
- [x] **实时脑内知识图谱（Belief Graph）**：可视化展示徒弟当前记住的概念节点、规则连线及状态染色（`模糊黄` / `错误红` / `扎实绿`）。
- [x] **受限盲答考试模式**：隐藏对话历史，强制徒弟仅凭 `Brain JSON` 逐步推理作答，实时展示每一步调用了哪条“师父教过的规则”。
- [x] **错因溯源与诊断单**：答错后自动定位源头教学消息，学生可一键跳转补课、更新图谱并发起重考。
- [x] **零后端本地配置**：支持自定义 OpenAI 兼容接口（DeepSeek / 通义千问 / 智谱 / OpenAI / 本地 Ollama），所有数据存本地 IndexedDB。

### P1：Windows 桌面端落地与体验打磨
- [ ] **Tauri 2 轻量化打包**：产出极简 Windows `.exe / .msi` 安装包，复用系统 WebView2。
- [ ] **原生 HTTP 代理（绕过 CORS）**：借助 `tauri-plugin-http`，彻底解决浏览器直连部分大模型 API 或本地服务的跨域问题。
- [ ] **置顶伴学模式（Always-on-Top Mini Mode）**：一键切换迷你侧边悬浮窗，方便边看网课/文档边教徒弟。
- [x] **徒弟档案导入/导出**：支持将训练好的徒弟打包成 `.json` 文件备份或发给同学测试切磋。
- [x] **免 Key 交互式演示模式**：内置 1 套预录状态流，评委或 GitHub 访客不填 API Key 也能点击体验核心交互。

### P2：开源生态与竞赛加分项
- [ ] **防知识泄露评测套件（`eval/`）**：自动化脚本对比“普通角色扮演 Prompt”与“Belief Graph 约束架构”的防穿帮率，产出可视化图表供答辩使用。
- [ ] **徒弟性格/学习风格切换**：例如“死抠字眼型”“过度类比型”“爱钻牛角尖型”，提升趣味性与复玩价值。
- [ ] **学习复盘报告导出**：一键导出 Markdown 格式的《教学诊断与知识盲区笔记》。

---

## 4. 系统架构与技术选型

### 4.1 整体架构（Local-First 零后端）

```mermaid
flowchart LR
    UI["Web / Tauri 2 Desktop UI<br/>(React + Tailwind + React Flow)"] --> State["状态机与引擎层<br/>(Zustand + Belief Engine)"]
    State --> Store["本地持久化<br/>(IndexedDB / Dexie.js)"]
    State --> Adapter["AI 请求适配层<br/>(Web Fetch / Tauri Native HTTP)"]
    Adapter --> CloudLLM["云端兼容 API<br/>(DeepSeek / Qwen / OpenAI)"]
    Adapter --> LocalLLM["本地离线模型<br/>(Ollama)"]
```

### 4.2 轻量化技术栈选型

| 层次 | 技术选型 | 轻量化与优势说明 |
| :--- | :--- | :--- |
| 构建与前端 | Vite + React 18/19 + TypeScript + Tailwind CSS | 热更新快、类型安全、打包体积小 |
| 桌面端容器 | Tauri 2（Rust 极简壳层） | 复用 Windows WebView2，安装包仅 ~5–8 MB，内存占用极低 |
| 图谱可视化 | React Flow | 支持自定义节点状态颜色、高亮溯源边、交互流畅 |
| 状态与本地库 | Zustand + Dexie.js（IndexedDB） | 零后端依赖，离线可用，支持导出 JSON 存档 |
| LLM 接入 | OpenAI 兼容协议 + Structured JSON Output | 无需重型 Agent 框架，纯 TS 即可稳定驱动 |
| CI/CD 发布 | GitHub Actions + GitHub Pages / Vercel | 打 Tag 自动发布 Web 站与 Windows 安装包 |

### 4.3 预期代码目录结构

```text
Electronic-Apprentice/
├── docs/
│   ├── PROJECT_PLAN.md          # 项目计划文档（本文件）
│   └── ARCHITECTURE.md          # 核心脑机制与 Prompt 设计说明
├── eval/                        # 防泄露对比评测集与测试脚本（比赛数据支撑）
├── src/
│   ├── core/
│   │   ├── brain/               # ApprenticeBrain Schema、图谱合并与状态计算
│   │   ├── prompts/             # Extractor / Apprentice / Examiner 三套 Prompt
│   │   └── llm/                 # 统一模型适配器（Web Fetch / Tauri HTTP / Ollama）
│   ├── presets/                 # 内置 3 个学生向演示关卡（物理/CS/英语）
│   ├── store/                   # Zustand 状态管理 + Dexie.js 本地数据库
│   ├── components/
│   │   ├── BrainGraph/          # 实时脑内知识图谱与错因高亮组件
│   │   ├── ApprenticeAvatar/    # 徒弟状态表情（困惑/记笔记/自信答错/顿悟）
│   │   ├── ChatPanel/           # 师徒听课对话区
│   │   └── ExamPanel/           # 考场盲答与错因诊断面板
│   └── App.tsx
├── src-tauri/                   # Tauri 2 Windows 桌面端配置与置顶窗口命令
└── package.json
```

---

## 5. 核心技术方案：防泄露显式大脑引擎

如何让大模型真正“只知道你教过的内容”而不靠预训练记忆作弊，是本项目的核心工程难题与比赛亮点。

### 5.1 显式大脑数据结构（`ApprenticeBrain`）

```ts
export type NodeStatus = 'vague' | 'flawed' | 'solid';

export interface ConceptNode {
  id: string;
  label: string;              // 概念名称，如 "惯性"
  understanding: string;      // 徒弟用自己的话记住的理解（保留字面误解）
  confidence: number;         // 0 ~ 1
  status: NodeStatus;         // vague(模糊) | flawed(存疑/矛盾) | solid(清晰)
  sourceMessageIds: string[]; // 溯源：源自师父的哪几条对话
}

export interface LearnedRule {
  id: string;
  statement: string;          // 徒弟总结的规则/因果，如 "不受力物体会慢慢停下"
  relatedConceptIds: string[];
  sourceMessageIds: string[]; // 用于考场答错后精准回溯
}

export interface KnowledgeGap {
  id: string;
  question: string;           // 徒弟当前的困惑/未覆盖的边界条件
  resolved: boolean;
}

export interface ApprenticeBrain {
  subject: string;
  concepts: ConceptNode[];
  rules: LearnedRule[];
  gaps: KnowledgeGap[];
  masteryScore: number;       // 综合掌握度（基于近期考试通过率）
}
```

### 5.2 三角色协作流程（听课 → 考试 → 溯源）

```mermaid
sequenceDiagram
    actor Student as 学生（师父）
    participant Extractor as 大脑记录官 (Extractor)
    participant Brain as 显式大脑 (Brain JSON)
    participant Apprentice as 电子徒弟 (Apprentice)
    participant Examiner as 隐形考官 (Examiner)

    Student->>Extractor: 输入讲解内容（msg_id = M3）
    Extractor->>Brain: 严格按字面抽取概念/规则/盲区（绑定 M3，禁止自动纠错）
    Brain-->>Apprentice: 同步最新脑内认知
    Apprentice-->>Student: 基于盲区追问或复述理解

    Student->>Examiner: 发起小测 / 导入考题
    Examiner->>Apprentice: 下发考题（隔离对话历史，仅传入 Brain JSON）
    Apprentice->>Apprentice: 强制每步推理引用 rule_id（Grounded CoT）
    Apprentice-->>Examiner: 提交答题步骤（含引用的 rule_id）与答案
    Examiner-->>Student: 判卷 + 溯源高亮（指出 M3 讲解漏洞导致 rule_id 记错）
```

### 5.3 防知识泄露的关键机制
1. **上下文物理隔离**：考试阶段**不传入**历史聊天记录和系统百科，只把当前 `ApprenticeBrain` JSON 喂给答题模型。
2. **强制引用约束（Grounded CoT）**：要求答题输出 JSON 中每一步推理必须附上 `used_rule_id` 或 `used_concept_id`；若脑内无对应规则，强制进入 `guess_or_stuck` 分支（坦白不会或按已有错误规则强行套用）。
3. **对抗式出题**：考官专门挑学生**没讲清边界条件**的题目，让“假懂”立刻现形。

---

## 6. 分阶段开发计划（5 周里程碑）

| 阶段 | 周期 | 核心目标 | 关键交付物 & 验收标准（DoD） |
| :--- | :--- | :--- | :--- |
| **Phase 1：引擎与防泄露验证** | 第 1 周 | 验证核心“大脑机制”不穿帮 | 1. 完成 `ApprenticeBrain` Schema 与 3 套核心 Prompt<br>2. 搭建 `eval/` 10 个经典误区用例脚本<br>3. 对比验证：受限脑图谱架构的防泄露率显著高于普通 Roleplay Prompt |
| **Phase 2：Web 端完整闭环** | 第 2–3 周 | 跑通学生端完整交互与视觉体验 | 1. 初始化 Vite + React + TS + Tailwind + React Flow + Dexie.js<br>2. 完成听课、实时图谱染色、考场盲答、错因溯源跳转闭环<br>3. 内置 3 个开箱即用学科副本 + 自定义文本出题 + 模型配置页 |
| **Phase 3：Windows 桌面端落地** | 第 4 周 | Tauri 2 双端封装与桌面特色功能 | 1. 集成 Tauri 2，跑通 Windows `.exe / .msi` 构建（安装包 < 10 MB）<br>2. 接入原生 HTTP 解决 CORS，实现置顶伴学迷你窗与 `.json` 档案导入导出<br>3. 完成免 Key 离线演示模式 |
| **Phase 4：开源发布与竞赛包装** | 第 5 周 | 提升 GitHub 吸引力与答辩竞争力 | 1. 完善中英文 README、15 秒核心亮点 GIF、架构图与 GitHub Actions 自动发版<br>2. 招募 5–10 名学生完成 20 分钟试用小实验（收集前后测/问卷数据）<br>3. 输出竞赛项目书、评测对比图与 2 分钟现场演示脚本 |

---

## 7. 开源与竞赛筹备清单

### 7.1 开源社区（GitHub）
* **开源协议**：推荐 `MIT` 或 `Apache-2.0`，对社区和评委最友好。
* **首页第一屏即亮点**：放一张 15 秒动图——展示“学生讲漏了一个前提 → 徒弟一脸自信答错 → 点击红框定位到刚刚讲错的那句话 → 补讲后图谱变绿并答对”。
* **零门槛体验**：提供 Vercel / GitHub Pages 在线体验链接（含免 Key 演示模式）+ GitHub Releases 直接下载 Windows 安装包。

### 7.2 竞赛答辩加分材料
* **硬核评测数据**：在 `eval/` 中跑通至少 2–3 个模型（如 DeepSeek、Qwen、本地小模型）在“有/无显式大脑约束”下的防泄露对比柱状图。
* **真实学习成效佐证**：组织小规模学生盲测（对照组普通看书 vs 实验组使用电子徒弟），记录概念辨析题正确率提升与主观体验评分。
* **现场演示容错方案**：现场网络不稳定时，可无缝切换 **本地 Ollama 离线模式** 或 **免 Key 预录演示模式**，确保演示 100% 稳定。

---

## 8. 风险评估与应对策略

| 潜在风险 | 影响 | 应对措施 |
| :--- | :--- | :--- |
| 小参数模型不遵守严格 JSON 格式，导致图谱解析崩溃 | 交互中断 | 启用 API 原生 `response_format: json_object`；前端增加 Zod 校验 + 容错解析 + 单次自动重试 |
| 强模型（如大模型旗舰版）在考试时仍隐性泄露正确知识 | 削弱核心卖点 | 考试 Prompt 拆分为“规则匹配检索 + 受限步骤生成”；对未命中 `rule_id` 的推理步骤在代码层做二次校验拦截 |
| 浏览器端直接调用部分大模型接口触发 CORS 报错 | Web 端不可用 | Web 端默认推荐支持 CORS 的厂商（如 DeepSeek/OpenRouter）或本地 Ollama（配置 `OLLAMA_ORIGINS`）；Windows 桌面端走 Tauri 原生 HTTP 彻底规避 |
| 连续对话导致 Token 消耗偏高 | 学生使用成本高 | 考试态仅传压缩后的 `Brain JSON`（不传完整历史对话），大幅降低 Token 消耗，同时让便宜/免费模型也能流畅运行 |
