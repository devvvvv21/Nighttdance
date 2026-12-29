import { useEffect, useRef } from 'react';

export interface SkyScroll {
  progress: number;
  target: number;
}

export function useScrollProgress() {
  const ref = useRef<SkyScroll>({ progress: 0, target: 0 });

  useEffect(() => {
    let raf = 0;

    const readScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      ref.current.target = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    };

    readScroll();
    window.addEventListener('scroll', readScroll, { passive: true });
    window.addEventListener('resize', readScroll);

    const tick = () => {
      const s = ref.current;
      s.progress += (s.target - s.progress) * 0.085;
      if (Math.abs(s.target - s.progress) < 0.00004) s.progress = s.target;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', readScroll);
      window.removeEventListener('resize', readScroll);
    };
  }, []);

  return ref;
}
