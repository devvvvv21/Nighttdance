import { useState } from 'react';

const ua = navigator.userAgent;
const brands: { brand: string }[] = (navigator as any).userAgentData?.brands ?? [];

// a mouse as the main pointer means a PC or laptop
const isDesktop = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
const isAndroid = /Android/.test(ua);
const isIOS = /iPhone|iPad|iPod/.test(ua);

// Chrome, the Google app (and Safari on iPhone) show the site properly
function goodBrowser() {
  if (/GSA\//.test(ua)) return true;
  if (/SamsungBrowser|UCBrowser|UCWEB|OPR\/|Opera|EdgA|Firefox|FxiOS|EdgiOS|OPiOS|MiuiBrowser|HeyTapBrowser|OppoBrowser|VivoBrowser|Instagram|FBAN|FBAV|Line\/|; wv\)/i.test(ua))
    return false;
  if (isIOS) return /CriOS|Safari/.test(ua);
  if (brands.length) return brands.some((b) => b.brand === 'Google Chrome');
  return /Chrome\//.test(ua) && !/Version\/\d/.test(ua);
}

const askChrome = isAndroid && !goodBrowser();
const askIOS = isIOS && !goodBrowser();

const chromeLink = `intent://${location.host}${location.pathname}#Intent;scheme=https;package=com.android.chrome;end`;

export default function Notices() {
  const [closed, setClosed] = useState(false);
  if (closed || !(isDesktop || askChrome || askIOS)) return null;

  return (
    <div
      className={`fixed inset-0 z-[100] flex justify-center p-4 ${
        isDesktop ? 'items-center bg-black/45 backdrop-blur-sm' : 'pointer-events-none items-end'
      }`}
    >
      <div
        role="alertdialog"
        aria-label="A gentle note"
        className="pointer-events-auto w-full max-w-sm rounded-3xl border border-white bg-[#fff5f7]/95 p-5 text-center text-[#7a3350] shadow-2xl"
      >
        <p className="text-2xl" aria-hidden="true">🌸</p>
        <p className="mt-1 font-serif text-lg">
          {isDesktop ? 'Please open this on your phone' : askIOS ? 'Please open this in Safari or Chrome' : 'Please open this in Chrome or Google'}
        </p>
        <p className="mt-2 text-sm leading-relaxed opacity-80">
          {isDesktop
            ? 'This little world is made for a phone screen. On a computer some things may look out of place.'
            : 'In this browser some things may get cut off.'}
        </p>
        <div className="mt-4 flex justify-center gap-3 text-sm">
          {askChrome && (
            <a href={chromeLink} className="rounded-full bg-[#e8799f] px-4 py-2 text-white">
              Open in Chrome
            </a>
          )}
          <button type="button" onClick={() => setClosed(true)} className="rounded-full border border-[#e8799f] px-4 py-2">
            Continue anyway
          </button>
        </div>
      </div>
    </div>
  );
}
