# 全站模式 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在默认“指定网站”授权之外增加用户主动选择的“所有网站”模式，并支持按精确 hostname 永久排除网站。

**Architecture:** 在 `RuleSnapshot` 中独立保存访问模式和排除 hostname；页面范围解析、权限迁移和 UI 分别由小型模块负责。指定模式继续使用逐站动态脚本，全站模式使用单一 `content-all-sites` 注册和 `excludeMatches`，内容脚本通过统一页面范围解析器决定是否激活及使用哪个适配器。

**Tech Stack:** TypeScript 5.9、Chrome Manifest V3、Vite、Vitest、Playwright、原生 HTML/CSS

## Global Constraints

- 首次引导默认选择“指定网站（推荐）”，用户必须在“指定网站”和“所有网站”之间二选一。
- 全站模式仅覆盖顶层 HTTP/HTTPS 页面；Chrome 内部页面、扩展商店、PDF、iframe 和 shadow DOM 仍不支持。
- 排除项是精确 hostname，同时覆盖 HTTP/HTTPS，不支持通配符、路径、正则或域名分组。
- 全站权限必须由用户主动点击请求，旧快照升级后不得自动扩大权限。
- 所有规则、模式和排除列表仅保存于 `chrome.storage.local`，扩展不得增加网络请求。
- 不显示关键词命中原因；点击一次揭示、第二次执行网页原操作的交互保持不变。

---

### Task 1: 访问模式数据模型、迁移与页面范围解析

**Files:**
- Create: `src/sites/page-access.ts`
- Modify: `src/shared/types.ts`
- Modify: `src/storage/rule-store.ts`
- Modify: `src/sites/site-catalog.ts`
- Test: `tests/storage/rule-store.test.ts`
- Create: `tests/sites/page-access.test.ts`

**Interfaces:**
- Produces: `type SiteAccessMode = "selected" | "all"`
- Produces: `normalizeExcludedHost(input: string): string`
- Produces: `resolvePageAccess(url: string, snapshot: RuleSnapshot): PageAccess`
- Produces: `RuleStore.setSiteAccess(accessMode: SiteAccessMode, excludedHosts: string[]): Promise<RuleSnapshot>`

- [ ] **Step 1: Write failing storage migration tests**

Add assertions that `createEmptySnapshot()` contains `accessMode: "selected"` and `excludedHosts: []`, and that a valid legacy snapshot without these fields is migrated without losing rules or enabled sites.

```ts
expect(createEmptySnapshot()).toMatchObject({
  accessMode: 'selected',
  excludedHosts: [],
});

expect(await legacyStore.getSnapshot()).toMatchObject({
  version: 3,
  accessMode: 'selected',
  excludedHosts: [],
});
```

- [ ] **Step 2: Run storage tests and verify RED**

Run: `npm test -- --run tests/storage/rule-store.test.ts`

Expected: FAIL because the new fields and migration do not exist.

- [ ] **Step 3: Implement snapshot fields and conservative migration**

Add to `RuleSnapshot`:

```ts
export type SiteAccessMode = 'selected' | 'all';

accessMode: SiteAccessMode;
excludedHosts: string[];
```

Normalize valid persisted snapshots in `getSnapshot()` so missing fields become selected mode and an empty exclusion list. Add `setSiteAccess()` and include the fields in `saveSnapshot()`.

- [ ] **Step 4: Run storage tests and verify GREEN**

Run: `npm test -- --run tests/storage/rule-store.test.ts`

Expected: PASS.

- [ ] **Step 5: Write failing page access tests**

Cover exact-host normalization, selected-mode lookup, all-mode preset adapter reuse, unknown host stable ID, exclusion, subdomain non-matching and restricted URLs.

```ts
expect(resolvePageAccess('https://news.example.com/a', allSnapshot)).toEqual({
  allowed: true,
  siteId: 'custom-news-example-com',
});
expect(resolvePageAccess('https://mail.example.com/a', excludedSnapshot)).toEqual({ allowed: false });
expect(resolvePageAccess('https://sub.mail.example.com/a', excludedSnapshot).allowed).toBe(true);
```

- [ ] **Step 6: Run page access tests and verify RED**

Run: `npm test -- --run tests/sites/page-access.test.ts`

Expected: FAIL because `page-access.ts` does not exist.

- [ ] **Step 7: Implement hostname normalization and page access resolution**

Create:

```ts
export interface PageAccess {
  allowed: boolean;
  siteId?: string;
  adapterId?: string;
}

export function normalizeExcludedHost(input: string): string;
export function resolvePageAccess(url: string, snapshot: RuleSnapshot): PageAccess;
```

Use `findSiteForUrl()` for known sites and `createCustomSite(url.hostname)` for the stable unknown-site ID. Compare exclusions only with `URL.hostname.toLowerCase()`.

- [ ] **Step 8: Run targeted and full tests**

