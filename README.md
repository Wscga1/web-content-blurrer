# 网页内容模糊器

一个面向中文网页的 Manifest V3 Chrome 扩展。用户可以添加不想看到的关键词，或直接点选页面元素；扩展在本地识别所在区块并模糊内容。第一次点击只恢复当前区块，第二次点击才执行网页原本动作。

## 核心能力

- 关键词、短语和手动别名
- 简体/繁体等价匹配
- 标题命中模糊整卡，正文命中模糊段落
- 知乎、B站、微博、小红书、百度、豆瓣、虎扑、抖音的轻量结构适配
- 动态信息流增量扫描
- 鼠标点选页面区块并按站点持久化
- 首次引导可选择“指定网站（推荐）”或主动授权“所有网站”
- 全站模式支持按精确 hostname 永久排除网银、邮箱、公司后台等网站
- 规则和匹配全部在浏览器本地完成

## 开发

```bash
npm install
npm test
npm run typecheck
npm run build
npx playwright install chromium
npm run test:e2e
```

在 `chrome://extensions` 打开开发者模式，选择“加载已解压的扩展程序”，然后选择 `dist/`。

## 发布

```bash
npm run package
npm run store:assets
```

- Chrome Web Store 上传包：`release/web-content-blurrer-1.0.0.zip`
- 商店文案与截图：`store-assets/`
- 隐私政策：[`PRIVACY.md`](PRIVACY.md)
- 上架检查清单：[`docs/CHROME_WEB_STORE_CHECKLIST.md`](docs/CHROME_WEB_STORE_CHECKLIST.md)

## 隐私

扩展不包含远程代码、分析 SDK、广告或网络请求。网页内容只在用户选择的授权范围内由 content script 短暂处理，访问模式、排除项和规则均保存在 `chrome.storage.local`。

## License

MIT
