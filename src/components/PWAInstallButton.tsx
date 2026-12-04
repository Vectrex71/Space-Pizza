import { useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { UI_COPY, type Language } from '../game/i18n';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton({ lang }: { lang: Language }) {
  const t = UI_COPY[lang];
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        title={t.pwaInstallTitle}
        className="cockpit-switch flex items-center gap-1.5 border border-amber-400/70 bg-amber-500/15 px-2.5 py-1.5 font-mono-tabular text-[11px] font-extrabold tracking-wider text-amber-200 transition hover:border-amber-300 hover:bg-amber-500/25 hover:text-white cursor-pointer"
      >
        <Download className="h-3.5 w-3.5 text-amber-300" />
        <span>{t.pwaInstallBtn}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="cockpit-switch flex items-center gap-1.5 border border-amber-400/60 bg-amber-500/12 px-2.5 py-1.5 font-mono-tabular text-[11px] font-extrabold tracking-wider text-amber-200 transition hover:border-amber-300 hover:text-white cursor-pointer"
        >
          <Download className="h-3.5 w-3.5 text-amber-300" />
          <span>{t.pwaInstallIosBtn}</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#04060e]/85 p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="arcade-frame w-full max-w-sm overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="arcade-header-amber flex items-center justify-between px-4 py-2">
                <span className="font-display text-xs font-black tracking-[0.14em]">
                  {t.pwaIosTitle}
                </span>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label={t.closeLabel}
                  className="text-slate-950 hover:opacity-75 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="p-5 text-left">
                <ol className="space-y-2 text-sm leading-relaxed text-slate-200">
                  <li>1. {t.pwaIosStep1}</li>
                  <li>2. {t.pwaIosStep2}</li>
                </ol>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="arcade-btn-primary font-display mt-4 w-full py-2 text-xs font-black tracking-widest text-slate-950 cursor-pointer"
                >
                  {t.closeLabel}
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator({ lang }: { lang: Language }) {
  const isOnline = useOnlineStatus();
  const t = UI_COPY[lang];

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed top-3 left-3 z-50 flex items-center gap-2 border border-amber-400/80 bg-[#1c1306]/95 px-3 py-1.5 font-mono-tabular text-[11px] font-extrabold tracking-wider text-amber-200 shadow-[0_4px_14px_rgba(0,0,0,0.7)]"
    >
      <WifiOff className="h-3.5 w-3.5 text-amber-400" />
      <span>{t.pwaOfflineBanner}</span>
    </div>
  );
}
