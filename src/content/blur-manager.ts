export const BLURRED_CLASS = 'wcb-blurred';
export const PICKER_CLASS = 'wcb-picker-target';

export function applyBlur(element: HTMLElement): void {
  if (element.dataset.wcbRevealed === 'true') return;
  element.classList.add(BLURRED_CLASS);
}

export function reveal(element: HTMLElement): void {
  element.classList.remove(BLURRED_CLASS);
  element.dataset.wcbRevealed = 'true';
}

export function clearAllBlur(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>(`.${BLURRED_CLASS}, .${PICKER_CLASS}, [data-wcb-revealed]`).forEach((element) => {
    element.classList.remove(BLURRED_CLASS, PICKER_CLASS);
    delete element.dataset.wcbRevealed;
    delete element.dataset.wcbScan;
  });
}

export function blurredCount(root: ParentNode = document): number {
  return root.querySelectorAll(`.${BLURRED_CLASS}`).length;
}

export function installRevealHandler(root: Document): () => void {
  const onClick = (event: MouseEvent) => {
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>(`.${BLURRED_CLASS}`) : null;
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    reveal(target);
  };
  root.addEventListener('click', onClick, true);
  return () => root.removeEventListener('click', onClick, true);
}