Run: `npm test -- --run tests/storage/rule-store.test.ts tests/sites/page-access.test.ts`

Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add src/shared/types.ts src/storage/rule-store.ts src/sites/site-catalog.ts src/sites/page-access.ts tests/storage/rule-store.test.ts tests/sites/page-access.test.ts
git commit -m "feat: add site access modes"
```

### Task 2: 全站权限注册与模式迁移

**Files:**
- Modify: `src/sites/site-permissions.ts`
- Test: `tests/sites/site-permissions.test.ts`

**Interfaces:**
- Produces: `ALL_SITE_ORIGINS`
- Produces: `registrationForAllSites(excludedHosts: string[]): ContentRegistration`
- Produces: `enableAllSites(excludedHosts, dependencies): Promise<boolean>`
- Produces: `switchToSelectedSites(sites, dependencies): Promise<boolean>`
- Extends: `ContentRegistration.excludeMatches?: string[]`

- [ ] **Step 1: Write failing full-site registration tests**

Assert exact broad matches and exact HTTP/HTTPS exclusions:

```ts
expect(registrationForAllSites(['mail.example.com'])).toMatchObject({
  id: 'content-all-sites',
  matches: ['http://*/*', 'https://*/*'],
  excludeMatches: ['http://mail.example.com/*', 'https://mail.example.com/*'],
});
```

Test permission rejection, registration rollback, exclusion update, selected-to-all cleanup, and all-to-selected behavior.

- [ ] **Step 2: Run permission tests and verify RED**

Run: `npm test -- --run tests/sites/site-permissions.test.ts`

Expected: FAIL because all-site APIs do not exist.

- [ ] **Step 3: Implement full-site registration and transitions**

Add:

```ts
export const ALL_SITE_ORIGINS = ['http://*/*', 'https://*/*'];
export const ALL_SITES_REGISTRATION_ID = 'content-all-sites';

export function registrationForAllSites(excludedHosts: string[]): ContentRegistration;
```

`enableAllSites()` requests `ALL_SITE_ORIGINS`, registers the global script, then unregisters all `content-site-*` registrations. Registration failure removes newly granted broad origins. `switchToSelectedSites()` unregisters the global script, removes broad origins, requests selected origins and registers only enabled sites; rejection returns `false` without restoring full access.

- [ ] **Step 4: Run permission tests and verify GREEN**

Run: `npm test -- --run tests/sites/site-permissions.test.ts`

Expected: PASS.

- [ ] **Step 5: Run typecheck and full unit tests**

Run: `npm run typecheck && npm test`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/sites/site-permissions.ts tests/sites/site-permissions.test.ts
git commit -m "feat: add all-sites permission lifecycle"
```

### Task 3: 内容运行时与弹窗范围行为

**Files:**
- Modify: `src/content/content.ts`
- Create: `src/ui/popup-site-state.ts`
- Modify: `src/ui/popup.ts`
- Test: `tests/sites/page-access.test.ts`
- Create: `tests/ui/popup-site-state.test.ts`

**Interfaces:**
- Consumes: `resolvePageAccess(url, snapshot)`
- Produces: `getPopupSiteState(url, snapshot): PopupSiteState`
- Produces: `toggleAllModeHost(snapshot, hostname, enabled): SiteAccessUpdate`

- [ ] **Step 1: Write failing popup state tests**

Cover ordinary all-mode host enabled, excluded host disabled, selected mode existing behavior, and enabling/disabling a host by adding/removing exactly one normalized exclusion.

```ts
expect(getPopupSiteState('https://news.example.com/a', allSnapshot)).toMatchObject({ enabled: true });
expect(toggleAllModeHost(allSnapshot, 'MAIL.EXAMPLE.COM', false).excludedHosts).toEqual(['mail.example.com']);
```

- [ ] **Step 2: Run popup state tests and verify RED**

Run: `npm test -- --run tests/ui/popup-site-state.test.ts`

Expected: FAIL because the module does not exist.

- [ ] **Step 3: Implement pure popup state helpers**

Keep Chrome APIs out of the helper module. Return the resolved site ID, hostname, enabled state and next deduplicated exclusion list.

- [ ] **Step 4: Update content runtime and popup**

Replace `findSiteForUrl()` in `content.ts` with `resolvePageAccess()`. Use returned `adapterId` instead of assuming adapter ID equals site ID.

In `popup.ts`, branch toggle behavior by `snapshot.accessMode`:

- all mode off: add hostname to exclusions, update global registration, clear current page;
- all mode on: remove hostname from exclusions, update global registration, persist and inject current tab;
- selected mode: preserve current permission behavior.

- [ ] **Step 5: Run targeted tests and verify GREEN**

Run: `npm test -- --run tests/sites/page-access.test.ts tests/ui/popup-site-state.test.ts tests/content/content-filter.test.ts`

Expected: PASS.

- [ ] **Step 6: Run typecheck and full tests**

