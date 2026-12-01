import * as THREE from 'three';
import { PALETTE_HEX } from './palette';

export function createPadDeckTexture(
  code: string,
  accentHex: string,
  isPizzeria: boolean,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;

  // Unified matte orbital graphite deck surface
  ctx.fillStyle = '#20293b';
  ctx.fillRect(0, 0, size, size);

  // Clean geometric panel seams (octagonal cassette-futurist decking)
  ctx.strokeStyle = 'rgba(232, 224, 210, 0.10)';
  ctx.lineWidth = 3;
  for (let i = 64; i < size; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Outer octagonal ceramic-cream & graphite bezel ring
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

  drawOctagon(236);
  ctx.lineWidth = 18;
  ctx.strokeStyle = '#161d2b';
  ctx.stroke();

  // Segmented retro warning ticks around perimeter
  const segments = 16;
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 0.58) / segments) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 212, a0, a1);
    ctx.lineWidth = 12;
    ctx.strokeStyle = i % 2 === 0 ? accentHex : '#323f57';
    ctx.stroke();
  }

  // Inner landing pad circle in deep slate with ceramic hairline
  ctx.beginPath();
  ctx.arc(cx, cy, 174, 0, Math.PI * 2);
  ctx.fillStyle = '#182030';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(232, 224, 210, 0.45)';
  ctx.stroke();

  // Subtle retro Italian tricolore accent arc for Pizzeria Vesuvio
  if (isPizzeria) {
    const colors = [PALETTE_HEX.mintTeal, PALETTE_HEX.ceramicCream, PALETTE_HEX.terracottaRed];
    for (let i = 0; i < 12; i++) {
      const a0 = (i / 12) * Math.PI * 2;
      const a1 = ((i + 0.72) / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 190, a0, a1);
      ctx.lineWidth = 8;
      ctx.strokeStyle = colors[i % 3];
      ctx.stroke();
    }
  }

  // Clean minimalist corner alignment brackets
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 5;
  const ticks = [
    [cx - 138, cy, cx - 98, cy],
    [cx + 98, cy, cx + 138, cy],
    [cx, cy - 138, cx, cy - 98],
    [cx, cy + 98, cx, cy + 138],
  ];
  for (const [x1, y1, x2, y2] of ticks) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // Bold ceramic-cream pad code
  ctx.fillStyle = PALETTE_HEX.ceramicCream;
  ctx.font = 'bold 124px "Oxanium", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(code, cx, cy + 2);

  if (isPizzeria) {
    ctx.fillStyle = PALETTE_HEX.saffronGold;
    ctx.font = 'bold 26px "Oxanium", sans-serif';
    ctx.fillText('VESUVIO BASE', cx, cy + 98);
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

  // Retro tricolore bar harmonized to Art Bible palette
  ctx.fillStyle = PALETTE_HEX.mintTeal;
  ctx.fillRect(0, 0, 86, 12);
  ctx.fillStyle = PALETTE_HEX.ceramicCream;
  ctx.fillRect(86, 0, 84, 12);
  ctx.fillStyle = PALETTE_HEX.terracottaRed;
  ctx.fillRect(170, 0, 86, 12);

  ctx.fillStyle = PALETTE_HEX.terracottaRed;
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

export function createLandingReticleTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Soft dark contact shadow core
  const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, 110);
  grad.addColorStop(0, 'rgba(9, 13, 24, 0.72)');
  grad.addColorStop(0.65, 'rgba(9, 13, 24, 0.26)');
  grad.addColorStop(1, 'rgba(9, 13, 24, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 110, 0, Math.PI * 2);
  ctx.fill();

  // Crisp octagonal landing guide ring matching the octagonal platform architecture
  ctx.strokeStyle = 'rgba(232, 224, 210, 0.95)';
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
