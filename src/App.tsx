import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Eye,
  Gamepad2,
  Home,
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
import { TouchControls } from './components/TouchControls';
import { RetroAudioEngine } from './game/audio';
import {
  loadHighscores,
  saveHighscore,
  type HighscoreEntry,
} from './game/highscores';
import { getPlatformById } from './game/levelData';
import { BackgroundMusicPlayer } from './game/music';
import {
  applyUpgradeAndResume,
  buildHudSnapshot,
  createInitialWorld,
  resetRun,
  stepWorld,
} from './game/physics';
import { SpacePizzaScene3D } from './game/scene3d';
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
  analogForward: 0,
  analogTurn: 0,
};

function formatTimer(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const tenths = Math.floor((clamped % 1) * 10);
  return mins > 0
    ? `${mins}:${String(secs).padStart(2, '0')}.${tenths}`
    : `${String(secs).padStart(2, '0')}.${tenths}s`;
}

/** Tiny crisp low-poly shuttle silhouette for the 3-Lives Arcade HUD */
function ShuttleLifeIcon({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 20 14"
      className={`h-3.5 w-5 ${active ? 'text-amber-400' : 'text-slate-700'}`}
      fill="currentColor"
      aria-hidden="true"
    >
      <polygon points="10,1 16,5 19,10 14,10 13,13 7,13 6,10 1,10 4,5" />
    </svg>
  );
}

/** 10-segment glowing LED arcade bar gauge for Hull & Fuel */
function SegmentedGauge({
  label,
  value,
  fillClass,
  statusText,
}: {
  label: string;
  value: number;
  fillClass: string;
  statusText?: string;
}) {
  const filled = Math.ceil((Math.max(0, Math.min(100, value)) / 100) * 10);
  return (
    <div className="flex items-center gap-2">
      <span className="font-mono-tabular w-11 text-[10px] font-extrabold tracking-widest text-slate-300">
        {label}
      </span>
      <div className="flex items-center gap-0.5 bg-[#040812] p-0.5 border border-slate-700/80">
        {Array.from({ length: 10 }, (_, idx) => (
          <span
            key={idx}
            className={`h-2.5 w-2.5 ${idx < filled ? fillClass : 'bg-slate-800/80'}`}
          />
        ))}
      </div>
      <span className="font-mono-tabular text-[11px] font-extrabold text-white">
        {statusText ?? `${value}%`}
      </span>
    </div>
  );
}

