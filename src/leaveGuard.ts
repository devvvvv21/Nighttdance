// One action at a time on the phone. Putting it down is ignored while another
// tap is still changing the screen, so the table never shows a change that was
// not seen in the hand.
const SETTLE_MS = 800;
let lastPress = -Infinity;

const phone = () => document.querySelector<HTMLElement>('[role="dialog"][aria-label="Phone"]');

// the home bar, the two tray buttons, and the dimmed area around the phone
const putsDown = (target: Element) => {
  if (target.closest('[aria-label="Put phone down"]')) return true;
  const label = target.closest('button')?.textContent?.trim();
  if (label === 'Place on table' || label === 'Keep with me') return true;
  return target === phone()?.parentElement;
};

// the last tap is still settling, or the Sakura logo screen is still up
const busy = () =>
  performance.now() - lastPress < SETTLE_MS || !!phone()?.querySelector('img[alt="Sakura"]');

const guard = (e: Event) => {
  const target = e.target;
  if (!(target instanceof Element)) return;
  if (putsDown(target)) {
    if (busy()) e.stopPropagation();
    return;
  }
  const dialog = phone();
  if (!dialog?.contains(target)) return;
  // a phone that is already sliding away takes no more taps
  if (dialog.parentElement?.classList.contains('invisible')) {
    e.stopPropagation();
    return;
  }
  if (e.type === 'pointerdown') lastPress = performance.now();
};

window.addEventListener('pointerdown', guard, true);
window.addEventListener('click', guard, true);
