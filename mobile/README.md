# ge-fēra Android (Capacitor)

## 方式一：GitHub Actions 云端自动构建 APK（推荐，本机无需安装 JDK / Android SDK）

1. 推送代码到 GitHub `main` 分支，或在仓库 **Actions -> Build Android APK -> Run workflow** 手动触发。
2. 等待约 2–3 分钟，下载 Artifact 中的 `ge-fera-android-debug.apk` 安装到 Android 手机。

## 方式二：本机 Android Studio 构建

```bash
npm --prefix web run build
npm --prefix mobile install
npm --prefix mobile run android:add
npm --prefix mobile run android:sync
npm --prefix mobile run android:open
```

## 局域网直连说明

Windows 端打开「跨端互联」开启本机服务后，Android 端输入 IP + 4 位 PIN 即可零云端直连同步板书照片、阅读进度与小悟大脑快照，弱网离线自动入队续传。
