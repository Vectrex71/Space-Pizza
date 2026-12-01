import {
  WORLD_BOUNDS,
  createInitialMeteors,
  createInitialObstacles,
  createInitialPlatforms,
  createInitialPolice,
  createInitialTraffic,
  createPizzaOrder,
  getPlatformById,
  getPlatformHouseTransform,
} from './levelData';
import {
  getShiftForDeliveries,
  pickUpgradeChoices,
  type UpgradeOption,
} from './shifts';
import type {
  HudSnapshot,
  InputState,
  ObstacleState,
  WorldState,
} from './types';

export interface PhysicsEvents {
  touchdown: boolean;
  pickup: boolean;
  delivered: boolean;
  shiftMilestone: boolean;
  refuelTick: boolean;
  bumpSeverity: number;
  crashed: boolean;
  wrecked: boolean;
  respawned: boolean;
  starLost: boolean;
  starGained: boolean;
  carBumped: boolean;
  policeTicket: boolean;
  gameOver: boolean;
  timeout: boolean;
  timerUrgent: boolean;
  gearAutoChanged: boolean;
  garageOrder: boolean;
  garageRepaired: boolean;
}

const SHIP_DECK_OFFSET_Y = 1.05; // Distance from ship origin to bottom of landing pads
const SAFE_LANDING_VY = 7.4;
const SAFE_LANDING_H_SPEED = 9.5;
const STARTING_LIVES = 3;
const STARTING_STARS = 5;
const MAX_POLICE_WARNINGS = 3;
const POLICE_FINE_AMOUNT = 150;
const WRECK_DURATION_SEC = 1.9;

const COLD_PIZZA_REVIEWS = [
  '„Kälter als der Pluto! Nie wieder!“',
  '„Der Käse ist zu Eis gefroren!“',
  '„Mein Mikrowellen-Reaktor streikt — 1 Stern!“',
  '„Die Salami klirrt wie Mondglas!“',
  '„Luigi, dein Bote parkt wohl im Nebel!“',
  '„Bestellt: Heiss. Geliefert: Tiefkühl!“',
];

let nextBannerId = 1;

export function createInitialWorld(autoGear = true): WorldState {
  const platforms = createInitialPlatforms();
  const startPad = getPlatformById(1, platforms);
  const initialShift = getShiftForDeliveries(0);
  return {
    phase: 'title',
    elapsed: 0,
    ship: {
      x: startPad.x,
      y: startPad.y + SHIP_DECK_OFFSET_Y,
      z: startPad.z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      yawVel: 0,
      pitch: 0,
      roll: 0,
      liftSpool: 0,
      forwardSpool: 0,
      reverseSpool: 0,
      downSpool: 0,
      gearDeployed: true,
      gearAnim: 1,
      landedPadId: startPad.id,
      hull: 100,
      fuel: 100,
      refueling: false,
      bumpCooldown: 0,
      dockProgress: 0,
      altitudeToPad: 0,
      padDirectlyBelowId: startPad.id,
    },
    platforms,
    obstacles: createInitialObstacles(),
    meteors: createInitialMeteors(),
    traffic: createInitialTraffic(),
    police: createInitialPolice(),
    order: createPizzaOrder(1, 1, 0, 0, 0, true, platforms),
    shift: initialShift,
    garage: {
      status: 'none',
      readyAtShiftIndex: 0,
      visitedThisLanding: false,
    },
    upgrades: {
      brakeBoost: 0,
      thermoBox: 0,
      reinforcedHull: 0,
      fuelSaver: 0,
    },
    pendingUpgrades: [],
    windX: 0,
    windZ: 0,
    windGustActive: false,
    score: 0,
    deliveries: 0,
    streak: 0,
    bestStreak: 0,
    lives: STARTING_LIVES,
    maxLives: STARTING_LIVES,
    stars: STARTING_STARS,
    maxStars: STARTING_STARS,
    coldPizzas: 0,
    crashes: 0,
    totalTips: 0,
    policeWarnings: 0,
    maxPoliceWarnings: MAX_POLICE_WARNINGS,
    policeFines: 0,
    gameOverCause: 'none',
    wreckTimer: 0,
    wreckOrigin: { x: startPad.x, y: startPad.y + SHIP_DECK_OFFSET_Y, z: startPad.z },
    difficulty: 0.08,
    autoGear,
    crashReason: '',
    banner: null,
    bounds: WORLD_BOUNDS,
  };
}

export function resetRun(world: WorldState, startImmediately = true): void {
  const fresh = createInitialWorld(world.autoGear);
  Object.assign(world, fresh);
  world.phase = startImmediately ? 'playing' : 'title';
  if (startImmediately) {
    const target = getPlatformById(world.order.targetPadId, world.platforms);
    world.banner = {
      id: nextBannerId++,
      title: `Bestellung #1: ${world.order.pizzaName}`,
      detail: `Abflug von BASE nach ${target.code} (${target.name})`,
      bonusText: `${world.order.timeLimit}s Lieferzeit`,
      kind: 'pickup',
      expiresAt: world.elapsed + 4.2,
    };
  }
}

export function applyUpgradeAndResume(
  world: WorldState,
  upgradeId: UpgradeOption['id']
): void {
  if (world.phase !== 'upgrade') return;
  world.upgrades[upgradeId] += 1;
  if (upgradeId === 'reinforcedHull') {
    world.ship.hull = 100;
  }
  if (upgradeId === 'thermoBox') {
    world.order.timeLimit = Math.round(world.order.timeLimit * 1.2);
    world.order.timeRemaining = world.order.timeLimit;
  }
  world.ship.fuel = 100;
  world.pendingUpgrades = [];
  world.phase = 'playing';

  const nextPadId =
    world.order.phase === 'pickup' ? world.order.pickupPadId : world.order.targetPadId;
  const nextPad = getPlatformById(nextPadId, world.platforms);
  const partReadyNote = world.garage.status === 'ready';
  world.banner = {
    id: nextBannerId++,
    title: partReadyNote
      ? `${world.shift.name} · Ersatzteil in GAR da!`
      : `${world.shift.name} aktiv!`,
    detail: partReadyNote
      ? `Dein Ersatzteil ist eingetroffen — ab zur Orbital-Garage (GAR)!`
      : world.order.phase === 'pickup'
        ? `Nächste Order: Abholung bei ${nextPad.code} (${nextPad.name})`
        : `Nächste Order: Direkt nach ${nextPad.code} (${nextPad.name})`,
    bonusText: partReadyNote
      ? 'Reparatur 100% bereit'
      : world.shift.fuelEnabled
        ? 'Tank voll · 100%'
        : 'Upgrade installiert',
    kind: 'delivery',
    expiresAt: world.elapsed + 5.2,
  };
}

export function getDifficultyTier(difficulty: number): { tier: number; label: string } {
  if (difficulty < 0.2) return { tier: 1, label: 'Stufe 1 · Ruhiger Orbit' };
  if (difficulty < 0.4) return { tier: 2, label: 'Stufe 2 · Feierabend-Rush' };
  if (difficulty < 0.62) return { tier: 3, label: 'Stufe 3 · Turbo-Kurier' };
  if (difficulty < 0.82) return { tier: 4, label: 'Stufe 4 · Schwerelos-Profi' };
  return { tier: 5, label: 'Stufe 5 · Hyper-Express' };
}

function updatePlatforms(world: WorldState, dt: number): void {
  for (const p of world.platforms) {
    const prevX = p.x;
    const prevY = p.y;
    if (world.shift.movingPads && p.moveAxis && p.moveAmp && p.moveSpeed) {
      const targetOffset =
        Math.sin(world.elapsed * p.moveSpeed + (p.movePhase ?? 0)) * p.moveAmp;
      const targetX = p.baseX + (p.moveAxis === 'x' ? targetOffset : 0);
      const targetY = p.baseY + (p.moveAxis === 'y' ? targetOffset : 0);
      const blend = Math.min(1, dt * 3.5);
      p.x += (targetX - p.x) * blend;
      p.y += (targetY - p.y) * blend;
    } else {
      const blend = Math.min(1, dt * 2.5);
      p.x += (p.baseX - p.x) * blend;
      p.y += (p.baseY - p.y) * blend;
    }

    // Carry landed ship smoothly along with the moving platform deck
    if (world.ship.landedPadId === p.id) {
      world.ship.x += p.x - prevX;
      world.ship.y += p.y - prevY;
    }
  }
}

