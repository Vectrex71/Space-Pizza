import { pickRandomCustomerPortraits } from './portraits';
import type {
  GoodieKind,
  GoodieState,
  MeteorState,
  ObstacleState,
  PizzaOrder,
  PlatformDef,
  PoliceState,
  TrafficVehicleState,
} from './types';

export const WORLD_BOUNDS = {
  minX: -54,
  maxX: 54,
  minY: -4,
  maxY: 42,
  minZ: -54,
  maxZ: 54,
};

export const PLATFORMS: PlatformDef[] = [
  {
    id: 1,
    code: 'BASE',
    name: 'Pizzeria',
    x: 0,
    y: 4,
    z: 28,
    baseX: 0,
    baseY: 4,
    baseZ: 28,
    radius: 5.2,
    isPizzeria: true,
    accentColor: '#f2a93b',
  },
  {
    id: 7,
    code: 'P1',
    name: 'Kometen-Terrasse',
    x: -25,
    y: 8,
    z: 25,
    baseX: -25,
    baseY: 8,
    baseZ: 25,
    radius: 4.5,
    accentColor: '#fb923c',
  },
  {
    id: 2,
    code: 'P2',
    name: 'Satellit Alpha',
    x: -26,
    y: 12,
    z: 6,
    baseX: -26,
    baseY: 12,
    baseZ: 6,
    radius: 4.5,
    moveAxis: 'y',
    moveAmp: 3.2,
    moveSpeed: 0.55,
    movePhase: 0.4,
    accentColor: '#5cc8ff',
  },
  {
    id: 3,
    code: 'P3',
    name: 'Solar-Deck Ost',
    x: 28,
    y: 15,
    z: 4,
    baseX: 28,
    baseY: 15,
    baseZ: 4,
    radius: 4.5,
    accentColor: '#38d9a9',
  },
  {
    id: 4,
    code: 'P4',
    name: 'Astro-Werft Nord',
    x: -18,
    y: 23,
    z: -26,
    baseX: -18,
    baseY: 23,
    baseZ: -26,
    radius: 4.4,
    accentColor: '#d94b38',
  },
  {
    id: 5,
    code: 'P5',
    name: 'Funk-Turm Zenith',
    x: 22,
    y: 27,
    z: -28,
    baseX: 22,
    baseY: 27,
    baseZ: -28,
    radius: 4.2,
    moveAxis: 'x',
    moveAmp: 5.5,
    moveSpeed: 0.48,
    movePhase: 1.9,
    accentColor: '#f2a93b',
  },
  {
    id: 6,
    code: 'P6',
    name: 'Krater-Lounge Tief',
    x: 2,
    y: 7,
    z: -10,
    baseX: 2,
    baseY: 7,
    baseZ: -10,
    radius: 4.6,
    accentColor: '#5cc8ff',
  },
  {
    id: 8,
    code: 'TANK',
    name: 'Tankstelle',
    x: 27,
    y: 9,
    z: 24,
    baseX: 27,
    baseY: 9,
    baseZ: 24,
    radius: 4.8,
    isFuelStation: true,
    hasFuelPump: true,
    accentColor: '#ef4444',
  },
  {
    id: 9,
    code: 'GAR',
    name: 'Orbital-Garage',
    x: 32,
    y: 11,
    z: -13,
    baseX: 32,
    baseY: 11,
    baseZ: -13,
    radius: 4.8,
    isGarage: true,
    accentColor: '#38bdf8',
  },
];

export const PIZZA_MENU = [
  'Margherita Orbital',
  'Diavola Supernova',
  'Quattro Formaggi Zero-G',
  'Prosciutto Cometa',
  'Funghi Nebulosa',
  'Calzone Meteor',
  'Salami Hyperdrive',
  'Capricciosa Pulsar',
];

export function createInitialPlatforms(): PlatformDef[] {
  return PLATFORMS.map((p) => ({ ...p }));
}

