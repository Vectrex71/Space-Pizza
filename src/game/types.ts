import type { ShiftConfig, UpgradeOption } from './shifts';

export type ViewMode = '3d-pip' | 'split' | '2d-retro';

export type CameraMode = 'chase' | 'cockpit';

export type GamePhase = 'title' | 'playing' | 'paused' | 'upgrade' | 'wrecked' | 'gameover';

export type GameOverCause = 'none' | 'fired' | 'fleet_destroyed' | 'stranded_no_fuel';

export type FuelRescueStage = 'idle' | 'approaching' | 'refueling' | 'unaffordable' | 'departing';

export interface FuelRescueState {
  stage: FuelRescueStage;
  padId: number | null;
  canAfford: boolean;
  cost: number;
  timer: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  startX: number;
  startY: number;
  startZ: number;
  hoverX: number;
  hoverY: number;
  hoverZ: number;
  beaconPhase: number;
}

export type OrderPhase = 'pickup' | 'deliver';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface PlatformDef {
  id: number;
  code: string;
  name: string;
  x: number;
  y: number;
  z: number;
  baseX: number;
  baseY: number;
  baseZ: number;
  radius: number;
  isPizzeria?: boolean;
  isFuelStation?: boolean;
  isGarage?: boolean;
  hasFuelPump?: boolean;
  moveAxis?: 'x' | 'y';
  moveAmp?: number;
  moveSpeed?: number;
  movePhase?: number;
  vx?: number;
  vy?: number;
  accentColor: string;
}

export type GarageStatus = 'none' | 'ordered' | 'ready';

export interface GarageState {
  status: GarageStatus;
  /** Shift index when the ordered spare part arrives (next shift = +1) */
  readyAtShiftIndex: number;
  /** Guard so mechanic dialogue triggers once per landing on GAR */
  visitedThisLanding: boolean;
}

export type ObstacleKind = 'drone' | 'asteroid' | 'arch';

export interface ObstacleState {
  id: string;
  kind: ObstacleKind;
  x: number;
  y: number;
  z: number;
  baseX: number;
  baseY: number;
  baseZ: number;
  radius: number;
  /** For arch obstacles: half-widths of left/right pillars and top beam */
  archWidth?: number;
  archHeight?: number;
  /** Patrol axis & amplitude for moving drones */
  patrolAxis?: 'x' | 'y' | 'z' | 'orbit';
  patrolAmp: number;
  patrolSpeed: number;
  patrolPhase: number;
  rotY: number;
  rotX: number;
}

export interface MeteorState {
  id: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  active: boolean;
  rotX: number;
  rotY: number;
}

export type GoodieKind = 'tip' | 'fuel' | 'time' | 'repair';

export interface GoodieState {
  id: string;
  kind: GoodieKind;
  x: number;
  y: number;
  z: number;
  baseY: number;
  active: boolean;
  respawnTimer: number;
  bobPhase: number;
  rotY: number;
}

export type TrafficStyle = 'cab' | 'sedan' | 'van' | 'coupe';

export interface TrafficVehicleState {
  id: string;
  style: TrafficStyle;
  colorHex: number;
  x: number;
  y: number;
  z: number;
  baseY: number;
  axis: 'x' | 'z';
  dir: 1 | -1;
  speed: number;
  yaw: number;
  radius: number;
  bobPhase: number;
  /** Temporary angry spin/wobble & horn cooldown when bumped by player */
  wobbleTimer: number;
  hitCooldown: number;
}

export type PoliceBehavior = 'patrol' | 'chasing' | 'cooldown';

export interface PoliceState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  behavior: PoliceBehavior;
  chaseTimer: number;
  cooldownTimer: number;
  ticketProgress: number; // 0..1 while pulling up close to player
  sirenPhase: number;
}

export interface ShipUpgrades {
  brakeBoost: number;
  thermoBox: number;
  reinforcedHull: number;
  fuelSaver: number;
}

export interface PizzaOrder {
  orderNumber: number;
  pizzaName: string;
  pickupPadId: number;
  /** Primary remaining target pad ID (first entry of targetPadIds) */
  targetPadId: number;
  /** Remaining delivery pad IDs (1 for normal orders, 2 for VIP double orders) */
  targetPadIds: number[];
  /** Random customer portrait path (/Kunde01.jpg../Kunde12.jpg) assigned per target pad ID */
  customerPortraits: Record<number, string>;
  isVipDouble: boolean;
  isFragile: boolean;
  fragileIntact: boolean;
  phase: OrderPhase;
  distance: number;
  timeLimit: number;
  timeRemaining: number;
  timerStarted: boolean;
  baseReward: number;
}

