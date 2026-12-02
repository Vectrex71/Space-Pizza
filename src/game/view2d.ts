import { PALETTE_HEX } from './palette';
import type { WorldState } from './types';

/**
 * Renders the compact Top-Down Orbital Sector Radar (X/Z map with heading cone,
 * platforms, moving obstacles, active meteors, fuel stations, and dashed route vectors).
 */
export function renderView2D(
  canvas: HTMLCanvasElement,
  world: WorldState,
  compact = true
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = Math.max(canvas.clientWidth, 96);
  const cssH = Math.max(canvas.clientHeight, 96);
  const targetW = Math.round(cssW * dpr);
  const targetH = Math.round(cssH * dpr);

  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  ctx.save();
  ctx.scale(dpr, dpr);

  // Transparent canvas — frameless circular radar disc (no window bezel or header text)
  ctx.clearRect(0, 0, cssW, cssH);

  const { ship, platforms, obstacles, meteors, order, bounds, shift } = world;
  const activeTargetIds =
    order.phase === 'pickup' ? [order.pickupPadId] : order.targetPadIds;
  const activeColor =
    order.phase === 'pickup' ? PALETTE_HEX.saffronGold : PALETTE_HEX.mintTeal;

  const margin = compact ? 10 : 14;
  const size = Math.max(40, Math.min(cssW, cssH) - margin * 2);
  const ox = (cssW - size) / 2;
  const oy = (cssH - size) / 2;

  const mapX = (wx: number) => ox + ((wx - bounds.minX) / (bounds.maxX - bounds.minX)) * size;
  const mapZ = (wz: number) => oy + ((wz - bounds.minZ) / (bounds.maxZ - bounds.minZ)) * size;

  const cx = ox + size / 2;
  const cy = oy + size / 2;
  const outerR = size * 0.5;
  const pol = world.police;
  const polBlue = Math.sin(pol.sirenPhase) >= 0;

  // Subtle translucent circular backing so blips stay readable without any window box
  ctx.fillStyle = 'rgba(6, 12, 24, 0.46)';
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.fill();

  // Concentric radar range rings only (no square frame)
  ctx.strokeStyle =
    pol.behavior === 'chasing'
      ? polBlue
        ? 'rgba(59, 130, 246, 0.48)'
        : 'rgba(239, 68, 68, 0.48)'
      : 'rgba(186, 230, 253, 0.16)';
  ctx.lineWidth = 1;
  for (const frac of [0.25, 0.5]) {
    ctx.beginPath();
    ctx.arc(cx, cy, size * frac, 0, Math.PI * 2);
    ctx.stroke();
  }

  const sx = mapX(ship.x);
  const sz = mapZ(ship.z);

  // Dashed route lines from ship to all active target pad(s) (supports VIP double orders)
  for (const tid of activeTargetIds) {
    const tPad = platforms.find((p) => p.id === tid);
    if (!tPad) continue;
    const tx = mapX(tPad.x);
    const tz = mapZ(tPad.z);
    ctx.strokeStyle = activeColor;
    ctx.lineWidth = 1.45;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(sx, sz);
    ctx.lineTo(tx, tz);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Obstacles on top-down radar
  for (const obs of obstacles) {
    const x = mapX(obs.x);
    const z = mapZ(obs.z);
    if (obs.kind === 'drone') {
      ctx.fillStyle = PALETTE_HEX.signalCoral;
      ctx.beginPath();
      ctx.arc(x, z, 2.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (obs.kind === 'asteroid') {
      ctx.fillStyle = PALETTE_HEX.alloySteel;
      ctx.beginPath();
      ctx.arc(x, z, 3.0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Active meteors (Shift 4+)
  for (const m of meteors) {
    if (!m.active) continue;
    const mx = mapX(m.x);
    const mz = mapZ(m.z);
    ctx.fillStyle = '#ff9233';
    ctx.beginPath();
    ctx.arc(mx, mz, 3.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fifth-Element cruising hover-cars
  for (const car of world.traffic) {
    const cxCar = mapX(car.x);
    const czCar = mapZ(car.z);
    ctx.fillStyle = car.wobbleTimer > 0 ? '#ef4444' : 'rgba(232, 224, 210, 0.62)';
    ctx.fillRect(cxCar - 1.6, czCar - 1.6, 3.2, 3.2);
  }

  // Space-Polizei Cruiser (flashing Red / Blue diamond + pursuit vector when chasing!)
  const polX = mapX(pol.x);
  const polZ = mapZ(pol.z);
  if (pol.behavior === 'chasing') {
    ctx.strokeStyle = polBlue ? 'rgba(59, 130, 246, 0.72)' : 'rgba(239, 68, 68, 0.72)';
    ctx.lineWidth = 1.25;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(polX, polZ);
    ctx.lineTo(sx, sz);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.fillStyle = pol.behavior === 'chasing' ? (polBlue ? '#3b82f6' : '#ef4444') : '#60a5fa';
  ctx.beginPath();
  ctx.moveTo(polX, polZ - 4.2);
  ctx.lineTo(polX + 4.2, polZ);
  ctx.lineTo(polX, polZ + 4.2);
  ctx.lineTo(polX - 4.2, polZ);
  ctx.closePath();
  ctx.fill();

  // Platforms on radar (octagonal silhouettes matching 3D pads)
  for (const p of platforms) {
    const px = mapX(p.x);
    const pz = mapZ(p.z);
    const baseMinR = p.code.length > 2 ? 9.6 : 6.8;
    const pr = Math.max(baseMinR, (p.radius / (bounds.maxX - bounds.minX)) * size);
    const isActive = activeTargetIds.includes(p.id);

    const isGarageReady = Boolean(p.isGarage) && world.garage.status === 'ready';
    const isGarageNeeded = Boolean(p.isGarage) && world.garage.status === 'none' && ship.hull <= 20;
    const garagePulse = (isGarageReady || isGarageNeeded) && Math.sin(world.elapsed * 9) > 0;

    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const vx = px + Math.cos(a) * pr;
      const vz = pz + Math.sin(a) * pr;
      if (i === 0) ctx.moveTo(vx, vz);
      else ctx.lineTo(vx, vz);
    }
    ctx.closePath();
    ctx.fillStyle = isActive
      ? order.phase === 'pickup'
        ? 'rgba(242, 169, 59, 0.28)'
        : 'rgba(56, 217, 169, 0.28)'
      : p.isFuelStation
        ? 'rgba(220, 38, 38, 0.36)'
        : p.isGarage
          ? garagePulse
            ? 'rgba(56, 189, 248, 0.54)'
            : 'rgba(29, 78, 216, 0.4)'
          : 'rgba(38, 48, 68, 0.85)';
    ctx.fill();
    ctx.lineWidth = isActive || garagePulse ? 2.1 : p.isFuelStation || p.isGarage ? 1.8 : 1.2;
    ctx.strokeStyle = isActive
      ? activeColor
      : p.isFuelStation
        ? '#facc15'
        : p.isGarage
          ? isGarageReady
            ? '#34d399'
            : '#38bdf8'
          : PALETTE_HEX.alloySteel;
    ctx.stroke();

    // Subtle fuel station corner dot when fuel management is active
    if (shift.fuelEnabled && p.hasFuelPump) {
      ctx.fillStyle = '#facc15';
      ctx.fillRect(px + pr - 2.5, pz - pr - 1, 4, 4);
    }
    // Garage spare-part ready corner dot
    if (p.isGarage && world.garage.status !== 'none') {
      ctx.fillStyle = world.garage.status === 'ready' ? '#34d399' : '#facc15';
      ctx.fillRect(px + pr - 2.5, pz - pr - 1, 4, 4);
    }

    ctx.fillStyle = p.isFuelStation
      ? '#fef08a'
      : p.isGarage
        ? '#bae6fd'
        : isActive
          ? PALETTE_HEX.ceramicCream
          : '#9fb0c8';
    ctx.font =
      p.code.length > 2
        ? '700 6.5px "JetBrains Mono", monospace'
        : '700 8.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.code, px, pz);
  }

  // Ship heading cone & triangle
  const fwdX = -Math.sin(ship.yaw);
  const fwdZ = -Math.cos(ship.yaw);
  const rightX = Math.cos(ship.yaw);
  const rightZ = -Math.sin(ship.yaw);

  ctx.fillStyle = 'rgba(245, 158, 11, 0.18)';
  ctx.beginPath();
  ctx.moveTo(sx, sz);
  const coneLen = 18;
  ctx.lineTo(sx + (fwdX * 0.85 - rightX * 0.5) * coneLen, sz + (fwdZ * 0.85 - rightZ * 0.5) * coneLen);
  ctx.lineTo(sx + (fwdX * 0.85 + rightX * 0.5) * coneLen, sz + (fwdZ * 0.85 + rightZ * 0.5) * coneLen);
  ctx.closePath();
  ctx.fill();

  const r = 6;
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.moveTo(sx + fwdX * r * 1.25, sz + fwdZ * r * 1.25);
  ctx.lineTo(sx - fwdX * r * 0.8 - rightX * r * 0.8, sz - fwdZ * r * 0.8 - rightZ * r * 0.8);
  ctx.lineTo(sx - fwdX * r * 0.8 + rightX * r * 0.8, sz - fwdZ * r * 0.8 + rightZ * r * 0.8);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}
