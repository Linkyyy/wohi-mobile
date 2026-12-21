# 离线词典

词库和检索规则来自 [Wohi 网页端 a3b14ab](https://github.com/Linkyyy/woji/tree/a3b14ab62cd50f41fa3b53be82098143fba59225)。数据出处、署名、改动和许可见[英汉词库](data/SOURCES-English.md)及[日汉词库](data/SOURCES-Japanese.md)。程序构建时会将这些说明、随附许可与 WanaKana 的 MIT 许可合并至 `www/offline/licenses.txt`。

在项目根目录使用 Node.js 22.12 或以上版本安装依赖并测试、构建。

```sh
npm ci
npm test
npm run build
```

- `node offline/build.mjs` 可以单独重建离线词库。脚本读取 `offline/data/` 及 `web/assets/` 内的翻译、音调数据，生成检索索引和词条详情，无需访问线上词典。
- `web/offline.js` 为词典信息、候选词和查询提供本地响应。查询时加载当前语言的索引。词条详情按每页 128 条分开存放，最多缓存 32 个页面。转换语言会替换缓存。
- 日语变形使用与界面相同的 `web/conjugation.js` 规则。英语释义、例句、相关词及日语的音调和读音分组在构建时合并。更新原始数据后需要重新构建并同步到原生项目。
