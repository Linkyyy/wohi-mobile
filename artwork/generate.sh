#!/usr/bin/env bash
# Regenerate Wohi launcher and splash assets with Inkscape 1.x and ImageMagick 7.
set -euo pipefail
cd "$(dirname "$0")/.."
android=android/app/src/main/res
ios=ios/App/App/Assets.xcassets
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

# The 108dp Android vector is the master. Its W occupies the central 54dp.
path=$(sed -n 's/.*android:pathData="\([^"]*\)".*/\1/p' "$android/drawable-v24/ic_launcher_foreground.xml")
ink=$(sed -n 's/.*<color name="ic_launcher_background">\([^<]*\).*/\1/p' "$android/values/ic_launcher_background.xml")
[[ -n "$path" && -n "$ink" ]]
cat >"$tmp/w.svg" <<SVG
<svg xmlns="http://www.w3.org/2000/svg" viewBox="27 27 54 54" width="1536" height="1536">
  <path fill="white" d="$path"/>
</svg>
SVG
inkscape "$tmp/w.svg" --export-filename="$tmp/w.png"

# Leave the iOS mask to the OS. The App Store requires an opaque RGB icon.
opaque() {
  magick "$tmp/w.png" -resize "$1" -gravity center -background "$ink" \
    -alpha remove -extent "$2" -strip "PNG24:$3"
}
opaque 716 1024x1024 "$ios/AppIcon.appiconset/AppIcon-512@2x.png"
opaque 406 2732x2732 "$ios/Splash.imageset/splash-2732x2732.png"
for suffix in 1 2; do
  cp "$ios/Splash.imageset/splash-2732x2732.png" "$ios/Splash.imageset/splash-2732x2732-$suffix.png"
done

# Prepare masks at high resolution for older Android launchers.
legacy() {
  magick -size 1536x1536 xc:none -fill "$ink" -draw "$1" \
    \( "$tmp/w.png" -resize 1076 \) -gravity center -composite "$tmp/$2.png"
}
legacy 'roundrectangle 0,0 1535,1535 340,340' square
legacy 'circle 767.5,767.5 767.5,0' round

density() {
  local folder=$android/mipmap-$1
  magick "$tmp/square.png" -resize "$2" -strip "PNG32:$folder/ic_launcher.png"
  magick "$tmp/round.png" -resize "$2" -strip "PNG32:$folder/ic_launcher_round.png"
  magick "$tmp/w.png" -resize "$(($3 / 2))" -gravity center -background none \
    -extent "${3}x${3}" -strip "PNG32:$folder/ic_launcher_foreground.png"
  opaque "$(($2 * 3))" "${4}x${5}" "$android/drawable-port-$1/splash.png"
  opaque "$(($2 * 3))" "${5}x${4}" "$android/drawable-land-$1/splash.png"
}
# Density, legacy icon size, adaptive layer size, portrait width and height.
density mdpi 48 108 320 480
density hdpi 72 162 480 800
density xhdpi 96 216 720 1280
density xxhdpi 144 324 960 1600
density xxxhdpi 192 432 1280 1920
cp "$android/drawable-land-mdpi/splash.png" "$android/drawable/splash.png"
