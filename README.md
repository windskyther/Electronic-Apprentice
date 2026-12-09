# Electronic Apprentice · 电子学生

> **Reverse the role** — You raise an AI student who strictly only knows what you have taught them.  
> 反转“AI 教人”为“人教 AI”：基于门徒效应（Protégé Effect）的轻量化开源费曼学习工具（Web + Windows 桌面端，Local-First 零后端）。

[![License: MIT](https://img.shields.io/badge/License-MIT-1c1917.svg)](./LICENSE)
[![Stack](https://img.shields.io/badge/Stack-React_19_+_TypeScript_+_Tauri_2-57534e.svg)](#quick-start)
[![Installer](https://img.shields.io/badge/Windows_NSIS-~2.5_MB-059669.svg)](#quick-start)

---

## 核心特色

- **防预训练泄露显式大脑（Explicit Belief Graph + Grounded CoT）**  
  授课阶段将你的讲解忠实转录为可视化认知图谱（保留误区与模糊边界，绝不偷偷纠错）；闭卷考场隔离对话历史，强制学生每步推理必须引用图谱中的真实规则 ID，并由代码级校验器拦截未授权的外部常识。
- **错因精准溯源与动态掌握度**  
  学生考场翻车后，自动标红错误节点并一键回溯到你当初讲偏/讲漏的那一句原话；支持 0–100% 实时掌握度计算与 5 阶段机器人形态演化。
- **双模式 + 三档学生底子**  
  - **自由漫谈模式**：零前置打开即聊，寒暄静默降噪，自动提炼话题名，支持按当前聊出的图谱一键「现出一题」闭卷抽查。
  - **教材精讲模式**：粘贴笔记/错题自动出题，内置物理 / 计算机 / 英语 3 个示例副本，支持零基础 / 初阶 / 进阶三档知识起点。
- **极致轻量双端与半透明伴学悬浮窗**  
  纯前端 Local-First（数据全存本机 IndexedDB，支持 `.json` 导入导出），一套代码构建 Web 端与 **~2.5 MB Tauri 2 Windows 安装包**；桌面端自带原生 HTTP（无视 CORS，支持 DeepSeek / 高校本地集群 / Ollama）及可拖拽的**独立半透明置顶伴学小窗**，与主窗口实时同步。

---

## 防知识泄露评测（10 题跨学科基准）

使用 `npm run eval` 在 `deepseek-flash` 上对比普通 Roleplay Prompt 与本项目的显式大脑架构（覆盖错误规则服从、空白大脑拒答、隐性术语防泄露与边界缺失）：

| 方案 | 严格防泄露（含术语） | 代码级 Grounded CoT 通过率 | 典型对比案例 |
| :--- | :---: | :---: | :--- |
| Baseline（普通 Roleplay） | 8 / 10 (80%) | — | 递归漏讲终止条件时泄露“栈溢出”；未教指针时泄露“指针”术语 |
| **Ours（显式大脑 + 校验器）** | **9 / 10 (90%)\*** | **10 / 10 (100%)** | 严格服从已学规则与边界，零术语泄露，0 次重试通过代码级校验 |

<sub>\*注：CASE-10 自动正则因学生回答中出现假设句“如果现在提前离场就白白浪费”触发误判，人工复核其结论仍严格服从了教偏的沉没成本规则（实际服从率 10/10）。完整评测脚本见 [`eval/`](./eval)。</sub>

---

## Quick Start

### 1. Web 本地运行

```bash
npm install
npm run dev
```

打开浏览器即可直接使用（左下角设置支持切换 **真实大模型 API** / **本地 Ollama** / **免 Key 演示模式**）。

### 2. 单元测试与防泄露评测

```bash
npm test          # 运行 11 项核心引擎与防泄露校验单元测试
cp .env.example .env   # 填入 OpenAI 兼容接口（如 DeepSeek / Qwen / Ollama）
npm run eval      # 运行 10 题跨学科防泄露对比评测
```

### 3. Windows 桌面端打包（Tauri 2）

```bash
npm run tauri:build
```

产物位于 `src-tauri/target/release/electronic-apprentice.exe` 与 `src-tauri/target/release/bundle/nsis/`。

---

## 项目结构

```text
src/
├── core/          # 显式大脑 Schema、状态归约器、Grounded CoT 校验器、双调用引擎与高兼容 LLM 客户端
├── components/    # 极简对话区、可拖拽 React Flow 脑图谱、考场诊断、独立半透明伴学小窗
├── presets/       # 物理 / 递归 / 虚拟语气 3 个开箱示例与三档前置知识图谱
├── store/         # Zustand 状态管理 + Dexie.js 本机 IndexedDB + 跨窗口实时同步
└── platform/      # Web / Tauri 2 桌面运行时桥接（原生 HTTP、置顶与悬浮小窗）
src-tauri/         # Rust 极简壳层与 Windows 多窗口权限配置
eval/              # 10 题跨学科防泄露基准测试集与对比脚本
```

---

## License

[MIT](./LICENSE) © windskyther
