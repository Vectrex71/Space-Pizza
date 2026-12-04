export interface ShiftConfig {
  id: 'standard' | 'lunar' | 'storm' | 'night' | 'drift';
  index: number;
  name: string;
  shortName: string;
  summary: string;
  gravityMult: number;
  dragMult: number;
  fuelEnabled: boolean;
  movingPads: boolean;
  windEnabled: boolean;
  nightMode: boolean;
  meteorsEnabled: boolean;
  // Harmonized Art Bible sky & atmosphere colors
  skyZenith: number;
  skyHorizon: number;
  skyAbyss: number;
  skyNebula: number;
  fogColor: number;
  keyLightColor: number;
  keyLightIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
}

export interface UpgradeOption {
  id: 'brakeBoost' | 'thermoBox' | 'reinforcedHull' | 'fuelSaver';
  title: string;
  effect: string;
  detail: string;
}

export const SHIFT_ROTATION: ShiftConfig[] = [
  {
    id: 'standard',
    index: 1,
    name: 'Schicht 1 · Standard-Orbit',
    shortName: 'S1 · Orbit',
    summary: 'Ausgeglichene Gravitation, Treibstoff-Management (Tankstelle TANK) und ruhiger Flugverkehr.',
    gravityMult: 1.0,
    dragMult: 1.0,
    fuelEnabled: true,
    movingPads: false,
    windEnabled: false,
    nightMode: false,
    meteorsEnabled: false,
    skyZenith: 0x060c1a,
    skyHorizon: 0x101c33,
    skyAbyss: 0x040812,
    skyNebula: 0x152544,
    fogColor: 0x091122,
    keyLightColor: 0xfff5e4,
    keyLightIntensity: 1.48,
    hemiSky: 0x93c5fd,
    hemiGround: 0x162038,
    hemiIntensity: 0.68,
  },
  {
    id: 'lunar',
    index: 2,
    name: 'Schicht 2 · Mond-Schwerelosigkeit',
    shortName: 'S2 · Mond',
    summary: 'Achtung Mond-Gravitation (68%): Dein Schiff schwebt leichter und gleitet sanft weiter. Ab jetzt gibt es VIP-Doppelbestellungen und fragile Calzones!',
    gravityMult: 0.68,
    dragMult: 0.85,
    fuelEnabled: true,
    movingPads: false,
    windEnabled: false,
    nightMode: false,
    meteorsEnabled: false,
    skyZenith: 0x071324,
    skyHorizon: 0x1a385c,
    skyAbyss: 0x050b16,
    skyNebula: 0x1d4b6e,
    fogColor: 0x102540,
    keyLightColor: 0xe6f2ff,
    keyLightIntensity: 1.32,
    hemiSky: 0x9cd4ff,
    hemiGround: 0x1b2b44,
    hemiIntensity: 0.66,
  },
  {
    id: 'storm',
    index: 3,
    name: 'Schicht 3 · Sonnenwind-Sturm',
    shortName: 'S3 · Sturm',
    summary: 'Vorsicht vor dem Sonnenwind! Periodische Böen drücken deine Flugbahn seitlich ab – halte mit der gewohnten Steuerung aktiv dagegen.',
    gravityMult: 1.0,
    dragMult: 1.0,
    fuelEnabled: true,
    movingPads: false,
    windEnabled: true,
    nightMode: false,
    meteorsEnabled: false,
    skyZenith: 0x1a0e22,
    skyHorizon: 0x4a2736,
    skyAbyss: 0x0d0712,
    skyNebula: 0x6b342b,
    fogColor: 0x2c1928,
    keyLightColor: 0xffd29d,
    keyLightIntensity: 1.42,
    hemiSky: 0xf7b281,
    hemiGround: 0x2d1828,
    hemiIntensity: 0.64,
  },
  {
    id: 'night',
    index: 4,
    name: 'Schicht 4 · Nachtschicht & Schwerlast',
    shortName: 'S4 · Nacht',
    summary: 'Achtung Dunkelheit & Schwer-G! Der Sektor ist abgedunkelt (Bord-Scheinwerfer aktiv), stärkere Gravitation (118%) und glühende Meteoriten kreuzen den Orbit!',
    gravityMult: 1.18,
    dragMult: 1.0,
    fuelEnabled: true,
    movingPads: false,
    windEnabled: false,
    nightMode: true,
    meteorsEnabled: true,
    skyZenith: 0x000103,
    skyHorizon: 0x01040a,
    skyAbyss: 0x000001,
    skyNebula: 0x030710,
    fogColor: 0x010206,
    keyLightColor: 0x6ea8e0,
    keyLightIntensity: 0.08,
    hemiSky: 0x1b344b,
    hemiGround: 0x020408,
    hemiIntensity: 0.05,
  },
  {
    id: 'drift',
    index: 5,
    name: 'Schicht 5 · Drift-Plattformen',
    shortName: 'S5 · Drift',
    summary: 'Achtung bewegliche Plattformen! P2 (Satellit Alpha) hebt & senkt sich und P5 (Funk-Turm) gleitet seitwärts – Magnetklemmen halten dich beim Aufsetzen stabil!',
    gravityMult: 1.0,
    dragMult: 1.0,
    fuelEnabled: true,
    movingPads: true,
    windEnabled: false,
    nightMode: false,
    meteorsEnabled: false,
    skyZenith: 0x05141c,
    skyHorizon: 0x0f3242,
    skyAbyss: 0x030c12,
    skyNebula: 0x164a54,
    fogColor: 0x0a222e,
    keyLightColor: 0xe6fff7,
    keyLightIntensity: 1.38,
    hemiSky: 0x7be0d6,
    hemiGround: 0x102830,
    hemiIntensity: 0.65,
  },
];

