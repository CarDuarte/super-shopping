import { useEffect } from 'react';

/** Keeps the screen on while `on` is true and the app is in front. Where the phone won't allow it, nothing happens. */
export function useAwake(on: boolean) {
  useEffect(() => {
    if (!on) return;
    let lock: WakeLockSentinel | null = null;
    let over = false;
    // The phone lets go by itself whenever the app leaves the screen, so ask again on the way back.
    const ask = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock?.request('screen').then((l) => { if (over) void l.release(); else lock = l; }).catch(() => {});
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      over = true;
      document.removeEventListener('visibilitychange', ask);
      void lock?.release().catch(() => {});
    };
  }, [on]);
}