function updateWind(world: WorldState, dt: number): void {
  if (!world.shift.windEnabled) {
    world.windX *= Math.exp(-3 * dt);
    if (Math.abs(world.windX) < 0.05) world.windX = 0;
    world.windZ = 0;
    world.windGustActive = false;
    return;
  }
  // 9.5s cycle: ~5s gust, ~4.5s calm; alternates left/right direction each cycle
  const cycleSec = 9.5;
  const cycleIndex = Math.floor(world.elapsed / cycleSec);
  const phase = (world.elapsed % cycleSec) / cycleSec;
  const dir = cycleIndex % 2 === 0 ? 1 : -1;
  let targetWind = 0;
  if (phase < 0.54) {
    const envelope = Math.sin((phase / 0.54) * Math.PI);
    targetWind = dir * envelope * 2.65;
  }
  world.windX += (targetWind - world.windX) * Math.min(1, dt * 4.2);
  world.windZ = 0;
  world.windGustActive = Math.abs(world.windX) > 0.65;
}

function updateMeteors(world: WorldState, dt: number): void {
  if (!world.shift.meteorsEnabled) {
    for (const m of world.meteors) {
      m.active = false;
    }
    return;
  }

  for (let i = 0; i < world.meteors.length; i++) {
    const m = world.meteors[i];
    if (!m.active) {
      // Staggered spawn chance so meteors feel rhythmic rather than overwhelming
      if (Math.random() < dt * (0.28 + i * 0.04)) {
        const fromLeft = Math.random() < 0.5;
        m.active = true;
        m.x = fromLeft ? -52 : 52;
        m.y = 22 + Math.random() * 17;
        m.z = -34 + Math.random() * 58;
        const speed = 11.5 + Math.random() * 4.5;
        m.vx = (fromLeft ? 1 : -1) * speed;
        m.vy = -(2.4 + Math.random() * 2.2);
        m.vz = (Math.random() - 0.5) * 4.2;
      }
      continue;
    }

    m.x += m.vx * dt;
    m.y += m.vy * dt;
    m.z += m.vz * dt;
    m.rotX += dt * 2.6;
    m.rotY += dt * 3.1;

    if (m.y < -6 || Math.abs(m.x) > 58 || Math.abs(m.z) > 58) {
      m.active = false;
    }
  }
}

function updateObstacles(world: WorldState, dt: number): void {
  // Obstacle patrol speed scales with dynamic difficulty
  const speedScale = 0.72 + world.difficulty * 0.95;
  for (const obs of world.obstacles) {
    if (obs.kind === 'asteroid') {
      obs.rotY += dt * 0.42;
      obs.rotX += dt * 0.24;
    }
    if (obs.patrolAmp > 0 && obs.patrolAxis) {
      const t = world.elapsed * obs.patrolSpeed * speedScale + obs.patrolPhase;
      const offset = Math.sin(t) * obs.patrolAmp;
      obs.x = obs.baseX + (obs.patrolAxis === 'x' ? offset : 0);
      obs.y = obs.baseY + (obs.patrolAxis === 'y' ? offset : 0);
      obs.z = obs.baseZ + (obs.patrolAxis === 'z' ? offset : 0);
      if (obs.kind === 'drone') {
        const dir = Math.cos(t);
        if (obs.patrolAxis === 'x') obs.rotY = dir >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        if (obs.patrolAxis === 'z') obs.rotY = dir >= 0 ? 0 : Math.PI;
      }
    }
  }
}

function checkArchCollision(
  sx: number,
  sy: number,
  sz: number,
  shipRadius: number,
  arch: ObstacleState
): { hit: boolean; nx: number; ny: number; nz: number } {
  const dx = sx - arch.x;
  const dy = sy - arch.y;
  const dz = sz - arch.z;
  const cos = Math.cos(-arch.rotY);
  const sin = Math.sin(-arch.rotY);
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;
  const ly = dy;

  const halfW = (arch.archWidth ?? 11) * 0.5;
  const halfH = (arch.archHeight ?? 8.5) * 0.5;
  const beamThick = 1.05 + shipRadius;

  if (Math.abs(lz) > beamThick) {
    return { hit: false, nx: 0, ny: 0, nz: 0 };
  }

  const inPillarY = ly >= -halfH - 1 && ly <= halfH + 1;
  const hitLeftPillar = inPillarY && Math.abs(lx + halfW) < beamThick;
  const hitRightPillar = inPillarY && Math.abs(lx - halfW) < beamThick;
  const hitTopBeam = Math.abs(lx) <= halfW + beamThick && Math.abs(ly - halfH) < beamThick;

  if (!hitLeftPillar && !hitRightPillar && !hitTopBeam) {
    return { hit: false, nx: 0, ny: 0, nz: 0 };
  }

  let nlx = 0;
  let nly = 0;
  let nlz = lz >= 0 ? 1 : -1;
  if (hitTopBeam && Math.abs(ly - halfH) < Math.abs(lz)) {
    nly = ly >= halfH ? 1 : -1;
    nlz = 0;
  } else if (hitLeftPillar || hitRightPillar) {
    nlx = hitLeftPillar ? (lx > -halfW ? 1 : -1) : (lx < halfW ? -1 : 1);
  }
  const wCos = Math.cos(arch.rotY);
  const wSin = Math.sin(arch.rotY);
  const nx = nlx * wCos - nlz * wSin;
  const nz = nlx * wSin + nlz * wCos;
  const len = Math.hypot(nx, nly, nz) || 1;
  return { hit: true, nx: nx / len, ny: nly / len, nz: nz / len };
}

function crackFragileIfNeeded(world: WorldState): void {
  if (world.order.isFragile && world.order.fragileIntact && world.order.phase === 'deliver') {
    world.order.fragileIntact = false;
    world.banner = {
      id: nextBannerId++,
      title: 'Calzone angeknackst!',
      detail: 'Der Fragil-Bonus (+180) ist verloren — liefere sie trotzdem ab!',
      bonusText: 'Ohne Bonus',
      kind: 'warning',
      expiresAt: world.elapsed + 2.8,
    };
  }
}

function triggerShipWreck(
  world: WorldState,
  reason: string,
  events: PhysicsEvents
): void {
  const { ship } = world;
  ship.hull = 0;
  ship.vx = 0;
  ship.vy = 0;
  ship.vz = 0;
  ship.liftSpool = 0;
  ship.forwardSpool = 0;
  ship.reverseSpool = 0;
  ship.downSpool = 0;
  ship.refueling = false;
  world.lives = Math.max(0, world.lives - 1);
  world.crashes += 1;
  world.streak = 0;
  world.difficulty = Math.max(0.06, world.difficulty - 0.1);
  world.wreckOrigin = { x: ship.x, y: ship.y, z: ship.z };
  world.wreckTimer = WRECK_DURATION_SEC;
  world.phase = 'wrecked';
  world.crashReason = reason;
  events.crashed = true;
  events.wrecked = true;

  world.banner = {
    id: nextBannerId++,
    title:
      world.lives > 0
        ? `Shuttle zerlegt! (${world.lives} ${world.lives === 1 ? 'Schiff' : 'Schiffe'} übrig)`
        : 'Letztes Shuttle zerstört!',
    detail: reason,
    bonusText: world.lives > 0 ? 'Ersatz-Shuttle startet auf BASE…' : 'Luigi ruft an…',
    kind: 'warning',
    expiresAt: world.elapsed + WRECK_DURATION_SEC + 0.4,
  };
}

