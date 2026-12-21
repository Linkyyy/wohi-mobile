#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ "$(uname -s)" != Darwin ]] || ! command -v xcodebuild >/dev/null; then
  echo "iOS 构建需要装有 Xcode 26 和 iOS SDK 的 Mac。" >&2
  exit 1
fi

check_resources() {
  local bundle="$1" file
  for file in capacitor.config.json public/index.html public/offline/engine.js \
    public/offline/manifest.json public/offline/{en,ja}/index-0.json; do
    if [[ ! -s "$bundle/$file" ]]; then
      echo "缺少 $bundle/$file，请先在仓库根目录运行 npm ci 和 npm run sync。" >&2
      exit 1
    fi
  done
  plutil -lint "$bundle/Info.plist" "$bundle/PrivacyInfo.xcprivacy"
}

check_resources ios/App/App
xcodebuild -version
derived="$PWD/ios/App/build/DerivedData"
mkdir -p dist "$derived"
stage="$(mktemp -d "$PWD/ios/App/build/package.XXXXXX")"
trap 'rm -rf "$stage"' EXIT

build_app() {
  local sdk="$1" platform="$2" app="$derived/Build/Products/Release-$1/App.app"
  shift 2
  xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release \
    -derivedDataPath "$derived" -sdk "$sdk" -destination "generic/platform=$platform" \
    ONLY_ACTIVE_ARCH=NO "$@" build
  check_resources "$app"
  test -x "$app/App"
}

# The device package has no signing identity or provisioning profile.
build_app iphoneos iOS CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO
mkdir "$stage/Payload"
ditto "$derived/Build/Products/Release-iphoneos/App.app" "$stage/Payload/App.app"
device="$stage/Wohi-ios-unsigned.ipa"
ditto -c -k --norsrc --keepParent "$stage/Payload" "$device"
unzip -tq "$device" Payload/App.app/App

# Keep Xcode's default ad hoc signing for the iOS Simulator.
build_app iphonesimulator "iOS Simulator"
simulator="$stage/Wohi-ios-simulator.zip"
ditto -c -k --norsrc --keepParent "$derived/Build/Products/Release-iphonesimulator/App.app" "$simulator"
unzip -tq "$simulator" App.app/App

mv "$device" "$simulator" dist/
echo "已生成 dist/Wohi-ios-unsigned.ipa 和 dist/Wohi-ios-simulator.zip。真机安装需要另行签名。"
