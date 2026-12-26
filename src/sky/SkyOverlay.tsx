import { useMemo } from 'react';
import { SECTIONS, type SkySection } from '@/content';

const TONES: Record<SkySection['tone'], { eyebrow: string; title: string; body: string }> = {
  day: {
    eyebrow: 'text-sky-900/70',
    title: 'text-slate-900',
    body: 'text-slate-800/75',
  },
  warm: {
    eyebrow: 'text-orange-100/70',
    title: 'text-orange-50',
    body: 'text-orange-100/75',
  },
  night: {
    eyebrow: 'text-indigo-200/60',
    title: 'text-indigo-50',
    body: 'text-indigo-100/70',
  },
};

function Section({ section }: { section: SkySection }) {
  const tone = TONES[section.tone];
  const align =
    section.align === 'center'
      ? 'items-center text-center'
      : section.align === 'right'
        ? 'items-end text-right'
        : 'items-start text-left';

  return (
    <section
      className="h-screen flex px-6 sm:px-12 lg:px-24"
      aria-label={section.eyebrow}
    >
      <div
        className={`w-full flex flex-col justify-center ${align} max-w-2xl ${
          section.align === 'right' ? 'ml-auto' : section.align === 'center' ? 'mx-auto' : ''
        }`}
      >
        <p className={`text-xs sm:text-sm uppercase tracking-[0.35em] mb-4 ${tone.eyebrow}`}>
          {section.eyebrow}
        </p>
        <h2
          className={`text-4xl sm:text-5xl lg:text-6xl font-serif font-light leading-[1.1] mb-5 ${tone.title}`}
          style={{ textShadow: section.tone === 'day' ? 'none' : '0 2px 24px rgba(0,0,20,0.35)' }}
        >
          {section.title}
        </h2>
        <p className={`text-base sm:text-lg leading-relaxed max-w-md ${tone.body}`}>
          {section.body}
        </p>
      </div>
    </section>
  );
}

export default function SkyOverlay() {
  const sections = useMemo(() => SECTIONS, []);

  return (
    <div className="relative z-10" style={{ marginTop: 0 }}>
      {sections.map((s) => (
        <Section key={s.id} section={s} />
      ))}
    </div>
  );
}
