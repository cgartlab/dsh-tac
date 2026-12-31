/**
 * Geometry probes for the floating session list: where its content starts and where the
 * bottom-left drag-to-hide target sits. Kept out of the component so the canvas coordinates
 * are readable on their own, with the same safe try/catch fallbacks as `core/dom.ts`.
 */
import { centreColumnElement, sidebarColumnElement } from '../core/dom';

/** Top edge of the main chat panel, so the floating list never covers the header/title bar. */
export function hudContentTop(): number {
  try {
    const anchor = document.querySelector('[data-chat-anchor-key]');
    let node: Element | null = anchor ? anchor.parentElement : null;
    while (node && node !== document.body) {
      const style = window.getComputedStyle(node);
      if (/(auto|scroll)/.test(style.overflowY) && node.getBoundingClientRect().height > 120) return node.getBoundingClientRect().top;
      node = node.parentElement;
    }
    const flow = document.querySelector('[data-slot="conversation.chat.flow"]');
    if (flow) {
      const rect = flow.getBoundingClientRect();
      if (rect.height > 0) return rect.top;
    }
  } catch (error) {
    /* ignore */
  }
  return 112;
}

/** Bottom-left corner of the blank canvas area: the drag-to-hide target. */
export function hudDropZone(): { x: number; y: number; size: number } | null {
  const size = 80;
  try {
    const centre = centreColumnElement();
    const rect = centre ? centre.getBoundingClientRect() : null;
    const side = sidebarColumnElement();
    const sideRect = side ? side.getBoundingClientRect() : null;
    const left = rect && rect.width > 160 ? rect.left : sideRect && sideRect.width > 60 ? sideRect.right : 0;
    const right = rect && rect.width > 160 ? rect.right : window.innerWidth || 1440;
    const bottom = rect && rect.height > 160 ? rect.bottom : window.innerHeight || 900;
    if (right - left < size + 32) return null;
    return { x: Math.round(left + 16), y: Math.round(bottom - size - 16), size };
  } catch (error) {
    return null;
  }
}
