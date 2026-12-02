import type { Language } from '../game/i18n';

export function FlagDE({ className = 'h-3.5 w-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 18 12"
      className={className}
      aria-hidden="true"
      shapeRendering="crispEdges"
    >
      <rect x="0" y="0" width="18" height="4" fill="#111827" />
      <rect x="0" y="4" width="18" height="4" fill="#dc2626" />
      <rect x="0" y="8" width="18" height="4" fill="#facc15" />
    </svg>
  );
}

export function FlagEN({ className = 'h-3.5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 18 12" className={className} aria-hidden="true">
      <rect width="18" height="12" fill="#1d4ed8" />
      <path d="M0,0 L18,12 M18,0 L0,12" stroke="#ffffff" strokeWidth="2.4" />
      <path d="M0,0 L18,12 M18,0 L0,12" stroke="#dc2626" strokeWidth="1.1" />
      <path d="M9,0 V12 M0,6 H18" stroke="#ffffff" strokeWidth="3.6" />
      <path d="M9,0 V12 M0,6 H18" stroke="#dc2626" strokeWidth="2" />
    </svg>
  );
}

interface LanguageToggleProps {
  lang: Language;
  onChange: (lang: Language) => void;
  variant?: 'dual' | 'compact';
}

export function LanguageFlagToggle({
  lang,
  onChange,
  variant = 'dual',
}: LanguageToggleProps) {
  if (variant === 'compact') {
    const nextLang: Language = lang === 'de' ? 'en' : 'de';
    return (
      <button
        type="button"
        onClick={() => onChange(nextLang)}
        className="cockpit-switch flex h-6 w-7 items-center justify-center cursor-pointer"
        aria-label={lang === 'de' ? 'Switch to English' : 'Auf Deutsch umschalten'}
        title={lang === 'de' ? 'Deutsch → English' : 'English → Deutsch'}
      >
        {lang === 'de' ? (
          <FlagDE className="h-3 w-[18px] border border-white/20" />
        ) : (
          <FlagEN className="h-3 w-[18px] border border-white/20" />
        )}
      </button>
    );
  }

  return (
    <div
      className="inline-flex items-center gap-1 border border-white/15 bg-[#060b16]/90 p-1 shadow-[0_3px_12px_rgba(0,0,0,0.45)]"
      role="group"
      aria-label="Language / Sprache"
    >
      <button
        type="button"
        onClick={() => onChange('de')}
        className={`flex items-center gap-1.5 px-2 py-1 font-mono-tabular text-[10px] font-black tracking-wider transition-colors cursor-pointer ${
          lang === 'de'
            ? 'border border-amber-400 bg-amber-500/20 text-amber-200 shadow-[0_0_10px_rgba(251,191,36,0.3)]'
            : 'border border-transparent text-slate-400 opacity-70 hover:opacity-100 hover:text-slate-100'
        }`}
        aria-pressed={lang === 'de'}
        title="Deutsch"
      >
        <FlagDE className="h-3 w-[18px] shrink-0 border border-white/15" />
        <span>DE</span>
      </button>
      <button
        type="button"
        onClick={() => onChange('en')}
        className={`flex items-center gap-1.5 px-2 py-1 font-mono-tabular text-[10px] font-black tracking-wider transition-colors cursor-pointer ${
          lang === 'en'
            ? 'border border-amber-400 bg-amber-500/20 text-amber-200 shadow-[0_0_10px_rgba(251,191,36,0.3)]'
            : 'border border-transparent text-slate-400 opacity-70 hover:opacity-100 hover:text-slate-100'
        }`}
        aria-pressed={lang === 'en'}
        title="English"
      >
        <FlagEN className="h-3 w-[18px] shrink-0 border border-white/15" />
        <span>EN</span>
      </button>
    </div>
  );
}
