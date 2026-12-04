import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Flame,
  Fuel,
  Home,
  ListOrdered,
  Moon,
  Move,
  Play,
  RotateCcw,
  ShieldAlert,
  Trophy,
  Wind,
  X,
} from 'lucide-react';
import hangarBannerImg from '../assets/images/lowpoly_hangar_banner_1796154844428.jpg';
import ecoReactorImg from '../assets/images/lowpoly_eco_reactor_1796154842884.jpg';
import thermoBoxImg from '../assets/images/lowpoly_thermo_box_1796154840270.jpg';
import titanHullImg from '../assets/images/lowpoly_titan_hull_1796154840215.jpg';
import turboThrustersImg from '../assets/images/lowpoly_turbo_thrusters_1796154839954.jpg';
import {
  fetchGlobalTop100,
  getCourierRank,
  getLuigiVerdict,
  isTop100Score,
  isTop5Score,
  type HighscoreEntry,
} from '../game/highscores';
import {
  getShiftDisplay,
  getUpgradeDisplay,
  UI_COPY,
  type Language,
} from '../game/i18n';
import { PORTRAITS, type PlayerGender } from '../game/portraits';
import type { UpgradeOption } from '../game/shifts';
import type { HudSnapshot, PlatformDef } from '../game/types';
import { LanguageFlagToggle } from './LanguageToggle';
import { PWAInstallButton } from './PWAInstallButton';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

const UPGRADE_VISUALS: Record<
  UpgradeOption['id'],
  {
    image: string;
    accentBorder: string;
    effectClass: string;
    glowStrip: string;
    tagLabel: string;
  }
> = {
  brakeBoost: {
    image: turboThrustersImg,
    accentBorder: 'hover:border-amber-400',
    effectClass: 'text-amber-300 bg-amber-500/15 border-amber-400/45',
    glowStrip: 'from-amber-400 via-orange-500 to-sky-400',
    tagLabel: 'ANTRIEB',
  },
  thermoBox: {
    image: thermoBoxImg,
    accentBorder: 'hover:border-orange-400',
    effectClass: 'text-orange-200 bg-red-500/15 border-orange-400/45',
    glowStrip: 'from-red-500 via-amber-400 to-yellow-300',
    tagLabel: 'THERMO',
  },
  reinforcedHull: {
    image: titanHullImg,
    accentBorder: 'hover:border-sky-400',
    effectClass: 'text-sky-200 bg-sky-500/15 border-sky-400/45',
    glowStrip: 'from-sky-400 via-cyan-300 to-amber-400',
    tagLabel: 'PANZERUNG',
  },
  fuelSaver: {
    image: ecoReactorImg,
    accentBorder: 'hover:border-emerald-400',
    effectClass: 'text-emerald-200 bg-emerald-500/15 border-emerald-400/45',
    glowStrip: 'from-emerald-400 via-teal-300 to-amber-300',
    tagLabel: 'REAKTOR',
  },
};

interface TitleOverlayProps {
  hud: HudSnapshot;
  pickupPad: PlatformDef;
  deliveryPad: PlatformDef;
  highscores: HighscoreEntry[];
  playerGender: PlayerGender;
  onSelectPlayerGender: (gender: PlayerGender) => void;
  startShiftIndex: number;
  onSelectStartShift: (idx: number) => void;
  lang: Language;
  onChangeLanguage: (lang: Language) => void;
  onStart: () => void;
}

