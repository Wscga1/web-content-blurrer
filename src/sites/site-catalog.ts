import type { EnabledSite } from '../shared/types';

export const PRESET_SITES: EnabledSite[] = [
  { id: 'zhihu', label: '知乎', originPatterns: ['https://www.zhihu.com/*'], adapterId: 'zhihu', enabled: false },
  {
    id: 'bilibili',
    label: 'B站',
    originPatterns: ['https://www.bilibili.com/*', 'https://search.bilibili.com/*'],
    adapterId: 'bilibili',
    enabled: false,
  },
  { id: 'weibo', label: '微博', originPatterns: ['https://weibo.com/*'], adapterId: 'weibo', enabled: false },
  {
    id: 'xiaohongshu',
    label: '小红书',
    originPatterns: ['https://www.xiaohongshu.com/*'],
    adapterId: 'xiaohongshu',
    enabled: false,
  },
  { id: 'baidu', label: '百度', originPatterns: ['https://www.baidu.com/*'], adapterId: 'baidu', enabled: false },
  {
    id: 'douban',
    label: '豆瓣',
    originPatterns: ['https://www.douban.com/*', 'https://movie.douban.com/*', 'https://book.douban.com/*'],
    adapterId: 'douban',
    enabled: false,
  },
  {
    id: 'hupu',
    label: '虎扑',
    originPatterns: ['https://www.hupu.com/*', 'https://bbs.hupu.com/*'],
    adapterId: 'hupu',
    enabled: false,
  },
  { id: 'douyin', label: '抖音', originPatterns: ['https://www.douyin.com/*'], adapterId: 'douyin', enabled: false },
];

export function patternMatchesUrl(pattern: string, url: URL): boolean {
  const match = pattern.match(/^(https?):\/\/([^/]+)\/\*$/u);
  return Boolean(match && `${match[1]}:` === url.protocol && (match[2] === url.hostname || match[2] === url.host));
}

export function patternMatchesOrigin(pattern: string, origin: string): boolean {
  try {
    return patternMatchesUrl(pattern, new URL(origin));
  } catch {
    return false;
  }
}

export function sitesShareOrigin(first: EnabledSite, second: EnabledSite): boolean {
  const secondPatterns = new Set(second.originPatterns);
  return first.originPatterns.some((pattern) => secondPatterns.has(pattern));
}

export function findSiteForUrl(url: string, sites: EnabledSite[]): EnabledSite | undefined {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return undefined;
  }
  return sites.find((site) => site.originPatterns.some((pattern) => patternMatchesUrl(pattern, parsed)));
}

export function normalizeHostnameInput(input: string): string {
  const value = input.trim();
  let url: URL;
  try {
    url = new URL(value.includes('://') ? value : `https://${value}`);
  } catch {
    throw new Error('请输入有效的网站域名');
  }
  const hostname = url.hostname.toLowerCase();
  const validDomain = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/u.test(hostname);
  const validSingleLabel = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/u.test(hostname);
  const validIp = /^(?:\d{1,3}\.){3}\d{1,3}$/u.test(hostname) || /^\[[0-9a-f:]+\]$/u.test(hostname);
  const valid = validDomain || validSingleLabel || validIp;
  if (!valid || !['http:', 'https:'].includes(url.protocol)) {
    throw new Error('请输入有效的网站域名');
  }
  return hostname;
}

export function createCustomSite(input: string): EnabledSite {
  const hostname = normalizeHostnameInput(input);
  return {
    id: siteIdForHostname(hostname),
    label: hostname,
    originPatterns: [`https://${hostname}/*`, `http://${hostname}/*`],
    enabled: false,
  };
}

export function siteIdForHostname(hostname: string): string {
  const normalized = hostname.trim().toLowerCase();
  const encoded = [...normalized].map((character) => (
    /^[a-z0-9]$/u.test(character) ? character : `-${character.codePointAt(0)!.toString(16)}-`
  )).join('');
  return `custom-${encoded || 'host'}`;
}
