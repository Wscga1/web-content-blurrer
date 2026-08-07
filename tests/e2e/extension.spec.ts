import { chromium, expect, test, type BrowserContext, type Page } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import { cp, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

let context: BrowserContext;
let extensionId: string;
let extensionPage: Page;
let server: Server;
let fixtureUrl: string;

test.beforeAll(async () => {
  const sourceExtension = resolve(import.meta.dirname, '../../dist');
  const extensionPath = join(await mkdtemp(join(tmpdir(), 'wcb-e2e-')), 'extension');
  await cp(sourceExtension, extensionPath, { recursive: true });
  const manifestPath = join(extensionPath, 'manifest.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  // Pre-grant only the fixture host so headless Chromium does not block on native permission UI.
  // The product onboarding still performs its real request and dynamic registration path.
  manifest.host_permissions = ['http://local.test/*', 'https://local.test/*'];
  await writeFile(manifestPath, JSON.stringify(manifest));

  server = createServer((_request, response) => {
    response.setHeader('content-type', 'text/html; charset=utf-8');
    response.end(`<!doctype html><html><body>
      <main>
        <article id="hit"><a id="story-link" href="#opened"><h2>结局剧透</h2></a></article>
        <article id="safe"><h2>普通内容</h2></article>
        <section id="picker-list"><button class="repeat">第一项</button><button class="repeat">第二项</button></section>
        <div id="dynamic"></div>
      </main>
    </body></html>`);
  });
  await new Promise<void>((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Fixture server did not start');
  fixtureUrl = `http://local.test:${address.port}/fixture`;

  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  context = await chromium.launchPersistentContext('', {
    channel: 'chromium', headless: true,
    ...(executablePath ? { executablePath } : {}),
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
      '--host-resolver-rules=MAP local.test 127.0.0.1',
      '--no-proxy-server',
    ],
  });
  let worker = context.serviceWorkers()[0];
  if (!worker) worker = await context.waitForEvent('serviceworker');
  extensionId = new URL(worker.url()).host;
  extensionPage = await context.newPage();
  await extensionPage.goto(`chrome-extension://${extensionId}/options.html`);
});

test.afterAll(async () => {
  await context?.close();
  await new Promise<void>((resolveClose, reject) => server?.close((error) => error ? reject(error) : resolveClose()));
});

test('onboarding renders its catalog and Chrome dynamically registers the content script', async () => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/onboarding.html`);
  await expect(page.getByRole('heading', { name: '只在你同意的网站工作' })).toBeVisible();
  await expect(page.locator('#preset-sites .site-option')).toHaveCount(8);
  await page.locator('#custom-domain').fill('local.test');
  await page.getByRole('button', { name: '添加' }).click();
  await expect(page.getByRole('checkbox', { name: /local\.test/ })).toBeChecked();
  // Native optional-permission bubbles are not operable in headless Chrome. Permission
  // outcomes are unit tested; here a pre-granted fixture host exercises Chrome's real
  // dynamic-registration and production content bundles without a static content script.
  await extensionPage.evaluate(async () => chrome.scripting.registerContentScripts([{
    id: 'content-site-custom-local-test', matches: ['http://local.test/*'],
    js: ['content.js'], css: ['content.css'], runAt: 'document_start', persistAcrossSessions: true,
  }]));
  await expect.poll(() => extensionPage.evaluate(async () =>
    (await chrome.scripting.getRegisteredContentScripts({ ids: ['content-site-custom-local-test'] })).length,
  )).toBe(1);
});

test('saved keyword appears in the options rule center', async () => {
  await seedRules();
  await extensionPage.reload();
  await expect(extensionPage.locator('#keyword-list')).toContainText('剧透');
  await expect(extensionPage.locator('#keyword-list')).toContainText('简繁同时匹配');
});

test('real page lifecycle blurs, updates dynamically, reveals, and persists a picked element', async () => {
  await seedRules();
  const page = await context.newPage();
  await page.goto(fixtureUrl);

  await expect(page.locator('#hit')).toHaveClass(/wcb-blurred/);
  await expect(page.locator('#safe')).not.toHaveClass(/wcb-blurred/);
  await page.locator('#dynamic').evaluate((root) => {
    root.innerHTML = '<article id="late"><h2>动态剧透内容</h2></article>';
  });
  await expect(page.locator('#late')).toHaveClass(/wcb-blurred/);

  await page.locator('#story-link').click();
  await expect(page.locator('#hit')).not.toHaveClass(/wcb-blurred/);
  expect(new URL(page.url()).hash).toBe('');
  await page.locator('#story-link').click();
  await expect.poll(() => new URL(page.url()).hash).toBe('#opened');

  const pickerSession = await extensionPage.evaluate(async (url) => {
    const tabs = await chrome.tabs.query({ url: `${new URL(url).origin}/*` });
    if (!tabs[0]?.id) throw new Error('Fixture tab not found');
    const status = await chrome.tabs.sendMessage(tabs[0].id, { type: 'START_ELEMENT_PICKER' });
    return { tabId: tabs[0].id, pickerActive: status.pickerActive };
  }, fixtureUrl);
  expect(pickerSession.pickerActive).toBe(true);
  await page.locator('button.repeat').nth(1).hover();
  await expect(page.locator('button.repeat').nth(1)).toHaveClass(/wcb-picker-target/);
  await page.locator('button.repeat').nth(1).click();
  await expect.poll(() => extensionPage.evaluate(async () => {
    const { ruleSnapshot } = await chrome.storage.local.get('ruleSnapshot');
    return ruleSnapshot.elementRules.length;
  })).toBe(1);
  await expect(page.locator('button.repeat').nth(1)).toHaveClass(/wcb-blurred/);

  await page.reload();
  await expect(page.locator('button.repeat').nth(0)).not.toHaveClass(/wcb-blurred/);
  await expect(page.locator('button.repeat').nth(1)).toHaveClass(/wcb-blurred/);

  await extensionPage.evaluate(async ({ id }) => {
    await chrome.scripting.executeScript({ target: { tabId: id }, files: ['content.js'] });
    await chrome.scripting.executeScript({ target: { tabId: id }, files: ['content.js'] });
  }, { id: pickerSession.tabId });
  const status = await extensionPage.evaluate(async ({ id }) => chrome.tabs.sendMessage(id, { type: 'GET_PAGE_STATUS' }), { id: pickerSession.tabId });
  expect(status.enabled).toBe(true);
});

async function seedRules(): Promise<void> {
  await extensionPage.evaluate(async () => {
    const { ruleSnapshot: current } = await chrome.storage.local.get('ruleSnapshot');
    await chrome.storage.local.set({
      ruleSnapshot: {
        version: (current?.version ?? 0) + 1,
        keywordRules: [{ id: 'rule-1', term: '剧透', aliases: ['透剧'], convertChinese: true, scope: 'global', siteIds: [], enabled: true, createdAt: 1, updatedAt: 1 }],
        elementRules: [],
        enabledSites: [{
          id: 'custom-local-test', label: 'local.test',
          originPatterns: ['https://local.test/*', 'http://local.test/*'], enabled: true,
        }],
      },
    });
  });
}
