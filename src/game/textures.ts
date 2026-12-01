import * as THREE from 'three';
import { PALETTE_HEX } from './palette';

export function createPadDeckTexture(
  code: string,
  accentHex: string,
  isPizzeria: boolean,
  maxAnisotropy: number,
  isFuelStation = false,
  isGarage = false
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;

  // Deep charcoal-navy octagonal deck surface matching the low-poly hangar pad
  ctx.fillStyle = '#151e30';
  ctx.fillRect(0, 0, size, size);

  const drawOctagon = (radius: number) => {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const x = cx + Math.cos(a) * radius;
      const y = cy + Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  };

  // Crisp bright ceramic-white outer octagonal bumper border
  drawOctagon(242);
  ctx.lineWidth = 22;
  ctx.strokeStyle = PALETTE_HEX.ceramicCream;
  ctx.stroke();

  // Dark inner recess line
  drawOctagon(220);
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#0c1322';
  ctx.stroke();

  // Clean crisp inner octagonal trim ring
  drawOctagon(204);
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.55)';
  ctx.stroke();

  // Glowing amber-orange / accent runway bars along the 4 primary octagon edges (signature hangar look!)
  const barColor = isPizzeria ? '#fbbf24' : accentHex;
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((i * Math.PI) / 2);
    ctx.fillStyle = barColor;
    ctx.fillRect(-56, -196, 112, 12);
    // Secondary crisp dashed amber guide ticks
    ctx.fillStyle = 'rgba(251, 191, 36, 0.85)';
    ctx.fillRect(-86, -195, 18, 10);
    ctx.fillRect(68, -195, 18, 10);
    ctx.restore();
  }

  // Parallel dashed white runway approach lines crossing the deck (exact hangar banner detail!)
  ctx.fillStyle = 'rgba(241, 245, 249, 0.72)';
  for (const offset of [-24, 24]) {
    for (let y = -168; y <= 148; y += 34) {
      // Leave clean breathing space around center emblem/code
      if (Math.abs(y + 10) < 92) continue;
      ctx.fillRect(cx + offset - 4, cy + y, 8, 20);
    }
  }

  if (isPizzeria) {
    // Glowing golden segmented Space-Pizza emblem right in the center of P1 Vesuvio pad!
    ctx.save();
    ctx.shadowColor = '#f97316';
    ctx.shadowBlur = 14;
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy - 18, 76, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy - 18, 62, 0, Math.PI * 2);
    ctx.stroke();

    // 8 pizza slice spokes
    ctx.lineWidth = 3.5;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 18);
      ctx.lineTo(cx + Math.cos(a) * 62, cy - 18 + Math.sin(a) * 62);
      ctx.stroke();
    }

    // Little glowing golden pepperoni dots in each slice
    ctx.fillStyle = '#fde047';
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * 38, cy - 18 + Math.sin(a) * 38, 6.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Crisp BASE · VESUVIO callout beneath the glowing pizza emblem
    ctx.fillStyle = PALETTE_HEX.ceramicCream;
    ctx.font = 'bold 42px "Oxanium", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BASE · VESUVIO', cx, cy + 98);
  } else if (isFuelStation) {
    // Bold yellow-and-red fuel station deck markings so Tankstelle stands out instantly
    drawOctagon(226);
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#facc15';
    ctx.stroke();

    ctx.save();
    ctx.shadowColor = '#ef4444';
    ctx.shadowBlur = 16;
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy - 18, 76, 0, Math.PI * 2);
    ctx.stroke();

    // Signal-red fuel drop icon with bright yellow highlight
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 64);
    ctx.bezierCurveTo(cx + 38, cy - 16, cx + 38, cy + 20, cx, cy + 26);
    ctx.bezierCurveTo(cx - 38, cy + 20, cx - 38, cy - 16, cx, cy - 64);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(cx - 10, cy - 4, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 42px "Oxanium", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TANKSTELLE', cx, cy + 98);
  } else if (isGarage) {
    // Distinctive workshop blue & safety-yellow Garage deck with bold wrench emblem
    drawOctagon(226);
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#38bdf8';
    ctx.stroke();

    ctx.save();
    ctx.shadowColor = '#0284c7';
    ctx.shadowBlur = 16;
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy - 18, 76, 0, Math.PI * 2);
    ctx.stroke();

    // Stylized diagonal mechanic wrench icon
    ctx.translate(cx, cy - 18);
    ctx.rotate(-Math.PI / 4);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-10, -44, 20, 88);
    ctx.beginPath();
    ctx.arc(0, -44, 22, 0, Math.PI * 2);
    ctx.arc(0, 44, 20, 0, Math.PI * 2);
    ctx.fill();
    // Wrench jaw cutouts
    ctx.fillStyle = '#151e30';
    ctx.fillRect(-10, -68, 20, 26);
    ctx.fillRect(-9, 42, 18, 24);
    ctx.restore();

    ctx.fillStyle = '#7dd3fc';
    ctx.font = 'bold 44px "Oxanium", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GARAGE', cx, cy + 98);
  } else {
    // Crisp glowing target ring + bold pad code for P1-P6
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx, cy, 88, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 102, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = PALETTE_HEX.ceramicCream;
    ctx.font = 'bold 104px "Oxanium", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(code, cx, cy + 4);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createPizzaSignTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = PALETTE_HEX.ceramicCream;
  ctx.fillRect(0, 0, 256, 96);

  // Vibrant orange & cyan retro-arcade pizza sign header
  ctx.fillStyle = PALETTE_HEX.saffronGold;
  ctx.fillRect(0, 0, 256, 14);
  ctx.fillStyle = PALETTE_HEX.skyHolo;
  ctx.fillRect(0, 84, 256, 12);

  ctx.fillStyle = PALETTE_HEX.terracottaRed;
  ctx.font = 'bold 54px "Oxanium", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PIZZA', 128, 52);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createFuelSignTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 256, 96);

  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 256, 16);
  ctx.fillRect(0, 80, 256, 16);

  ctx.fillStyle = '#fef9c3';
  ctx.font = 'bold 54px "Oxanium", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TANK', 128, 50);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createGarageSignTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(0, 0, 256, 96);

  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 256, 14);
  ctx.fillRect(0, 82, 256, 14);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 46px "Oxanium", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GARAGE', 128, 50);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createLandingReticleTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, 110);
  grad.addColorStop(0, 'rgba(7, 13, 27, 0.72)');
  grad.addColorStop(0.65, 'rgba(7, 13, 27, 0.25)');
  grad.addColorStop(1, 'rgba(7, 13, 27, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 110, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(241, 245, 249, 0.96)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = cx + Math.cos(a) * 92;
    const y = cy + Math.sin(a) * 92;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();

  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - 22, cy);
  ctx.lineTo(cx + 22, cy);
  ctx.moveTo(cx, cy - 22);
  ctx.lineTo(cx, cy + 22);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createGlowSpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.14, 'rgba(255, 255, 255, 0.78)');
  grad.addColorStop(0.36, 'rgba(255, 255, 255, 0.22)');
  grad.addColorStop(0.65, 'rgba(255, 255, 255, 0.04)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');

  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
