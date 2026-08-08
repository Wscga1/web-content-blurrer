import type { SiteAccessMode } from '../shared/types';

export function setAccessModeVisibility(root: ParentNode, mode: SiteAccessMode): void {
  root.querySelectorAll<HTMLElement>('[data-access-selected]').forEach((element) => { element.hidden = mode !== 'selected'; });
  root.querySelectorAll<HTMLElement>('[data-access-all]').forEach((element) => { element.hidden = mode !== 'all'; });
}

export function renderExcludedHost(host: string, onRemove: () => void): HTMLElement {
  const row = document.createElement('article');
  row.className = 'list-item exclusion-row';
  const label = document.createElement('span');
  label.textContent = host;
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'button danger';
  remove.textContent = '移除';
  remove.setAttribute('aria-label', `移除排除网站 ${host}`);
  remove.addEventListener('click', onRemove);
  row.append(label, remove);
  return row;
}
