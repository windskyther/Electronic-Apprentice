# ge-fēra · 同行学伴

> **From classroom capture to true mastery** — Local-First, cross-course AI study workspace with the signature **Electronic Apprentice (电子学生)** Protégé-Effect verification engine.  
> 面向大学生的跨端可溯源 AI 学习工作台：以**课程知识库、沉浸式公式/双语精读、跨课关联检索与间隔重复复习**为主干，内置反转角色王牌特色「**电子学生 · 费曼排雷**」（Web + Windows 桌面端，Local-First 零后端）。

[![License: MIT](https://img.shields.io/badge/License-MIT-1c1917.svg)](./LICENSE)
[![Web](https://img.shields.io/badge/Web-React_19_+_Vite_+_TypeScript_+_KaTeX-57534e.svg)](#quick-start)
[![Desktop](https://img.shields.io/badge/Desktop-Tauri_2_Windows_~3_MB-059669.svg)](#quick-start)

---

## 核心功能体系

- **课程空间与跨课知识关联（主干底座）**  
  以课程/项目为单位长期沉淀 PDF / DOCX / Markdown 讲义、公式速记、阅读批注与专业术语本；内置零后端双语 IDF 全库检索，阅读新课程（如 Transformer 论文）时自动关联历史课程（如高数方差缩放）中的相关推导。
- **沉浸式精读与三档可控助学（防能力错觉）**  
  真实 PDF Canvas 翻页阅读 + 全局 KaTeX 数学公式与代码高亮渲染；支持划词按 **`L1 仅提示思路` / `L2 推导拆解与双语术语` / `L3 交给电子学生反向考我`** 自由选择 AI 介入程度，把思考主动权留在学生手里。
- **王牌特色：「电子学生 · 费曼排雷引擎」（Protégé Effect）**  
  显式大脑图谱 + 闭卷物理隔离 + Grounded CoT 代码级校验 + 确定性错因溯源（同步锚定原话与课程原文）；答错知识点自动回流至首页 SM-2 间隔重复复习卡片。
- **多端自适应与独立半透明伴学悬浮窗**  
  桌面侧栏 + 平板双栏 + 手机底部导航全响应适配；纯前端 Local-First（IndexedDB 离线存储，支持 `.json` 导入导出）；Windows Tauri 2 桌面端原生 HTTP 绕过 CORS，自带独立可拖拽**半透明置顶伴学悬浮窗**。

---

## Quick Start

```bash
npm install
```

### Web 浏览器版（`web/`）

```bash
npm run dev:web       # 启动本地 Web 开发服务
npm run build:web     # 构建生产静态包（输出至 web/dist）
npm run typecheck     # 运行 TypeScript 类型检查
npm test              # 运行核心引擎单元测试
```

打开浏览器即可直接使用（左下角设置支持切换 **真实大模型 API** / **本地 Ollama** / **免 Key 演示模式**；环境变量配置可参考根目录 `.env.example`）。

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
│   │   ├── i18n/       # 中英双语界面国际化文案
│   │   ├── presets/    # 内置示例副本与三档前置知识图谱
│   │   ├── store/      # Zustand 状态管理 + 本机 IndexedDB + 跨窗口实时同步
│   │   └── platform/   # Web / Desktop 运行时桥接层
│   └── tests/          # 核心引擎单元测试
├── desktop/            # Windows 桌面端（Tauri 2 Rust 壳层、原生 HTTP 与独立悬浮窗）
│   └── src-tauri/
├── docs/               # 架构设计、项目规划与演示脚本
├── eval/               # 防知识泄漏与 Grounded CoT 评测用例与脚本
├── .env.example        # OpenAI 兼容 API / Ollama 环境变量示例
└── package.json        # 根目录统一依赖与快捷脚本
```

---

## License

[MIT](./LICENSE) © windskyther