export function createInitialMeteors(): MeteorState[] {
  return Array.from({ length: 4 }, (_, i) => ({
    id: `meteor-${i + 1}`,
    x: 0,
    y: -100,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    radius: 1.45,
    active: false,
    rotX: i * 0.7,
    rotY: i * 1.1,
  }));
}

/**
 * Fifth-Element inspired multi-level flying orbital traffic lanes cruising
 * between the landing platforms across 4 stacked sky-corridors.
 */
export function createInitialTraffic(): TrafficVehicleState[] {
  const lanes: Array<{
    id: string;
    style: TrafficVehicleState['style'];
    colorHex: number;
    x: number;
    y: number;
    z: number;
    axis: 'x' | 'z';
    dir: 1 | -1;
    speed: number;
  }> = [
    // Lane 1 (South-Mid Eastbound, y = 11.5, z = 16.5) — clear of BASE/P1 (z=25..28) & P2/P3 (z=4..6)
    { id: 'car-1', style: 'cab', colorHex: 0xf2b138, x: -38, y: 11.5, z: 16.5, axis: 'x', dir: 1, speed: 9.2 },
    { id: 'car-2', style: 'sedan', colorHex: 0xd94b38, x: -4, y: 11.5, z: 16.5, axis: 'x', dir: 1, speed: 9.2 },
    { id: 'car-3', style: 'van', colorHex: 0xe8e0d2, x: 30, y: 11.5, z: 16.5, axis: 'x', dir: 1, speed: 9.2 },

    // Lane 2 (Mid Counter-Westbound, y = 16.5, z = 12.5) — stacked directly above Lane 1!
    { id: 'car-4', style: 'coupe', colorHex: 0x38d9a9, x: 42, y: 16.5, z: 12.5, axis: 'x', dir: -1, speed: 11.4 },
    { id: 'car-5', style: 'cab', colorHex: 0xf2b138, x: 6, y: 16.5, z: 12.5, axis: 'x', dir: -1, speed: 11.4 },
    { id: 'car-6', style: 'sedan', colorHex: 0x5cc8ff, x: -30, y: 16.5, z: 12.5, axis: 'x', dir: -1, speed: 11.4 },

    // Lane 3 (North-Mid Eastbound Upper Skyway, y = 20.5, z = -18.5) — between P6 & P4/P5
    { id: 'car-7', style: 'coupe', colorHex: 0xe86f24, x: -44, y: 20.5, z: -18.5, axis: 'x', dir: 1, speed: 10.6 },
    { id: 'car-8', style: 'van', colorHex: 0x7a8ca8, x: -8, y: 20.5, z: -18.5, axis: 'x', dir: 1, speed: 10.6 },
    { id: 'car-9', style: 'cab', colorHex: 0xf2b138, x: 28, y: 20.5, z: -18.5, axis: 'x', dir: 1, speed: 10.6 },

    // Lane 4 (Cross-Sector Northbound Express, x = 12.5, y = 14.5)
    { id: 'car-10', style: 'sedan', colorHex: 0x38d9a9, x: 12.5, y: 14.5, z: 36, axis: 'z', dir: -1, speed: 10.0 },
    { id: 'car-11', style: 'coupe', colorHex: 0xd94b38, x: 12.5, y: 14.5, z: -14, axis: 'z', dir: -1, speed: 10.0 },
  ];

  return lanes.map((cfg, i) => ({
    ...cfg,
    baseY: cfg.y,
    yaw:
      cfg.axis === 'x'
        ? cfg.dir > 0
          ? -Math.PI / 2
          : Math.PI / 2
        : cfg.dir > 0
          ? Math.PI
          : 0,
    radius: cfg.style === 'van' ? 1.65 : 1.4,
    bobPhase: i * 1.13,
    wobbleTimer: 0,
    hitCooldown: 0,
  }));
}

export function createInitialPolice(): PoliceState {
  return {
    x: -24,
    y: 23,
    z: 18,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: -Math.PI / 2,
    pitch: 0,
    roll: 0,
    behavior: 'patrol',
    chaseTimer: 0,
    cooldownTimer: 0,
    ticketProgress: 0,
    sirenPhase: 0,
  };
}