function respawnShipAtPizzeria(world: WorldState, events: PhysicsEvents): void {
  const pizzeria = getPlatformById(1, world.platforms);
  const { ship } = world;
  ship.x = pizzeria.x;
  ship.y = pizzeria.y + SHIP_DECK_OFFSET_Y;
  ship.z = pizzeria.z;
  ship.vx = 0;
  ship.vy = 0;
  ship.vz = 0;
  ship.yaw = 0;
  ship.yawVel = 0;
  ship.pitch = 0;
  ship.roll = 0;
  ship.liftSpool = 0;
  ship.forwardSpool = 0;
  ship.reverseSpool = 0;
  ship.downSpool = 0;
  ship.gearDeployed = true;
  ship.gearAnim = 1;
  ship.landedPadId = pizzeria.id;
  ship.padDirectlyBelowId = pizzeria.id;
  ship.altitudeToPad = 0;
  ship.hull = 100;
  ship.fuel = 100;
  ship.refueling = false;
  ship.bumpCooldown = 1.2;
  ship.dockProgress = 0;

  // Fresh hot replacement pizza loaded right at Pizzeria Vesuvio
  const nextOrder = createPizzaOrder(
    world.order.orderNumber + 1,
    1,
    world.difficulty,
    world.deliveries,
    world.upgrades.thermoBox,
    true,
    world.platforms
  );
  world.order = nextOrder;
  world.phase = 'playing';
  events.respawned = true;

  const targetCodes = nextOrder.targetPadIds
    .map((id) => getPlatformById(id, world.platforms).code)
    .join(' + ');
  world.police.behavior = 'patrol';
  world.police.chaseTimer = 0;
  world.police.ticketProgress = 0;
  world.garage = {
    status: 'none',
    readyAtShiftIndex: 0,
    visitedThisLanding: false,
  };
  world.banner = {
    id: nextBannerId++,
    title: `Ersatz-Shuttle bereit auf BASE!`,
    detail: `Neue Pizza geladen: ${nextOrder.pizzaName} → ${targetCodes}`,
    bonusText: `${world.lives} ${world.lives === 1 ? 'Schiff' : 'Schiffe'} · ${world.stars}★`,
    kind: 'pickup',
    expiresAt: world.elapsed + 4.0,
  };
}

function updateTraffic(world: WorldState, dt: number): void {
  const b = world.bounds;
  for (const car of world.traffic) {
    if (car.hitCooldown > 0) car.hitCooldown = Math.max(0, car.hitCooldown - dt);
    if (car.wobbleTimer > 0) car.wobbleTimer = Math.max(0, car.wobbleTimer - dt);

    const step = car.speed * car.dir * dt;
    if (car.axis === 'x') {
      car.x += step;
      if (car.dir > 0 && car.x > b.maxX + 4) car.x = b.minX - 4;
      if (car.dir < 0 && car.x < b.minX - 4) car.x = b.maxX + 4;
    } else {
      car.z += step;
      if (car.dir > 0 && car.z > b.maxZ + 4) car.z = b.minZ - 4;
      if (car.dir < 0 && car.z < b.minZ - 4) car.z = b.maxZ + 4;
    }
    car.y = car.baseY + Math.sin(world.elapsed * 2.6 + car.bobPhase) * 0.28;
  }
}

function updatePolice(world: WorldState, dt: number, events: PhysicsEvents): void {
  const p = world.police;
  const ship = world.ship;

  if (p.behavior === 'chasing') {
    p.sirenPhase += dt * 11;
    p.chaseTimer -= dt;

    // Chase target hovers slightly above and behind/beside the player's shuttle
    const targetX = ship.x + Math.sin(world.elapsed * 1.4) * 2.8;
    const targetY = Math.min(world.bounds.maxY - 3, ship.y + 1.8);
    const targetZ = ship.z + Math.cos(world.elapsed * 1.4) * 2.8;

    const dx = targetX - p.x;
    const dy = targetY - p.y;
    const dz = targetZ - p.z;
    const distToTarget = Math.hypot(dx, dy, dz) || 1;
    const maxChaseSpeed = 16.2;
    const desiredSpeed = Math.min(maxChaseSpeed, distToTarget * 2.4 + 4.5);

    const desiredVx = (dx / distToTarget) * desiredSpeed;
    const desiredVy = (dy / distToTarget) * desiredSpeed;
    const desiredVz = (dz / distToTarget) * desiredSpeed;
    const steer = Math.min(1, dt * 4.2);
    p.vx += (desiredVx - p.vx) * steer;
    p.vy += (desiredVy - p.vy) * steer;
    p.vz += (desiredVz - p.vz) * steer;

    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;

    // Keep police cruiser oriented toward travel direction
    const hSpd = Math.hypot(p.vx, p.vz);
    if (hSpd > 0.4) {
      const targetYaw = Math.atan2(-p.vx, -p.vz);
      let diff = targetYaw - p.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      p.yaw += diff * Math.min(1, dt * 6.5);
      p.roll = Math.max(-0.35, Math.min(0.35, -diff * 0.45));
    }
    p.pitch = Math.max(-0.22, Math.min(0.22, p.vy * 0.03));

    // Check close-range lock to issue official Verwarnung & Busse!
    const distToShip = Math.hypot(ship.x - p.x, ship.y - p.y, ship.z - p.z);
    if (world.phase === 'playing' && distToShip < 7.4) {
      p.ticketProgress = Math.min(1, p.ticketProgress + dt * 0.85);
    } else {
      p.ticketProgress = Math.max(0, p.ticketProgress - dt * 0.35);
    }

    if (p.ticketProgress >= 1 && world.phase === 'playing') {
      p.ticketProgress = 0;
      p.behavior = 'cooldown';
      p.cooldownTimer = 5.5;
      p.chaseTimer = 0;
      world.policeWarnings += 1;
      world.policeFines += POLICE_FINE_AMOUNT;
      world.score = Math.max(0, world.score - POLICE_FINE_AMOUNT);
      events.policeTicket = true;

      if (world.policeWarnings >= world.maxPoliceWarnings) {
        world.phase = 'gameover';
        world.gameOverCause = 'fired';
        world.crashReason = `${world.policeWarnings} Polizei-Verwarnungen (${world.policeFines} Cr Busse) — Flugschein weg & gefeuert!`;
        events.gameOver = true;
      } else {
        world.banner = {
          id: nextBannerId++,
          title: `POLIZEI-VERWARNUNG ${world.policeWarnings}/${world.maxPoliceWarnings} · BUSSE -${POLICE_FINE_AMOUNT} Cr`,
          detail:
            world.policeWarnings === 2
              ? 'Letzte Warnung! Space-Polizei hat Pizzeria Vesuvio informiert!'
              : 'Rempler im Flugverkehr! Bei 3 Verwarnungen ist der Lappen weg!',
          bonusText: `Gesamtbusse ${world.policeFines} Cr`,
          kind: 'warning',
          expiresAt: world.elapsed + 5.2,
        };
      }
      return;
    }

    // Evaded police cleanly!
    if (p.chaseTimer <= 0 && world.phase === 'playing') {
      p.behavior = 'patrol';
      p.ticketProgress = 0;
      world.banner = {
        id: nextBannerId++,
        title: 'Space-Polizei abgehängt!',
        detail: 'Kein Strafzettel — nochmal Glück gehabt!',
        bonusText: 'Flugbahn frei',
        kind: 'delivery',
        expiresAt: world.elapsed + 3.4,
      };
    }
    return;
  }

  // Cooldown or idle high-orbit figure-8 patrol
  if (p.behavior === 'cooldown') {
    p.cooldownTimer -= dt;
    p.sirenPhase += dt * 4;
    if (p.cooldownTimer <= 0) {
      p.behavior = 'patrol';
    }
  } else {
    p.sirenPhase += dt * 2.2;
  }

  const t = world.elapsed * 0.24;
  const patrolX = Math.sin(t) * 32;
  const patrolY = 23 + Math.sin(t * 2) * 3.5;
  const patrolZ = Math.sin(t * 2) * 18;
  const dx = patrolX - p.x;
  const dy = patrolY - p.y;
  const dz = patrolZ - p.z;
  const dist = Math.hypot(dx, dy, dz) || 1;
  const patrolSpd = Math.min(11.5, dist * 1.4 + 3);
  const steer = Math.min(1, dt * 2.5);
  p.vx += ((dx / dist) * patrolSpd - p.vx) * steer;
  p.vy += ((dy / dist) * patrolSpd - p.vy) * steer;
  p.vz += ((dz / dist) * patrolSpd - p.vz) * steer;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.z += p.vz * dt;
  if (Math.hypot(p.vx, p.vz) > 0.3) {
    const targetYaw = Math.atan2(-p.vx, -p.vz);
    let diff = targetYaw - p.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    p.yaw += diff * Math.min(1, dt * 4.5);
    p.roll = Math.max(-0.25, Math.min(0.25, -diff * 0.3));
  }
  p.pitch *= Math.exp(-4 * dt);
  p.ticketProgress = 0;
}

