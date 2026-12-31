// A touch that begins on the lock screen belongs to the lock screen alone. The
// screen stops catching touches the moment it unlocks, so without this the click
// from that same touch can land on whatever button lies underneath.
let fromLock = false;

window.addEventListener(
  'pointerdown',
  (e) => {
    // a second finger does not end the first finger's protection
    if (!e.isPrimary) return;
    const target = e.target;
    fromLock =
      target instanceof Element &&
      !!target.closest('[role="dialog"][aria-label="Phone"] [class*="pt-[13%]"]');
  },
  true,
);

window.addEventListener(
  'click',
  (e) => {
    // detail is 0 for clicks made from the keyboard or by code
    if (!fromLock || e.detail === 0) return;
    e.preventDefault();
    e.stopPropagation();
  },
  true,
);
