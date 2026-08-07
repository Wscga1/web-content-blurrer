import { PICKER_CLASS } from './blur-manager';

export class ElementPicker {
  active = false;
  private hovered: HTMLElement | null = null;

  constructor(
    private readonly root: Document,
    private readonly onSelect: (element: HTMLElement) => void,
  ) {}

  start(): void {
    if (this.active) return;
    this.active = true;
    this.root.addEventListener('mouseover', this.handleMouseOver, true);
    this.root.addEventListener('mouseout', this.handleMouseOut, true);
    this.root.addEventListener('click', this.handleClick, true);
    this.root.addEventListener('keydown', this.handleKeyDown, true);
  }

  stop(): void {
    if (!this.active) return;
    this.active = false;
    this.hovered?.classList.remove(PICKER_CLASS);
    this.hovered = null;
    this.root.removeEventListener('mouseover', this.handleMouseOver, true);
    this.root.removeEventListener('mouseout', this.handleMouseOut, true);
    this.root.removeEventListener('click', this.handleClick, true);
    this.root.removeEventListener('keydown', this.handleKeyDown, true);
  }

  private readonly handleMouseOver = (event: MouseEvent) => {
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (!target || target.closest('[data-wcb-ui]')) return;
    this.hovered?.classList.remove(PICKER_CLASS);
    this.hovered = target;
    target.classList.add(PICKER_CLASS);
  };

  private readonly handleMouseOut = (event: MouseEvent) => {
    if (event.target === this.hovered) this.hovered?.classList.remove(PICKER_CLASS);
  };

  private readonly handleClick = (event: MouseEvent) => {
    if (!this.hovered) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    const selected = this.hovered;
    this.stop();
    this.onSelect(selected);
  };

  private readonly handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.stop();
    }
  };
}