export function ArcadeTop100Modal({
  lang,
  highlightId = null,
  onClose,
}: {
  lang: Language;
  highlightId?: string | null;
  onClose: () => void;
}) {
  const t = UI_COPY[lang];
  const [entries, setEntries] = useState<HighscoreEntry[] | null>(null);

  useEffect(() => {
    let active = true;
    void fetchGlobalTop100().then((list) => {
      if (active) setEntries(list);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#04060e]/88 p-4"
      onClick={onClose}
    >
      <div
        className="arcade-frame arcade-scanlines hud-corners flex max-h-[84vh] w-full max-w-2xl flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="arcade-hazard-amber h-2.5 w-full shrink-0" />
        <div className="flex items-center justify-between border-b-2 border-amber-400/35 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-400" />
            <h2 className="font-display text-sm font-black tracking-[0.16em] text-amber-300 sm:text-base">
              {t.globalTop100Title}
            </h2>
            {entries && (
              <span className="font-mono-tabular border border-sky-400/40 bg-sky-950/60 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                {entries.length} / 100
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cockpit-switch flex items-center gap-1 px-2.5 py-1 font-mono-tabular text-[11px] font-extrabold text-slate-200 hover:text-amber-300 cursor-pointer"
            aria-label={t.closeLabel}
          >
            <X className="h-3.5 w-3.5" />
            <span>{t.closeLabel}</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 sm:p-4">
          {!entries ? (
            <div className="py-12 text-center font-mono-tabular text-xs font-bold tracking-widest text-sky-300">
              {t.loadingTop100}
            </div>
          ) : (
            <div className="space-y-1">
              {entries.map((entry, idx) => {
                const isMine = highlightId !== null && entry.id === highlightId;
                return (
                  <div
                    key={`${entry.id}-${idx}`}
                    className={`flex items-center justify-between px-3 py-1.5 font-mono-tabular text-xs ${
                      isMine
                        ? 'border-2 border-amber-400 bg-amber-500/20 text-amber-100'
                        : idx === 0
                          ? 'border-l-2 border-amber-400 bg-amber-500/16 text-white'
                          : idx === 1
                            ? 'border-l-2 border-slate-300 bg-slate-800/70 text-slate-100'
                            : idx === 2
                              ? 'border-l-2 border-orange-400 bg-orange-950/35 text-slate-100'
                              : idx % 2 === 0
                                ? 'bg-slate-900/65 text-slate-200'
                                : 'bg-slate-950/55 text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-8 shrink-0 font-black ${
                          idx === 0
                            ? 'led-amber'
                            : idx === 1
                              ? 'text-slate-200'
                              : idx === 2
                                ? 'text-orange-400'
                                : 'text-slate-500'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      <span className="w-24 shrink-0 font-black tracking-[0.14em] text-white">
                        {entry.initials}
                      </span>
                      <span className="truncate text-[11px] text-slate-400">
                        {entry.rankTitle}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="hidden text-[10px] text-sky-300/85 sm:inline">
                        {entry.shiftShort}
                      </span>
                      <span className="w-11 text-right text-[11px] text-emerald-300/90">
                        {entry.deliveries}P
                      </span>
                      <span className="w-16 text-right font-black text-amber-300">
                        {String(entry.score).padStart(5, '0')}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function ArcadeTitleOverlay({
  hud,
  highscores,
  playerGender,
  onSelectPlayerGender,
  startShiftIndex,
  onSelectStartShift,
  lang,
  onChangeLanguage,
  onStart,
}: TitleOverlayProps) {
  const t = UI_COPY[lang];
  const [showTop100, setShowTop100] = useState(false);
  const activeShiftInfo = getShiftDisplay(hud.shift, lang);

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between bg-gradient-to-b from-[#050812]/80 via-transparent to-[#050812]/90 p-4 sm:p-6">
      {/* TOP BAR: Extruded Arcade Cabinet Marquee (left) + Flag Toggle & Glowing Hall of Fame Bezel (right) */}
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row">
        <div className="flex flex-col items-start gap-2.5 select-none">
          <img
            src="/SpacePizzaLogo.png"
            alt="Space Pizza"
            draggable={false}
            className="pointer-events-none h-auto w-72 max-w-[80vw] object-contain drop-shadow-[0_6px_18px_rgba(0,0,0,0.65)] sm:w-[430px] md:w-[510px]"
          />

          {/* Compact Start-Shift Selector (lets players jump straight into Lunar / Storm / Dark Night Shift!) */}
          <div className="border border-white/15 bg-[#060b16]/88 px-2.5 py-2 shadow-[0_6px_18px_rgba(0,0,0,0.55)]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono-tabular mr-1 text-[10px] font-extrabold tracking-[0.16em] text-slate-400">
                {t.startShiftLabel}:
              </span>
              {t.shiftChoices.map((label, idx) => {
                const active = startShiftIndex === idx;
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => onSelectStartShift(idx)}
                    aria-pressed={active}
                    className={`font-mono-tabular border px-2 py-1 text-[10px] font-black tracking-wider transition cursor-pointer ${
                      active
                        ? idx === 4
                          ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200 shadow-[0_0_10px_rgba(52,211,153,0.4)]'
                          : idx === 3
                            ? 'border-sky-400 bg-sky-500/25 text-sky-200 shadow-[0_0_10px_rgba(56,189,248,0.4)]'
                            : idx === 2
                              ? 'border-orange-400 bg-orange-500/25 text-orange-200 shadow-[0_0_10px_rgba(251,146,60,0.4)]'
                              : 'border-amber-400 bg-amber-500/25 text-amber-200 shadow-[0_0_10px_rgba(251,191,36,0.35)]'
                        : 'border-slate-700/90 bg-[#080f1f] text-slate-400 hover:border-slate-500 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            {startShiftIndex > 0 && (
              <p className="mt-1.5 max-w-[430px] text-[11px] leading-snug text-amber-100/90">
                {activeShiftInfo.summary}
              </p>
            )}
          </div>
        </div>

        {/* Top-Right Column: PWA Install + Instant DE/EN Flag Switch + Hall of Fame Bezel */}
        <div className="flex flex-col items-end gap-2 self-end sm:self-auto">
          <div className="flex items-center gap-2">
            <PWAInstallButton lang={lang} />
            <LanguageFlagToggle
              lang={lang}
              onChange={onChangeLanguage}
              variant="dual"
            />
          </div>

          {/* Classic Top-Right Arcade Cabinet Highscore Bezel */}
          <div className="arcade-frame arcade-scanlines hud-corners hidden w-76 overflow-hidden sm:block">
            <div className="arcade-hazard-amber h-2 w-full" />
            <div className="p-3">
              <div className="flex items-center justify-between border-b-2 border-amber-400/35 pb-1.5">
                <span className="font-display flex items-center gap-1.5 text-xs font-extrabold tracking-widest text-amber-300">
                  <Trophy className="h-3.5 w-3.5 text-amber-400" />
                  {t.hallOfFame}
                </span>
                <span className="font-mono-tabular text-[10px] font-bold text-sky-300">
                  {t.globalTop5}
                </span>
              </div>
              <div className="mt-2 space-y-1">
                {highscores.map((entry, idx) => (
                  <div
                    key={entry.id}
                    className={`flex items-center justify-between gap-2 px-2 py-1 font-mono-tabular text-xs ${
                      idx === 0
                        ? 'bg-amber-500/20 border-l-2 border-amber-400'
                        : 'bg-slate-900/60'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-5 shrink-0 font-extrabold ${
                          idx === 0 ? 'led-amber' : 'text-slate-400'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      <span className="truncate font-extrabold tracking-[0.14em] text-white">
                        {entry.initials}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[10px] text-slate-400">{entry.deliveries}P</span>
                      <span className="font-extrabold text-amber-300">
                        {String(entry.score).padStart(5, '0')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setShowTop100(true)}
                className="cockpit-switch mt-2 flex w-full items-center justify-center gap-1.5 py-1.5 font-mono-tabular text-[10px] font-extrabold tracking-widest text-sky-300 hover:text-amber-300 cursor-pointer"
              >
                <ListOrdered className="h-3.5 w-3.5" />
                <span>{t.viewTop100}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {showTop100 && <ArcadeTop100Modal lang={lang} onClose={() => setShowTop100(false)} />}

      {/* BOTTOM ARCADE START ZONE: Centered Courier Picker + Play CTA + Slim Key Strip */}
      <div className="mx-auto flex w-full max-w-4xl flex-col items-center gap-3 pb-1">
        {/* Enlarged Courier Selector (PlayerM / PlayerF) centered directly above Play button */}
        <div className="flex flex-col items-center border border-amber-400/35 bg-[#060b16]/92 px-2.5 py-2 shadow-[0_6px_22px_rgba(0,0,0,0.65)]">
          <span className="font-mono-tabular mb-1.5 text-[10px] font-extrabold tracking-[0.2em] text-amber-300/90">
            {t.courierLabel}
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onSelectPlayerGender('m')}
              className={`relative h-20 w-20 overflow-hidden border-2 transition-all cursor-pointer lg:h-24 lg:w-24 ${
                playerGender === 'm'
                  ? 'scale-[1.03] border-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.6)]'
                  : 'border-slate-700 opacity-60 hover:opacity-100'
              }`}
              aria-label={t.courierMaleAria}
              aria-pressed={playerGender === 'm'}
              title={t.courierMaleTitle}
            >
              <img
                src={PORTRAITS.playerM}
                alt={t.courierMaleTitle}
                className="h-full w-full scale-[1.08] object-cover"
              />
              <span
                className={`font-mono-tabular absolute right-1 bottom-1 px-1.5 py-0.5 text-[11px] font-black leading-none ${
                  playerGender === 'm'
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-[#060b16]/90 text-slate-200'
                }`}
              >
                ♂
              </span>
            </button>
            <button
              type="button"
              onClick={() => onSelectPlayerGender('f')}
              className={`relative h-20 w-20 overflow-hidden border-2 transition-all cursor-pointer lg:h-24 lg:w-24 ${
                playerGender === 'f'
                  ? 'scale-[1.03] border-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.6)]'
                  : 'border-slate-700 opacity-60 hover:opacity-100'
              }`}
              aria-label={t.courierFemaleAria}
              aria-pressed={playerGender === 'f'}
              title={t.courierFemaleTitle}
            >
              <img
                src={PORTRAITS.playerF}
                alt={t.courierFemaleTitle}
                className="h-full w-full scale-[1.08] object-cover"
              />
              <span
                className={`font-mono-tabular absolute right-1 bottom-1 px-1.5 py-0.5 text-[11px] font-black leading-none ${
                  playerGender === 'f'
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-[#060b16]/90 text-slate-200'
                }`}
              >
                ♀
              </span>
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onStart}
          className="arcade-btn-primary arcade-skew font-display flex items-center justify-center gap-3 px-10 py-4 text-xl font-black tracking-[0.14em] text-slate-950 cursor-pointer sm:text-2xl"
        >
          <span className="arcade-unskew flex items-center gap-2.5">
            <Play className="h-5 w-5 fill-current" />
            <span>{t.playCta}</span>
          </span>
        </button>

        {/* Compact Floating Arcade Controls Strip (single clean row on desktop) */}
        <div className="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1.5 border-y border-amber-400/25 bg-[#060b16]/82 px-4 py-2 text-xs text-slate-200 sm:flex-nowrap">
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="arcade-keycap">SPACE</span>
            <span className="font-mono-tabular text-[11px] font-bold">{t.keyThrust}</span>
          </div>
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="arcade-keycap">SHIFT</span>
            <span className="font-mono-tabular text-[11px] font-bold text-sky-300">{t.keyBoost}</span>
          </div>
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="arcade-keycap">WASD</span>
            <span className="font-mono-tabular text-[10px] text-slate-400">/</span>
            <span
              className="inline-flex items-center gap-0.5"
              aria-label={t.arrowKeysLabel}
              title={t.arrowKeysTitle}
            >
              {(
                [
                  { label: 'Left', points: '7,2 2,5 7,8' },
                  { label: 'Up', points: '5,2 8,7 2,7' },
                  { label: 'Down', points: '2,3 8,3 5,8' },
                  { label: 'Right', points: '3,2 8,5 3,8' },
                ] as const
              ).map((arrow) => (
                <span
                  key={arrow.label}
                  className="arcade-keycap !min-w-0 !h-[21px] !w-[21px] !p-0"
                  aria-hidden="true"
                >
                  <svg viewBox="0 0 10 10" className="h-2.5 w-2.5 fill-current">
                    <polygon points={arrow.points} />
                  </svg>
                </span>
              ))}
            </span>
            <span className="font-mono-tabular text-[11px] font-bold">{t.keySteer}</span>
          </div>
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="arcade-keycap">C</span>
            <span className="font-mono-tabular text-[11px] font-bold">{t.keyCockpit}</span>
          </div>
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="arcade-keycap">F / V</span>
            <span className="font-mono-tabular text-[11px] font-bold">{t.keyLookDown}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

interface UpgradeOverlayProps {
  hud: HudSnapshot;
  playerPortrait: string;
  lang: Language;
  onChangeLanguage: (lang: Language) => void;
  onPickUpgrade: (id: UpgradeOption['id']) => void;
  onReturnToMenu: () => void;
}

export function ArcadeUpgradeOverlay({
  hud,
  playerPortrait,
  lang,
  onChangeLanguage,
  onPickUpgrade,
  onReturnToMenu,
}: UpgradeOverlayProps) {
  const t = UI_COPY[lang];
  const shiftInfo = getShiftDisplay(hud.shift, lang);

  const shiftBadges: { label: string; tone: string; icon: 'grav' | 'fuel' | 'wind' | 'night' | 'moving' }[] = [
    {
      label: `${t.gravityBadge} ${Math.round(hud.shift.gravityMult * 100)}%`,
      tone: 'border-sky-400/60 bg-sky-950/80 text-sky-200',
      icon: 'grav',
    },
  ];
  if (hud.shift.fuelEnabled) {
    shiftBadges.push({
      label: t.fuelActiveBadge,
      tone: 'border-sky-400/65 bg-sky-950/80 text-sky-200',
      icon: 'fuel',
    });
  }
  if (hud.shift.movingPads) {
    shiftBadges.push({
      label: t.movingPadsBadge,
      tone: 'border-emerald-400/65 bg-emerald-950/80 text-emerald-200',
      icon: 'moving',
    });
  }
  if (hud.shift.windEnabled) {
    shiftBadges.push({
      label: t.windBadge,
      tone: 'border-orange-400/65 bg-orange-950/80 text-orange-200',
      icon: 'wind',
    });
  }
  if (hud.shift.meteorsEnabled) {
    shiftBadges.push({
      label: t.meteorsBadge,
      tone: 'border-red-400/65 bg-red-950/80 text-red-200',
      icon: 'night',
    });
  }

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#040710]/84 p-3 sm:p-5">
      <div className="arcade-frame arcade-scanlines hud-corners w-full max-w-4xl max-h-[95vh] overflow-y-auto">
        {/* Top Industrial Caution Stripe */}
        <div className="arcade-hazard-amber h-3 w-full" />

        {/* Cinematic Orbital Hangar Pit-Stop Header */}
        <div className="relative h-36 w-full overflow-hidden border-b-2 border-amber-400/50 sm:h-44">
          <img
            src={hangarBannerImg}
            alt="Orbital Hangar"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#080e1d] via-[#080e1d]/55 to-[#080e1d]/30" />

          {/* Top-Left & Top-Right Hangar Telemetry Strips */}
          <div className="absolute inset-x-4 top-3 flex items-center justify-between gap-2 sm:inset-x-6">
            <div className="arcade-skew bg-emerald-400 px-3 py-0.5 shadow-[0_3px_0_#064e3b]">
              <span className="arcade-unskew block font-mono-tabular text-[11px] font-black tracking-[0.18em] text-slate-950">
                {hud.deliveries} {t.pizzasLabel} · {t.pitStopTag}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <LanguageFlagToggle lang={lang} onChange={onChangeLanguage} variant="dual" />
              <button
                type="button"
                onClick={onReturnToMenu}
                className="cockpit-switch flex items-center gap-1.5 px-2.5 py-1.5 font-mono-tabular text-[10px] font-extrabold text-slate-200 hover:text-amber-300 cursor-pointer"
              >
                <Home className="h-3 w-3" />
                <span>{t.menuEsc}</span>
              </button>
            </div>
          </div>

          {/* Bottom-Left Shift Title + Condition Chips + Mechanic Tom & Courier Portraits */}
          <div className="absolute inset-x-4 bottom-3 flex flex-wrap items-end justify-between gap-2 sm:inset-x-6">
            <div className="flex items-end gap-3">
              <img
                src={PORTRAITS.mechaniker}
                alt="Mechanic Tom"
                className="hidden h-14 w-14 shrink-0 border-2 border-sky-400/80 object-cover shadow-[0_4px_12px_rgba(0,0,0,0.65)] sm:block"
              />
              <div>
                <h2
                  className="font-display arcade-skew text-2xl font-black italic tracking-wider text-white sm:text-4xl"
                  style={{ textShadow: '0 3px 0 #7c2d12, 0 0 20px rgba(251, 191, 36, 0.45)' }}
                >
                  {shiftInfo.name}
                </h2>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {shiftBadges.map((b) => (
                    <span
                      key={b.label}
                      className={`inline-flex items-center gap-1 border px-2 py-0.5 font-mono-tabular text-[10px] font-extrabold tracking-wider ${b.tone}`}
                    >
                      {b.icon === 'grav' && <Moon className="h-3 w-3" />}
                      {b.icon === 'fuel' && <Fuel className="h-3 w-3" />}
                      {b.icon === 'moving' && <Move className="h-3 w-3" />}
                      {b.icon === 'wind' && <Wind className="h-3 w-3" />}
                      {b.icon === 'night' && <Flame className="h-3 w-3" />}
                      {b.label}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="hidden items-center gap-2 sm:flex">
              <img
                src={playerPortrait}
                alt={t.courierLabel}
                className="h-10 w-10 border-2 border-amber-400/75 object-cover"
              />
              <div className="flex items-center gap-1 border border-slate-600/80 bg-[#070d1b]/92 px-2 py-1">
                <span className="arcade-keycap">1</span>
                <span className="arcade-keycap">2</span>
                <span className="arcade-keycap">3</span>
              </div>
            </div>
          </div>
        </div>

        {/* Clear Level-to-Level Shift Briefing + 3 Illustrated Upgrade Module Cards */}
        <div className="p-4 sm:p-5">
          <div
            className={`mb-4 flex items-start gap-3 border-l-4 px-3.5 py-2.5 ${
              hud.shift.windEnabled
                ? 'border-orange-400 bg-orange-950/35 text-orange-100'
                : hud.shift.nightMode
                  ? 'border-sky-400 bg-sky-950/40 text-sky-100'
                  : 'border-amber-400 bg-amber-950/30 text-amber-100'
            }`}
          >
            <div className="mt-0.5 shrink-0">
              {hud.shift.windEnabled ? (
                <Wind className="h-5 w-5 text-orange-300" />
              ) : hud.shift.nightMode ? (
                <Flame className="h-5 w-5 text-sky-300" />
              ) : (
                <Moon className="h-5 w-5 text-amber-300" />
              )}
            </div>
            <div className="min-w-0">
              <div className="font-mono-tabular text-[10px] font-black tracking-[0.2em] opacity-85">
                {t.shiftBriefingLabel}
              </div>
              <p className="mt-0.5 text-xs font-semibold leading-relaxed sm:text-sm">
                {shiftInfo.summary}
              </p>
            </div>
          </div>

          <div className="font-display text-xs font-black tracking-[0.2em] text-amber-300 sm:text-sm">
            {t.chooseModule}
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            {hud.pendingUpgrades.map((opt, idx) => {
              const currentLevel = hud.upgrades[opt.id];
              const visual = UPGRADE_VISUALS[opt.id];
              const upgText = getUpgradeDisplay(opt.id, lang);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onPickUpgrade(opt.id)}
                  className={`cockpit-switch group flex flex-col overflow-hidden p-0 text-left cursor-pointer transition-all hover:-translate-y-1 ${visual.accentBorder}`}
                >
                  {/* Illustrated 4:3 Upgrade Module Artwork */}
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#060a14]">
                    <img
                      src={visual.image}
                      alt={upgText.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0b1224] via-transparent to-[#050914]/55" />

                    {/* Top-Left Keycap + Top-Right Module / Level Tag */}
                    <div className="absolute inset-x-2.5 top-2.5 flex items-center justify-between gap-1">
                      <span className="arcade-keycap">{idx + 1}</span>
                      {currentLevel > 0 ? (
                        <span className="border border-sky-400/80 bg-[#071426]/92 px-2 py-0.5 font-mono-tabular text-[10px] font-black text-sky-300">
                          LVL {currentLevel} → {currentLevel + 1}
                        </span>
                      ) : (
                        <span className="border border-amber-400/55 bg-[#080f20]/90 px-2 py-0.5 font-mono-tabular text-[10px] font-extrabold tracking-widest text-amber-300">
                          {upgText.tagLabel}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Glowing Color Accent Bar */}
                  <div className={`h-1 w-full bg-gradient-to-r ${visual.glowStrip}`} />

                  {/* Module Specs & Install CTA */}
                  <div className="flex flex-1 flex-col justify-between p-3.5">
                    <div>
                      <div className="font-display text-base font-black tracking-wide text-white group-hover:text-amber-300">
                        {upgText.title}
                      </div>
                      <div
                        className={`mt-1.5 inline-block border px-2 py-0.5 font-mono-tabular text-[11px] font-extrabold ${visual.effectClass}`}
                      >
                        {upgText.effect}
                      </div>
                      <p className="mt-2 text-xs leading-snug text-slate-300">{upgText.detail}</p>
                    </div>

                    <div className="mt-3 border-t border-white/10 pt-2 text-center font-display text-[11px] font-black tracking-[0.18em] text-amber-400 group-hover:text-amber-200">
                      {t.installCta}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

interface GameOverOverlayProps {
  hud: HudSnapshot;
  highscores: HighscoreEntry[];
  playerPortrait: string;
  lang: Language;
  onChangeLanguage: (lang: Language) => void;
  onSaveHighscore: (initials: string, rankTitle: string) => string;
  onRestart: () => void;
  onReturnToMenu: () => void;
}

export function ArcadeGameOverOverlay({
  hud,
  highscores,
  playerPortrait,
  lang,
  onChangeLanguage,
  onSaveHighscore,
  onRestart,
  onReturnToMenu,
}: GameOverOverlayProps) {
  const t = UI_COPY[lang];
  const qualifiesTop5 = isTop5Score(hud.score, highscores);
  const qualifies = isTop100Score(hud.score);
  const rank = getCourierRank(hud.score, hud.deliveries, lang);
  const verdict = getLuigiVerdict(
    hud.gameOverCause,
    hud.deliveries,
    hud.coldPizzas,
    hud.crashes,
    hud.policeWarnings,
    hud.policeFines,
    lang
  );

  const [nameInput, setNameInput] = useState<string>('');
  const [activeSlot, setActiveSlot] = useState(0);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [showTop100, setShowTop100] = useState(false);

  const sanitizeName = (raw: string) =>
    raw
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 8);

  const cleanName = sanitizeName(nameInput);

  const handleNameChange = (raw: string) => {
    const cleaned = sanitizeName(raw);
    setNameInput(cleaned);
    setActiveSlot(Math.min(7, cleaned.length));
  };

  const cycleSlot = (slot: number, delta: number) => {
    setNameInput((prev) => {
      const chars = sanitizeName(prev).split('');
      while (chars.length <= slot) {
        chars.push('A');
      }
      const curIdx = ALPHABET.indexOf(chars[slot] ?? 'A');
      const nextIdx = ((curIdx < 0 ? 0 : curIdx) + delta + ALPHABET.length) % ALPHABET.length;
      chars[slot] = ALPHABET[nextIdx];
      return chars.join('').slice(0, 8);
    });
    setActiveSlot(slot);
  };

  const commitScore = () => {
    if (savedId || !qualifies || cleanName.length === 0) return;
    const id = onSaveHighscore(cleanName, rank.title);
    setSavedId(id);
  };

  // Support both direct keyboard typing anywhere on Game Over and arcade slot navigation
  useEffect(() => {
    if (!qualifies || savedId || showTop100) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';

      if (e.code === 'ArrowUp') {
        e.preventDefault();
        cycleSlot(activeSlot, 1);
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        cycleSlot(activeSlot, -1);
      } else if (!inInput && e.code === 'ArrowLeft') {
        e.preventDefault();
        setActiveSlot((s) => Math.max(0, s - 1));
      } else if (!inInput && e.code === 'ArrowRight') {
        e.preventDefault();
        setActiveSlot((s) => Math.min(7, s + 1));
      } else if (!inInput && e.code === 'Backspace') {
        e.preventDefault();
        setNameInput((prev) => {
          const next = prev.slice(0, -1);
          setActiveSlot(Math.min(7, next.length));
          return next;
        });
      } else if (e.code === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        if (cleanName.length > 0) {
          const id = onSaveHighscore(cleanName, rank.title);
          setSavedId(id);
        }
      } else if (!inInput && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const ch = e.key.toUpperCase();
        if (ALPHABET.includes(ch)) {
          e.preventDefault();
          e.stopPropagation();
          setNameInput((prev) => {
            const cleaned = sanitizeName(prev);
            if (cleaned.length >= 8) return cleaned;
            const next = cleaned + ch;
            setActiveSlot(Math.min(7, next.length));
            return next;
          });
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [activeSlot, cleanName, onSaveHighscore, qualifies, rank.title, savedId, showTop100]);

  const isPoliceFired = hud.policeWarnings >= hud.maxPoliceWarnings;
  const isNoFuel = hud.gameOverCause === 'stranded_no_fuel';
  const isFired = hud.gameOverCause === 'fired';

  const causeBanner = isPoliceFired
    ? t.causePolice(hud.policeWarnings, hud.maxPoliceWarnings)
    : isNoFuel
      ? t.causeNoFuel
      : isFired
        ? t.causeYelp
        : t.causeFleet;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#04060e]/84 p-3 sm:p-5">
      <div className="arcade-frame-danger arcade-scanlines w-full max-w-3xl max-h-[95vh] overflow-y-auto">
        {/* Top Dramatic Hazard Bar (Police Red/Blue if revoked, else Industrial Amber/Black) */}
        <div className={`h-3.5 w-full ${isPoliceFired ? 'arcade-hazard-police' : 'arcade-hazard-amber'}`} />

        <div className="p-4 sm:p-6">
          {/* Arcade Game Over Marquee Header */}
          <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-red-500/35 pb-3 sm:flex-nowrap">
            <div className="min-w-0">
              <div className="font-mono-tabular text-xs font-extrabold tracking-[0.18em] text-red-400">
                {causeBanner}
              </div>
              <h2
                className="font-display arcade-skew mt-1 whitespace-nowrap text-3xl font-black italic leading-none tracking-wider text-white sm:text-4xl"
                style={{ textShadow: '0 3px 0 #7f1d1d, 0 0 22px rgba(239, 68, 68, 0.5)' }}
              >
                GAME OVER
              </h2>
              <div
                className="font-display arcade-skew mt-1.5 whitespace-nowrap text-lg font-black italic leading-tight tracking-wider text-red-400 sm:text-2xl"
                style={{ textShadow: '0 2px 0 #7f1d1d, 0 0 18px rgba(239, 68, 68, 0.45)' }}
              >
                {verdict.headline}
              </div>
            </div>

            <div className="flex shrink-0 flex-col items-end gap-2">
              <LanguageFlagToggle lang={lang} onChange={onChangeLanguage} variant="dual" />
              <div className="flex shrink-0 items-center gap-2.5 border-2 border-slate-700 bg-[#0b1224] px-2.5 py-1.5 text-right">
                <div>
                  <div className="font-mono-tabular text-[10px] font-bold tracking-widest text-slate-400">
                    {t.courierRankLabel}
                  </div>
                  <div
                    className="font-display whitespace-nowrap text-sm font-black tracking-wider sm:text-base"
                    style={{ color: rank.badgeColor }}
                  >
                    {rank.title}
                  </div>
                </div>
                <img
                  src={playerPortrait}
                  alt={t.courierLabel}
                  className="h-11 w-11 shrink-0 border-2 border-amber-400/75 object-cover"
                />
              </div>
            </div>
          </div>

          {/* Luigi / Space-Polizei / Tankwart Ben Verdict Strip with Expressive Character Portrait */}
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-l-4 border-amber-400 bg-[#12192b]/90 px-3 py-2">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <img
                src={
                  isPoliceFired
                    ? PORTRAITS.polizei
                    : isNoFuel
                      ? PORTRAITS.tankwart
                      : hud.deliveries >= 15 && !isFired
                        ? PORTRAITS.koch
                        : PORTRAITS.kochBoese
                }
                alt={isPoliceFired ? 'Space Police' : isNoFuel ? 'Tankwart Ben' : 'Chef Luigi'}
                className={`h-14 w-14 shrink-0 border-2 object-cover ${
                  isPoliceFired
                    ? 'border-sky-400/80'
                    : isNoFuel
                      ? 'border-amber-400/80'
                      : 'border-red-400/80'
                }`}
              />
              <p className="text-xs font-semibold text-amber-50 sm:text-sm">
                <span className="mr-1.5 font-mono-tabular text-[11px] font-extrabold text-amber-400">
                  {isPoliceFired
                    ? t.policeSpeaker
                    : isNoFuel
                      ? t.tankwartSpeaker
                      : t.luigiSpeaker}
                </span>
                {verdict.quote}
              </p>
            </div>
            {hud.policeWarnings > 0 && (
              <span className="flex items-center gap-1 bg-red-500/20 border border-red-400/60 px-2 py-0.5 font-mono-tabular text-[10px] font-extrabold text-red-300 shrink-0">
                <ShieldAlert className="h-3 w-3" />
                -{hud.policeFines} Cr ({hud.policeWarnings}/{hud.maxPoliceWarnings})
              </span>
            )}
          </div>

          {/* 6-Slot Glowing LED Telemetry Strip */}
          <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
            <div className="border border-slate-700/80 bg-[#080e1c] px-2 py-2 text-center">
              <div className="font-mono-tabular text-[10px] font-bold text-slate-400">
                {t.pointsLabel}
              </div>
              <div className="font-mono-tabular led-amber text-lg font-black">{hud.score}</div>
            </div>
            <div className="border border-slate-700/80 bg-[#080e1c] px-2 py-2 text-center">
              <div className="font-mono-tabular text-[10px] font-bold text-slate-400">
                {t.pizzasLabel}
              </div>
              <div className="font-mono-tabular led-emerald text-lg font-black">
                {hud.deliveries}
              </div>
            </div>
            <div className="border border-slate-700/80 bg-[#080e1c] px-2 py-2 text-center">
              <div className="font-mono-tabular text-[10px] font-bold text-slate-400">
                {t.tipsLabel}
              </div>
              <div className="font-mono-tabular led-sky text-lg font-black">+{hud.totalTips}</div>
            </div>
            <div className="border border-slate-700/80 bg-[#080e1c] px-2 py-2 text-center">
              <div className="font-mono-tabular text-[10px] font-bold text-slate-400">
                {t.streakLabel}
              </div>
              <div className="font-mono-tabular text-lg font-black text-white">
                x{hud.bestStreak}
              </div>
            </div>
            <div className="border border-slate-700/80 bg-[#080e1c] px-2 py-2 text-center">
              <div className="font-mono-tabular text-[10px] font-bold text-slate-400">
                {t.coldCrashLabel}
              </div>
              <div className="font-mono-tabular text-lg font-black text-orange-300">
                {hud.coldPizzas} / {hud.crashes}
              </div>
            </div>
            <div
              className={`border px-2 py-2 text-center ${
                hud.policeWarnings > 0
                  ? 'border-red-500/75 bg-red-950/35'
                  : 'border-slate-700/80 bg-[#080e1c]'
              }`}
            >
              <div className="font-mono-tabular text-[10px] font-bold text-slate-300">
                {t.policeLabel}
              </div>
              <div
                className={`font-mono-tabular text-lg font-black ${
                  hud.policeWarnings > 0 ? 'led-red' : 'text-emerald-300'
                }`}
              >
                {hud.policeWarnings > 0 ? `-${hud.policeFines}` : '0/3'}
              </div>
            </div>
          </div>

          {/* Bottom 2-Column Arcade Section: C64 3-Letter Highscore Entry + Hall of Fame */}
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col justify-between gap-3">
              {qualifies && !savedId ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    commitScore();
                  }}
                  className="border-2 border-amber-400/75 bg-[#101930] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-black tracking-wider text-amber-300">
                      {qualifiesTop5 ? t.newTop5 : t.newTop100}
                    </span>
                    <span className="font-mono-tabular text-[10px] font-bold text-slate-400">
                      {t.initialsLabel}
                    </span>
                  </div>

                  {/* Direct Keyboard Input Field (auto-focused, max 8 uppercase alphanumeric chars) */}
                  <div className="mt-2.5 flex items-center gap-1.5">
                    <input
                      type="text"
                      value={cleanName}
                      onChange={(e) => handleNameChange(e.target.value)}
                      maxLength={8}
                      autoFocus
                      autoComplete="off"
                      spellCheck={false}
                      placeholder={t.namePlaceholder}
                      aria-label={t.initialsLabel}
                      className="font-mono-tabular min-w-0 flex-1 border-2 border-amber-400/80 bg-[#060b16] px-2.5 py-1.5 text-center text-base font-black tracking-[0.22em] text-amber-200 placeholder:tracking-wider placeholder:text-slate-600 focus:border-amber-300 focus:outline-none"
                    />
                    <span className="font-mono-tabular w-9 text-right text-[11px] font-extrabold text-slate-400">
                      {cleanName.length}/8
                    </span>
                  </div>

                  {/* 8 Tactile Arcade LED Slots + Active Slot Up/Down Wheel */}
                  <div className="mt-2.5 grid grid-cols-8 gap-1">
                    {Array.from({ length: 8 }, (_, slot) => {
                      const ch = cleanName[slot] ?? '';
                      const isSelected = activeSlot === slot;
                      return (
                        <div key={slot} className="flex flex-col items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => cycleSlot(slot, 1)}
                            className="cockpit-switch flex h-5 w-full items-center justify-center text-slate-300 hover:text-amber-300 cursor-pointer"
                            aria-label={t.letterUpAria(slot + 1)}
                          >
                            <ChevronUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveSlot(slot)}
                            className={`font-mono-tabular flex h-8 w-full items-center justify-center border text-sm font-black cursor-pointer ${
                              isSelected
                                ? 'border-amber-400 bg-amber-500/20 led-amber'
                                : ch
                                  ? 'border-slate-500 bg-[#080d1a] text-white'
                                  : 'border-slate-700/80 bg-[#060a14] text-slate-600'
                            }`}
                          >
                            {ch || '_'}
                          </button>
                          <button
                            type="button"
                            onClick={() => cycleSlot(slot, -1)}
                            className="cockpit-switch flex h-5 w-full items-center justify-center text-slate-300 hover:text-amber-300 cursor-pointer"
                            aria-label={t.letterDownAria(slot + 1)}
                          >
                            <ChevronDown className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="submit"
                    disabled={cleanName.length === 0}
                    className={`font-display mt-3 w-full py-2 text-sm font-black tracking-wider ${
                      cleanName.length > 0
                        ? 'arcade-btn-primary text-slate-950 cursor-pointer'
                        : 'border border-slate-700 bg-slate-800/70 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {t.submitScore(cleanName || '---')}
                  </button>
                </form>
              ) : (
                savedId && (
                  <div className="border-2 border-emerald-400/60 bg-emerald-950/30 px-3.5 py-2.5 text-center font-display text-xs font-black tracking-wider text-emerald-300">
                    {t.scoreSaved}
                  </div>
                )
              )}

              <div className="mt-auto flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={onRestart}
                  className="arcade-btn-primary arcade-skew font-display flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-black tracking-widest text-slate-950 cursor-pointer"
                >
                  <span className="arcade-unskew flex items-center gap-2">
                    <RotateCcw className="h-4 w-4" />
                    <span>{t.retryCta}</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onReturnToMenu}
                  className="cockpit-switch arcade-skew font-display flex items-center justify-center gap-2 px-6 py-2.5 text-xs font-extrabold tracking-widest text-slate-200 hover:text-amber-300 cursor-pointer"
                >
                  <span className="arcade-unskew flex items-center gap-2">
                    <Home className="h-3.5 w-3.5" />
                    <span>{t.mainMenuEsc}</span>
                  </span>
                </button>
              </div>
            </div>

            {/* Right: Glowing C64 Arcade Hall of Fame */}
            <div className="border-2 border-amber-400/50 bg-[#0b1122] p-4">
              <div className="flex items-center justify-between border-b-2 border-amber-400/30 pb-2">
                <span className="font-display flex items-center gap-1.5 text-xs font-black tracking-widest text-amber-300">
                  <Trophy className="h-4 w-4 text-amber-400" />
                  ARCADE {t.hallOfFame}
                </span>
                <span className="font-mono-tabular text-[10px] font-bold text-sky-300">
                  {t.globalTop5}
                </span>
              </div>
              <div className="mt-2.5 space-y-1.5">
                {highscores.map((entry, idx) => {
                  const isJustSaved = savedId !== null && entry.id === savedId;
                  return (
                    <div
                      key={entry.id}
                      className={`flex items-center justify-between px-2.5 py-1.5 font-mono-tabular text-xs ${
                        isJustSaved
                          ? 'border-2 border-amber-400 bg-amber-500/20 text-amber-200'
                          : idx === 0
                            ? 'border-l-2 border-amber-400 bg-[#16203a] text-slate-100'
                            : 'bg-[#10182d] text-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`w-5 font-black ${
                            idx === 0
                              ? 'led-amber'
                              : idx === 1
                                ? 'text-slate-200'
                                : idx === 2
                                  ? 'text-orange-400'
                                  : 'text-slate-500'
                          }`}
                        >
                          #{idx + 1}
                        </span>
                        <span className="truncate font-black tracking-[0.14em] text-white">
                          {entry.initials}
                        </span>
                        <span className="hidden text-[10px] text-slate-400 sm:inline">
                          {entry.deliveries} {t.pizzasShortWord}
                        </span>
                      </div>
                      <span className="font-black text-amber-300">
                        {String(entry.score).padStart(5, '0')}
                      </span>
                    </div>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => setShowTop100(true)}
                className="cockpit-switch mt-3 flex w-full items-center justify-center gap-1.5 py-1.5 font-mono-tabular text-[11px] font-extrabold tracking-widest text-sky-300 hover:text-amber-300 cursor-pointer"
              >
                <ListOrdered className="h-3.5 w-3.5" />
                <span>{t.viewTop100}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {showTop100 && (
        <ArcadeTop100Modal
          lang={lang}
          highlightId={savedId}
          onClose={() => setShowTop100(false)}
        />
      )}
    </div>
  );
}

interface PauseOverlayProps {
  hud: HudSnapshot;
  playerPortrait: string;
  lang: Language;
  onChangeLanguage: (lang: Language) => void;
  onResume: () => void;
  onRestart: () => void;
  onReturnToMenu: () => void;
}

export function ArcadePauseOverlay({
  hud,
  playerPortrait,
  lang,
  onChangeLanguage,
  onResume,
  onRestart,
  onReturnToMenu,
}: PauseOverlayProps) {
  const t = UI_COPY[lang];
  const shiftShort = getShiftDisplay(hud.shift, lang).shortName;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#040710]/72 backdrop-blur-[3px] p-4">
      <div className="arcade-frame arcade-scanlines hud-corners w-full max-w-sm overflow-hidden">
        <div className="arcade-hazard-amber h-2.5 w-full" />
        <div className="p-5 text-center">
          <div className="mb-3 flex justify-center">
            <LanguageFlagToggle lang={lang} onChange={onChangeLanguage} variant="dual" />
          </div>
          <img
            src={playerPortrait}
            alt={t.courierLabel}
            className="mx-auto mb-3 h-16 w-16 border-2 border-amber-400/80 object-cover shadow-[0_4px_14px_rgba(0,0,0,0.6)]"
          />
          <h2
            className="font-display arcade-skew text-4xl font-black italic tracking-widest text-white"
            style={{ textShadow: '0 3px 0 #b45309, 0 0 22px rgba(251, 191, 36, 0.45)' }}
          >
            {t.pauseHeading}
          </h2>

          <div className="mt-3 flex items-center justify-center gap-4 border-y border-white/10 py-2 font-mono-tabular text-xs font-bold text-slate-300">
            <span>
              {t.scoreLabel} <strong className="led-amber">{hud.score}</strong>
            </span>
            <span className="text-slate-600">|</span>
            <span>
              {t.pizzasLabel} <strong className="led-emerald">{hud.deliveries}</strong>
            </span>
            <span className="text-slate-600">|</span>
            <span className="text-sky-300">{shiftShort.toUpperCase()}</span>
          </div>

          <div className="mt-4 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onResume}
              className="arcade-btn-primary arcade-skew font-display flex items-center justify-center gap-2 px-6 py-3 text-sm font-black tracking-widest text-slate-950 cursor-pointer"
            >
              <span className="arcade-unskew flex items-center gap-2">
                <Play className="h-4 w-4 fill-current" />
                <span>{t.resumeCta}</span>
              </span>
            </button>

            <button
              type="button"
              onClick={onRestart}
              className="cockpit-switch arcade-skew font-display flex items-center justify-center gap-2 px-6 py-2.5 text-xs font-extrabold tracking-widest text-slate-200 hover:text-amber-300 cursor-pointer"
            >
              <span className="arcade-unskew flex items-center gap-2">
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{t.restartCta}</span>
              </span>
            </button>

            <button
              type="button"
              onClick={onReturnToMenu}
              className="cockpit-switch arcade-skew font-display flex items-center justify-center gap-2 px-6 py-2.5 text-xs font-extrabold tracking-widest text-slate-200 hover:text-amber-300 cursor-pointer"
            >
              <span className="arcade-unskew flex items-center gap-2">
                <Home className="h-3.5 w-3.5" />
                <span>{t.mainMenuCta}</span>
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