export const GOODIE_SPAWN_SPOTS: ReadonlyArray<{ x: number; y: number; z: number }> = [
  { x: -13, y: 12.5, z: 24 },
  { x: 14, y: 12.0, z: 23 },
  { x: -12, y: 16.0, z: 4 },
  { x: 15, y: 17.5, z: 3 },
  { x: -7, y: 20.5, z: -13 },
  { x: 13, y: 22.0, z: -14 },
  { x: 2, y: 25.0, z: -25 },
  { x: -24, y: 18.5, z: -8 },
  { x: 25, y: 18.0, z: -6 },
  { x: 0, y: 15.0, z: 12 },
];

export function createInitialGoodies(): GoodieState[] {
  const kinds: GoodieKind[] = ['tip', 'fuel', 'time', 'repair'];
  const startSpotIndices = [0, 3, 5, 8];
  return kinds.map((kind, i) => {
    const spot = GOODIE_SPAWN_SPOTS[startSpotIndices[i]];
    return {
      id: `goodie-${i + 1}`,
      kind,
      x: spot.x,
      y: spot.y,
      z: spot.z,
      baseY: spot.y,
      active: true,
      respawnTimer: 0,
      bobPhase: i * 1.6,
      rotY: i * 0.9,
    };
  });
}

export function createInitialObstacles(): ObstacleState[] {
  return [
    // Patrolling cargo drones across flight corridors
    {
      id: 'drone-1',
      kind: 'drone',
      x: -10,
      y: 11,
      z: 14,
      baseX: -10,
      baseY: 11,
      baseZ: 14,
      radius: 1.7,
      patrolAxis: 'x',
      patrolAmp: 12,
      patrolSpeed: 0.72,
      patrolPhase: 0.2,
      rotY: 0,
      rotX: 0,
    },
    {
      id: 'drone-2',
      kind: 'drone',
      x: 14,
      y: 18,
      z: -6,
      baseX: 14,
      baseY: 18,
      baseZ: -6,
      radius: 1.7,
      patrolAxis: 'z',
      patrolAmp: 13,
      patrolSpeed: 0.85,
      patrolPhase: 1.7,
      rotY: 0,
      rotX: 0,
    },
    {
      id: 'drone-3',
      kind: 'drone',
      x: 0,
      y: 22,
      z: -19,
      baseX: 0,
      baseY: 22,
      baseZ: -19,
      radius: 1.7,
      patrolAxis: 'x',
      patrolAmp: 16,
      patrolSpeed: 0.92,
      patrolPhase: 3.1,
      rotY: 0,
      rotX: 0,
    },
    {
      id: 'drone-4',
      kind: 'drone',
      x: -18,
      y: 17,
      z: -9,
      baseX: -18,
      baseY: 17,
      baseZ: -9,
      radius: 1.65,
      patrolAxis: 'y',
      patrolAmp: 5.5,
      patrolSpeed: 0.95,
      patrolPhase: 0.9,
      rotY: 0,
      rotX: 0,
    },
    // Floating retro asteroids
    {
      id: 'rock-1',
      kind: 'asteroid',
      x: 13,
      y: 10,
      z: 16,
      baseX: 13,
      baseY: 10,
      baseZ: 16,
      radius: 2.3,
      patrolAxis: 'y',
      patrolAmp: 1.2,
      patrolSpeed: 0.45,
      patrolPhase: 0.5,
      rotY: 0.4,
      rotX: 0.2,
    },
    {
      id: 'rock-2',
      kind: 'asteroid',
      x: -14,
      y: 19,
      z: 15,
      baseX: -14,
      baseY: 19,
      baseZ: 15,
      radius: 2.6,
      patrolAxis: 'y',
      patrolAmp: 1.5,
      patrolSpeed: 0.38,
      patrolPhase: 2.1,
      rotY: 1.1,
      rotX: 0.5,
    },
    {
      id: 'rock-3',
      kind: 'asteroid',
      x: 16,
      y: 13,
      z: -19,
      baseX: 16,
      baseY: 13,
      baseZ: -19,
      radius: 2.5,
      patrolAxis: 'y',
      patrolAmp: 1.4,
      patrolSpeed: 0.5,
      patrolPhase: 4.0,
      rotY: 0.7,
      rotX: 0.9,
    },
    {
      id: 'rock-4',
      kind: 'asteroid',
      x: -30,
      y: 21,
      z: -12,
      baseX: -30,
      baseY: 21,
      baseZ: -12,
      radius: 2.8,
      patrolAxis: 'y',
      patrolAmp: 1.6,
      patrolSpeed: 0.42,
      patrolPhase: 1.3,
      rotY: 2.0,
      rotX: 0.3,
    },
  ];
}

