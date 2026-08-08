export interface KeywordRule {
  id: string;
  term: string;
  aliases: string[];
  convertChinese: boolean;
  scope: 'global' | 'sites';
  siteIds: string[];
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ElementFingerprint {
  tag: string;
  role?: string;
  stableClasses: string[];
  ancestorTags: string[];
}

export interface ElementRule {
  id: string;
  siteId: string;
  originPattern: string;
  selectors: string[];
  fingerprint: ElementFingerprint;
  enabled: boolean;
}

export interface EnabledSite {
  id: string;
  label: string;
  originPatterns: string[];
  adapterId?: string;
  enabled: boolean;
}

export type SiteAccessMode = 'selected' | 'all';

export interface RuleSnapshot {
  version: number;
  keywordRules: KeywordRule[];
  elementRules: ElementRule[];
  enabledSites: EnabledSite[];
  accessMode: SiteAccessMode;
  excludedHosts: string[];
}

export interface PageStatus {
  available: boolean;
  enabled: boolean;
  siteId?: string;
  blurredCount: number;
  pickerActive: boolean;
  message?: string;
}

export type ExtensionMessage =
  | { type: 'GET_PAGE_STATUS' }
  | { type: 'APPLY_RULE_SNAPSHOT'; snapshot: RuleSnapshot }
  | { type: 'START_ELEMENT_PICKER' }
  | { type: 'STOP_ELEMENT_PICKER' }
  | { type: 'CLEAR_PAGE_EFFECTS' };
