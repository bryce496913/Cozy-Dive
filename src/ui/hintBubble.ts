/**
 * A "Hint" button for an empty card space: pressing it opens a small speech bubble with a gentle
 * clue (pressing again, or Escape while it has focus, closes it). Only one bubble is open at a
 * time within the same book.
 */
export function addHint(card: HTMLElement, hint: string): void {
  const button = document.createElement('button'),
    bubble = document.createElement('p');
  button.type = 'button';
  button.className = 'card-hint';
  button.textContent = 'Hint';
  button.setAttribute('aria-expanded', 'false');
  bubble.className = 'card-hint-bubble';
  bubble.textContent = hint;
  bubble.hidden = true;
  bubble.setAttribute('role', 'status');
  const show = (open: boolean) => {
    bubble.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    card.classList.toggle('is-hinting', open);
  };
  button.addEventListener('click', () => {
    const open = bubble.hidden === true;
    // Close any other open hint in this book first.
    const book = card.closest('.album-spread');
    book
      ?.querySelectorAll<HTMLButtonElement>('.card-hint[aria-expanded="true"]')
      .forEach((b) => b !== button && b.click());
    show(open);
  });
  button.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !bubble.hidden) {
      e.stopPropagation();
      show(false);
    }
  });
  card.append(button, bubble);
}