export interface ShipState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Heading angle in radians (0 = facing -Z) */
  yaw: number;
  yawVel: number;
  /** Visual pitch/roll tilt driven by thrust */
  pitch: number;
  roll: number;
  /** Residual thrust spools (0..1) — keeps pushing briefly after release */
  liftSpool: number;
  forwardSpool: number;
  reverseSpool: number;
  downSpool: number;
  /** Turbo afterburner boost spool (0..1) triggered via Shift (burns extra fuel!) */
  boostSpool: number;
  /** Retractable landing gear state (0 = retracted, 1 = extended) */
  gearDeployed: boolean;
  gearAnim: number;
  /** Landed pad ID or null if airborne */
  landedPadId: number | null;
  /** Hull integrity 0..100 */
  hull: number;
  /** Fuel tank level 0..100 (active starting Shift 2) */
  fuel: number;
  /** True while actively refueling on a fuel-pump pad */
  refueling: boolean;
  /** Invulnerability timer after glancing bump */
  bumpCooldown: number;
  /** Loading/unloading timer while resting on pickup/target pad */
  dockProgress: number;
  /** Ground clearance below ship to nearest pad/floor */
  altitudeToPad: number;
  padDirectlyBelowId: number | null;
}

export interface InputState {
  lift: boolean;
  down: boolean;
  forward: boolean;
  reverse: boolean;
  turnLeft: boolean;
  turnRight: boolean;
  /** Shift key: short turbo boost (higher fuel consumption) */
  boost: boolean;
  /** Optional analog stick input (-1..1) from mobile virtual pad */
  analogForward: number;
  analogTurn: number;
}

export interface DeliveryBanner {
  id: number;
  title: string;
  detail: string;
  bonusText: string;
  titleEn?: string;
  detailEn?: string;
  bonusTextEn?: string;
  kind: 'delivery' | 'pickup' | 'warning';
  /** Optional character portrait image path (/KundeXX.jpg, /Koch.jpg, /Mechaniker.jpg, /Polizei.jpg, /Tankwart.jpg) */
  portrait?: string;
  expiresAt: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  score: number;
  deliveries: number;
  deliveriesToNextShift: number;
  streak: number;
  bestStreak: number;
  lives: number;
  maxLives: number;
  stars: number;
  maxStars: number;
  coldPizzas: number;
  crashes: number;
  totalTips: number;
  policeWarnings: number;
  maxPoliceWarnings: number;
  policeFines: number;
  policeChasing: boolean;
  policeTicketProgress: number;
  gameOverCause: GameOverCause;
  wreckTimer: number;
  hull: number;
  fuel: number;
  fuelEnabled: boolean;
  refueling: boolean;
  shift: ShiftConfig;
  upgrades: ShipUpgrades;
  pendingUpgrades: UpgradeOption[];
  windX: number;
  windGustActive: boolean;
  difficultyTier: number; // 1..5
  difficultyLabel: string;
  speedTotal: number;
  speedVertical: number;
  liftSpool: number;
  boostActive: boolean;
  gearDeployed: boolean;
  autoGear: boolean;
  landedPadId: number | null;
  padDirectlyBelowId: number | null;
  altitudeToPad: number;
  order: PizzaOrder;
  crashReason: string;
  banner: DeliveryBanner | null;
  safeLandingSpeed: boolean;
  /** 0..1 proximity to upper flight ceiling (drives progressive red top-screen glow) */
  ceilingDanger: number;
  /** 0..1 proximity to lower lethal red energy grid floor */
  floorDanger: number;
  garageStatus: GarageStatus;
  garageReadyShift: number;
}

export interface WorldState {
  phase: GamePhase;
  elapsed: number;
  ship: ShipState;
  platforms: PlatformDef[];
  obstacles: ObstacleState[];
  meteors: MeteorState[];
  traffic: TrafficVehicleState[];
  police: PoliceState;
  fuelRescue: FuelRescueState;
  goodies: GoodieState[];
  order: PizzaOrder;
  shift: ShiftConfig;
  startShiftOffset: number;
  garage: GarageState;
  upgrades: ShipUpgrades;
  pendingUpgrades: UpgradeOption[];
  windX: number;
  windZ: number;
  windGustActive: boolean;
  score: number;
  deliveries: number;
  streak: number;
  bestStreak: number;
  lives: number;
  maxLives: number;
  stars: number;
  maxStars: number;
  coldPizzas: number;
  crashes: number;
  totalTips: number;
  policeWarnings: number;
  maxPoliceWarnings: number;
  policeFines: number;
  gameOverCause: GameOverCause;
  wreckTimer: number;
  wreckOrigin: Vec3;
  /** Continuous dynamic difficulty 0.0 (calm) .. 1.0 (expert) */
  difficulty: number;
  autoGear: boolean;
  crashReason: string;
  banner: DeliveryBanner | null;
  /** World bounding box */
  bounds: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    minZ: number;
    maxZ: number;
  };
}