export function getPlatformById(id: number, list: PlatformDef[] = PLATFORMS): PlatformDef {
  return list.find((p) => p.id === id) ?? list[0];
}

export function getPlatformHouseTransform(p: PlatformDef): {
  x: number;
  y: number;
  z: number;
  rotY: number;
  localX: number;
  localZ: number;
} {
  const houseAngle =
    p.id === 1
      ? 0
      : p.id === 7
        ? Math.PI * 0.78
        : p.id === 8
          ? Math.PI * 0.22
          : p.id === 9
            ? -Math.PI * 0.16
            : p.id === 2
              ? -Math.PI * 0.72
              : p.id === 3
                ? -Math.PI * 0.28
                : -Math.PI * 0.5;
  const localX = Math.cos(houseAngle) * (p.radius + 1.45);
  const localZ = Math.sin(houseAngle) * (p.radius + 1.45);
  const rotY = Math.atan2(-localX, -localZ);
  return {
    x: p.x + localX,
    y: p.y,
    z: p.z + localZ,
    rotY,
    localX,
    localZ,
  };
}

export function distanceBetweenPads(a: PlatformDef, b: PlatformDef): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * Generates a pizza delivery order with a distance- and climb-proportional timer.
 * From delivery 5+ (Shift 2+), unlocks VIP double-stop orders and Fragile Family Calzones.
 */
