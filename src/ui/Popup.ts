import type { Section } from '../types';

/**
 * Tiny DOM popup that reads from a `Section` and animates open/close via CSS.
 * Calls `onClose` once when the user dismisses it (close button, backdrop, Esc).
 */
export class Popup {
  private readonly root: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly textEl: HTMLElement;
  private readonly imageEl: HTMLImageElement;
  private readonly closeBtn: HTMLButtonElement;

  onClose: (() => void) | null = null;

  private isOpen = false;

  constructor(rootSelector = '#popup') {
    const root = document.querySelector(rootSelector);
    if (!root) throw new Error(`Popup root "${rootSelector}" not found`);
    this.root = root as HTMLElement;
    this.panel = this.root.querySelector('.popup__panel') as HTMLElement;
    this.titleEl = this.root.querySelector('.popup__title') as HTMLElement;
    this.textEl = this.root.querySelector('.popup__text') as HTMLElement;
    this.imageEl = this.root.querySelector('.popup__image') as HTMLImageElement;
    this.closeBtn = this.root.querySelector('.popup__close') as HTMLButtonElement;

    this.closeBtn.addEventListener('click', this.handleClose);
    this.root.addEventListener('click', this.onBackdropClick);
    window.addEventListener('keydown', this.onKeyDown);
  }

  open(section: Section): void {
    this.titleEl.textContent = section.title;
    this.textEl.textContent = section.content.text;
    this.panel.style.setProperty('--popup-accent', `#${section.color.toString(16).padStart(6, '0')}`);

    if (section.content.image) {
      this.imageEl.src = section.content.image;
      this.imageEl.alt = section.title;
      this.imageEl.classList.add('is-visible');
    } else {
      this.imageEl.removeAttribute('src');
      this.imageEl.alt = '';
      this.imageEl.classList.remove('is-visible');
    }

    this.root.classList.remove('hidden');
    this.root.setAttribute('aria-hidden', 'false');
    this.isOpen = true;
  }

  close(): void {
    if (!this.isOpen) return;
    this.root.classList.add('hidden');
    this.root.setAttribute('aria-hidden', 'true');
    this.isOpen = false;
    this.onClose?.();
  }

  dispose(): void {
    this.closeBtn.removeEventListener('click', this.handleClose);
    this.root.removeEventListener('click', this.onBackdropClick);
    window.removeEventListener('keydown', this.onKeyDown);
  }

  private readonly handleClose = (): void => {
    this.close();
  };

  private readonly onBackdropClick = (e: MouseEvent): void => {
    if (e.target === this.root) this.close();
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && this.isOpen) this.close();
  };
}