export default function App() {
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
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [muted, setMuted] = useState(false);
  const [musicState, setMusicState] = useState<{
    ready: boolean;
    enabled: boolean;
    playing: boolean;
  }>({ ready: false, enabled: true, playing: false });
  const [showTouch, setShowTouch] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 900
      : false
  );
  const [webglLost, setWebglLost] = useState(false);
  const [highscores, setHighscores] = useState<HighscoreEntry[]>(() => loadHighscores());
  const [hud, setHud] = useState<HudSnapshot>(() => buildHudSnapshot(worldRef.current));

  const unlockAudio = useCallback(() => {
    if (!audioRef.current) {
      audioRef.current = new RetroAudioEngine();
    }
    audioRef.current.unlock();
    musicRef.current?.unlockAndPlayIfReady();
  }, []);

  // Initialize persistent background music player
  useEffect(() => {
    const player = new BackgroundMusicPlayer((next) => {
      setMusicState(next);
    });
    musicRef.current = player;
    void player.init();
    return () => {
      player.dispose();
      musicRef.current = null;
    };
  }, []);

  const handleStartOrReset = useCallback(() => {
    unlockAudio();
    resetRun(worldRef.current, true);
    audioRef.current?.playPickupChime();
    setHud(buildHudSnapshot(worldRef.current));
  }, [unlockAudio]);

  const handleReturnToMenu = useCallback(() => {
    inputRef.current = { ...INITIAL_INPUT };
    lookDownRef.current = false;
    setLookDownActive(false);
    resetRun(worldRef.current, false);
    setHud(buildHudSnapshot(worldRef.current));
  }, []);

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

  const handleSaveHighscore = useCallback((initials: string, rankTitle: string): string => {
    const w = worldRef.current;
    const { board, savedId } = saveHighscore({
      initials,
      score: w.score,
      deliveries: w.deliveries,
      shiftShort: w.shift.shortName,
      rankTitle,
    });
    setHighscores(board);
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
      if (e.repeat && (e.code === 'KeyH' || e.code === 'KeyC' || e.code === 'KeyP' || e.code === 'Escape')) {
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
        case 'ShiftLeft':
        case 'ShiftRight':
        case 'KeyQ':
          inp.down = true;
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
        case 'KeyC':
          if (worldRef.current.phase === 'playing') {
            handleToggleCamera();
          }
          break;
        case 'KeyF':
          if (worldRef.current.phase === 'playing' && !lookDownRef.current) {
            lookDownRef.current = true;
            setLookDownActive(true);
          }
          break;
        case 'KeyH':
          if (worldRef.current.phase === 'playing') {
            setDockCollapsed((prev) => !prev);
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
        case 'ShiftLeft':
        case 'ShiftRight':
        case 'KeyQ':
          inp.down = false;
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
        case 'KeyF':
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

      // Update procedural retro audio
      const audio = audioRef.current;
      if (audio) {
        const thrustMag = Math.max(
          world.ship.liftSpool,
          world.ship.forwardSpool * 0.7,
          world.ship.reverseSpool * 0.65
        );
        audio.updateThruster(world.phase === 'playing' ? thrustMag : 0);
        if (events.touchdown) audio.playTouchdown();
        if (events.pickup) audio.playPickupChime();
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

      // Render top-down orbital radar
      if (canvas2DRef.current) {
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
              3D-Ansicht unterbrochen
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              Der WebGL-Kontext wurde pausiert. Lade die Ansicht neu, um weiterzufliegen.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="arcade-btn-primary mt-4 px-5 py-2 text-sm font-black text-slate-950 cursor-pointer"
            >
              Neu laden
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
                  ▲ MAX. FLUGHÖHE
                </div>
              )}
            </div>
          )}

          {/* LOWER FLOOR ENERGY FIELD WARNING: Bottom edge glows red when skimming dangerously close to the red grid */}
          {hud.floorDanger > 0.02 && (
            <div
              className="pointer-events-none fixed inset-x-0 bottom-0 z-10 flex flex-col items-center justify-end transition-opacity duration-100"
              style={{
                height: `${Math.round(14 + hud.floorDanger * 22)}vh`,
                background: `linear-gradient(to top, rgba(220, 38, 38, ${(0.2 + hud.floorDanger * 0.62).toFixed(3)}) 0%, rgba(185, 28, 28, ${(hud.floorDanger * 0.32).toFixed(3)}) 50%, rgba(185, 28, 28, 0) 100%)`,
              }}
            >
              {hud.floorDanger > 0.3 && (
                <div
                  className="mb-16 border border-red-400/85 bg-red-950/90 px-3 py-0.5 font-display text-[11px] font-black tracking-[0.2em] text-red-100 shadow-[0_0_16px_rgba(239,68,68,0.65)]"
                  style={{ opacity: Math.min(1, (hud.floorDanger - 0.3) * 2.0) }}
                >
                  ▼ GEFAHRENFELD — HOCHZIEHEN!
                </div>
              )}
            </div>
          )}

          {/* TOP-LEFT GAME VISOR: Mission Ribbon, Big LED Timer, Shuttles, 5★, Gauges & Police Chase */}
          <div className="pointer-events-none fixed left-2.5 top-2.5 z-20 flex flex-col gap-2 sm:left-4 sm:top-3.5">
            <div className="hud-visor-amber hud-corners arcade-scanlines min-w-[238px] overflow-hidden sm:min-w-[270px]">
              {/* Top Mission Accent Bar */}
              <div
                className={`flex items-center justify-between px-3 py-1 ${
                  hud.order.phase === 'pickup'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-emerald-400 text-slate-950'
                }`}
              >
                <span className="font-display text-xs font-black tracking-wider">
                  {hud.order.phase === 'pickup' ? '▶ ABHOLEN' : '▶ LIEFERN'} {activeTargetCodes}
                </span>
                <span className="font-mono-tabular text-[10px] font-black tracking-wider">
                  {hud.order.isFragile && hud.order.fragileIntact
                    ? 'FRAGIL'
                    : hud.windGustActive
                      ? hud.windX > 0
                        ? 'WIND →'
                        : '← WIND'
                      : hud.order.isVipDouble
                        ? 'VIP x2'
                        : hud.shift.shortName.toUpperCase()}
                </span>
              </div>

              <div className="px-3 py-2">
                {/* Row 1: Pad Name + Glowing LED Digital Countdown */}
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate font-display text-xs font-extrabold tracking-wide text-white max-w-[140px] sm:max-w-[165px]">
                      {activePrimaryPad.name}
                    </div>
                    <div className="truncate font-mono-tabular text-[10px] font-bold text-amber-200/80 max-w-[140px] sm:max-w-[165px]">
                      {hud.order.pizzaName}
                    </div>
                  </div>

                  <div className="border border-slate-700/90 bg-[#040813] px-2.5 py-1 text-right shrink-0">
                    <div
                      className={`font-mono-tabular text-xl font-black leading-none sm:text-2xl ${
                        timerCritical
                          ? 'led-red'
                          : timerWarning
                            ? 'led-amber'
                            : hud.order.phase === 'pickup'
                              ? 'text-slate-200'
                              : 'led-emerald'
                      }`}
                    >
                      {hud.order.phase === 'pickup'
                        ? `${hud.order.timeLimit}s`
                        : formatTimer(hud.order.timeRemaining)}
                    </div>
                  </div>
                </div>

                {/* Row 2: 3 Shuttle Lives + 5 Space-Yelp Stars */}
                <div className="mt-2 flex items-center justify-between gap-3 border-t border-white/12 pt-1.5">
                  <div className="flex items-center gap-1" title="Verbleibende Shuttles">
                    {Array.from({ length: hud.maxLives }, (_, i) => (
                      <ShuttleLifeIcon key={i} active={i < hud.lives} />
                    ))}
                  </div>

                  <div className="flex items-center gap-0.5" title="Space-Yelp Kundenbewertung">
                    {Array.from({ length: hud.maxStars }, (_, i) => {
                      const lit = i < hud.stars;
                      return (
                        <Star
                          key={i}
                          className={`h-4 w-4 ${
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

                {/* Row 3: Glowing LED Hull & Fuel Gauges */}
                <div className="mt-1.5 space-y-1 border-t border-white/12 pt-1.5">
                  <SegmentedGauge
                    label="RUMPF"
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
                      label="TANK"
                      value={hud.fuel}
                      fillClass={
                        hud.refueling
                          ? 'bg-sky-400 shadow-[0_0_6px_#38bdf8]'
                          : hud.fuel <= 20
                            ? 'bg-red-500 shadow-[0_0_6px_#ef4444]'
                            : hud.fuel <= 40
                              ? 'bg-amber-400'
                              : 'bg-sky-400'
                      }
                      statusText={hud.refueling ? `TANKEN ${hud.fuel}%` : `${hud.fuel}%`}
                    />
                  )}
                </div>

                {/* Garage Spare-Part Status Strip (only shown when damaged >=80% or part ordered/ready) */}
                {(hud.garageStatus !== 'none' || hud.hull <= 20) && (
                  <div
                    className={`mt-2 flex items-center justify-between border-t px-2 py-1 font-mono-tabular text-[10px] font-extrabold ${
                      hud.garageStatus === 'ready'
                        ? 'border-emerald-400/45 bg-emerald-950/55 text-emerald-200'
                        : hud.garageStatus === 'ordered'
                          ? 'border-amber-400/45 bg-amber-950/50 text-amber-200'
                          : 'border-sky-400/45 bg-sky-950/55 text-sky-200'
                    }`}
                  >
                    <span className="flex items-center gap-1">
                      <Wrench className="h-3.5 w-3.5" />
                      {hud.garageStatus === 'ready'
                        ? 'GAR: TEIL DA!'
                        : hud.garageStatus === 'ordered'
                          ? 'GAR: BESTELLT'
                          : 'GAR: TEIL ORDERN'}
                    </span>
                    <span>
                      {hud.garageStatus === 'ready'
                        ? 'REPARIEREN'
                        : hud.garageStatus === 'ordered'
                          ? `+${hud.deliveriesToNextShift} PIZZEN`
                          : '≥80% SCHADEN'}
                    </span>
                  </div>
                )}

                {/* Row 4: Space-Polizei Warnings Record (shown as soon as player has 1+ ticket) */}
                {hud.policeWarnings > 0 && (
                  <div className="mt-2 flex items-center justify-between border-t border-red-500/35 bg-red-950/45 px-2 py-1 font-mono-tabular text-[10px] font-extrabold text-red-200">
                    <span className="flex items-center gap-1">
                      <ShieldAlert className="h-3.5 w-3.5 text-red-400" />
                      VERWARNUNG {hud.policeWarnings}/{hud.maxPoliceWarnings}
                    </span>
                    <span className="text-red-300">-{hud.policeFines} Cr</span>
                  </div>
                )}
              </div>
            </div>

            {/* LIVE SPACE-POLIZEI PURSUIT ALERT VISOR (appears whenever cruiser chases you!) */}
            {hud.phase === 'playing' && hud.policeChasing && (
              <div className="arcade-frame-danger overflow-hidden">
                <div className="arcade-hazard-police h-2 w-full" />
                <div className="px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display flex items-center gap-1.5 text-xs font-black tracking-wider text-red-300">
                      <ShieldAlert className="h-4 w-4 text-sky-400" />
                      SPACE-POLIZEI JAGT DICH!
                    </span>
                    <span className="font-mono-tabular text-[10px] font-black text-amber-300">
                      {hud.policeTicketProgress > 0.05 ? 'STRAFZETTEL!' : 'ABHÄNGEN!'}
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
            )}

            {/* Compact Landing Approach Target-Lock Callout */}
            {hud.phase === 'playing' &&
              hud.padDirectlyBelowId !== null &&
              hud.landedPadId === null && (
                <div className="hud-visor border-emerald-400/75 px-3 py-1.5">
                  <div className="flex items-center justify-between gap-3 font-mono-tabular text-xs">
                    <span className="font-display font-black text-white">
                      ANFLUG {getPlatformById(hud.padDirectlyBelowId, platforms).code}
                    </span>
                    <span className="font-bold text-sky-300">{hud.altitudeToPad.toFixed(1)}m</span>
                    <span
                      className={`font-black ${
                        hud.safeLandingSpeed ? 'led-emerald' : 'led-amber'
                      }`}
                    >
                      {hud.safeLandingSpeed ? 'LANDUNG OK' : 'BREMSEN!'}
                    </span>
                  </div>
                </div>
              )}
          </div>

          {/* TOP-RIGHT GAME VISOR: Glowing LED Arcade Score + Tactical Orbital Radar Bezel (exact matching widths) */}
          <div className="pointer-events-none fixed right-2.5 top-2.5 z-20 flex w-[170px] flex-col items-stretch gap-2 sm:right-4 sm:top-3.5 sm:w-[198px]">
            <div className="hud-visor-amber hud-corners w-full px-3 py-2 text-right">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display text-[10px] font-black tracking-[0.18em] text-amber-400">
                  SCORE
                </span>
                <span className="font-mono-tabular led-amber text-2xl font-black leading-none sm:text-[28px]">
                  {String(hud.score).padStart(5, '0')}
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between gap-1 font-mono-tabular text-[10px] font-bold text-slate-200 whitespace-nowrap">
                <span className="text-sky-300">{hud.deliveries} PIZZEN</span>
                <span className="text-slate-600">|</span>
                <span className="text-slate-300">+{hud.deliveriesToNextShift} SCHICHT</span>
                {hud.streak >= 2 && (
                  <>
                    <span className="text-slate-600">|</span>
                    <span className="led-emerald font-black">x{hud.streak}</span>
                  </>
                )}
              </div>
            </div>

            {/* Tactical Orbital Sector Radar Bezel (exact width match to Score Visor) */}
            <div
              className={`hud-corners w-full overflow-hidden border-2 bg-[#060b16]/94 shadow-xl ${
                hud.policeChasing
                  ? 'border-red-500 shadow-[0_0_18px_rgba(239,68,68,0.4)]'
                  : 'border-sky-400/65'
              }`}
            >
              <div
                className={`px-2 py-0.5 text-center font-mono-tabular text-[9px] font-black tracking-[0.2em] ${
                  hud.policeChasing
                    ? 'bg-red-600 text-white'
                    : 'bg-sky-500/20 text-sky-300 border-b border-sky-400/35'
                }`}
              >
                {hud.policeChasing ? 'POLIZEI ALARM!' : 'RADAR · SEKTOR 07'}
              </div>
              <div className="aspect-square w-full">
                <canvas ref={canvas2DRef} className="block h-full w-full" />
              </div>
            </div>
          </div>

          {/* CENTER-TOP ARCADE RADIO DISPATCH STRIP */}
          {hud.banner && (
            <div className="pointer-events-none fixed left-1/2 top-3 z-20 -translate-x-1/2 max-w-[90vw]">
              <div
                className={`arcade-skew border-2 px-5 py-2 text-center shadow-[0_5px_0_rgba(0,0,0,0.85)] ${
                  hud.banner.kind === 'warning'
                    ? 'border-red-400 bg-[#1f0a12]/95 text-red-100'
                    : hud.banner.kind === 'delivery'
                      ? 'border-emerald-400 bg-[#081c16]/95 text-emerald-100'
                      : 'border-amber-400 bg-[#1a1308]/95 text-amber-100'
                }`}
              >
                <div className="arcade-unskew">
                  <div className="font-display text-xs font-black tracking-wider sm:text-sm whitespace-nowrap">
                    {hud.banner.title}
                  </div>
                  <div className="mt-0.5 font-mono-tabular text-[11px] text-slate-200 whitespace-nowrap">
                    {hud.banner.detail} ·{' '}
                    <span className="font-black text-white">{hud.banner.bonusText}</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Touch Controls for Mobile / Tablet (or when toggled on desktop) */}
      {hud.phase === 'playing' && showTouch && (
        <TouchControls
          inputRef={inputRef}
          liftSpool={hud.liftSpool}
          onUnlockAudio={unlockAudio}
        />
      )}

      {/* ARCADE OVERLAYS: Title, 5-Pizza Shift Upgrade, Luigi Abrechnung Game Over */}
      {hud.phase === 'title' && (
        <ArcadeTitleOverlay
          hud={hud}
          pickupPad={pickupPad}
          deliveryPad={deliveryPad}
          highscores={highscores}
          onStart={handleStartOrReset}
        />
      )}

      {hud.phase === 'paused' && (
        <ArcadePauseOverlay
          hud={hud}
          onResume={handleTogglePause}
          onRestart={handleStartOrReset}
          onReturnToMenu={handleReturnToMenu}
        />
      )}

      {hud.phase === 'upgrade' && (
        <ArcadeUpgradeOverlay
          hud={hud}
          onPickUpgrade={handlePickUpgrade}
          onReturnToMenu={handleReturnToMenu}
        />
      )}

      {hud.phase === 'gameover' && (
        <ArcadeGameOverOverlay
          hud={hud}
          highscores={highscores}
          onSaveHighscore={handleSaveHighscore}
          onRestart={handleStartOrReset}
          onReturnToMenu={handleReturnToMenu}
        />
      )}

      {/* Tactile Bottom Cockpit Instrument Switchbank (spring-bounce toggle via [H]) */}
      {showInGameHud && (
        <div className="fixed bottom-2.5 left-1/2 z-30 -translate-x-1/2 max-w-[96vw]">
          <div className="flex flex-col items-center">
            <button
              type="button"
              onClick={() => setDockCollapsed((v) => !v)}
              className={`console-tab-bounce flex items-center gap-1 border border-amber-400/45 bg-[#080e1d]/94 px-3 py-0.5 font-mono-tabular text-[10px] font-extrabold tracking-widest text-amber-300 hover:text-white whitespace-nowrap cursor-pointer ${
                dockCollapsed ? 'mb-0 translate-y-0.5' : 'mb-1.5 translate-y-0'
              }`}
            >
              <ChevronDown
                className={`console-chevron h-3.5 w-3.5 ${
                  dockCollapsed ? 'rotate-180' : 'rotate-0'
                }`}
              />
              <span>{dockCollapsed ? 'KONSOLE [H]' : 'EINKLAPPEN [H]'}</span>
            </button>

            <div
              aria-hidden={dockCollapsed}
              className={dockCollapsed ? 'console-drawer-closed' : 'console-drawer-open'}
            >
              <div className="hud-visor-amber flex flex-wrap items-center justify-center gap-1.5 px-2.5 py-2 sm:flex-nowrap sm:gap-2 sm:px-3">
                {/* First-Person Crane-Cab Cockpit / Chase Camera Rocker Switch */}
                <button
                  type="button"
                  tabIndex={dockCollapsed ? -1 : 0}
                  onClick={handleToggleCamera}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 font-mono-tabular text-[11px] font-extrabold tracking-wide whitespace-nowrap shrink-0 cursor-pointer ${
                    cameraMode === 'cockpit'
                      ? 'cockpit-switch-active-amber text-amber-200'
                      : 'cockpit-switch text-slate-200'
                  }`}
                  title="Kamera wechseln: Verfolger / Cockpit [C]"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>{cameraMode === 'cockpit' ? 'COCKPIT [C]' : 'VERFOLGER [C]'}</span>
                </button>

                {/* Hold-to-Look-Down through Crane Glass Floor */}
                {cameraMode === 'cockpit' && (
                  <button
                    type="button"
                    tabIndex={dockCollapsed ? -1 : 0}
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
                    className={`flex items-center gap-1 px-2.5 py-1.5 font-mono-tabular text-[11px] font-extrabold tracking-wide whitespace-nowrap shrink-0 cursor-pointer ${
                      lookDownActive
                        ? 'cockpit-switch-active-emerald text-emerald-200'
                        : 'cockpit-switch text-slate-200'
                    }`}
                    title="Gedrückt halten: senkrecht durch den Glasboden schauen [F]"
                  >
                    <span>BODENBLICK [F]</span>
                  </button>
                )}

                {/* Touch Controls Rocker Switch */}
                <button
                  type="button"
                  tabIndex={dockCollapsed ? -1 : 0}
                  onClick={() => setShowTouch((v) => !v)}
                  className={`flex items-center gap-1 px-2.5 py-1.5 font-mono-tabular text-[11px] font-extrabold whitespace-nowrap shrink-0 cursor-pointer ${
                    showTouch
                      ? 'cockpit-switch-active-amber text-amber-200'
                      : 'cockpit-switch text-slate-200'
                  }`}
                  title="Touch-Steuerung ein-/ausblenden"
                >
                  <Gamepad2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">TOUCH</span>
                </button>

                {/* Background Music Rocker Switch */}
                {musicState.ready && (
                  <button
                    type="button"
                    tabIndex={dockCollapsed ? -1 : 0}
                    onClick={handleToggleMusic}
                    className={`flex items-center gap-1 px-2.5 py-1.5 font-mono-tabular text-[11px] font-extrabold whitespace-nowrap shrink-0 cursor-pointer ${
                      musicState.playing
                        ? 'cockpit-switch-active-emerald text-emerald-200'
                        : 'cockpit-switch text-slate-200'
                    }`}
                    title={musicState.enabled ? 'Musik ausschalten' : 'Musik einschalten'}
                  >
                    <Music className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">
                      {musicState.enabled ? 'MUSIK AN' : 'MUSIK AUS'}
                    </span>
                  </button>
                )}

                {/* Audio Mute Switch */}
                <button
                  type="button"
                  tabIndex={dockCollapsed ? -1 : 0}
                  onClick={handleToggleMute}
                  className="cockpit-switch flex h-8 w-8 items-center justify-center text-slate-200 hover:text-amber-300 shrink-0 cursor-pointer"
                  aria-label={muted ? 'Ton einschalten' : 'Ton stummschalten'}
                  title={muted ? 'Ton einschalten' : 'Ton stummschalten'}
                >
                  {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                </button>

                {/* Pause Switch */}
                <button
                  type="button"
                  tabIndex={dockCollapsed ? -1 : 0}
                  onClick={handleTogglePause}
                  className={`flex h-8 w-8 items-center justify-center shrink-0 cursor-pointer ${
                    hud.phase === 'paused'
                      ? 'cockpit-switch-active-amber text-amber-200'
                      : 'cockpit-switch text-slate-200 hover:text-amber-300'
                  }`}
                  aria-label="Pause"
                  title="Pause [P / ESC]"
                >
                  <Pause className="h-3.5 w-3.5" />
                </button>

                {/* Restart Run Switch */}
                <button
                  type="button"
                  tabIndex={dockCollapsed ? -1 : 0}
                  onClick={handleStartOrReset}
                  className="cockpit-switch flex h-8 w-8 items-center justify-center text-slate-200 hover:text-amber-300 shrink-0 cursor-pointer"
                  aria-label="Neu starten"
                  title="Neu starten [R]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>

                {/* Return to Main Menu Switch */}
                <button
                  type="button"
                  tabIndex={dockCollapsed ? -1 : 0}
                  onClick={handleReturnToMenu}
                  className="cockpit-switch flex h-8 w-8 items-center justify-center text-slate-200 hover:text-amber-300 shrink-0 cursor-pointer"
                  aria-label="Hauptmenü"
                  title="Hauptmenü"
                >
                  <Home className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
