import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Heart, X } from 'lucide-react';
import '@fontsource/oooh-baby/latin-400.css';
import { letters, type LetterId } from './envelopeContent';

export const ENVELOPE_W = 320;
export const ENVELOPE_H = 200;

export function Envelope({ children }: { children?: ReactNode }) {
  return (
    <div className="cafe-envelope" style={{ width: ENVELOPE_W, height: ENVELOPE_H }}>
      <div className="envelope-liner" aria-hidden="true" />
      <div className="envelope-flap" aria-hidden="true">
        <div className="flap-face" />
        <div className="wax-seal">
          <Heart size={29} strokeWidth={1.5} fill="currentColor" />
        </div>
      </div>
      {children}
      <div className="envelope-pocket" aria-hidden="true" />
    </div>
  );
}

interface ReaderProps {
  letterId: LetterId;
  sceneRef: RefObject<HTMLDivElement | null>;
  transform: string;
  onClose: () => void;
}

export function EnvelopeReader({ letterId, sceneRef, transform, onClose }: ReaderProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const paperRef = useRef<HTMLElement>(null);
  const motion = useRef<Animation[]>([]);
  const closing = useRef(false);
  const progress = useRef<CSSNumberish | null>(null);

  useLayoutEffect(() => {
    const dialog = dialogRef.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useLayoutEffect(() => {
    const dialog = dialogRef.current!;
    const paper = paperRef.current!;
    const envelope = paper.parentElement!;
    const scene = sceneRef.current!;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = reduced ? 1 : 1600;
    const ease = 'cubic-bezier(.33,0,.22,1)';
    const animate = (node: Element, frames: Keyframe[]) =>
      node.animate(frames, { duration, fill: 'both' });

    // The native dialog leaves the camera layer; carry its current projection into the first frame.
    const from = new DOMMatrix(getComputedStyle(scene).transform).multiply(new DOMMatrix(transform));
    const scale = Math.min(dialog.clientWidth / 420, dialog.clientHeight / 530, 1);
    const center = 'translate(calc(50vw - 160px), calc(50dvh - 100px))';
    const raised = `translate(calc(50vw - ${160 * scale}px), 52dvh) scale(${scale})`;
    const fit = 294 / paper.offsetWidth;
    const tuck = Math.max(0, paper.offsetHeight - 178 / fit);
    const folded = `translateY(${tuck * fit / 2}px) scale(${fit})`;
    const clipPath = `inset(0 0 ${tuck}px 0)`;
    const away = { transform: 'translateY(65dvh)', opacity: 0 };
    const animations = [
      animate(dialog, [
        { backgroundColor: 'rgba(20,10,5,0)' },
        { offset: 0.4, backgroundColor: 'rgba(20,10,5,.52)' },
        { backgroundColor: 'rgba(20,10,5,.67)' },
      ]),
      animate(envelope, [
        { transform: from.toString(), easing: ease },
        { offset: 0.39, transform: raised },
        { offset: 0.65, transform: raised, easing: ease },
        { transform: center },
      ]),
      animate(envelope.querySelector('.envelope-flap')!, [
        { offset: 0.08, transform: 'perspective(700px) rotateX(0deg)', zIndex: 3, easing: 'ease-in' },
        { offset: 0.23, transform: 'perspective(700px) rotateX(90deg)', zIndex: 3 },
        { offset: 0.231, transform: 'perspective(700px) rotateX(90deg)', zIndex: 0, easing: 'ease-out' },
        { offset: 0.4, transform: 'perspective(700px) rotateX(180deg)', zIndex: 0 },
        { offset: 0.64, transform: 'translateY(0) rotateX(180deg)', zIndex: 0, opacity: 1, easing: ease },
        { offset: 0.9, transform: 'translateY(65dvh) rotateX(180deg)', zIndex: 0, opacity: 0 },
        { transform: 'translateY(65dvh) rotateX(180deg)', zIndex: 0, opacity: 0 },
      ]),
      animate(envelope.querySelector('.wax-seal')!, [
        { offset: 0.21, opacity: 1 }, { offset: 0.23, opacity: 0 }, { opacity: 0 },
      ]),
      ...Array.from(envelope.querySelectorAll('.envelope-liner, .envelope-pocket'), (part) =>
        animate(part, [
          { offset: 0.64, transform: 'translateY(0)', opacity: 1, easing: ease },
          { offset: 0.9, ...away }, away,
        ])),
      animate(paper, [
        { transform: folded, clipPath },
        { offset: 0.4, transform: folded, clipPath, easing: 'ease-in-out' },
        { offset: 0.65, transform: `translateY(-208px) ${folded}`, clipPath, easing: ease },
        { transform: 'translateY(0) scale(1)', clipPath: 'inset(0)' },
      ]),
      animate(paper.querySelector('button')!, [
        { opacity: 0 }, { offset: 0.88, opacity: 0 }, { opacity: 1 },
      ]),
    ];
    // A resize changes the projection, not the reader's place in the sequence.
    for (const animation of animations) {
      if (progress.current !== null) animation.currentTime = progress.current;
      if (closing.current) animation.playbackRate = -1.35;
    }
    animations[0].onfinish = () => {
      if (closing.current) onClose();
    };
    motion.current = animations;
    return () => {
      progress.current = animations[0].currentTime;
      for (const animation of animations) animation.cancel();
    };
  }, [sceneRef, transform, onClose]);

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    for (const animation of motion.current) {
      animation.updatePlaybackRate(-1.35);
      animation.play();
    }
  };

  return createPortal(
    <dialog
      ref={dialogRef}
      className="envelope-reader"
      aria-label="Letter from the café table"
      onCancel={(event) => { event.preventDefault(); close(); }}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => { if (event.target === event.currentTarget) close(); }}
    >
      <Envelope>
        <article ref={paperRef} className="envelope-paper">
          <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full mix-blend-multiply opacity-15">
            <filter id="envelope-fibers">
              <feTurbulence type="fractalNoise" baseFrequency="0.73" numOctaves="3" stitchTiles="stitch" />
            </filter>
            <rect width="100%" height="100%" filter="url(#envelope-fibers)" />
          </svg>
          <button type="button" aria-label="Close letter" onClick={close}>
            <X size={21} strokeWidth={1.7} aria-hidden="true" />
          </button>
          <div className="paper-ornament" aria-hidden="true"><Heart size={15} fill="currentColor" /></div>
          <div className="letter-scroll" tabIndex={0} role="region" aria-label="Letter text">
            {letters[letterId]}
          </div>
        </article>
      </Envelope>
    </dialog>,
    document.body,
  );
}
