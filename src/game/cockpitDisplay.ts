import * as THREE from 'three';
import { getLanguage, getShiftDisplay } from './i18n';
import { getPlatformHouseTransform } from './levelData';
import { PALETTE_HEX } from './palette';
import type { PlatformDef, WorldState } from './types';

/**
 * Live procedural CanvasTexture rendered onto the 3D spaceship's center cockpit display.
 * Switches automatically between:
 *  - Cruise Navigation Compass (artificial horizon, bearing chevron to target pad, speed & shift)
 *  - Belly-Cam Landing Reticle (live relative pad footprint, house warning zone, ship crosshair & sink rate)
 */
export class CockpitDashDisplay {
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;
  private lastDrawMs = 0;

  constructor(maxAniso: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 256;
    this.canvas.height = 160;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not acquire 2D context for cockpit display');
    }
    this.ctx = ctx;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = Math.min(4, maxAniso);
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
  }

  public update(world: WorldState, nowMs: number): void {
    // Update at ~20Hz to stay crisp while using minimal CPU/GPU upload bandwidth
    if (nowMs - this.lastDrawMs < 50) return;
    this.lastDrawMs = nowMs;

    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const { ship, platforms, order, shift } = world;

    // Deep CRT-slate screen background
    ctx.fillStyle = '#09111f';
    ctx.fillRect(0, 0, w, h);

    // Subtle horizontal scanlines for retro cassette-orbital feel
    ctx.fillStyle = 'rgba(92, 200, 255, 0.04)';
    for (let y = 0; y < h; y += 4) {
      ctx.fillRect(0, y, w, 1);
    }

    // Check if near any platform horizontally for automatic Belly-Cam Landing View
    let nearPad: PlatformDef | null = null;
    let bestHDist = Infinity;
    for (const p of platforms) {
      const hd = Math.hypot(ship.x - p.x, ship.z - p.z);
      if (hd < p.radius + 7.5 && ship.y >= p.y - 2 && ship.y <= p.y + 18 && hd < bestHDist) {
        bestHDist = hd;
        nearPad = p;
      }
    }

    const activeTargetIds =
      order.phase === 'pickup' ? [order.pickupPadId] : order.targetPadIds;
    const activeColor =
      order.phase === 'pickup' ? PALETTE_HEX.saffronGold : PALETTE_HEX.mintTeal;

    if (nearPad) {
      this.drawBellyLandingCam(ctx, w, h, world, nearPad, activeTargetIds, activeColor);
    } else {
      const lang = getLanguage();
      const shiftShort = getShiftDisplay(shift, lang).shortName;
      this.drawCruiseNav(ctx, w, h, world, activeTargetIds, activeColor, shiftShort);
    }

    // Outer recessed screen frame
    ctx.strokeStyle = 'rgba(92, 200, 255, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, w - 4, h - 4);

    this.texture.needsUpdate = true;
  }

  private drawBellyLandingCam(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    world: WorldState,
    pad: PlatformDef,
    activeTargetIds: number[],
    activeColor: string
  ): void {
    const { ship } = world;
    const cx = w * 0.44;
    const cy = h * 0.56;
    const scale = 6.2; // pixels per world meter

    const isTarget = activeTargetIds.includes(pad.id);
    const padColor = isTarget ? activeColor : PALETTE_HEX.skyHolo;

    // Transform platform & house into ship-heading-up local coordinates!
    // Ship forward is (-sin(yaw), -cos(yaw)); ship right is (cos(yaw), -sin(yaw))
    const fwdX = -Math.sin(ship.yaw);
    const fwdZ = -Math.cos(ship.yaw);
    const rightX = Math.cos(ship.yaw);
    const rightZ = -Math.sin(ship.yaw);

    const toScreen = (wx: number, wz: number) => {
      const dx = wx - ship.x;
      const dz = wz - ship.z;
      const localRight = dx * rightX + dz * rightZ;
      const localFwd = dx * fwdX + dz * fwdZ;
      return {
        x: cx + localRight * scale,
        y: cy - localFwd * scale,
      };
    };

    // Draw octagonal landing pad relative to ship
    const padCenter = toScreen(pad.x, pad.z);
    const pr = pad.radius * scale;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8 - ship.yaw;
      const vx = padCenter.x + Math.cos(a) * pr;
      const vy = padCenter.y + Math.sin(a) * pr;
      if (i === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.fillStyle = isTarget ? 'rgba(56, 217, 169, 0.2)' : 'rgba(92, 200, 255, 0.16)';
    ctx.fill();
    ctx.strokeStyle = padColor;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Inner pad bullseye
    ctx.strokeStyle = 'rgba(232, 224, 210, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(padCenter.x, padCenter.y, pr * 0.42, 0, Math.PI * 2);
    ctx.stroke();

    // Draw house obstacle footprint in Terracotta warning color so pilot never backs into it!
    const house = getPlatformHouseTransform(pad);
    const hp = toScreen(house.x, house.z);
    ctx.fillStyle = 'rgba(217, 75, 56, 0.65)';
    ctx.beginPath();
    ctx.arc(hp.x, hp.y, 1.55 * scale, 0, Math.PI * 2);
    ctx.fill();
    const isEn = getLanguage() === 'en';
    ctx.fillStyle = '#fde68a';
    ctx.font = '700 8px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isEn ? 'HOUSE' : 'HAUS', hp.x, hp.y);

    // Pad code at pad center
    ctx.fillStyle = PALETTE_HEX.ceramicCream;
    ctx.font = '700 12px "Oxanium", sans-serif';
    ctx.fillText(pad.code, padCenter.x, padCenter.y);

    // Fixed ship center reticle & velocity vector
    const hSpeed = Math.hypot(ship.vx, ship.vz);
    const safeSpeed = Math.abs(ship.vy) <= 7.4 && hSpeed <= 9.5;
    const shipCol = safeSpeed ? PALETTE_HEX.mintTeal : PALETTE_HEX.saffronGold;

    ctx.strokeStyle = shipCol;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy);
    ctx.lineTo(cx - 4, cy);
    ctx.moveTo(cx + 4, cy);
    ctx.lineTo(cx + 10, cy);
    ctx.moveTo(cx, cy - 10);
    ctx.lineTo(cx, cy - 4);
    ctx.moveTo(cx, cy + 4);
    ctx.lineTo(cx, cy + 10);
    ctx.stroke();

    // Ship heading triangle
    ctx.fillStyle = PALETTE_HEX.saffronGold;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 5);
    ctx.lineTo(cx - 4, cy + 4);
    ctx.lineTo(cx + 4, cy + 4);
    ctx.closePath();
    ctx.fill();

    // Top Header: BELLY-CAM
    ctx.fillStyle = '#0e1b30';
    ctx.fillRect(3, 3, w - 6, 20);
    ctx.fillStyle = padColor;
    ctx.font = '700 11px "Oxanium", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${isEn ? 'BELLY-CAM' : 'BODEN-CAM'} · ${pad.code}`, 9, 13);

    ctx.fillStyle = ship.landedPadId === pad.id ? PALETTE_HEX.mintTeal : shipCol;
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(
      ship.landedPadId === pad.id
        ? isEn
          ? 'DOCKED'
          : 'GEDOCKT'
        : safeSpeed
          ? isEn
            ? 'LANDING OK'
            : 'LANDUNG OK'
          : isEn
            ? 'BRAKE!'
            : 'BREMSEN!',
      w - 9,
      13
    );

    // Right vertical altitude & sink-rate column
    const rx = w - 62;
    ctx.fillStyle = 'rgba(14, 27, 48, 0.85)';
    ctx.fillRect(rx, 28, 56, h - 36);
    ctx.strokeStyle = 'rgba(92, 200, 255, 0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(rx, 28, 56, h - 36);

    const alt = Math.max(0, ship.y - (pad.y + 1.05));
    ctx.textAlign = 'center';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 9px "JetBrains Mono", monospace';
    ctx.fillText(isEn ? 'ALT' : 'HÖHE', rx + 28, 42);
    ctx.fillStyle = PALETTE_HEX.ceramicCream;
    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.fillText(`${alt.toFixed(1)}m`, rx + 28, 58);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 9px "JetBrains Mono", monospace';
    ctx.fillText('SINK', rx + 28, 84);
    ctx.fillStyle = safeSpeed ? PALETTE_HEX.mintTeal : PALETTE_HEX.saffronGold;
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText(`${ship.vy >= 0 ? '+' : ''}${ship.vy.toFixed(1)}`, rx + 28, 100);

    // Vertical clearance bar
    const barFrac = Math.max(0, Math.min(1, alt / 14));
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(rx + 10, 118, 36, 10);
    ctx.fillStyle = padColor;
    ctx.fillRect(rx + 10, 118, 36 * (1 - barFrac), 10);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 8px "JetBrains Mono", monospace';
    ctx.fillText('DECK', rx + 28, 139);
  }

  private drawCruiseNav(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    world: WorldState,
    activeTargetIds: number[],
    activeColor: string,
    shiftShort: string
  ): void {
    const { ship, platforms } = world;
    const cx = w * 0.5;
    const cy = h * 0.56;

    // Find nearest active target pad
    let target = platforms.find((p) => p.id === activeTargetIds[0]) ?? platforms[0];
    let bestDist = Infinity;
    for (const id of activeTargetIds) {
      const p = platforms.find((pad) => pad.id === id);
      if (!p) continue;
      const d = Math.hypot(p.x - ship.x, p.y - ship.y, p.z - ship.z);
      if (d < bestDist) {
        bestDist = d;
        target = p;
      }
    }

    // Top Header
    ctx.fillStyle = '#0e1b30';
    ctx.fillRect(3, 3, w - 6, 20);
    ctx.fillStyle = PALETTE_HEX.skyHolo;
    ctx.font = '700 10.5px "Oxanium", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(shiftShort.toUpperCase(), 9, 13);

    ctx.fillStyle = activeColor;
    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(
      `${getLanguage() === 'en' ? 'DEST' : 'ZIEL'} ${target.code} · ${Math.round(bestDist)}m`,
      w - 9,
      13
    );

    // Artificial Horizon Pitch/Roll Lines
    ctx.save();
    ctx.beginPath();
    ctx.rect(14, 28, w - 28, h - 54);
    ctx.clip();

    ctx.translate(cx, cy);
    ctx.rotate(-ship.roll * 1.1);
    const pitchShift = ship.pitch * 45;

    ctx.strokeStyle = 'rgba(92, 200, 255, 0.36)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-75, pitchShift);
    ctx.lineTo(-18, pitchShift);
    ctx.moveTo(18, pitchShift);
    ctx.lineTo(75, pitchShift);
    ctx.stroke();

    // Bearing chevron pointing toward target pad relative to ship heading
    const fwdX = -Math.sin(ship.yaw);
    const fwdZ = -Math.cos(ship.yaw);
    const rightX = Math.cos(ship.yaw);
    const rightZ = -Math.sin(ship.yaw);
    const dx = target.x - ship.x;
    const dy = target.y - ship.y;
    const dz = target.z - ship.z;
    const localRight = dx * rightX + dz * rightZ;
    const localFwd = dx * fwdX + dz * fwdZ;
    const relAngle = Math.atan2(localRight, localFwd);

    const compassX = Math.max(-72, Math.min(72, (relAngle / Math.PI) * 85));
    const compassY = Math.max(-34, Math.min(34, -dy * 1.6));

    ctx.fillStyle = activeColor;
    ctx.beginPath();
    ctx.arc(compassX, compassY, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE_HEX.ceramicCream;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(compassX, compassY, 9, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();

    // Fixed center flight reticle
    ctx.strokeStyle = PALETTE_HEX.saffronGold;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy);
    ctx.lineTo(cx - 5, cy);
    ctx.moveTo(cx + 5, cy);
    ctx.lineTo(cx + 14, cy);
    ctx.moveTo(cx, cy - 5);
    ctx.lineTo(cx, cy + 5);
    ctx.stroke();

    // Bottom numeric flight strip (Speed, Altitude, Vertical Velocity)
    const totalSpd = Math.hypot(ship.vx, ship.vy, ship.vz);
    ctx.fillStyle = '#0e1b30';
    ctx.fillRect(3, h - 24, w - 6, 21);

    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE_HEX.ceramicCream;
    ctx.fillText(`SPD ${totalSpd.toFixed(1)}`, 10, h - 13);

    ctx.textAlign = 'center';
    ctx.fillStyle = dy >= 0 ? PALETTE_HEX.mintTeal : PALETTE_HEX.saffronGold;
    ctx.fillText(`ΔH ${dy >= 0 ? '+' : ''}${Math.round(dy)}m`, cx, h - 13);

    ctx.textAlign = 'right';
    ctx.fillStyle = world.windGustActive ? PALETTE_HEX.saffronGold : '#94a3b8';
    ctx.fillText(
      world.windGustActive ? (world.windX > 0 ? 'WIND →' : '← WIND') : `ALT ${Math.round(ship.y)}m`,
      w - 10,
      h - 13
    );
  }

  public dispose(): void {
    this.texture.dispose();
  }
}