export const UPGRADE_CATALOG: UpgradeOption[] = [
  {
    id: 'brakeBoost',
    title: 'Turbo-Bremsdüsen',
    effect: '+22% Schub & Gegenschub',
    detail: 'Stärkeres Abbremsen & mehr Auftrieb.',
  },
  {
    id: 'thermoBox',
    title: 'Isolier-Thermobox',
    effect: '+20% Lieferzeit & Trinkgeld',
    detail: 'Mehr Zeit-Reserve & höheres Trinkgeld.',
  },
  {
    id: 'reinforcedHull',
    title: 'Titan-Rumpf',
    effect: '100% Rumpf & -25% Schaden',
    detail: 'Sofort-Reparatur & stabilere Hülle.',
  },
  {
    id: 'fuelSaver',
    title: 'Öko-Reaktor',
    effect: '-25% Treibstoffverbrauch',
    detail: 'Mehr Reichweite · schneller tanken.',
  },
];

export function getShiftForDeliveries(
  deliveries: number,
  startShiftOffset = 0
): ShiftConfig {
  const shiftNumber = Math.floor(deliveries / 5) + Math.max(0, startShiftOffset);
  const base = SHIFT_ROTATION[shiftNumber % SHIFT_ROTATION.length];
  if (shiftNumber < SHIFT_ROTATION.length) {
    return base;
  }
  // Beyond Shift 5 (25+ pizzas), rotate all shifts with moving platforms & meteors escalated
  return {
    ...base,
    index: shiftNumber + 1,
    name: `Schicht ${shiftNumber + 1} · ${base.name.split('·')[1]?.trim() ?? base.shortName}`,
    shortName: `S${shiftNumber + 1} · ${base.shortName.split('·')[1]?.trim() ?? base.shortName}`,
    fuelEnabled: true,
    movingPads: true,
    meteorsEnabled: base.meteorsEnabled || shiftNumber >= 5,
  };
}

export function pickUpgradeChoices(shiftIndex: number): UpgradeOption[] {
  // Always offer 3 distinct options; prioritize fuelSaver once fuel is active (shift >= 2)
  if (shiftIndex === 2) {
    return [UPGRADE_CATALOG[0], UPGRADE_CATALOG[1], UPGRADE_CATALOG[3]];
  }
  const pool = [...UPGRADE_CATALOG];
  // Deterministic-ish rotation mixed with variety
  const start = (shiftIndex - 1) % pool.length;
  return [
    pool[start % pool.length],
    pool[(start + 1) % pool.length],
    pool[(start + 2) % pool.length],
  ];
}
