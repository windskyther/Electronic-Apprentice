<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./.github/assets/logo-wordmark-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="./web/public/logo-wordmark.png" />
  <img src="./web/public/logo-wordmark.png" alt="ge-fēra" width="340" />
</picture>

<br />

**Local-First 跨端 AI 学习工作台**  
Web · Windows Desktop · Android

<p>
  <a href="https://github.com/windskyther/ge-fera_An-Electronic-Apprentice/releases/latest/download/ge-fera-windows-x64-setup.exe">
    <img src="https://img.shields.io/badge/Windows_Desktop-下载安装包_(.exe)-1c1917?style=for-the-badge&logo=windows11&logoColor=faf6f2" alt="Download Windows Desktop" />
  </a>
  &nbsp;
  <a href="https://github.com/windskyther/ge-fera_An-Electronic-Apprentice/releases/latest/download/ge-fera-android.apk">
    <img src="https://img.shields.io/badge/Android-下载安装包_(.apk)-0f766e?style=for-the-badge&logo=android&logoColor=ffffff" alt="Download Android APK" />
  </a>
</p>

<p>
  <a href="https://github.com/windskyther/ge-fera_An-Electronic-Apprentice/releases">全部版本 Releases</a>
  &nbsp;·&nbsp;
  <a href="./LICENSE">MIT License</a>
</p>

</div>

---

## 核心功能

- **AI 对话与智能路由**：支持流式输出、联网搜索、多对话管理与文档/图片直传，自动路由至课程、精读或小悟。
- **课程空间与精读**：沉淀 PDF / DOCX / Markdown 讲义、批注、板书识别与跨课关联；内置 KaTeX 公式渲染、代码高亮与 L1 / L2 / L3 分级助学。
- **特色 · 电子学生**：费曼教学法与显式认知图谱，闭卷防泄漏考试并可溯源到你的原话盲区。
- **跨端协同（6 位码直连）**：免账号、免同网，输入 6 位配对码即可在 Windows 与 Android 间端到端加密双向进度同步。

---

## Quick Start

```bash
npm install
```

### Web 浏览器端（`web/`）

```bash
npm run dev:web       # 启动本地开发服务
npm run build:web     # 构建生产静态包
npm run typecheck     # TypeScript 类型检查
npm test              # 运行核心单元测试
```

### Windows 桌面端（`desktop/`）

```bash
npm run dev:desktop   # 启动 Tauri 2 开发预览
npm run build:desktop # 打包 Windows 安装包
```

### Android 端（`mobile/`）

```bash
npm --prefix mobile install
npm --prefix mobile run android:add
npm --prefix mobile run android:sync
```

---

## 目录结构

```text
ge-fera_An-Electronic-Apprentice/
├── web/                # Web 核心（React 19 + Vite + TypeScript + React Flow + Dexie）
│   ├── public/         # ge-fēra Logo 与 PWA 清单
│   ├── src/
│   │   ├── core/       # 电子学生大脑、联网检索、6 位码 E2EE 同步、LLM 流式客户端
│   │   ├── components/ # 对话、课程空间、精读、脑图谱、跨端直连与设置弹窗
│   │   ├── i18n/       # 中英双语文案
│   │   ├── presets/    # 内置示例课程与预设模型接口
│   │   ├── store/      # Zustand + IndexedDB 本地持久化
│   │   └── platform/   # Web / Desktop / Android 运行时桥接
│   └── tests/          # 核心引擎单元测试
├── desktop/            # Windows 桌面端（Tauri 2 Rust 壳层、原生 HTTP 与独立悬浮窗）
├── mobile/             # Android 端（Capacitor 7、自适应图标、固定签名配置）
└── package.json        # 根目录统一依赖与脚本
```

---

## License

[MIT](./LICENSE) © windskyther
