# 全站模式设计

## 目标

在保留“按网站授权”为默认与推荐选项的前提下，新增用户主动选择的“所有网站”模式。全站模式获得所有普通 HTTP/HTTPS 页面的主机权限，并允许用户按精确 hostname 配置“永不运行的网站”。

## 产品行为

### 首次引导

首次引导的第一步先展示互斥选项：

- `指定网站（推荐）`：默认选中，继续展示知乎、B站、微博、小红书、百度、豆瓣、虎扑、抖音和自定义域名。
- `所有网站`：展示全站读取权限说明，以及“永不运行的网站”输入与列表。

用户必须选择其中一种模式后才能继续。选择全站模式并确认时，扩展请求 `http://*/*` 与 `https://*/*`。拒绝授权时保持在当前步骤并提供重新授权提示。

### 设置页

“启用网站”页签改名为“网站范围”，顶部展示与引导一致的模式选择：

- 指定网站模式显示现有站点开关与添加精确域名入口。
- 所有网站模式显示全站权限状态、重新授权入口和“永不运行的网站”列表。

切换模式不删除指定站点选择或排除列表。排除域名按精确 hostname 保存，同时覆盖 HTTP 与 HTTPS。重复域名、无效域名和受限协议不允许保存。

### 弹窗

全站模式下，普通网页默认显示为已启用；排除列表中的网页显示为未启用，并允许用户通过本站开关从排除列表移除或加入排除列表。受限页面继续显示“此页面不可用”。

## 数据模型

`RuleSnapshot` 新增：

```ts
type SiteAccessMode = "selected" | "all";

interface RuleSnapshot {
  version: number;
  keywordRules: KeywordRule[];
  elementRules: ElementRule[];
  enabledSites: EnabledSite[];
  accessMode: SiteAccessMode;
  excludedHosts: string[];
}
```

旧存储快照缺少新字段时迁移为 `accessMode: "selected"` 和 `excludedHosts: []`，保证升级后不会自动扩大权限。

## 权限与内容脚本注册

指定网站模式沿用每站点独立注册：`content-site-<site-id>`。

全站模式使用固定注册 ID `content-all-sites`：

```ts
{
  id: "content-all-sites",
  matches: ["http://*/*", "https://*/*"],
  excludeMatches: excludedHosts.flatMap(host => [
    `http://${host}/*`,
    `https://${host}/*`,
  ]),
  js: ["content.js"],
  css: ["content.css"],
  runAt: "document_start",
  persistAcrossSessions: true,
}
```

进入全站模式时先请求宽主机权限，再注册全站脚本，最后注销指定站点脚本。任何注册失败都回滚新注册和新权限。

退出全站模式时注销全站脚本、撤销宽主机权限，然后为仍被选中的指定站点重新请求权限并注册。若重新授权失败，扩展保持 `selected` 模式但所有指定站点暂时关闭，并提示用户重新授权；不静默恢复全站权限。

更新排除列表时只更新 `content-all-sites` 的 `excludeMatches`，并向新排除网站的已打开标签页发送 `CLEAR_PAGE_EFFECTS`。

## 页面范围解析

新增统一的页面范围解析器，根据当前 URL、访问模式、排除 hostname 和指定站点列表返回：

- 是否允许过滤；
- 稳定的 `siteId`；
- 可选站点适配器 ID。

全站模式下：

- 命中预置或自定义站点时沿用其 `siteId` 与适配器。
- 未知网站使用 `custom-<hostname>` 作为稳定 `siteId`，走通用解析器。
- 排除 hostname 或非顶层 HTTP/HTTPS 页面返回不可过滤。

因此关键词的全局范围会覆盖所有未排除网页；指定站点关键词仍按 `siteId` 工作；元素规则继续绑定创建时的 hostname 和 origin pattern。

## 隐私与错误处理

- 全站模式必须由用户明确选择并点击授权，不允许升级后自动开启。
- UI 明确说明扩展读取网页可见文字与 DOM 仅用于本地匹配，不发送网络请求。
- 权限拒绝、注册失败和撤销失败均显示可恢复提示。
- Chrome 内部页面、扩展商店、PDF、iframe 和 shadow DOM 仍不处理。
- 排除列表不代表 Chrome 权限已缩小；UI 要明确说明它阻止扩展脚本运行，但全站主机授权仍由 Chrome 显示。

## 测试策略

- 存储：旧快照迁移、模式与排除列表序列化、hostname 去重。
- 范围解析：指定模式、全站普通网站、预置适配器、排除网站和受限 URL。
- 权限：宽权限请求、全站注册内容、排除更新、模式切换、拒绝与注册回滚。
- UI：引导默认选中指定网站、模式二选一、全站警示、排除域名增删和设置持久化。
- 弹窗：全站普通网页启用、排除网页关闭、本站开关更新排除列表。
- E2E：全站模式下两个普通域名运行，排除 hostname 不运行，动态内容与点击揭示保持正常。

## 非目标

- 不支持通配符排除、路径级排除、正则或域名分组。
- 不进入 iframe 或 shadow DOM。
- 不为全站模式增加云同步、账号或远程规则。
- 不改变关键词命中原因不可见的产品约束。
