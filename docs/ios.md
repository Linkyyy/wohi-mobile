# 在 iPhone 和 iPad 上运行 Wohi 词典

应用支持 iOS 和 iPadOS 15.4 及以上版本。只想在 Mac 上试用时，使用模拟器包即可。真机安装需要 Apple 签名，下面介绍如何用自己的账号从源码签名。

## 从源码构建

在装有 Xcode 26、iOS SDK 和 Node.js 22 或更高版本的 Mac 上，从仓库根目录运行以下命令。首次构建需要联网下载 npm 和 Swift Package Manager 依赖。

```bash
npm ci
npm run sync
bash scripts/ios-build.sh
```

修改网页、离线数据、插件或 Capacitor 配置后，重新运行 `npm run sync`。同步会覆盖 `ios/App/App/public`，请在 `web/` 和 `offline/` 中维护源码。

| 产物 | 用途 |
| --- | --- |
| `dist/Wohi-ios-simulator.zip` | 解压后将 `App.app` 拖到已启动的 iOS 模拟器中 |
| `dist/Wohi-ios-unsigned.ipa` | 包含未签名的真机程序 `Payload/App.app`，不能直接安装到 iPhone、iPad 或上传至 TestFlight |

也可以先启动一台模拟器，再从命令行安装模拟器包。

```bash
ditto -x -k dist/Wohi-ios-simulator.zip dist/simulator
xcrun simctl install booted dist/simulator/App.app
xcrun simctl launch booted cloud.applicat.wohi
```

## 使用自己的 Apple 账号安装到真机

1. 完成 `npm ci` 和 `npm run sync` 后运行 `npx cap open ios`，或打开 `ios/App/App.xcodeproj`。
2. 在 Xcode 的 **Settings → Accounts** 中登录 Apple 账号。选择 **App → TARGETS → App → Signing & Capabilities**，勾选 **Automatically manage signing** 并选择自己的 **Team**。
3. 默认 Bundle Identifier 为 `cloud.applicat.wohi`。如果团队无法使用此标识符，请改成自己可注册的唯一标识符，并同步更新 `capacitor.config.json` 中的 `appId`。重新同步后核对 Xcode 中的值。
4. 连接并解锁设备，按提示信任 Mac。iOS 16 及以上版本按系统提示在 **设置 → 隐私与安全性 → 开发者模式** 中启用开发者模式。选择这台设备和 **App** scheme，点击 **Run**。Xcode 会签名并安装应用。

免费个人团队可用于短期真机测试。需要分发已签名的 IPA 或发布到 TestFlight 时，请使用已加入 Apple Developer Program 的团队。选择 **Any iOS Device (arm64)**，执行 **Product → Archive**，在 Organizer 中选择 **Distribute App**。选择应用商店分发以提交到 App Store Connect，或选择面向已注册设备的测试分发方式导出签名包。请勿将私钥或描述文件提交至仓库。

## 运行检查与隐私

- 打开飞行模式，冷启动后查找 `食べました` 和 `were`，打开候选词、变形和收藏夹。检查竖屏、横屏、键盘及底部安全区。主页面和离线词库由 `capacitor://localhost` 提供。
- 恢复联网，登录测试账号并收藏词条和例句。完全退出后重开，检查登录状态与收藏同步。退出账号后再次重开，确认未恢复原会话。账号接口统一通过原生网络请求访问 `https://wohi.applicat.cloud`，会话 Cookie 由系统管理。
- `ios/App/App/PrivacyInfo.xcprivacy` 声明了文件时间戳访问原因 `C617.1`，对应 [Filesystem 插件](https://capacitorjs.com/docs/apis/filesystem) 的应用容器文件操作。隐私清单按登录和收藏同步功能列出账号标识、随收藏保存的查询词和用户内容，未声明跟踪。联网补查会把本地未命中的查询发给服务端。提交审核前，请核对实际服务器日志、第三方服务、数据保留与账号删除流程，更新隐私政策和 App Store Connect 中的隐私问卷。
