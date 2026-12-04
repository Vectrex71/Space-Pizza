import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  Eye,
  Home,
  Monitor,
  Music,
  Pause,
  RotateCcw,
  ShieldAlert,
  Star,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import {
  ArcadeGameOverOverlay,
  ArcadePauseOverlay,
  ArcadeTitleOverlay,
  ArcadeUpgradeOverlay,
} from './components/ArcadeOverlays';
import { LanguageFlagToggle } from './components/LanguageToggle';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { RetroAudioEngine } from './game/audio';
import {
  fetchGlobalHighscores,
  loadHighscores,
  saveHighscore,
  submitGlobalHighscore,
  type HighscoreEntry,
} from './game/highscores';
import { sendSynLabsWakeBeacon } from './game/telemetryBeacon';
import {
  getBannerText,
  getLanguage,
  getPlatformName,
  setLanguage,
  UI_COPY,
  type Language,
} from './game/i18n';
import { getPlatformById } from './game/levelData';
import { BackgroundMusicPlayer } from './game/music';
import {
  applyUpgradeAndResume,
  buildHudSnapshot,
  createInitialWorld,
  resetRun,
  setPreviewShift,
  stepWorld,
} from './game/physics';
import { SpacePizzaScene3D } from './game/scene3d';
import {
  getPlayerPortrait,
  loadPlayerGender,
  PORTRAITS,
  savePlayerGender,
  type PlayerGender,
} from './game/portraits';
import type { UpgradeOption } from './game/shifts';
import type { CameraMode, HudSnapshot, InputState, WorldState } from './game/types';
import { renderView2D } from './game/view2d';

const INITIAL_INPUT: InputState = {
  lift: false,
  down: false,
  forward: false,
  reverse: false,
  turnLeft: false,
  turnRight: false,
  boost: false,
  analogForward: 0,
  analogTurn: 0,
};

