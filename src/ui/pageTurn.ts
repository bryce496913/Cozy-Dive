/**
 * A book's page turn: the old page lifts at its outer edge and swings over the spine, showing the
 * new page on its back, while the new spread waits underneath. Built from snapshots of the pages
 * (their card models copied as pictures), so the live pages are never moved. Reduced motion, or
 * a browser without the Web Animations API, simply shows the new spread.
 */
export const PAGE_TURN_MS = 650;

function snapshot(page: Element | undefined): HTMLElement | undefined {
  if (!(page instanceof HTMLElement)) return undefined;
  const copy = page.cloneNode(true) as HTMLElement;
  const from = page.querySelectorAll('canvas'),
    to = copy.querySelectorAll('canvas');
  to.forEach((canvas, i) => {
    try {
      canvas.getContext('2d')?.drawImage(from[i], 0, 0);
    } catch {
      /* A blank model on the turning page for a moment is harmless. */
    }
  });
  copy.removeAttribute('id');
  copy.setAttribute('aria-hidden', 'true');
  copy.inert = true;
  return copy;
}

const pages = (spread: HTMLElement) =>
  [...spread.children].filter((c) => c.classList.contains('album-page'));

/** Re-render `spread` through `render`, turning the page forward (or back) over it. */
export function turnPage(
  spread: HTMLElement,
  forward: boolean,
  render: () => void,
  animate: boolean,
): void {
  const [oldLeft, oldRight] = pages(spread).map((p) => snapshot(p));
  render();
  if (!animate || !oldLeft || !oldRight || typeof spread.animate !== 'function')
    return;
  const [newLeft, newRight] = pages(spread).map((p) => snapshot(p));
  if (!newLeft || !newRight) return;
  // Forward: the right page turns to the left. Back: the left page turns to the right.
  const still = forward ? oldLeft : oldRight,
    front = forward ? oldRight : oldLeft,
    back = forward ? newLeft : newRight,
    under = document.createElement('div'),
    leaf = document.createElement('div'),
    shade = document.createElement('div');
  under.className = `page-turn-under ${forward ? 'is-left' : 'is-right'}`;
  under.append(still);
  leaf.className = `page-turn-leaf ${forward ? 'is-right' : 'is-left'}`;
  front.classList.add('page-turn-face');
  back.classList.add('page-turn-face', 'page-turn-back');
  shade.className = 'page-turn-shade';
  leaf.append(front, back, shade);
  spread.append(under, leaf);
  const sign = forward ? -1 : 1,
    turning = leaf.animate(
      [
        { transform: 'rotateY(0deg)' },
        { transform: `rotateY(${sign * 90}deg) translateZ(8px)`, offset: 0.5 },
        { transform: `rotateY(${sign * 180}deg)` },
      ],
      { duration: PAGE_TURN_MS, easing: 'cubic-bezier(0.35, 0.05, 0.25, 1)' },
    );
  shade.animate([{ opacity: 0 }, { opacity: 0.35 }, { opacity: 0 }], {
    duration: PAGE_TURN_MS,
  });
  const done = () => {
    under.remove();
    leaf.remove();
  };
  turning.onfinish = done;
  turning.oncancel = done;
}
