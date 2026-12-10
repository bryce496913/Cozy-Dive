/**
 * A book's page turn: the old page lifts at its outer edge and swings over the spine, showing the
 * new page on its back, while the new spread waits underneath. Built from snapshots of the pages
 * (their card models copied as pictures), so the live pages are never moved. Reduced motion, or
 * a browser without the Web Animations API, simply shows the new spread.
 */
export const PAGE_TURN_MS = 820;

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
    side = (left: boolean) => (left ? 'is-left' : 'is-right'),
    under = document.createElement('div'),
    reveal = document.createElement('div'),
    leaf = document.createElement('div'),
    frontShade = document.createElement('div'),
    backShade = document.createElement('div');
  // The old page that stays put until the leaf lands on it, with the leaf's shadow falling on it.
  under.className = `page-turn-under ${side(forward)}`;
  under.append(
    still,
    Object.assign(document.createElement('div'), {
      className: 'page-turn-cast',
    }),
  );
  // The new page being uncovered, in the leaf's shadow until it lifts clear.
  reveal.className = `page-turn-reveal ${side(!forward)}`;
  leaf.className = `page-turn-leaf ${side(!forward)}`;
  front.classList.add('page-turn-face');
  back.classList.add('page-turn-face', 'page-turn-back');
  frontShade.className = 'page-turn-shade';
  backShade.className = 'page-turn-shade page-turn-back';
  front.append(frontShade);
  back.append(backShade);
  leaf.append(front, back);
  spread.append(under, reveal, leaf);
  const sign = forward ? -1 : 1,
    timing = {
      duration: PAGE_TURN_MS,
      easing: 'cubic-bezier(0.45, 0.05, 0.3, 1)',
    },
    turning = leaf.animate(
      [
        { transform: 'rotateY(0deg) translateZ(0)' },
        {
          transform: `rotateY(${sign * 35}deg) translateZ(18px)`,
          offset: 0.25,
        },
        { transform: `rotateY(${sign * 90}deg) translateZ(34px)`, offset: 0.5 },
        {
          transform: `rotateY(${sign * 150}deg) translateZ(14px)`,
          offset: 0.78,
        },
        { transform: `rotateY(${sign * 180}deg) translateZ(0)` },
      ],
      timing,
    );
  // Light: the front darkens as it rises off the page; the back brightens as it settles.
  frontShade.animate(
    [{ opacity: 0 }, { opacity: 0.45, offset: 0.5 }, { opacity: 0.6 }],
    timing,
  );
  backShade.animate(
    [{ opacity: 0.6 }, { opacity: 0.4, offset: 0.5 }, { opacity: 0 }],
    timing,
  );
  reveal.animate(
    [{ opacity: 0.55 }, { opacity: 0.2, offset: 0.5 }, { opacity: 0 }],
    timing,
  );
  under.lastElementChild?.animate(
    [
      { opacity: 0 },
      { opacity: 0, offset: 0.5 },
      { opacity: 0.5, offset: 0.85 },
      { opacity: 0 },
    ],
    timing,
  );
  const done = () => {
    under.remove();
    reveal.remove();
    leaf.remove();
  };
  turning.onfinish = done;
  turning.oncancel = done;
}