export function createPizzaOrder(
  orderNumber: number,
  currentPadId: number,
  difficulty: number,
  deliveries = 0,
  thermoBoxLevel = 0,
  alreadyLoadedOnStart = false,
  platformsList: PlatformDef[] = PLATFORMS,
  excludeTargetPadIds: number[] = []
): PizzaOrder {
  const baseName = PIZZA_MENU[(orderNumber - 1) % PIZZA_MENU.length];
  const thermoMult = 1 + thermoBoxLevel * 0.2;
  const excludedTargets = new Set<number>(excludeTargetPadIds);

  // Exclude dedicated Tankstelle & Garage from pizza pickup & delivery pools
  const servicePads = platformsList.filter((p) => !p.isFuelStation && !p.isGarage);
  const customerPads = servicePads.filter((p) => !p.isPizzeria);

  // Order 1 starts loaded at BASE to nearby platform P1; respawned loaded orders avoid repeating the previous target
  if (alreadyLoadedOnStart) {
    const pickup = getPlatformById(1, platformsList);
    let target = getPlatformById(7, platformsList);
    if (orderNumber > 1 && excludedTargets.size > 0) {
      const freshPool = customerPads.filter((p) => !excludedTargets.has(p.id));
      if (freshPool.length > 0) {
        freshPool.sort((a, b) => distanceBetweenPads(pickup, a) - distanceBetweenPads(pickup, b));
        const nearPool = freshPool.slice(0, Math.min(3, freshPool.length));
        target = nearPool[Math.floor(Math.random() * nearPool.length)];
      }
    }
    const dist = distanceBetweenPads(pickup, target);
    const climb = Math.max(0, target.y - pickup.y);
    const timeLimit = Math.round((14 + dist * 0.56 + climb * 0.45) * thermoMult);
    const [firstCustomerPortrait] = pickRandomCustomerPortraits(1);
    return {
      orderNumber,
      pizzaName: baseName,
      pickupPadId: 1,
      targetPadId: target.id,
      targetPadIds: [target.id],
      customerPortraits: { [target.id]: firstCustomerPortrait },
      isVipDouble: false,
      isFragile: false,
      fragileIntact: true,
      phase: 'deliver',
      distance: dist,
      timeLimit,
      timeRemaining: timeLimit,
      timerStarted: false,
      baseReward: 250,
    };
  }

  // Decide special order variants starting in Shift 2 (after 5 deliveries)
  const allowSpecials = deliveries >= 5;
  const roll = Math.random();
  const isVipDouble = allowSpecials && roll < 0.36;
  const isFragile = allowSpecials && !isVipDouble && roll < 0.68;

  const pizzaName = isVipDouble
    ? `VIP-Doppel: ${baseName}`
    : isFragile
      ? 'Familien-Calzone (Fragil)'
      : baseName;

  // Choose pickup pad
  let pickupPadId = 1;
  let phase: 'pickup' | 'deliver' = 'pickup';
  if (currentPadId === 1) {
    pickupPadId = 1;
    phase = 'deliver';
  } else {
    const otherPads = servicePads.filter((p) => p.id !== currentPadId);
    pickupPadId =
      Math.random() < 0.55
        ? 1
        : otherPads[Math.floor(Math.random() * otherPads.length)].id;
    phase = 'pickup';
  }

  const pickup = getPlatformById(pickupPadId, platformsList);
  // Never deliver to the pickup pad or any platform that was just delivered to in the previous order
  let targetCandidates = customerPads.filter(
    (p) => p.id !== pickupPadId && !excludedTargets.has(p.id)
  );
  if (targetCandidates.length === 0) {
    targetCandidates = customerPads.filter((p) => p.id !== pickupPadId);
  }
  targetCandidates.sort((a, b) => {
    const da = distanceBetweenPads(pickup, a);
    const db = distanceBetweenPads(pickup, b);
    return difficulty > 0.45 ? db - da : da - db;
  });

  const topPool = targetCandidates.slice(0, Math.max(2, Math.min(4, targetCandidates.length)));
  const firstTarget = topPool[Math.floor(Math.random() * topPool.length)];
  const targetPadIds: number[] = [firstTarget.id];

  let totalDist = distanceBetweenPads(pickup, firstTarget);
  let totalClimb = Math.max(0, firstTarget.y - pickup.y);

  if (isVipDouble) {
    const secondPool = targetCandidates.filter((p) => p.id !== firstTarget.id);
    if (secondPool.length > 0) {
      const secondTarget = secondPool[Math.floor(Math.random() * secondPool.length)];
      targetPadIds.push(secondTarget.id);
      totalDist += distanceBetweenPads(firstTarget, secondTarget);
      totalClimb += Math.max(0, secondTarget.y - firstTarget.y);
    }
  }

  const difficultyTighten = 1 - difficulty * 0.22;
  const baseSec = isVipDouble
    ? 17 + totalDist * 0.48 + totalClimb * 0.4
    : 12 + totalDist * 0.52 + totalClimb * 0.45;
  const timeLimit = Math.max(14, Math.round(baseSec * difficultyTighten * thermoMult));

  const baseReward = Math.round(
    (isVipDouble ? 360 : 230) + totalDist * 4.8 + difficulty * 190
  );

  const pickedPortraits = pickRandomCustomerPortraits(targetPadIds.length);
  const customerPortraits: Record<number, string> = {};
  targetPadIds.forEach((padId, idx) => {
    customerPortraits[padId] = pickedPortraits[idx] ?? '/Kunde01.jpg';
  });

  return {
    orderNumber,
    pizzaName,
    pickupPadId,
    targetPadId: targetPadIds[0],
    targetPadIds,
    customerPortraits,
    isVipDouble: targetPadIds.length > 1,
    isFragile,
    fragileIntact: true,
    phase,
    distance: totalDist,
    timeLimit,
    timeRemaining: timeLimit,
    timerStarted: false,
    baseReward,
  };
}