export function stepWorld(
  world: WorldState,
  input: InputState,
  rawDt: number
): PhysicsEvents {
  const dt = Math.min(rawDt, 0.05);
  const events: PhysicsEvents = {
    touchdown: false,
    pickup: false,
    delivered: false,
    shiftMilestone: false,
    refuelTick: false,
    bumpSeverity: 0,
    crashed: false,
    wrecked: false,
    respawned: false,
    starLost: false,
    starGained: false,
    carBumped: false,
    policeTicket: false,
    gameOver: false,
    timeout: false,
    timerUrgent: false,
    gearAutoChanged: false,
    garageOrder: false,
    garageRepaired: false,
  };

  if (world.phase === 'upgrade' || world.phase === 'paused') {
    // Freeze world physics & timers cleanly during pause or shift upgrade selection
    world.ship.refueling = false;
    return events;
  }

  world.elapsed += dt;
  updatePlatforms(world, dt);
  updateObstacles(world, dt);
  updateTraffic(world, dt);
  updatePolice(world, dt, events);
  updateWind(world, dt);
  updateMeteors(world, dt);

  if (world.banner && world.elapsed > world.banner.expiresAt) {
    world.banner = null;
  }

  if (world.phase === 'wrecked') {
    world.wreckTimer = Math.max(0, world.wreckTimer - dt);
    world.ship.refueling = false;
    if (world.wreckTimer <= 0) {
      if (world.lives > 0) {
        respawnShipAtPizzeria(world, events);
      } else {
        world.phase = 'gameover';
        world.gameOverCause = 'fleet_destroyed';
        events.gameOver = true;
      }
    }
    return events;
  }

  if (world.phase !== 'playing') {
    const targetGear = world.ship.gearDeployed ? 1 : 0;
    world.ship.gearAnim += (targetGear - world.ship.gearAnim) * Math.min(1, dt * 8);
    world.ship.refueling = false;
    return events;
  }

  const ship = world.ship;
  if (ship.bumpCooldown > 0) {
    ship.bumpCooldown = Math.max(0, ship.bumpCooldown - dt);
  }

  // Upgrade & shift modifiers
  const brakeMult = 1 + world.upgrades.brakeBoost * 0.22;
  const hullResist = Math.pow(0.75, world.upgrades.reinforcedHull);
  const fuelBurnMult = Math.pow(0.75, world.upgrades.fuelSaver);

  const gravity = (5.3 + world.difficulty * 1.45) * world.shift.gravityMult;
  const liftPower = (11.4 + world.difficulty * 1.5) * brakeMult;
  const downPower = 5.4 * brakeMult;
  const horizPower = (10.6 + world.difficulty * 1.1) * brakeMult;
  const turnAccel = 4.6;
  const linearDrag = Math.max(0.05, (0.16 - world.difficulty * 0.055) * world.shift.dragMult);
  const yawDrag = 4.4;

  const spoolUpRate = 7.5;
  const spoolDownRate = Math.max(2.1, 3.1 - world.difficulty * 0.65);

  const outOfFuel = world.shift.fuelEnabled && ship.fuel <= 0.01;
  const forwardCmd = outOfFuel
    ? 0
    : Math.max(input.forward ? 1 : 0, Math.max(0, input.analogForward));
  const reverseCmd = outOfFuel
    ? 0
    : Math.max(input.reverse ? 1 : 0, Math.max(0, -input.analogForward));
  const turnCmd =
    (input.turnLeft ? 1 : 0) - (input.turnRight ? 1 : 0) - input.analogTurn;
  const liftCmd = outOfFuel ? 0 : input.lift ? 1 : 0;
  const downCmd = outOfFuel ? 0 : input.down ? 1 : 0;

  const updateSpool = (current: number, target: number) => {
    const rate = target > current ? spoolUpRate : spoolDownRate;
    const next = current + (target - current) * Math.min(1, dt * rate);
    return next < 0.005 && target === 0 ? 0 : next;
  };

  ship.liftSpool = updateSpool(ship.liftSpool, liftCmd);
  ship.downSpool = updateSpool(ship.downSpool, downCmd);
  ship.forwardSpool = updateSpool(ship.forwardSpool, forwardCmd);
  ship.reverseSpool = updateSpool(ship.reverseSpool, reverseCmd);

  // Determine which platform is directly underneath the ship
  let padBelow: typeof world.platforms[number] | null = null;
  let minAlt = 999;
  for (const p of world.platforms) {
    const hDist = Math.hypot(ship.x - p.x, ship.z - p.z);
    if (hDist <= p.radius + 0.55 && ship.y >= p.y - 0.5) {
      const alt = ship.y - (p.y + SHIP_DECK_OFFSET_Y);
      if (alt >= -0.4 && alt < minAlt) {
        minAlt = alt;
        padBelow = p;
      }
    }
  }
  ship.padDirectlyBelowId = padBelow ? padBelow.id : null;
  ship.altitudeToPad = padBelow ? Math.max(0, minAlt) : Math.max(0, ship.y - world.bounds.minY);

  // Always auto-deploy landing gear when approaching or hovering near any platform
  if (ship.landedPadId === null) {
    let nearAnyPad = Boolean(padBelow && minAlt < 10.5);
    if (!nearAnyPad) {
      for (const p of world.platforms) {
        const dH = Math.hypot(ship.x - p.x, ship.z - p.z);
        if (dH <= p.radius + 3.5 && ship.y >= p.y - 1 && ship.y <= p.y + 11) {
          nearAnyPad = true;
          break;
        }
      }
    }
    if (nearAnyPad !== ship.gearDeployed) {
      ship.gearDeployed = nearAnyPad;
      events.gearAutoChanged = true;
    }
  }

  const targetGearAnim = ship.gearDeployed ? 1 : 0;
  ship.gearAnim += (targetGearAnim - ship.gearAnim) * Math.min(1, dt * 7.5);

  // If landed on a platform — magnetic clamps hold ship firmly in place
  if (ship.landedPadId !== null) {
    const pad = getPlatformById(ship.landedPadId, world.platforms);
    const dxPad = ship.x - pad.x;
    const dzPad = ship.z - pad.z;
    const distFromCenter = Math.hypot(dxPad, dzPad);
    const maxRestRadius = Math.max(0.5, pad.radius - 1.35);
    if (distFromCenter > maxRestRadius) {
      const pull = Math.min(1, dt * 6);
      const targetX = pad.x + (dxPad / distFromCenter) * maxRestRadius;
      const targetZ = pad.z + (dzPad / distFromCenter) * maxRestRadius;
      ship.x += (targetX - ship.x) * pull;
      ship.z += (targetZ - ship.z) * pull;
    }
    ship.y = pad.y + SHIP_DECK_OFFSET_Y;
    ship.vx = 0;
    ship.vy = 0;
    ship.vz = 0;
    ship.forwardSpool = 0;
    ship.reverseSpool = 0;
    ship.downSpool = 0;
    ship.pitch *= Math.exp(-10 * dt);
    ship.roll *= Math.exp(-10 * dt);

    // Refueling on the dedicated Tankstelle (TANK) platform whenever fuel system is active
    if (world.shift.fuelEnabled && pad.hasFuelPump && ship.fuel < 99.9) {
      const refuelRate = 28 + world.upgrades.fuelSaver * 8;
      ship.fuel = Math.min(100, ship.fuel + refuelRate * dt);
      ship.refueling = true;
      events.refuelTick = true;
    } else {
      ship.refueling = false;
    }

    // Allow rotating on pad to line up takeoff
    ship.yawVel += turnCmd * turnAccel * 0.7 * dt;
    ship.yawVel *= Math.exp(-yawDrag * dt);
    ship.yaw += ship.yawVel * dt;

    // Liftoff only when player actively applies upward thrust (and has fuel if fuel active)
    if (liftCmd > 0.1 && ship.liftSpool > 0.35) {
      ship.landedPadId = null;
      ship.refueling = false;
      world.garage.visitedThisLanding = false;
      ship.vy = 2.2;
      ship.y += 0.18;
      if (!world.order.timerStarted && world.order.phase === 'deliver') {
        world.order.timerStarted = true;
      }
    } else {
      // Handle Orbital-Garage (GAR) mechanic dialogue, spare-part order (1 day = next shift), and repair!
      if (pad.isGarage) {
        const g = world.garage;
        const remPizzas = 5 - (world.deliveries % 5);
        if (g.status === 'ready') {
          ship.dockProgress += dt * 1.9;
          if (ship.dockProgress >= 1) {
            ship.dockProgress = 0;
            ship.hull = 100;
            g.status = 'none';
            g.readyAtShiftIndex = 0;
            g.visitedThisLanding = true;
            events.garageRepaired = true;
            world.banner = {
              id: nextBannerId++,
              title: 'GARAGE: SHUTTLE REPARIERT! 100%',
              detail: '„Ersatzteil verbaut — fliegt wieder wie am ersten Tag!“',
              bonusText: 'Rumpf 100%',
              kind: 'delivery',
              expiresAt: world.elapsed + 4.4,
            };
          }
        } else if (!g.visitedThisLanding) {
          g.visitedThisLanding = true;
          if (g.status === 'ordered') {
            world.banner = {
              id: nextBannerId++,
              title: 'MECHANIKER: TEIL NOCH UNTERWEGS!',
              detail: `„Ist erst morgen (Schicht ${g.readyAtShiftIndex}) da — halt noch durch!“`,
              bonusText: `Noch ${remPizzas} ${remPizzas === 1 ? 'Pizza' : 'Pizzen'}`,
              kind: 'warning',
              expiresAt: world.elapsed + 4.8,
            };
          } else if (ship.hull <= 20) {
            g.status = 'ordered';
            g.readyAtShiftIndex = world.shift.index + 1;
            events.garageOrder = true;
            world.banner = {
              id: nextBannerId++,
              title: 'MECHANIKER: ERSATZTEIL BESTELLT!',
              detail: '„Nie an Lager! Dauert 1 Tag — komm nächste Schicht wieder!“',
              bonusText: `Noch ${remPizzas} ${remPizzas === 1 ? 'Pizza' : 'Pizzen'}`,
              kind: 'pickup',
              expiresAt: world.elapsed + 5.2,
            };
          } else {
            const damagePct = Math.round(100 - ship.hull);
            world.banner = {
              id: nextBannerId++,
              title: 'MECHANIKER: „NOCH ZU GANZ!“',
              detail: '„Komm wieder, wenn dein Schiff mindestens 80% kaputt ist!“',
              bonusText: `Aktuell ${damagePct}% kaputt`,
              kind: 'warning',
              expiresAt: world.elapsed + 4.5,
            };
          }
        }
      }

      // Handle pickup or delivery docking progression
      const order = world.order;
      if (order.phase === 'pickup' && pad.id === order.pickupPadId) {
        ship.dockProgress += dt * 1.75;
        if (ship.dockProgress >= 1) {
          ship.dockProgress = 0;
          order.phase = 'deliver';
          order.timerStarted = true;
          events.pickup = true;
          const destNames = order.targetPadIds
            .map((id) => getPlatformById(id, world.platforms).code)
            .join(' + ');
          world.banner = {
            id: nextBannerId++,
            title: `Heisse Pizza geladen: ${order.pizzaName}`,
            detail: order.isVipDouble
              ? `VIP-Doppelziel: ${destNames} (Reihenfolge frei)`
              : `Ziel: ${destNames} (${getPlatformById(order.targetPadId, world.platforms).name})`,
            bonusText: order.isFragile
              ? `${Math.ceil(order.timeRemaining)}s · Fragil +180`
              : `${Math.ceil(order.timeRemaining)}s Zeitfenster`,
            kind: 'pickup',
            expiresAt: world.elapsed + 3.8,
          };
        }
      } else if (order.phase === 'deliver' && order.targetPadIds.includes(pad.id)) {
        ship.dockProgress += dt * 2.1;
        if (ship.dockProgress >= 1) {
          ship.dockProgress = 0;
          // Remove this delivered pad from remaining targets
          order.targetPadIds = order.targetPadIds.filter((id) => id !== pad.id);

          if (order.targetPadIds.length > 0) {
            // First stop of a VIP double order!
            order.targetPadId = order.targetPadIds[0];
            events.pickup = true;
            world.score += 180;
            const nextStop = getPlatformById(order.targetPadId, world.platforms);
            world.banner = {
              id: nextBannerId++,
              title: 'VIP-Stopp 1/2 geliefert! +180',
              detail: `Weiter zu ${nextStop.code} (${nextStop.name})`,
              bonusText: `${Math.ceil(order.timeRemaining)}s übrig`,
              kind: 'delivery',
              expiresAt: world.elapsed + 3.6,
            };
          } else {
            // Full delivery complete!
            events.delivered = true;
            world.deliveries += 1;
            world.streak += 1;
            if (world.streak > world.bestStreak) {
              world.bestStreak = world.streak;
            }

            const speedRatio = Math.max(0, Math.min(1, order.timeRemaining / order.timeLimit));
            const timeBonus = Math.round(order.timeRemaining * 14);
            const streakBonus = world.streak * 45;
            const tipMult = 1 + world.upgrades.thermoBox * 0.15;
            const tipBonus = speedRatio > 0.4 ? Math.round(120 * speedRatio * tipMult) : 0;
            const fragileBonus = order.isFragile && order.fragileIntact ? 180 : 0;
            const totalEarned =
              order.baseReward + timeBonus + streakBonus + tipBonus + fragileBonus;
            world.score += totalEarned;
            world.totalTips += tipBonus;

            // Win back +1 Star on a hot 3-delivery streak if below 5 stars!
            let recoveredStar = false;
            if (world.stars < world.maxStars && world.streak % 3 === 0) {
              world.stars = Math.min(world.maxStars, world.stars + 1);
              events.starGained = true;
              recoveredStar = true;
            }

            // Hull damage persists across deliveries so Orbital-Garage repairs actually matter!

            // Dynamic Difficulty scales UP on fast deliveries, eases gently on tight ones
            if (speedRatio > 0.48) {
              world.difficulty = Math.min(1, world.difficulty + 0.1 + (speedRatio - 0.48) * 0.13);
            } else if (speedRatio > 0.22) {
              world.difficulty = Math.min(1, world.difficulty + 0.042);
            } else {
              world.difficulty = Math.max(0.05, world.difficulty - 0.04);
            }

            const isShiftMilestone = world.deliveries % 5 === 0;
            if (isShiftMilestone) {
              const nextShift = getShiftForDeliveries(world.deliveries);
              world.shift = nextShift;
              // Next day / shift started: any spare part ordered at the Garage has now arrived!
              if (
                world.garage.status === 'ordered' &&
                nextShift.index >= world.garage.readyAtShiftIndex
              ) {
                world.garage.status = 'ready';
              }
              ship.fuel = 100;
              world.pendingUpgrades = pickUpgradeChoices(nextShift.index);
              world.order = createPizzaOrder(
                order.orderNumber + 1,
                pad.id,
                world.difficulty,
                world.deliveries,
                world.upgrades.thermoBox,
                false,
                world.platforms
              );
              world.phase = 'upgrade';
              events.shiftMilestone = true;
              return events;
            }

            const nextOrder = createPizzaOrder(
              order.orderNumber + 1,
              pad.id,
              world.difficulty,
              world.deliveries,
              world.upgrades.thermoBox,
              false,
              world.platforms
            );
            world.order = nextOrder;

            const nextPadLabel =
              nextOrder.phase === 'pickup'
                ? getPlatformById(nextOrder.pickupPadId, world.platforms).code
                : nextOrder.targetPadIds
                    .map((id) => getPlatformById(id, world.platforms).code)
                    .join(' + ');

            const bonusLabel = recoveredStar
              ? `★ +1 Stern zurück! (${world.stars}/5★)`
              : fragileBonus > 0
                ? `Fragil-Bonus +${fragileBonus}`
                : tipBonus > 0
                  ? `Heiss-Trinkgeld +${tipBonus}`
                  : `Serie x${world.streak}`;

            world.banner = {
              id: nextBannerId++,
              title: recoveredStar
                ? `★★★★★ Top-Bewertung! +${totalEarned}`
                : `Geliefert! +${totalEarned} Punkte`,
              detail:
                nextOrder.phase === 'pickup'
                  ? `Neue Order #${nextOrder.orderNumber}: Abholung bei ${nextPadLabel}`
                  : `Neue Order #${nextOrder.orderNumber}: Direkt nach ${nextPadLabel}`,
              bonusText: bonusLabel,
              kind: 'delivery',
              expiresAt: world.elapsed + 4.4,
            };
          }
        }
      } else if (!pad.isGarage) {
        ship.dockProgress = 0;
      }
    }
  } else {
    // Airborne Newtonian flight simulation
    ship.dockProgress = 0;
    ship.refueling = false;
    world.garage.visitedThisLanding = false;

    if (!world.order.timerStarted && world.order.phase === 'deliver') {
      world.order.timerStarted = true;
    }

    // Consume fuel while firing engines (starting Shift 2)
    if (world.shift.fuelEnabled) {
      const burn =
        (ship.liftSpool * 2.4 +
          (ship.forwardSpool + ship.reverseSpool) * 1.45 +
          ship.downSpool * 0.9) *
        fuelBurnMult;
      const prevFuel = ship.fuel;
      ship.fuel = Math.max(0, ship.fuel - burn * dt);
      if (prevFuel > 18 && ship.fuel <= 18) {
        world.banner = {
          id: nextBannerId++,
          title: 'Treibstoff knapp!',
          detail: 'Flieg zur Tankstelle (TANK)!',
          bonusText: `${Math.round(ship.fuel)}% Tank`,
          kind: 'warning',
          expiresAt: world.elapsed + 3.2,
        };
      }
    }

    // Yaw rotation with angular inertia
    ship.yawVel += turnCmd * turnAccel * dt;
    ship.yawVel *= Math.exp(-yawDrag * dt);
    ship.yaw += ship.yawVel * dt;

    // Forward unit vector in world XZ plane (yaw = 0 faces -Z)
    const fwdX = -Math.sin(ship.yaw);
    const fwdZ = -Math.cos(ship.yaw);

    // Apply horizontal thrust + solar wind gust
    const netHorizThrust = (ship.forwardSpool - ship.reverseSpool) * horizPower;
    ship.vx += (fwdX * netHorizThrust + world.windX) * dt;
    ship.vz += (fwdZ * netHorizThrust + world.windZ) * dt;

    // Upper altitude ceiling: smooth progressive thrust fade & vertical braking (no hard invisible bounce!)
    const b = world.bounds;
    const margin = 1.6;
    const ceilingWarnStart = b.maxY - 10; // y = 32 (clear of highest pad P5 at y = 27)
    const ceilingHardMax = b.maxY - 1.2; // y = 40.8
    const ceilingRatio = Math.max(
      0,
      Math.min(1, (ship.y - ceilingWarnStart) / (ceilingHardMax - ceilingWarnStart))
    );
    const effectiveLiftPower = liftPower * (1 - Math.pow(ceilingRatio, 1.35) * 0.72);

    // Apply vertical lift, downward thruster, and shift-scaled gravity
    const netVertAccel = ship.liftSpool * effectiveLiftPower - ship.downSpool * downPower - gravity;
    ship.vy += netVertAccel * dt;

    // Progressive upward vertical braking inside the upper ceiling zone
    if (ceilingRatio > 0 && ship.vy > 0) {
      const ceilingBrake = Math.pow(ceilingRatio, 1.45) * 9.5;
      ship.vy *= Math.exp(-ceilingBrake * dt);
      const maxClimbAtAlt = Math.max(0, (1 - ceilingRatio) * 14);
      if (ship.vy > maxClimbAtAlt) {
        ship.vy += (maxClimbAtAlt - ship.vy) * Math.min(1, dt * 8);
      }
    }

    // Subtle space drag
    const dragFactor = Math.exp(-linearDrag * dt);
    ship.vx *= dragFactor;
    ship.vz *= dragFactor;
    ship.vy *= Math.exp(-0.07 * dt);

    const maxH = 19.5;
    const hSpeed = Math.hypot(ship.vx, ship.vz);
    if (hSpeed > maxH) {
      const s = maxH / hSpeed;
      ship.vx *= s;
      ship.vz *= s;
    }
    ship.vy = Math.max(-16, Math.min(14, ship.vy));

    const prevY = ship.y;
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    ship.z += ship.vz * dt;

    const targetPitch = (ship.reverseSpool - ship.forwardSpool) * 0.24;
    const targetRoll = turnCmd * 0.28;
    ship.pitch += (targetPitch - ship.pitch) * Math.min(1, dt * 6);
    ship.roll += (targetRoll - ship.roll) * Math.min(1, dt * 6);

    // Arena horizontal soft-barrier rebounds
    if (ship.x < b.minX + margin) {
      ship.x = b.minX + margin;
      ship.vx = Math.abs(ship.vx) * 0.45;
    } else if (ship.x > b.maxX - margin) {
      ship.x = b.maxX - margin;
      ship.vx = -Math.abs(ship.vx) * 0.45;
    }
    if (ship.z < b.minZ + margin) {
      ship.z = b.minZ + margin;
      ship.vz = Math.abs(ship.vz) * 0.45;
    } else if (ship.z > b.maxZ - margin) {
      ship.z = b.maxZ - margin;
      ship.vz = -Math.abs(ship.vz) * 0.45;
    }
    // Soft altitude cap: stop upward climb cleanly without bouncing off an invisible wall
    if (ship.y >= ceilingHardMax) {
      ship.y = ceilingHardMax;
      if (ship.vy > 0) ship.vy = 0;
    }
    if (ship.y < b.minY) {
      triggerShipWreck(
        world,
        outOfFuel
          ? 'Treibstoff leer — ins rote Gefahrenfeld gestürzt!'
          : 'Ins rote Gefahrenfeld am Sektorboden gestürzt!',
        events
      );
      return events;
    }

    // Subtle magnetic deck brake when hovering close over a pad
    if (padBelow && minAlt < 2.2 && forwardCmd === 0 && reverseCmd === 0) {
      const clampBrake = Math.exp(-3.4 * dt);
      ship.vx *= clampBrake;
      ship.vz *= clampBrake;
    }

    // Platform houses ("Häuschen") collision check
    for (const p of world.platforms) {
      const h = getPlatformHouseTransform(p);
      const dx = ship.x - h.x;
      const dy = ship.y - h.y;
      const dz = ship.z - h.z;
      const cos = Math.cos(-h.rotY);
      const sin = Math.sin(-h.rotY);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      const ly = dy;

      const shipRad = 0.95;
      const centerZ = -0.35;
      const halfX = 1.48 + shipRad;
      const halfZ = 1.12 + shipRad;
      const minY = -0.5;
      const maxY = 3.15 + shipRad * 0.6;
      const relZ = lz - centerZ;

      if (Math.abs(lx) < halfX && Math.abs(relZ) < halfZ && ly >= minY && ly <= maxY) {
        const penX = halfX - Math.abs(lx);
        const penZ = halfZ - Math.abs(relZ);
        const penY = maxY - ly;

        let nlx = 0;
        let nly = 0;
        let nlz = 0;
        let pushDist = 0;

        if (penY <= penX && penY <= penZ && ly > 1.8) {
          nly = 1;
          pushDist = penY + 0.15;
        } else if (penX < penZ) {
          nlx = lx >= 0 ? 1 : -1;
          pushDist = penX + 0.15;
        } else {
          nlz = relZ >= 0 ? 1 : -1;
          pushDist = penZ + 0.15;
        }

        const wCos = Math.cos(h.rotY);
        const wSin = Math.sin(h.rotY);
        const wx = nlx * wCos - nlz * wSin;
        const wz = nlx * wSin + nlz * wCos;

        ship.x += wx * pushDist;
        ship.y += nly * pushDist;
        ship.z += wz * pushDist;

        const impactSpeed = Math.hypot(ship.vx, ship.vy, ship.vz);
        ship.vx = wx * Math.max(2.6, Math.min(5.2, impactSpeed * 0.55));
        ship.vy = nly > 0 ? Math.max(2.4, Math.abs(ship.vy) * 0.45) : Math.max(0.6, ship.vy * 0.5);
        ship.vz = wz * Math.max(2.6, Math.min(5.2, impactSpeed * 0.55));
        ship.forwardSpool *= 0.25;
        ship.reverseSpool *= 0.25;

        if (ship.bumpCooldown <= 0) {
          const rawDmg = Math.min(18, Math.max(8, Math.round(impactSpeed * 1.4)));
          const dmg = Math.max(4, Math.round(rawDmg * hullResist));
          ship.hull = Math.max(0, ship.hull - dmg);
          ship.bumpCooldown = 0.85;
          events.bumpSeverity = Math.min(1, dmg / 24);
          crackFragileIfNeeded(world);
          if (ship.hull <= 0) {
            triggerShipWreck(world, `In das Häuschen auf ${p.code} (${p.name}) geprallt!`, events);
            return events;
          } else if (!world.order.isFragile) {
            world.banner = {
              id: nextBannerId++,
              title: `Häuschen auf ${p.code} gestreift!`,
              detail: `Rumpfschaden -${dmg}% · Etwas Abstand zum Haus halten`,
              bonusText: `Rumpf ${ship.hull}%`,
              kind: 'warning',
              expiresAt: world.elapsed + 2.2,
            };
          }
        }
        break;
      }
    }

    // Platform collision & forgiving magnetic landing check
    for (const p of world.platforms) {
      const hDist = Math.hypot(ship.x - p.x, ship.z - p.z);
      const deckY = p.y + SHIP_DECK_OFFSET_Y;

      if (
        hDist <= p.radius + 0.45 &&
        prevY >= deckY - 1.15 &&
        ship.y <= deckY + 0.14 &&
        ship.vy <= 1.1
      ) {
        const impactVy = Math.abs(Math.min(0, ship.vy));
        const impactH = Math.hypot(ship.vx, ship.vz);

        ship.gearDeployed = true;

        if (impactVy <= SAFE_LANDING_VY && impactH <= SAFE_LANDING_H_SPEED) {
          ship.y = deckY;
          ship.vx = 0;
          ship.vy = 0;
          ship.vz = 0;
          ship.liftSpool = 0;
          ship.forwardSpool = 0;
          ship.reverseSpool = 0;
          ship.downSpool = 0;
          ship.landedPadId = p.id;
          events.touchdown = true;
          break;
        } else {
          const excess =
            Math.max(0, impactVy - SAFE_LANDING_VY) * 2.4 +
            Math.max(0, impactH - SAFE_LANDING_H_SPEED) * 1.6;
          const rawDmg = Math.min(18, Math.max(6, Math.round(6 + excess)));
          const damage = Math.max(4, Math.round(rawDmg * hullResist));

          ship.y = deckY + 0.14;
          ship.vy = Math.max(1.2, Math.min(2.4, impactVy * 0.22));
          ship.vx *= 0.18;
          ship.vz *= 0.18;
          ship.forwardSpool *= 0.15;
          ship.reverseSpool *= 0.15;

          if (ship.bumpCooldown <= 0) {
            ship.hull = Math.max(0, ship.hull - damage);
            ship.bumpCooldown = 0.85;
            events.bumpSeverity = Math.min(1, damage / 25);
            crackFragileIfNeeded(world);
            if (ship.hull <= 0) {
              triggerShipWreck(
                world,
                'Zu hart aufgesetzt! Bremse die Sinkgeschwindigkeit mit Schub ab.',
                events
              );
              return events;
            } else if (!world.order.isFragile) {
              world.banner = {
                id: nextBannerId++,
                title: 'Etwas zu schnell aufgesetzt!',
                detail: `Rumpfschaden -${damage}% · Kurz Gegenschub geben`,
                bonusText: `Rumpf ${ship.hull}%`,
                kind: 'warning',
                expiresAt: world.elapsed + 2.0,
              };
            }
          }
          break;
        }
      }

      // Underside / side bump of platform structure
      if (hDist <= p.radius + 0.95 && ship.y < deckY - 0.85 && ship.y > p.y - 2.2) {
        const pushX = (ship.x - p.x) / (hDist || 1);
        const pushZ = (ship.z - p.z) / (hDist || 1);
        if (ship.y < p.y - 0.8) {
          ship.y = p.y - 2.25;
          ship.vy = -Math.max(1.8, Math.abs(ship.vy) * 0.45);
        } else {
          ship.x = p.x + pushX * (p.radius + 1.05);
          ship.z = p.z + pushZ * (p.radius + 1.05);
          ship.vx = pushX * 2.8;
          ship.vz = pushZ * 2.8;
        }
        if (ship.bumpCooldown <= 0) {
          const dmg = Math.max(4, Math.round(8 * hullResist));
          ship.hull = Math.max(0, ship.hull - dmg);
          ship.bumpCooldown = 0.85;
          events.bumpSeverity = 0.4;
          crackFragileIfNeeded(world);
          if (ship.hull <= 0) {
            triggerShipWreck(world, 'Kollision mit der Plattform-Unterkonstruktion!', events);
            return events;
          }
        }
      }
    }

    // Obstacle collisions (drones, asteroids, arch beams)
    const shipRadius = 1.25;
    for (const obs of world.obstacles) {
      if (obs.kind === 'arch') {
        const archHit = checkArchCollision(ship.x, ship.y, ship.z, shipRadius, obs);
        if (archHit.hit) {
          ship.x += archHit.nx * 0.5;
          ship.y += archHit.ny * 0.5;
          ship.z += archHit.nz * 0.5;
          ship.vx = archHit.nx * 4.5;
          ship.vy = archHit.ny * 4.0 + 1.0;
          ship.vz = archHit.nz * 4.5;
          if (ship.bumpCooldown <= 0) {
            const dmg = Math.max(6, Math.round(20 * hullResist));
            ship.hull = Math.max(0, ship.hull - dmg);
            ship.bumpCooldown = 0.6;
            events.bumpSeverity = 0.7;
            crackFragileIfNeeded(world);
            if (ship.hull <= 0) {
              triggerShipWreck(world, 'Mit einem Orbital-Träger kollidiert!', events);
              return events;
            }
          }
        }
      } else {
        const dx = ship.x - obs.x;
        const dy = ship.y - obs.y;
        const dz = ship.z - obs.z;
        const dist = Math.hypot(dx, dy, dz);
        const minDist = shipRadius + obs.radius;
        if (dist < minDist) {
          const nx = dx / (dist || 1);
          const ny = dy / (dist || 1);
          const nz = dz / (dist || 1);
          const overlap = minDist - dist;
          ship.x += nx * (overlap + 0.2);
          ship.y += ny * (overlap + 0.2);
          ship.z += nz * (overlap + 0.2);
          ship.vx = nx * 5.2;
          ship.vy = ny * 4.2 + 1.2;
          ship.vz = nz * 5.2;
          if (ship.bumpCooldown <= 0) {
            const rawDmg = obs.kind === 'drone' ? 22 : 18;
            const dmg = Math.max(5, Math.round(rawDmg * hullResist));
            ship.hull = Math.max(0, ship.hull - dmg);
            ship.bumpCooldown = 0.65;
            events.bumpSeverity = 0.8;
            crackFragileIfNeeded(world);
            if (ship.hull <= 0) {
              triggerShipWreck(
                world,
                obs.kind === 'drone'
                  ? 'Von einer Fracht-Drohne gerammt!'
                  : 'Mit einem Asteroiden kollidiert!',
                events
              );
              return events;
            }
          }
        }
      }
    }

    // Meteor collisions (Night Shift / Shift 4+)
    for (const m of world.meteors) {
      if (!m.active) continue;
      const dx = ship.x - m.x;
      const dy = ship.y - m.y;
      const dz = ship.z - m.z;
      const dist = Math.hypot(dx, dy, dz);
      const minDist = shipRadius + m.radius;
      if (dist < minDist) {
        const nx = dx / (dist || 1);
        const ny = dy / (dist || 1);
        const nz = dz / (dist || 1);
        ship.x += nx * (minDist - dist + 0.35);
        ship.y += ny * (minDist - dist + 0.35);
        ship.z += nz * (minDist - dist + 0.35);
        ship.vx = nx * 6.0;
        ship.vy = ny * 4.5 + 1.4;
        ship.vz = nz * 6.0;
        m.active = false;
        if (ship.bumpCooldown <= 0) {
          const dmg = Math.max(6, Math.round(22 * hullResist));
          ship.hull = Math.max(0, ship.hull - dmg);
          ship.bumpCooldown = 0.7;
          events.bumpSeverity = 0.9;
          crackFragileIfNeeded(world);
          if (ship.hull <= 0) {
            triggerShipWreck(world, 'Von einem glühenden Meteoriten getroffen!', events);
            return events;
          } else {
            world.banner = {
              id: nextBannerId++,
              title: 'Meteoriten-Treffer!',
              detail: `Rumpfschaden -${dmg}%`,
              bonusText: `Rumpf ${ship.hull}%`,
              kind: 'warning',
              expiresAt: world.elapsed + 2.2,
            };
          }
        }
      }
    }

    // Fifth-Element Flying Traffic Car bumps -> Car honks & wobbles + Space-Polizei starts pursuit!
    for (const car of world.traffic) {
      if (car.hitCooldown > 0) continue;
      const dx = ship.x - car.x;
      const dy = ship.y - car.y;
      const dz = ship.z - car.z;
      const dist = Math.hypot(dx, dy, dz);
      const minDist = shipRadius + car.radius;
      if (dist < minDist) {
        const nx = dx / (dist || 1);
        const ny = dy / (dist || 1);
        const nz = dz / (dist || 1);
        const overlap = minDist - dist;
        ship.x += nx * (overlap + 0.35);
        ship.y += ny * (overlap + 0.35);
        ship.z += nz * (overlap + 0.35);
        ship.vx = nx * 4.8;
        ship.vy = ny * 3.2 + 1.0;
        ship.vz = nz * 4.8;

        car.wobbleTimer = 1.6;
        car.hitCooldown = 1.4;
        events.carBumped = true;
        events.bumpSeverity = Math.max(events.bumpSeverity, 0.45);
        crackFragileIfNeeded(world);

        if (ship.bumpCooldown <= 0) {
          const dmg = Math.max(3, Math.round(7 * hullResist));
          ship.hull = Math.max(0, ship.hull - dmg);
          ship.bumpCooldown = 0.65;
          if (ship.hull <= 0) {
            triggerShipWreck(world, 'Mit einem Raum-Auto auf der Flug-Autobahn kollidiert!', events);
            return events;
          }
        }

        // Alert Space-Polizei Cruiser immediately!
        const police = world.police;
        if (police.behavior !== 'chasing') {
          // Bring police cruiser within dramatic visual range if far across the sector
          const pDist = Math.hypot(ship.x - police.x, ship.y - police.y, ship.z - police.z);
          if (pDist > 34) {
            police.x = ship.x + (ship.x > 0 ? -22 : 22);
            police.y = Math.min(world.bounds.maxY - 4, ship.y + 8);
            police.z = ship.z + (ship.z > 0 ? -18 : 18);
          }
          police.behavior = 'chasing';
          police.ticketProgress = 0;
        }
        police.chaseTimer = 11.5;

        world.banner = {
          id: nextBannerId++,
          title: 'BLECHSCHADEN! SPACE-POLIZEI VERFOLGT DICH!',
          detail: 'Flug-Auto angerempelt! Flieg davon oder kassier eine Busse!',
          bonusText: `Verwarnungen ${world.policeWarnings}/${world.maxPoliceWarnings}`,
          kind: 'warning',
          expiresAt: world.elapsed + 4.2,
        };
        break;
      }
    }
  }

  // Delivery countdown timer — Cold pizza costs 1 Customer Star (0 Stars = Fired / Game Over!)
  if (world.order.phase === 'deliver' && world.order.timerStarted) {
    world.order.timeRemaining = Math.max(0, world.order.timeRemaining - dt);
    if (world.order.timeRemaining > 0 && world.order.timeRemaining <= 8) {
      events.timerUrgent = true;
    }
    if (world.order.timeRemaining <= 0) {
      world.stars = Math.max(0, world.stars - 1);
      world.coldPizzas += 1;
      world.streak = 0;
      world.difficulty = Math.max(0.05, world.difficulty - 0.14);
      events.timeout = true;
      events.starLost = true;

      if (world.stars <= 0) {
        world.phase = 'gameover';
        world.gameOverCause = 'fired';
        world.crashReason = '0 Sterne auf Space-Yelp — Luigi hat dich gefeuert!';
        events.gameOver = true;
      } else {
        const review =
          COLD_PIZZA_REVIEWS[(world.coldPizzas - 1) % COLD_PIZZA_REVIEWS.length];
        const nextOrder = createPizzaOrder(
          world.order.orderNumber + 1,
          ship.landedPadId ?? 0,
          world.difficulty,
          world.deliveries,
          world.upgrades.thermoBox,
          false,
          world.platforms
        );
        world.order = nextOrder;
        const pickupCode = getPlatformById(nextOrder.pickupPadId, world.platforms).code;
        world.banner = {
          id: nextBannerId++,
          title: `★☆☆☆☆ Kalte Pizza! -1 Stern (${world.stars}/5★)`,
          detail: `${review} · Neue Abholung auf ${pickupCode}`,
          bonusText: '3er-Serie bringt +1★ zurück',
          kind: 'warning',
          expiresAt: world.elapsed + 5.2,
        };
      }
    }
  }

  return events;
}