Run: `npm run typecheck && npm test`

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/content/content.ts src/ui/popup.ts src/ui/popup-site-state.ts tests/ui/popup-site-state.test.ts tests/sites/page-access.test.ts
git commit -m "feat: apply access mode on pages"
```

### Task 4: 首次引导和设置页双模式界面

**Files:**
- Create: `src/ui/access-mode-view.ts`
- Modify: `src/onboarding.html`
- Modify: `src/options.html`
- Modify: `src/ui/onboarding.ts`
- Modify: `src/ui/options.ts`
- Modify: `src/ui/styles.css`
- Create: `tests/ui/access-mode-view.test.ts`

**Interfaces:**
- Consumes: mode and permission functions from Tasks 1–2
- Produces: `renderExcludedHost(host: string, onRemove: () => void): HTMLElement`
- Produces: `setAccessModeVisibility(root: ParentNode, mode: SiteAccessMode): void`

- [ ] **Step 1: Write failing UI helper tests**

Test that selected mode shows the site picker and hides exclusions, all mode performs the inverse, and exclusion rows use text content rather than HTML interpolation.

- [ ] **Step 2: Run UI helper tests and verify RED**

Run: `npm test -- --run tests/ui/access-mode-view.test.ts`

Expected: FAIL because the helper does not exist.

- [ ] **Step 3: Implement the UI helper and styling**

Add accessible radio cards, a visible warning panel for broad access, exclusion chips/rows, focus states and responsive stacking. Reuse existing `.card`, `.field`, `.notice` and `.button` tokens.

- [ ] **Step 4: Wire onboarding behavior**

Default `input[value="selected"]` to checked. On confirm:

- selected mode requires at least one enabled site and calls `reconcileSites()`;
- all mode calls `enableAllSites(excludedHosts)`;
- persist mode and exclusions only after permission registration succeeds.

Do not reset existing mode when onboarding is reopened.

- [ ] **Step 5: Wire options behavior**

Rename the tab to “网站范围”. Mode changes call the corresponding permission transition. Add exact-host exclusion add/remove controls. When adding an exclusion in all mode, update the global registration before persisting and clear matching open tabs.

- [ ] **Step 6: Run UI and full tests**

Run: `npm test -- --run tests/ui/access-mode-view.test.ts tests/sites/site-permissions.test.ts && npm run typecheck && npm test`

Expected: PASS.

- [ ] **Step 7: Build and inspect UI artifacts**

Run: `npm run build`

Expected: all three extension pages build without warnings or missing assets.

- [ ] **Step 8: Commit**

```bash
git add src/onboarding.html src/options.html src/ui/onboarding.ts src/ui/options.ts src/ui/access-mode-view.ts src/ui/styles.css tests/ui/access-mode-view.test.ts
git commit -m "feat: add access mode controls"
```

### Task 5: E2E、商店文案、发布包和远端验证

**Files:**
- Modify: `tests/e2e/extension.spec.ts`
- Modify: `store-assets/listing-zh-CN.md`
- Modify: `PRIVACY.md`
- Modify: `README.md`
- Modify: `docs/CHROME_WEB_STORE_CHECKLIST.md`
- Modify: `tests/release/manifest.test.ts` if release assertions require access-mode copy changes

**Interfaces:**
- Consumes: production extension bundles and Chrome dynamic registration APIs
- Produces: updated `release/web-content-blurrer-1.0.0.zip`

- [ ] **Step 1: Write failing E2E expectations**

Extend onboarding assertions to verify “指定网站（推荐）” is initially checked and the all-site warning appears only after choosing “所有网站”. Exercise production storage with full-site mode, a normal fixture host and an excluded hostname; assert the normal page filters and the excluded page has no active content runtime.

- [ ] **Step 2: Run E2E and verify RED**

Run: `npm run test:e2e`

Expected: FAIL on missing mode controls or exclusion behavior.

- [ ] **Step 3: Complete E2E support and make tests GREEN**

Use a temporary test manifest only to pre-grant fixture hosts because headless Chromium cannot operate the native host-permission bubble. Keep content script registration dynamic and load the production bundles.

Run: `npm run test:e2e`

Expected: PASS.

- [ ] **Step 4: Update release-facing documentation**

Explain that selected mode remains the default, all-site access is optional, exclusions are local exact hostnames, and broad access remains visible in Chrome permissions. Update permission disclosure language for Web Store review.

- [ ] **Step 5: Run final verification and package**

```bash
npm run typecheck
npm test
npm run test:e2e
npm audit --audit-level=moderate
npm run package
unzip -t release/web-content-blurrer-1.0.0.zip
```

Expected: typecheck passes, all unit and E2E tests pass, audit reports zero vulnerabilities, and ZIP integrity reports no errors.

- [ ] **Step 6: Commit release changes**

```bash
git add tests/e2e/extension.spec.ts store-assets/listing-zh-CN.md PRIVACY.md README.md docs/CHROME_WEB_STORE_CHECKLIST.md tests/release/manifest.test.ts
git commit -m "docs: prepare all-sites store release"
```

- [ ] **Step 7: Push and verify CI**

```bash
git push origin HEAD:main
gh run watch --repo Wscga1/web-content-blurrer --exit-status
```

Expected: remote `main` matches local `HEAD` and GitHub Actions concludes `success`.
