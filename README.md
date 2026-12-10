# Electronic Apprentice · 电子学生

> **Reverse the role** — You raise an AI student who strictly only knows what you have taught them.  
> 反转“AI 教人”为“人教 AI”：基于门徒效应（Protégé Effect）的轻量化开源费曼学习工具（Web + Windows 桌面端，Local-First 零后端）。

[![License: MIT](https://img.shields.io/badge/License-MIT-1c1917.svg)](./LICENSE)
[![Web](https://img.shields.io/badge/Web-React_19_+_Vite_+_TypeScript-57534e.svg)](#quick-start)
[![Desktop](https://img.shields.io/badge/Desktop-Tauri_2_Windows_~3_MB-059669.svg)](#quick-start)

---

## 核心特色

- **显式大脑与受限闭卷检验**  
  授课阶段将你的讲解忠实转录为可视化认知图谱（保留误区与模糊边界，绝不偷偷纠错）；闭卷考场隔离对话历史，强制学生仅依据脑内规则逐步推理作答，杜绝用预训练常识“偷偷答对”。
- **错因精准溯源与动态掌握度**  
  考场答错后自动标红错误节点，并一键定位回你当初讲偏或讲漏的那一句原话；支持 0–100% 实时掌握度计算与 5 阶段机器人形态演化。
- **双模式 + 三档学生底子**  
  - **自由漫谈模式**：零前置打开即聊，寒暄静默降噪，自动提炼话题名，支持按当前脑图谱一键「现出一题」闭卷抽查。
  - **教材精讲模式**：支持本地上传 `.pdf` / `.docx` 参考底稿（仅考官可见，判卷附带页码/章节原文对照）或粘贴笔记自动出题，内置物理 / 计算机 / 英语 3 个示例副本，支持零基础 / 初阶 / 进阶三档知识起点。
- **双端极简与独立半透明伴学悬浮窗**  
  纯前端 Local-First（数据全存本机 IndexedDB，支持 `.json` 导入导出）；Windows 桌面端基于 Tauri 2 构建（安装包仅 ~2.5 MB），原生 HTTP 绕过 CORS（兼容 DeepSeek / 高校本地集群 / Ollama），自带独立可拖拽**半透明置顶伴学小窗**，与主窗口实时同步。

---

## Quick Start

```bash
npm install
```

### Web 浏览器版（`web/`）

```bash
npm run dev:web       # 启动本地 Web 开发服务
npm run build:web     # 构建生产静态包（输出至 web/dist）
npm test              # 运行核心引擎单元测试
```

打开浏览器即可直接使用（左下角设置支持切换 **真实大模型 API** / **本地 Ollama** / **免 Key 演示模式**）。

### Windows 桌面版（`desktop/`）

```bash
npm run dev:desktop   # 启动 Tauri 2 桌面端开发预览
npm run build:desktop # 打包 Windows .exe 与 NSIS 安装包
```

打包产物位于 `desktop/src-tauri/target/release/`。

---

## 目录结构

```text
Electronic-Apprentice/
├── web/                # Web 浏览器端（React 19 + Vite + TypeScript + React Flow + Dexie）
│   ├── public/
│   ├── src/
│   │   ├── core/       # 显式大脑引擎、Grounded CoT 校验器与高兼容 LLM 客户端
│   │   ├── components/ # 对话区、可拖拽脑图谱、考场诊断、半透明伴学小窗
│   │   ├── presets/    # 内置示例副本与三档前置知识图谱
│   │   ├── store/      # Zustand 状态管理 + 本机 IndexedDB + 跨窗口实时同步
│   │   └── platform/   # Web / Desktop 运行时桥接层
│   └── tests/          # 核心引擎单元测试
├── desktop/            # Windows 桌面端（Tauri 2 Rust 壳层、原生 HTTP 与独立悬浮窗）
│   └── src-tauri/
└── package.json        # 根目录统一依赖与快捷脚本
```

---

## License

[MIT](./LICENSE) © windskyther