function detectMobileOrUnsupportedViewport(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const mobileUa =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|Tablet|Silk|Kindle/i.test(
      ua
    );
  const uaDataMobile =
    (navigator as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData?.mobile ===
    true;
  const ipadDesktopMode =
    navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  const coarsePrimary = window.matchMedia('(pointer: coarse)').matches;
  const noHover = window.matchMedia('(hover: none)').matches;
  // Also block mobile/phone viewports and mobile emulators (portrait or compact landscape)
  const narrowViewport = window.innerWidth < 860 || window.innerHeight < 460;

  return (
    mobileUa ||
    uaDataMobile ||
    ipadDesktopMode ||
    (coarsePrimary && noHover) ||
    narrowViewport
  );
}

function formatTimer(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const tenths = Math.floor((clamped % 1) * 10);
  return mins > 0
    ? `${mins}:${String(secs).padStart(2, '0')}.${tenths}`
    : `${String(secs).padStart(2, '0')}.${tenths}s`;
}

/** Minimalist side-profile Space Pizza shuttle icon (ceramic white, orange nose/fin, blue cockpit) */
function ShuttleLifeIcon({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 32 18"
      className={`h-4 w-7 transition-opacity ${active ? 'opacity-100 drop-shadow-[0_0_4px_rgba(249,115,22,0.35)]' : 'opacity-22 grayscale'}`}
      aria-hidden="true"
    >
      {/* Rear thruster nozzle */}
      <rect x="1.5" y="9.2" width="3.4" height="3.8" fill="#475569" />
      <rect x="2.2" y="10.1" width="1.2" height="2" fill="#f97316" />
      {/* Tall swept-back orange tailfin & roof rack */}
      <polygon points="5.2,8.2 11.4,8.2 8.4,1.6 4.8,1.6" fill="#ea580c" />
      <rect x="10.2" y="6.8" width="6.2" height="1.5" fill="#f97316" />
      {/* Chunky ceramic-white hull + shaded underside */}
      <polygon points="4.5,8.1 22.4,8.1 24.8,10.6 22.4,14.4 5.5,14.4 4.5,12.9" fill="#f1f5f9" />
      <polygon points="5.5,12.8 23.4,12.8 22.4,14.4 5.5,14.4" fill="#cbd5e1" />
      {/* Pointed orange nosecone + crisp white tip */}
      <polygon points="22.4,8.5 29.8,11.2 22.4,13.9" fill="#f97316" />
      <polygon points="28.1,10.6 31.0,11.2 28.1,11.8" fill="#f8fafc" />
      {/* Blue slanted cockpit windshield */}
      <polygon points="18.2,8.1 22.1,8.1 23.6,10.3 19.6,10.3" fill="#2563eb" />
      <polygon points="19.1,8.4 21.6,8.4 22.6,9.7 20.1,9.7" fill="#38bdf8" />
      {/* Orange side trim stripe */}
      <rect x="8.6" y="11.1" width="10.4" height="1.5" rx="0.4" fill="#ea580c" />
      {/* Minimalist landing struts */}
      <rect x="10.2" y="14.4" width="1.5" height="2.1" fill="#64748b" />
      <rect x="19.0" y="14.4" width="1.5" height="2.1" fill="#64748b" />
    </svg>
  );
}

/** Compact 10-segment glowing LED arcade bar gauge for horizontal Top Telemetry Strip */
function SegmentedGauge({
  label,
  value,
  fillClass,
  valueClass = 'text-white',
}: {
  label: string;
  value: number;
  fillClass: string;
  valueClass?: string;
}) {
  const filled = Math.ceil((Math.max(0, Math.min(100, value)) / 100) * 10);
  return (
    <div className="flex items-center gap-1.5 whitespace-nowrap shrink-0">
      <span className="font-mono-tabular w-10 text-[10px] font-extrabold tracking-wider text-slate-300">
        {label}
      </span>
      <div className="flex items-center gap-0.5 bg-[#040812] p-0.5 border border-slate-700/80">
        {Array.from({ length: 10 }, (_, idx) => (
          <span
            key={idx}
            className={`h-2.5 w-2 ${idx < filled ? fillClass : 'bg-slate-800/80'}`}
          />
        ))}
      </div>
      <span className={`font-mono-tabular w-9 text-right text-[11px] font-extrabold ${valueClass}`}>
        {value}%
      </span>
    </div>
  );
}

/** Large bouncy arcade announcer banner with spring pop-in and bounce-out */
function BouncyArcadeBanner({
  banner,
  lang,
}: {
  banner: HudSnapshot['banner'];
  lang: Language;
}) {
  const [rendered, setRendered] = useState<HudSnapshot['banner']>(banner);
  const [exiting, setExiting] = useState(false);
  const latestBannerRef = useRef<HudSnapshot['banner']>(banner);
  latestBannerRef.current = banner;
  const activeIdRef = useRef<number | null>(banner?.id ?? null);
  const bannerId = banner?.id ?? null;

  useEffect(() => {
    const current = latestBannerRef.current;
    if (current && bannerId !== null) {
      activeIdRef.current = bannerId;
      setRendered(current);
      setExiting(false);
      return;
    }
    if (activeIdRef.current === null) return;
    setExiting(true);
    const timer = window.setTimeout(() => {
      activeIdRef.current = null;
      setRendered(null);
      setExiting(false);
    }, 360);
    return () => window.clearTimeout(timer);
  }, [bannerId]);

  if (!rendered) return null;

  const isWarning = rendered.kind === 'warning';
  const isDelivery = rendered.kind === 'delivery';
  const text = getBannerText(rendered, lang);

  return (
    <div
      key={rendered.id}
      className={`mt-1 max-w-[92vw] ${exiting ? 'arcade-banner-out' : 'arcade-banner-in'}`}
    >
      <div
        className={`arcade-skew border-2 px-5 py-2.5 sm:px-7 sm:py-3 ${
          isWarning
            ? 'border-red-400 bg-[#230912]/96 text-red-100 shadow-[0_7px_0_rgba(0,0,0,0.88),0_0_30px_rgba(239,68,68,0.38)]'
            : isDelivery
              ? 'border-emerald-400 bg-[#072019]/96 text-emerald-100 shadow-[0_7px_0_rgba(0,0,0,0.88),0_0_30px_rgba(52,211,153,0.34)]'
              : 'border-amber-400 bg-[#1e1508]/96 text-amber-100 shadow-[0_7px_0_rgba(0,0,0,0.88),0_0_30px_rgba(251,191,36,0.32)]'
        }`}
      >
        <div
          className={`arcade-unskew flex items-center gap-3.5 sm:gap-4 ${
            rendered.portrait ? 'text-left' : 'justify-center text-center'
          }`}
        >
          {rendered.portrait && (
            <img
              src={rendered.portrait}
              alt=""
              className={`h-14 w-14 shrink-0 border-2 object-cover shadow-[0_3px_10px_rgba(0,0,0,0.65)] sm:h-16 sm:w-16 ${
                isWarning
                  ? 'border-red-400/90'
                  : isDelivery
                    ? 'border-emerald-400/90'
                    : 'border-amber-400/90'
              }`}
            />
          )}
          <div className="min-w-0">
            <div
              className={`font-display text-lg font-black tracking-wider uppercase sm:text-2xl ${
                isWarning ? 'led-red' : isDelivery ? 'led-emerald' : 'led-amber'
              }`}
            >
              {text.title}
            </div>
            <div className="mt-0.5 font-mono-tabular text-xs font-bold text-slate-100 sm:text-sm">
              {text.detail} ·{' '}
              <span
                className={`font-black ${
                  isWarning
                    ? 'text-red-300'
                    : isDelivery
                      ? 'text-emerald-300'
                      : 'text-amber-300'
                }`}
              >
                {text.bonusText}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function MobileBlockedScreen({
  lang,
  onChangeLanguage,
}: {
  lang: Language;
  onChangeLanguage: (nextLang: Language) => void;
}) {
  const t = UI_COPY[lang];
  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center overflow-y-auto bg-[#060913] px-5 py-8 text-slate-100 select-none">
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 22%, rgba(249,115,22,0.14) 0%, rgba(15,23,42,0.35) 45%, rgba(6,9,19,0.96) 100%)',
        }}
      />
      <div className="relative z-10 flex w-full max-w-md flex-col items-center">
        <img
          src="/SpacePizzaLogo.png"
          alt="Space Pizza"
          className="mb-5 h-auto w-[230px] max-w-[78vw] object-contain drop-shadow-[0_6px_18px_rgba(0,0,0,0.85)]"
        />
        <div className="arcade-frame w-full overflow-hidden">
          <div className="arcade-header-amber flex items-center justify-between px-4 py-2">
            <span className="font-display flex items-center gap-2 text-xs font-black tracking-[0.16em]">
              <Monitor className="h-4 w-4" />
              {t.kbRequiredBadge}
            </span>
            <span className="font-mono-tabular text-[10px] font-black tracking-wider">
              {t.kbNoTouch}
            </span>
          </div>
          <div className="p-5 text-center sm:p-6">
            <div className="mb-3.5 flex flex-wrap items-center justify-center gap-2">
              <LanguageFlagToggle lang={lang} onChange={onChangeLanguage} variant="dual" />
              <PWAInstallButton lang={lang} />
            </div>
            <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center border border-amber-400/50 bg-amber-500/12 text-amber-300">
              <Monitor className="h-6 w-6" />
            </div>
            <h1 className="font-display text-lg font-black tracking-wide text-white sm:text-xl">
              {t.kbHeading}
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-300">{t.kbDesc}</p>
            <div className="mt-4 border border-sky-400/35 bg-[#070e1d] px-3.5 py-3 text-xs leading-relaxed text-slate-200">
              {t.kbHintPrefix} <span className="font-bold text-amber-300">Space Pizza</span>{' '}
              {t.kbHintSuffix}
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2 font-mono-tabular text-[11px] font-bold text-slate-400">
              <span className="border border-slate-700 bg-[#050812] px-2 py-0.5 text-slate-200">
                {t.kbKeysMove}
              </span>
              <span className="border border-slate-700 bg-[#050812] px-2 py-0.5 text-slate-200">
                {t.kbKeysThrust}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [lang, setLangState] = useState<Language>(() => getLanguage());
  const [isMobileBlocked, setIsMobileBlocked] = useState<boolean>(() =>
    detectMobileOrUnsupportedViewport()
  );

  const handleChangeLanguage = useCallback((nextLang: Language) => {
    setLanguage(nextLang);
    setLangState(nextLang);
  }, []);

  // Passive Syn-Labs TV-Dashboard wake beacon (throttled 1x per session)
  useEffect(() => {
    sendSynLabsWakeBeacon();
  }, []);

  // Re-evaluate on viewport resize, orientation change, or pointer capability change
  useEffect(() => {
    const syncDeviceType = () => {
      setIsMobileBlocked(detectMobileOrUnsupportedViewport());
    };
    const coarseMq = window.matchMedia('(pointer: coarse)');
    const hoverMq = window.matchMedia('(hover: none)');
    coarseMq.addEventListener?.('change', syncDeviceType);
    hoverMq.addEventListener?.('change', syncDeviceType);
    window.addEventListener('resize', syncDeviceType);
    window.addEventListener('orientationchange', syncDeviceType);
    return () => {
      coarseMq.removeEventListener?.('change', syncDeviceType);
      hoverMq.removeEventListener?.('change', syncDeviceType);
      window.removeEventListener('resize', syncDeviceType);
      window.removeEventListener('orientationchange', syncDeviceType);
    };
  }, []);

  return (
    <>
      <OfflineIndicator lang={lang} />
      {isMobileBlocked ? (
        <MobileBlockedScreen lang={lang} onChangeLanguage={handleChangeLanguage} />
      ) : (
        <SpacePizzaDesktopGame lang={lang} onChangeLanguage={handleChangeLanguage} />
      )}
      {/* Permanent tiny SynLabs badge in the bottom-right corner next to the radar */}
      <a
        href="https://hj-wuethrich.cv"
        target="_blank"
        rel="noopener noreferrer"
        title="SynLabs · hj-wuethrich.cv"
        aria-label="SynLabs — hj-wuethrich.cv"
        className="fixed bottom-3 right-2.5 z-40 block opacity-75 transition-opacity hover:opacity-100"
      >
        <img
          src="/SynLabsLogo.png"
          alt="SynLabs"
          draggable={false}
          className="block h-[14px] w-auto origin-right scale-x-[0.67] object-contain drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]"
        />
      </a>
    </>
  );
}

function SpacePizzaDesktopGame({
  lang,
  onChangeLanguage: handleChangeLanguage,
}: {
  lang: Language;
  onChangeLanguage: (nextLang: Language) => void;
}) {
  const mount3DRef = useRef<HTMLDivElement | null>(null);
  const canvas2DRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef<SpacePizzaScene3D | null>(null);
  const worldRef = useRef<WorldState>(createInitialWorld(true));
  const inputRef = useRef<InputState>({ ...INITIAL_INPUT });
  const audioRef = useRef<RetroAudioEngine | null>(null);
  const musicRef = useRef<BackgroundMusicPlayer | null>(null);
  const cameraModeRef = useRef<CameraMode>('chase');
  const lookDownRef = useRef(false);

  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [lookDownActive, setLookDownActive] = useState(false);
  const [muted, setMuted] = useState(false);
  const [musicState, setMusicState] = useState<{
    ready: boolean;
    enabled: boolean;
    playing: boolean;
  }>({ ready: false, enabled: true, playing: false });
  const [playerGender, setPlayerGender] = useState<PlayerGender>(() => loadPlayerGender());
  const [startShiftIndex, setStartShiftIndex] = useState<number>(0);
  const [webglLost, setWebglLost] = useState(false);

  const handleSelectPlayerGender = useCallback(
    (gender: PlayerGender) => {
      setPlayerGender(gender);
      savePlayerGender(gender);
      musicRef.current?.unlockAndPlayIfReady();
    },
    []
  );

  const handleSelectStartShift = useCallback((idx: number) => {
    setStartShiftIndex(idx);
    setPreviewShift(worldRef.current, idx);
    setHud(buildHudSnapshot(worldRef.current));
  }, []);
  const [highscores, setHighscores] = useState<HighscoreEntry[]>(() => loadHighscores());
  const [hud, setHud] = useState<HudSnapshot>(() => buildHudSnapshot(worldRef.current));

  const unlockAudio = useCallback(() => {
    if (!audioRef.current) {
      audioRef.current = new RetroAudioEngine();
    }
    audioRef.current.unlock();
    musicRef.current?.unlockAndPlayIfReady();
  }, []);

  // Initialize persistent background music player (Menu track in menu, Gaming track in-game)
  useEffect(() => {
    const player = new BackgroundMusicPlayer((next) => {
      setMusicState(next);
    });
    musicRef.current = player;
    const initialMode =
      worldRef.current.phase === 'title' || worldRef.current.phase === 'gameover' ? 'menu' : 'game';
    player.setMode(initialMode);
    void player.init();

    // Unlock menu audio on first interaction if browser autoplay was initially blocked
    const unlockOnGesture = () => {
      musicRef.current?.unlockAndPlayIfReady();
    };
    window.addEventListener('pointerdown', unlockOnGesture, { passive: true });
    window.addEventListener('keydown', unlockOnGesture, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', unlockOnGesture);
      window.removeEventListener('keydown', unlockOnGesture);
      player.dispose();
      musicRef.current = null;
    };
  }, []);

  // Automatically switch between Menu MP3 and Gaming Track MP3 when phase changes
  useEffect(() => {
    const mode = hud.phase === 'title' || hud.phase === 'gameover' ? 'menu' : 'game';
    musicRef.current?.setMode(mode);
  }, [hud.phase]);

  const handleStartOrReset = useCallback(() => {
    musicRef.current?.setMode('game');
    unlockAudio();
    resetRun(worldRef.current, true, startShiftIndex);
    audioRef.current?.playPickupChime();
    setHud(buildHudSnapshot(worldRef.current));
  }, [startShiftIndex, unlockAudio]);

  const handleReturnToMenu = useCallback(() => {
    inputRef.current = { ...INITIAL_INPUT };
    lookDownRef.current = false;
    setLookDownActive(false);
    resetRun(worldRef.current, false, startShiftIndex);
    musicRef.current?.setMode('menu');
    setHud(buildHudSnapshot(worldRef.current));
  }, [startShiftIndex]);

  const handleTogglePause = useCallback(() => {
    const w = worldRef.current;
    if (w.phase === 'playing') {
      inputRef.current = { ...INITIAL_INPUT };
      lookDownRef.current = false;
      setLookDownActive(false);
      w.phase = 'paused';
      setHud(buildHudSnapshot(w));
    } else if (w.phase === 'paused') {
      w.phase = 'playing';
      setHud(buildHudSnapshot(w));
    }
  }, []);

  const handlePickUpgrade = useCallback(
    (upgradeId: UpgradeOption['id']) => {
      unlockAudio();
      applyUpgradeAndResume(worldRef.current, upgradeId);
      audioRef.current?.playUpgradeChime();
      setHud(buildHudSnapshot(worldRef.current));
    },
    [unlockAudio]
  );

  // Sync worldwide Firestore Top-5 leaderboard on boot and whenever entering title/gameover
  useEffect(() => {
    if (hud.phase !== 'title' && hud.phase !== 'gameover') return;
    let active = true;
    void fetchGlobalHighscores().then((board) => {
      if (active) setHighscores(board);
    });
    return () => {
      active = false;
    };
  }, [hud.phase]);

  const handleSaveHighscore = useCallback((initials: string, rankTitle: string): string => {
    const w = worldRef.current;
    const entry = {
      initials,
      score: w.score,
      deliveries: w.deliveries,
      shiftShort: w.shift.shortName,
      rankTitle,
    };
    const { board, savedId } = saveHighscore(entry);
    setHighscores(board);
    void submitGlobalHighscore(entry, savedId).then(({ board: globalBoard }) => {
      setHighscores(globalBoard);
    });
    return savedId;
  }, []);

  const handleToggleMute = useCallback(() => {
    unlockAudio();
    setMuted((prev) => {
      const next = !prev;
      audioRef.current?.setMuted(next);
      musicRef.current?.setMasterMuted(next);
      return next;
    });
  }, [unlockAudio]);

  const handleToggleMusic = useCallback(() => {
    unlockAudio();
    const player = musicRef.current;
    if (!player) return;
    player.setEnabled(!player.isEnabled());
  }, [unlockAudio]);

  const handleToggleCamera = useCallback(() => {
    setCameraMode((prev) => {
      const next: CameraMode = prev === 'chase' ? 'cockpit' : 'chase';
      cameraModeRef.current = next;
      return next;
    });
  }, []);

  // Keyboard bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.repeat && (e.code === 'KeyC' || e.code === 'KeyP' || e.code === 'Escape')) {
        return;
      }

      // Quick-select 1/2/3 when upgrade picker is open
      if (worldRef.current.phase === 'upgrade') {
        const pending = worldRef.current.pendingUpgrades;
        if (e.code === 'Digit1' && pending[0]) {
          e.preventDefault();
          handlePickUpgrade(pending[0].id);
          return;
        }
        if (e.code === 'Digit2' && pending[1]) {
          e.preventDefault();
          handlePickUpgrade(pending[1].id);
          return;
        }
        if (e.code === 'Digit3' && pending[2]) {
          e.preventDefault();
          handlePickUpgrade(pending[2].id);
          return;
        }
      }

      const inp = inputRef.current;
      switch (e.code) {
        case 'Space':
        case 'KeyE':
          if (worldRef.current.phase === 'playing') {
            e.preventDefault();
            unlockAudio();
            inp.lift = true;
          }
          break;
        case 'KeyW':
        case 'ArrowUp':
          if (worldRef.current.phase === 'playing') {
            e.preventDefault();
            unlockAudio();
            inp.forward = true;
          }
          break;
        case 'KeyS':
        case 'ArrowDown':
          if (worldRef.current.phase === 'playing') {
            e.preventDefault();
            inp.reverse = true;
          }
          break;
        case 'KeyA':
        case 'ArrowLeft':
          if (worldRef.current.phase === 'playing') {
            e.preventDefault();
            inp.turnLeft = true;
          }
          break;
        case 'KeyD':
        case 'ArrowRight':
          if (worldRef.current.phase === 'playing') {
            e.preventDefault();
            inp.turnRight = true;
          }
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          if (worldRef.current.phase === 'playing') {
            unlockAudio();
            inp.boost = true;
          }
          break;
        case 'KeyC':
          if (worldRef.current.phase === 'playing') {
            handleToggleCamera();
          }
          break;
        case 'KeyF':
        case 'KeyV':
          if (worldRef.current.phase === 'playing' && !lookDownRef.current) {
            lookDownRef.current = true;
            setLookDownActive(true);
          }
          break;
        case 'KeyP':
          if (worldRef.current.phase === 'playing' || worldRef.current.phase === 'paused') {
            e.preventDefault();
            handleTogglePause();
          }
          break;
        case 'KeyR':
          if (worldRef.current.phase === 'playing' || worldRef.current.phase === 'paused') {
            handleStartOrReset();
          }
          break;
        case 'Enter':
          if (worldRef.current.phase === 'title' || worldRef.current.phase === 'gameover') {
            handleStartOrReset();
          }
          break;
        case 'Escape':
          if (worldRef.current.phase === 'playing' || worldRef.current.phase === 'paused') {
            e.preventDefault();
            handleTogglePause();
          } else if (worldRef.current.phase !== 'title') {
            e.preventDefault();
            handleReturnToMenu();
          }
          break;
        default:
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const inp = inputRef.current;
      switch (e.code) {
        case 'Space':
        case 'KeyE':
          inp.lift = false;
          break;
        case 'KeyW':
        case 'ArrowUp':
          inp.forward = false;
          break;
        case 'KeyS':
        case 'ArrowDown':
          inp.reverse = false;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          inp.turnLeft = false;
          break;
        case 'KeyD':
        case 'ArrowRight':
          inp.turnRight = false;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          inp.boost = false;
          break;
        case 'KeyF':
        case 'KeyV':
          lookDownRef.current = false;
          setLookDownActive(false);
          break;
        default:
          break;
      }
    };

    const onBlur = () => {
      inputRef.current = { ...INITIAL_INPUT };
      lookDownRef.current = false;
      setLookDownActive(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    handlePickUpgrade,
    handleReturnToMenu,
    handleStartOrReset,
    handleToggleCamera,
    handleTogglePause,
    unlockAudio,
  ]);

  // Mount Three.js scene & drive synchronized 3D + radar + physics game loop
  useEffect(() => {
    const container = mount3DRef.current;
    if (!container) return;

    const scene3d = new SpacePizzaScene3D(container, worldRef.current);
    sceneRef.current = scene3d;

    const canvasEl = scene3d.renderer.domElement;
    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      setWebglLost(true);
    };
    const onContextRestored = () => {
      setWebglLost(false);
    };
    canvasEl.addEventListener('webglcontextlost', onContextLost);
    canvasEl.addEventListener('webglcontextrestored', onContextRestored);

    const resizeObserver = new ResizeObserver(() => {
      if (container.clientWidth > 0 && container.clientHeight > 0) {
        scene3d.resize(container.clientWidth, container.clientHeight);
      }
    });
    resizeObserver.observe(container);

    let disposed = false;
    let frameId = 0;
    let lastTime = performance.now();
    let lastHudSync = 0;
    let lastRadarSync = 0;

    // Software WebGL frame pacing via WebGL2 sync fence
    const afterDraw = (cb: () => void) => {
      const gl = scene3d.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (sync) {
        gl.flush();
        const poll = () => {
          if (disposed) {
            gl.deleteSync(sync);
            return;
          }
          const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    };

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const world = worldRef.current;
      const events = stepWorld(world, inputRef.current, dt);

      // Trigger 3D explosion debris + pizza boxes on ship wreck!
      if (events.wrecked) {
        scene3d.triggerExplosion(
          world.wreckOrigin.x,
          world.wreckOrigin.y,
          world.wreckOrigin.z
        );
      }

      // Trigger expanding lunar dust puff ring on platform touchdown!
      if (events.touchdown) {
        scene3d.triggerLandingDust(world.ship.x, world.ship.y, world.ship.z, 1.0);
      }

      // Trigger glowing spark burst when collecting a mid-air Goodie!
      if (events.goodieCollected) {
        scene3d.triggerGoodieBurst(
          events.goodieCollected.x,
          events.goodieCollected.y,
          events.goodieCollected.z,
          events.goodieCollected.kind
        );
      }

      // Update procedural retro audio
      const audio = audioRef.current;
      if (audio) {
        const thrustMag = Math.min(
          1,
          Math.max(
            world.ship.liftSpool,
            world.ship.forwardSpool * 0.7,
            world.ship.reverseSpool * 0.65
          ) +
            world.ship.boostSpool * 0.45
        );
        audio.updateThruster(world.phase === 'playing' ? thrustMag : 0);
        if (events.touchdown) audio.playTouchdown();
        if (events.pickup) audio.playPickupChime();
        if (events.goodieCollected) audio.playGoodieChime();
        if (events.shiftMilestone || events.starGained) {
          audio.playShiftFanfare();
        } else if (events.delivered) {
          audio.playDeliveryFanfare();
        }
        if (events.respawned) audio.playRespawn();
        if (events.refuelTick) audio.playRefuelTick(now, world.ship.fuel / 100);
        if (events.bumpSeverity > 0) audio.playBump(events.bumpSeverity);
        if (events.wrecked || events.crashed) audio.playCrash();
        if (events.starLost) audio.playStarLost();
        if (events.gearAutoChanged) audio.playGearToggle(world.ship.gearDeployed);
        if (events.timerUrgent) audio.playTimerWarning(now);
        if (events.carBumped) audio.playCarHorn();
        if (events.policeTicket) audio.playPoliceTicket();
        if (events.garageOrder) audio.playPickupChime();
        if (events.garageRepaired) audio.playUpgradeChime();
        if (world.phase === 'playing' && world.police.behavior === 'chasing') {
          audio.playPoliceSirenPulse(now);
        }
      }

      // Render 3D viewport (chase, panoramic crane-cab cockpit, or dramatic crash pull-back)
      scene3d.syncAndRender(world, dt, cameraModeRef.current, lookDownRef.current);

      // Render top-down orbital radar (throttled to ~30Hz to save CPU/GPU work on high-refresh Ultrawides)
      if (canvas2DRef.current && now - lastRadarSync >= 33) {
        lastRadarSync = now;
        renderView2D(canvas2DRef.current, world, true);
      }

      // Throttle React HUD updates to ~15Hz (or immediately on key gameplay events)
      const hasImmediateEvent =
        events.touchdown ||
        events.pickup ||
        events.delivered ||
        events.shiftMilestone ||
        events.wrecked ||
        events.respawned ||
        events.starLost ||
        events.starGained ||
        events.gameOver ||
        events.carBumped ||
        events.policeTicket ||
        events.garageOrder ||
        events.garageRepaired ||
        Boolean(events.goodieCollected) ||
        events.bumpSeverity > 0 ||
        events.gearAutoChanged;

      if (hasImmediateEvent || now - lastHudSync >= 66) {
        lastHudSync = now;
        setHud(buildHudSnapshot(world));
      }

      if (scene3d.isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      canvasEl.removeEventListener('webglcontextlost', onContextLost);
      canvasEl.removeEventListener('webglcontextrestored', onContextRestored);
      scene3d.dispose();
      sceneRef.current = null;
      audioRef.current?.dispose();
      audioRef.current = null;
    };
  }, []);

  const platforms = worldRef.current.platforms;
  const activeTargetCodes =
    hud.order.phase === 'pickup'
      ? getPlatformById(hud.order.pickupPadId, platforms).code
      : hud.order.targetPadIds.map((id) => getPlatformById(id, platforms).code).join(' + ');
  const activePrimaryPad = getPlatformById(
    hud.order.phase === 'pickup' ? hud.order.pickupPadId : hud.order.targetPadId,
    platforms
  );
  const pickupPad = getPlatformById(hud.order.pickupPadId, platforms);
  const deliveryPad = getPlatformById(hud.order.targetPadId, platforms);
  const timerCritical =
    hud.order.phase === 'deliver' &&
    hud.order.timerStarted &&
    hud.order.timeRemaining <= 8;
  const timerWarning =
    hud.order.phase === 'deliver' &&
    hud.order.timerStarted &&
    hud.order.timeRemaining <= 14 &&
    !timerCritical;

  const t = UI_COPY[lang];
  const showInGameHud =
    hud.phase === 'playing' || hud.phase === 'paused' || hud.phase === 'wrecked';

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#090c14] text-slate-100 select-none">
      {/* Main Full-Viewport 3D WebGL Canvas (edge-to-edge, zero website header!) */}
      <div className="relative h-full w-full">
        <div
          ref={mount3DRef}
          className="relative h-full w-full overflow-hidden bg-[#090d18]"
        />
      </div>

      {/* WebGL Context Lost Graceful Fallback */}
      {webglLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#090c14]/95 p-6">
          <div className="arcade-frame max-w-sm p-6 text-center">
            <h2 className="font-display text-lg font-extrabold text-amber-400">
              {t.webglTitle}
            </h2>
            <p className="mt-2 text-sm text-slate-300">{t.webglDesc}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="arcade-btn-primary mt-4 px-5 py-2 text-sm font-black text-slate-950 cursor-pointer"
            >
              {t.reload}
            </button>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* FLOATING RETRO-ARCADE COCKPIT HUD (Unmistakable Game Visor Framing)   */}
      {/* ===================================================================== */}
      {showInGameHud && (
        <>
          {/* UPPER ALTITUDE CEILING WARNING: Top of screen glows progressively redder as climb brakes to a halt */}
          {hud.ceilingDanger > 0.01 && (
            <div
              className="pointer-events-none fixed inset-x-0 top-0 z-10 flex flex-col items-center justify-start transition-opacity duration-100"
              style={{
                height: `${Math.round(18 + hud.ceilingDanger * 24)}vh`,
                background: `linear-gradient(to bottom, rgba(220, 38, 38, ${(0.18 + hud.ceilingDanger * 0.64).toFixed(3)}) 0%, rgba(185, 28, 28, ${(hud.ceilingDanger * 0.36).toFixed(3)}) 48%, rgba(185, 28, 28, 0) 100%)`,
              }}
            >
              {hud.ceilingDanger > 0.45 && !hud.banner && (
                <div
                  className="mt-2.5 border border-red-400/80 bg-red-950/85 px-3 py-0.5 font-display text-[11px] font-black tracking-[0.2em] text-red-100 shadow-[0_0_16px_rgba(239,68,68,0.6)]"
                  style={{ opacity: Math.min(1, (hud.ceilingDanger - 0.45) * 2.2) }}
                >
                  {t.maxAltitude}
                </div>
              )}
            </div>
          )}

          {/* LOWER FLOOR ENERGY FIELD WARNING: Bottom edge glows red when skimming dangerously close to the red grid */}
          {hud.floorDanger > 0.02 && (
            <div
              className="pointer-events-none fixed inset-x-0 bottom-0 z-10 transition-opacity duration-100"
              style={{
                height: `${Math.round(14 + hud.floorDanger * 22)}vh`,
                background: `linear-gradient(to top, rgba(220, 38, 38, ${(0.2 + hud.floorDanger * 0.62).toFixed(3)}) 0%, rgba(185, 28, 28, ${(hud.floorDanger * 0.32).toFixed(3)}) 50%, rgba(185, 28, 28, 0) 100%)`,
              }}
            />
          )}

          {/* ================================================================= */}
          {/* CENTERED CONTEXTUAL ALERTS (Top center, only shown when active)   */}
          {/* ================================================================= */}
          <div className="pointer-events-none fixed inset-x-2.5 top-2.5 z-20 sm:inset-x-4 sm:top-3">
            <div className="flex flex-col items-center gap-1.5">
              {hud.phase === 'playing' && hud.floorDanger > 0.3 && !hud.banner && (
                <div
                  className="border border-red-400/85 bg-red-950/90 px-3 py-0.5 font-display text-[11px] font-black tracking-[0.2em] text-red-100 shadow-[0_0_16px_rgba(239,68,68,0.65)]"
                  style={{ opacity: Math.min(1, (hud.floorDanger - 0.3) * 2.0) }}
                >
                  {t.dangerFloor}
                </div>
              )}

              {hud.phase === 'playing' && hud.policeChasing && (
                <div className="arcade-frame-danger w-full max-w-[360px] overflow-hidden">
                  <div className="arcade-hazard-police h-1.5 w-full" />
                  <div className="flex items-center gap-3 px-3 py-2">
                    <img
                      src={PORTRAITS.polizei}
                      alt="Space Police"
                      className="h-12 w-12 shrink-0 border-2 border-sky-400/80 object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display flex items-center gap-1.5 text-xs font-black tracking-wider text-red-300">
                          <ShieldAlert className="h-3.5 w-3.5 text-sky-400" />
                          {t.policeChasing}
                        </span>
                        <span className="font-mono-tabular text-[10px] font-black text-amber-300">
                          {hud.policeTicketProgress > 0.05
                            ? t.policeTicketAlert
                            : t.policeEvadeAlert}
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full border border-red-400/50 bg-[#050814]">
                        <div
                          className="h-full bg-gradient-to-r from-sky-400 via-amber-400 to-red-500"
                          style={{ width: `${Math.round(hud.policeTicketProgress * 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {hud.phase === 'playing' &&
                (hud.garageStatus !== 'none' || hud.hull <= 20) &&
                !hud.banner && (
                  <div
                    className={`hud-visor flex items-center gap-1.5 px-3 py-0.5 font-mono-tabular text-[11px] font-extrabold tracking-wider ${
                      hud.garageStatus === 'ready'
                        ? 'border-emerald-400/80 text-emerald-300'
                        : hud.garageStatus === 'ordered'
                          ? 'border-amber-400/75 text-amber-300'
                          : 'border-sky-400/75 text-sky-300'
                    }`}
                  >
                    <Wrench className="h-3.5 w-3.5" />
                    <span>
                      {hud.garageStatus === 'ready'
                        ? t.garPartReady
                        : hud.garageStatus === 'ordered'
                          ? `GAR: +${hud.deliveriesToNextShift} ${hud.deliveriesToNextShift === 1 ? t.pizzaSingular : t.pizzaPlural}`
                          : t.garOrderPart}
                    </span>
                  </div>
                )}

              {hud.phase === 'playing' &&
                hud.padDirectlyBelowId !== null &&
                hud.landedPadId === null && (
                  <div className="hud-visor border-emerald-400/75 px-3 py-1">
                    <div className="flex items-center gap-3 font-mono-tabular text-xs">
                      <span className="font-display font-black text-white">
                        {t.approach} {getPlatformById(hud.padDirectlyBelowId, platforms).code}
                      </span>
                      <span className="font-bold text-sky-300">{hud.altitudeToPad.toFixed(1)}m</span>
                      <span
                        className={`font-black ${
                          hud.safeLandingSpeed ? 'led-emerald' : 'led-amber'
                        }`}
                      >
                        {hud.safeLandingSpeed ? t.landingOk : t.brakeWarn}
                      </span>
                    </div>
                  </div>
                )}

              <BouncyArcadeBanner banner={hud.banner} lang={lang} />
            </div>
          </div>

          {/* BOTTOM-LEFT: Active Mission Tab + Unified Telemetry Strip (seamless L-shape) */}
          <div className="pointer-events-none fixed bottom-3 left-3 z-20 flex max-w-[calc(100vw-180px)] flex-col items-stretch sm:left-4 sm:max-w-[calc(100vw-216px)]">
            {/* Active Mission Tab docked seamlessly above the Countdown Timer */}
            <div className="flex w-full items-end">
              <div className="inline-flex flex-wrap items-center gap-x-3 gap-y-1 border-x border-t border-white/12 bg-[#060b17]/78 px-3 pt-1.5 pb-1">
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={
                      hud.refueling
                        ? PORTRAITS.tankwart
                        : hud.order.phase === 'pickup'
                          ? hud.stars <= 2
                            ? PORTRAITS.kochBoese
                            : PORTRAITS.koch
                          : hud.order.customerPortraits[hud.order.targetPadId] ?? '/Kunde01.jpg'
                    }
                    alt=""
                    className="h-6 w-6 shrink-0 border border-white/25 object-cover"
                  />
                  <span
                    className={`px-2 py-0.5 font-display text-[11px] font-black tracking-wider whitespace-nowrap shrink-0 ${
                      hud.order.phase === 'pickup'
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-emerald-400 text-slate-950'
                    }`}
                  >
                    {hud.order.phase === 'pickup' ? t.missionPickup : t.missionDeliver}{' '}
                    {activeTargetCodes}
                  </span>

                  <span className="truncate font-display text-xs font-extrabold text-white max-w-[200px]">
                    {getPlatformName(activePrimaryPad, lang)}
                  </span>

                  {(hud.order.isVipDouble || (hud.order.isFragile && hud.order.fragileIntact) || hud.windGustActive) && (
                    <span className="font-mono-tabular text-[10px] font-black tracking-wider text-amber-300 whitespace-nowrap shrink-0">
                      {hud.order.isFragile && hud.order.fragileIntact
                        ? t.fragileTag
                        : hud.windGustActive
                          ? hud.windX > 0
                            ? 'WIND →'
                            : '← WIND'
                          : 'VIP x2'}
                    </span>
                  )}
                </div>

                {/* Police Warnings (only when present) */}
                {hud.policeWarnings > 0 && (
                  <>
                    <div className="h-4 w-px bg-white/15" aria-hidden="true" />
                    <div className="flex items-center gap-1 font-mono-tabular text-[11px] font-extrabold text-red-300 whitespace-nowrap shrink-0">
                      <ShieldAlert className="h-3.5 w-3.5 text-red-400" />
                      <span>
                        {t.warningLabel} {hud.policeWarnings}/{hud.maxPoliceWarnings}
                      </span>
                      <span className="text-red-400/90">(-{hud.policeFines})</span>
                    </div>
                  </>
                )}
              </div>
              <div className="flex-1 border-b border-white/12" aria-hidden="true" />
            </div>

            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2 bg-[#060b17]/78 border-x border-b border-white/12 px-3.5 py-2 shadow-[0_4px_16px_rgba(0,0,0,0.5)]">
              {/* Digital Countdown Timer */}
              <div className="flex flex-col items-start shrink-0">
                <span
                  className={`font-mono-tabular text-[10px] font-extrabold tracking-widest ${
                    hud.order.phase === 'pickup' ? 'text-amber-300' : 'text-emerald-300'
                  }`}
                >
                  {hud.order.phase === 'pickup' ? t.timerTarget : t.timerTime} · {activeTargetCodes}
                </span>
                <div
                  className={`font-mono-tabular text-3xl font-black leading-none sm:text-4xl ${
                    timerCritical
                      ? 'led-red'
                      : timerWarning
                        ? 'led-amber'
                        : hud.order.phase === 'pickup'
                          ? 'text-slate-100'
                          : 'led-emerald'
                  }`}
                >
                  {hud.order.phase === 'pickup'
                    ? `${hud.order.timeLimit}s`
                    : formatTimer(hud.order.timeRemaining)}
                </div>
              </div>

              <div className="hidden sm:block h-10 w-px bg-white/12" aria-hidden="true" />

              {/* Shuttle Lives & 5-Star Rating */}
              <div className="flex flex-col justify-center gap-1.5 shrink-0">
                <div className="flex items-center gap-2 whitespace-nowrap" title={t.shipsTitle}>
                  <span className="font-mono-tabular w-[68px] text-[10px] font-extrabold tracking-wider text-slate-300">
                    {t.shipsLabel}
                  </span>
                  <div className="flex items-center gap-1">
                    {Array.from({ length: hud.maxLives }, (_, i) => (
                      <ShuttleLifeIcon key={i} active={i < hud.lives} />
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2 whitespace-nowrap" title={t.ratingTitle}>
                  <span className="font-mono-tabular w-[68px] text-[10px] font-extrabold tracking-wider text-slate-300">
                    {t.ratingLabel}
                  </span>
                  <div className="flex items-center gap-0.5">
                    {Array.from({ length: hud.maxStars }, (_, i) => {
                      const lit = i < hud.stars;
                      return (
                        <Star
                          key={i}
                          className={`h-3.5 w-3.5 ${
                            lit
                              ? hud.stars <= 1
                                ? 'fill-red-400 text-red-400'
                                : 'fill-amber-400 text-amber-400'
                              : 'text-slate-700'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="hidden sm:block h-10 w-px bg-white/12" aria-hidden="true" />

              {/* Hull & Tank Gauges (+ Garage indicator when active) */}
              <div className="flex flex-col justify-center gap-1.5 shrink-0">
                <SegmentedGauge
                  label={t.hullLabel}
                  value={hud.hull}
                  fillClass={
                    hud.hull <= 30
                      ? 'bg-red-500 shadow-[0_0_6px_#ef4444]'
                      : hud.hull <= 60
                        ? 'bg-amber-400 shadow-[0_0_6px_#fbbf24]'
                        : 'bg-emerald-400 shadow-[0_0_6px_#34d399]'
                  }
                />
                {hud.fuelEnabled && (
                  <SegmentedGauge
                    label={t.tankLabel}
                    value={hud.fuel}
                    fillClass={
                      hud.boostActive
                        ? 'bg-cyan-300 shadow-[0_0_8px_#38bdf8]'
                        : hud.refueling
                          ? 'bg-sky-400 shadow-[0_0_6px_#38bdf8]'
                          : hud.fuel <= 20
                            ? 'bg-red-500 shadow-[0_0_6px_#ef4444]'
                            : hud.fuel <= 40
                              ? 'bg-amber-400'
                              : 'bg-sky-400'
                    }
                    valueClass={
                      hud.boostActive
                        ? 'text-cyan-300'
                        : hud.refueling
                          ? 'text-sky-300'
                          : hud.fuel <= 20
                            ? 'text-red-400'
                            : 'text-white'
                    }
                  />
                )}
              </div>

              <div className="hidden sm:block h-10 w-px bg-white/12" aria-hidden="true" />

              {/* Pizzas Delivered & Remaining for Next Shift */}
              <div className="flex flex-col justify-center gap-1.5 shrink-0">
                <div className="flex items-center gap-2 whitespace-nowrap">
                  <span className="font-mono-tabular w-12 text-[10px] font-extrabold tracking-wider text-slate-300">
                    {t.pizzasLabel}
                  </span>
                  <span className="font-mono-tabular text-[11px] font-extrabold text-sky-300">
                    {hud.deliveries}
                  </span>
                  {hud.streak >= 2 && (
                    <span className="font-mono-tabular led-emerald text-[10px] font-black">
                      x{hud.streak}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 whitespace-nowrap">
                  <span className="font-mono-tabular w-12 text-[10px] font-extrabold tracking-wider text-slate-300">
                    {t.shiftLabel}
                  </span>
                  <span className="font-mono-tabular text-[11px] font-extrabold text-white">
                    +{hud.deliveriesToNextShift}
                  </span>
                </div>
              </div>

              <div className="hidden sm:block h-10 w-px bg-white/12" aria-hidden="true" />

              {/* Digital Score Readout (+ compact Tip balance when fuel is active) */}
              <div className="flex flex-col items-start shrink-0">
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="font-mono-tabular text-[10px] font-extrabold tracking-widest text-amber-400">
                    {t.scoreLabel}
                  </span>
                  {hud.fuelEnabled && (
                    <span
                      className={`font-mono-tabular text-[10px] font-extrabold tracking-wider ${
                        hud.totalTips >= 80 ? 'text-emerald-300' : 'text-red-400'
                      }`}
                      title={`${t.tipsLabel}: ${hud.totalTips} Cr`}
                    >
                      {t.tipsShort} {hud.totalTips}
                    </span>
                  )}
                </div>
                <div className="font-mono-tabular led-amber text-3xl font-black leading-none sm:text-4xl">
                  {String(hud.score).padStart(5, '0')}
                </div>
              </div>

              <div className="hidden sm:block h-10 w-px bg-white/12" aria-hidden="true" />

              {/* Compact 2-Row Icon-Only Controls (Flag sits directly beside Home on bottom row!) */}
              <div className="pointer-events-auto flex flex-col gap-1 shrink-0">
                {/* Top Row: Camera, Audio Mute, Restart, and Cockpit Look-Down [F] */}
                <div className="flex items-center gap-1">
                  {/* Camera Toggle: Cockpit / Chase [C] */}
                  <button
                    type="button"
                    onClick={handleToggleCamera}
                    className={`flex h-6 w-7 items-center justify-center cursor-pointer ${
                      cameraMode === 'cockpit'
                        ? 'cockpit-switch-active-amber text-amber-200'
                        : 'cockpit-switch text-slate-200 hover:text-amber-300'
                    }`}
                    aria-label={cameraMode === 'cockpit' ? t.cameraExterior : t.cameraCockpit}
                    title={cameraMode === 'cockpit' ? t.cameraExterior : t.cameraCockpit}
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </button>

                  {/* Audio Mute Toggle */}
                  <button
                    type="button"
                    onClick={handleToggleMute}
                    className={`flex h-6 w-7 items-center justify-center cursor-pointer ${
                      muted
                        ? 'cockpit-switch text-slate-500 hover:text-amber-300'
                        : 'cockpit-switch text-slate-200 hover:text-amber-300'
                    }`}
                    aria-label={muted ? t.unmuteAudio : t.muteAudio}
                    title={muted ? t.unmuteAudio : t.muteAudio}
                  >
                    {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                  </button>

                  {/* Restart Run */}
                  <button
                    type="button"
                    onClick={handleStartOrReset}
                    className="cockpit-switch flex h-6 w-7 items-center justify-center text-slate-200 hover:text-amber-300 cursor-pointer"
                    aria-label={t.restartTitle}
                    title={t.restartTitle}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>

                  {/* Hold-to-Look-Down through Crane Glass Floor [F] (Cockpit only) */}
                  {cameraMode === 'cockpit' && (
                    <button
                      type="button"
                      onPointerDown={() => {
                        lookDownRef.current = true;
                        setLookDownActive(true);
                      }}
                      onPointerUp={() => {
                        lookDownRef.current = false;
                        setLookDownActive(false);
                      }}
                      onPointerLeave={() => {
                        lookDownRef.current = false;
                        setLookDownActive(false);
                      }}
                      onPointerCancel={() => {
                        lookDownRef.current = false;
                        setLookDownActive(false);
                      }}
                      className={`flex h-6 w-7 items-center justify-center cursor-pointer ${
                        lookDownActive
                          ? 'cockpit-switch-active-emerald text-emerald-200'
                          : 'cockpit-switch text-slate-200 hover:text-emerald-300'
                      }`}
                      aria-label={t.lookDownTitle}
                      title={t.lookDownTitle}
                    >
                      <ArrowDownToLine className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* Bottom Row: Music, Pause, Home, and Instant DE/EN Language Flag right beside Home */}
                <div className="flex items-center gap-1">
                  {/* Music Toggle */}
                  {musicState.ready && (
                    <button
                      type="button"
                      onClick={handleToggleMusic}
                      className={`flex h-6 w-7 items-center justify-center cursor-pointer ${
                        musicState.enabled
                          ? 'cockpit-switch-active-emerald text-emerald-200'
                          : 'cockpit-switch text-slate-500 hover:text-slate-200'
                      }`}
                      aria-label={musicState.enabled ? t.musicOff : t.musicOn}
                      title={musicState.enabled ? t.musicOnTitle : t.musicOffTitle}
                    >
                      <Music className="h-3.5 w-3.5" />
                    </button>
                  )}

                  {/* Pause Toggle */}
                  <button
                    type="button"
                    onClick={handleTogglePause}
                    className={`flex h-6 w-7 items-center justify-center cursor-pointer ${
                      hud.phase === 'paused'
                        ? 'cockpit-switch-active-amber text-amber-200'
                        : 'cockpit-switch text-slate-200 hover:text-amber-300'
                    }`}
                    aria-label={t.pauseTitle}
                    title={t.pauseTitle}
                  >
                    <Pause className="h-3.5 w-3.5" />
                  </button>

                  {/* Return to Main Menu */}
                  <button
                    type="button"
                    onClick={handleReturnToMenu}
                    className="cockpit-switch flex h-6 w-7 items-center justify-center text-slate-200 hover:text-amber-300 cursor-pointer"
                    aria-label={t.menuTitle}
                    title={t.menuTitle}
                  >
                    <Home className="h-3.5 w-3.5" />
                  </button>

                  {/* Instant DE/EN Language Flag Toggle (directly beside Home on bottom row) */}
                  <LanguageFlagToggle
                    lang={lang}
                    onChange={handleChangeLanguage}
                    variant="compact"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* BOTTOM-RIGHT: Frameless Circular Orbital Radar (lifted slightly above tiny SynLabs corner badge) */}
          <div className="pointer-events-none fixed bottom-7 right-2.5 z-20 h-[156px] w-[156px] sm:right-3.5 sm:h-[188px] sm:w-[188px]">
            <canvas ref={canvas2DRef} className="block h-full w-full" />
          </div>
        </>
      )}

      {/* ARCADE OVERLAYS: Title, 5-Pizza Shift Upgrade, Luigi Abrechnung Game Over */}
      {hud.phase === 'title' && (
        <ArcadeTitleOverlay
          hud={hud}
          pickupPad={pickupPad}
          deliveryPad={deliveryPad}
          highscores={highscores}
          playerGender={playerGender}
          onSelectPlayerGender={handleSelectPlayerGender}
          startShiftIndex={startShiftIndex}
          onSelectStartShift={handleSelectStartShift}
          lang={lang}
          onChangeLanguage={handleChangeLanguage}
          onStart={handleStartOrReset}
        />
      )}

      {hud.phase === 'paused' && (
        <ArcadePauseOverlay
          hud={hud}
          playerPortrait={getPlayerPortrait(playerGender)}
          lang={lang}
          onChangeLanguage={handleChangeLanguage}
          onResume={handleTogglePause}
          onRestart={handleStartOrReset}
          onReturnToMenu={handleReturnToMenu}
        />
      )}

      {hud.phase === 'upgrade' && (
        <ArcadeUpgradeOverlay
          hud={hud}
          playerPortrait={getPlayerPortrait(playerGender)}
          lang={lang}
          onChangeLanguage={handleChangeLanguage}
          onPickUpgrade={handlePickUpgrade}
          onReturnToMenu={handleReturnToMenu}
        />
      )}

      {hud.phase === 'gameover' && (
        <ArcadeGameOverOverlay
          hud={hud}
          highscores={highscores}
          playerPortrait={getPlayerPortrait(playerGender)}
          lang={lang}
          onChangeLanguage={handleChangeLanguage}
          onSaveHighscore={handleSaveHighscore}
          onRestart={handleStartOrReset}
          onReturnToMenu={handleReturnToMenu}
        />
      )}
    </div>
  );
}
