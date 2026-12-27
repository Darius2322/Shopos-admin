import { useEffect } from 'react';

let locks = 0;
let saved = '';
/** Keeps the page behind a pop-up still: while any pop-up is open only the pop-up scrolls. */
export function useScrollLock(active = true) {
  useEffect(() => {
    if (!active) return;
    if (locks === 0) { saved = document.body.style.overflow; document.body.style.overflow = 'hidden'; }
    locks += 1;
    return () => { locks -= 1; if (locks === 0) document.body.style.overflow = saved; };
  }, [active]);
}
