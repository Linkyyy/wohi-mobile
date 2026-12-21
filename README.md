# Wohi 词典 · 手机版

[安装包与版本记录](https://github.com/Linkyyy/wohi-mobile/releases) · [iPhone 和 iPad 安装说明](docs/ios.md) · [词库来源与构建](offline/README.md)

Wohi 是英汉、日汉双语词典。Android 和 iOS 使用 Capacitor 8 打包，界面和词库随应用安装。第一次打开即可离线查词，无需先登录或下载数据。

- 内置英语 30,009 个词头、日语 38,567 个词头。支持假名、罗马字、中文反查、英语不规则词形、日语动词变形和音调图。
- 搜索时在本机显示候选词。点击日语动词的「变型」打开变形表。691 个日语核心词头附带预生成发音。
- 支持单词及例句收藏、分组、卡片速记、随机抽词和听音选词。手机通过系统分享菜单导出 JSON、Excel、CSV 或 TSV。完整备份建议选择 JSON。网页端的打印与 PDF 导出仅在浏览器提供。
- 访客收藏和历史记录保存在应用本地，与手机浏览器分开。卸载前请导出备份。登录后可使用网站账号同步收藏，也可以在账号面板手动合并本机收藏。

## 安装

Android 7.0 及以上需要 Android System WebView 100 或更新版本。测试 APK 使用调试签名，可以直接安装。发布到应用商店或长期维护更新时，请使用自己妥善保管的正式签名密钥。

iOS 和 iPadOS 支持 15.4 及以上。模拟器包适用于 Mac 上的 Xcode 模拟器。未签名 IPA 不能直接安装到 iPhone 或 iPad，真机安装请参照 [Xcode 签名步骤](docs/ios.md)。

## 网络和数据

应用通过 HTTPS 连接 [wohi.applicat.cloud](https://wohi.applicat.cloud/)。启动时会尝试恢复登录会话。账号、同步、未内置的发音和本机未命中后的联网补查需要网络。补查会发送已提交的完整查询，候选词在本机生成。站内语音使用内容编号。离线状态下仍可查词、播放内置音频和使用访客生词本。复制的链接指向公开网页。

## 开发

使用 Node.js 24。在项目根目录执行以下命令。

```sh
npm ci
npm test
npm run sync
```

Android 需要 JDK 21、Android SDK Platform 36 及 Build Tools。在 Android Studio 打开 `android/`，或配置 `ANDROID_HOME` 后运行以下命令。

```sh
cd android
./gradlew assembleDebug
# android/app/build/outputs/apk/debug/app-debug.apk
```

在安装了 Xcode 26 和 iOS SDK 的 Mac 上完成同步后，运行 `bash scripts/ios-build.sh` 生成模拟器包及未签名 IPA，或使用 `npx cap open ios` 在 Xcode 中签名运行。

修改源文件后重新运行 `npm run sync`。网页源文件在 `web/`，原生接口封装在 `scripts/native.js`，数据及检索逻辑在 `offline/`。`www/` 和两个平台中的网页副本由脚本生成。两端的图标可以用 `artwork/generate.sh` 重新生成。

## 来源

本项目基于 [Wohi 网页版 a3b14ab](https://github.com/Linkyyy/woji/tree/a3b14ab62cd50f41fa3b53be82098143fba59225)。数据、例句、语音和音调的来源、署名与许可见[英语](offline/data/SOURCES-English.md)及[日语](offline/data/SOURCES-Japanese.md)，也可在应用的「设置 → 离线词库来源与许可」中查阅。字体许可见 [Source Serif 4](web/assets/LICENSE-SourceSerif4.txt)。

## 测试版发布

GitHub Actions 在主分支的应用代码变更后构建 iOS，并在 iPhone 模拟器上启动应用。推送 `v*` 版本标签时，会在独立的 Linux 和 macOS 环境生成三个安装包，核对签名、归档结构和两端的离线引擎，再上传至 GitHub Release 草稿。公开发布前请确认发布说明及校验值。

每次在全新的构建机上生成 Android 调试包时，签名可能改变，导致无法覆盖安装。请先在生词本导出 JSON 备份，再卸载旧测试包，安装后导入。正式分发需使用长期保存的自有密钥。
