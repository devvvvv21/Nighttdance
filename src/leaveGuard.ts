// Putting the phone down waits for the last change to finish on the screen in
// the hand, then goes. So the table never shows a change that was not seen.
const SETTLE_MS = 900; // quiet time after the last tap (screen animations are under 800ms)
const MAX_WAIT_MS = 7000; // never hold the phone longer than this

let lastPress = -Infinity;
let waiting = false;
let replaying = false;

const phone = () => document.querySelector<HTMLElement>('[role="dialog"][aria-label="Phone"]');
const isAway = (dialog: HTMLElement) => !!dialog.parentElement?.classList.contains('invisible');

// the home bar, the two tray buttons, or the dimmed area around the phone
const putDownTarget = (target: Element): HTMLElement | null => {
  const bar = target.closest<HTMLElement>('[aria-label="Put phone down"]');
  if (bar) return bar;
  const button = target.closest('button');
  const label = button?.textContent?.trim();
  if (button && (label === 'Place on table' || label === 'Keep with me')) return button;
  const overlay = phone()?.parentElement;
  return overlay && target === overlay ? overlay : null;
};

// the last tap is still animating, the Sakura logo is up, or a picture is still loading
const busy = () => {
  const dialog = phone();
  if (performance.now() - lastPress < SETTLE_MS) return true;
  if (!dialog) return false;
  if (dialog.querySelector('img[alt="Sakura"]')) return true;
  return Array.from(dialog.querySelectorAll('img')).some((img) => !img.complete);
};

const putDownWhenReady = (button: HTMLElement) => {
  waiting = true;
  const started = performance.now();
  const check = () => {
    if (busy() && performance.now() - started < MAX_WAIT_MS) {
      window.setTimeout(check, 100);
      return;
    }
    waiting = false;
    const dialog = phone();
    if (!button.isConnected || !dialog || isAway(dialog)) return;
    replaying = true;
    // the home bar listens to keys for activation, the rest to clicks
    if (button.getAttribute('aria-label') === 'Put phone down') {
      button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    } else {
      button.click();
    }
    replaying = false;
  };
  check();
};

const guard = (e: Event) => {
  const target = e.target;
  if (replaying || !(target instanceof Element)) return;
  const leaving = putDownTarget(target);
  if (leaving) {
    const isBar = leaving.getAttribute('aria-label') === 'Put phone down';
    // the home bar acts on pointer events, the others on click
    if (e.type !== (isBar ? 'pointerdown' : 'click')) return;
    if (waiting || busy()) {
      e.stopPropagation();
      if (!waiting) putDownWhenReady(leaving);
    }
    return;
  }
  const dialog = phone();
  if (!dialog?.contains(target)) return;
  // no new changes while waiting to go down, or while sliding away
  if (waiting || isAway(dialog)) {
    e.stopPropagation();
    return;
  }
  if (e.type === 'pointerdown') lastPress = performance.now();
};

window.addEventListener('pointerdown', guard, true);
window.addEventListener('click', guard, true);