export function buildHudSnapshot(world: WorldState): HudSnapshot {
  const { ship, bounds } = world;
  const speedH = Math.hypot(ship.vx, ship.vz);
  const speedTotal = Math.hypot(speedH, ship.vy);
  const diff = getDifficultyTier(world.difficulty);
  const remToShift = 5 - (world.deliveries % 5);

  const ceilingWarnStart = bounds.maxY - 10;
  const ceilingHardMax = bounds.maxY - 1.2;
  const ceilingDanger =
    world.phase === 'playing'
      ? Math.max(
          0,
          Math.min(1, (ship.y - ceilingWarnStart) / (ceilingHardMax - ceilingWarnStart))
        )
      : 0;

  const floorWarnStart = 3.2; // Below BASE deck (y=4) so normal landings never trigger
  const floorDanger =
    world.phase === 'playing' && ship.landedPadId === null
      ? Math.max(0, Math.min(1, (floorWarnStart - ship.y) / (floorWarnStart - bounds.minY)))
      : 0;

  return {
    phase: world.phase,
    score: world.score,
    deliveries: world.deliveries,
    deliveriesToNextShift: remToShift,
    streak: world.streak,
    bestStreak: world.bestStreak,
    lives: world.lives,
    maxLives: world.maxLives,
    stars: world.stars,
    maxStars: world.maxStars,
    coldPizzas: world.coldPizzas,
    crashes: world.crashes,
    totalTips: world.totalTips,
    policeWarnings: world.policeWarnings,
    maxPoliceWarnings: world.maxPoliceWarnings,
    policeFines: world.policeFines,
    policeChasing: world.police.behavior === 'chasing',
    policeTicketProgress: world.police.ticketProgress,
    gameOverCause: world.gameOverCause,
    wreckTimer: world.wreckTimer,
    hull: Math.round(ship.hull),
    fuel: Math.round(ship.fuel),
    fuelEnabled: world.shift.fuelEnabled,
    refueling: ship.refueling,
    shift: world.shift,
    upgrades: { ...world.upgrades },
    pendingUpgrades: world.pendingUpgrades,
    windX: world.windX,
    windGustActive: world.windGustActive,
    difficultyTier: diff.tier,
    difficultyLabel: diff.label,
    speedTotal,
    speedVertical: ship.vy,
    liftSpool: ship.liftSpool,
    gearDeployed: ship.gearDeployed,
    autoGear: world.autoGear,
    landedPadId: ship.landedPadId,
    padDirectlyBelowId: ship.padDirectlyBelowId,
    altitudeToPad: ship.altitudeToPad,
    order: { ...world.order, targetPadIds: [...world.order.targetPadIds] },
    crashReason: world.crashReason,
    banner: world.banner ? { ...world.banner } : null,
    safeLandingSpeed:
      Math.abs(ship.vy) <= SAFE_LANDING_VY && speedH <= SAFE_LANDING_H_SPEED,
    ceilingDanger,
    floorDanger,
    garageStatus: world.garage.status,
    garageReadyShift: world.garage.readyAtShiftIndex,
  };
}
