export interface ShiftConfig {
  id: 'standard' | 'lunar' | 'storm' | 'night';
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
    summary: 'Ausgeglichene Gravitation und ruhiger Flugverkehr im Sektor.',
    gravityMult: 1.0,
    dragMult: 1.0,
    fuelEnabled: false,
    movingPads: false,
    windEnabled: false,
    nightMode: false,
    meteorsEnabled: false,
    skyZenith: 0x0b1224,
    skyHorizon: 0x1c2744,
    skyAbyss: 0x070b16,
    skyNebula: 0x2d2444,
    fogColor: 0x131c33,
    keyLightColor: 0xffe9c7,
    keyLightIntensity: 1.75,
    hemiSky: 0x8bb6f2,
    hemiGround: 0x261c36,
    hemiIntensity: 0.92,
  },
  {
    id: 'lunar',
    index: 2,
    name: 'Schicht 2 · Mond-Schwerelosigkeit',
    shortName: 'S2 · Mond',
    summary: 'Geringe Gravitation mit langen Gleitwegen, Treibstoff-Management (Tankstellen auf P1 & P6) und VIP-Doppelbestellungen.',
    gravityMult: 0.64,
    dragMult: 0.72,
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
    keyLightIntensity: 1.65,
    hemiSky: 0x9cd4ff,
    hemiGround: 0x1b2b44,
    hemiIntensity: 0.95,
  },
  {
    id: 'storm',
    index: 3,
    name: 'Schicht 3 · Sonnenwind-Sturm',
    shortName: 'S3 · Sturm',
    summary: 'Periodische Sonnenwind-Böen schieben dein Schiff seitlich ab, während P2 & P5 sanft auf- und abgleiten.',
    gravityMult: 0.95,
    dragMult: 0.92,
    fuelEnabled: true,
    movingPads: true,
    windEnabled: true,
    nightMode: false,
    meteorsEnabled: false,
    skyZenith: 0x1a0e22,
    skyHorizon: 0x4a2736,
    skyAbyss: 0x0d0712,
    skyNebula: 0x6b342b,
    fogColor: 0x2c1928,
    keyLightColor: 0xffd29d,
    keyLightIntensity: 1.85,
    hemiSky: 0xf7b281,
    hemiGround: 0x2d1828,
    hemiIntensity: 0.88,
  },
  {
    id: 'night',
    index: 4,
    name: 'Schicht 4 · Nachtschicht & Schwerlast',
    shortName: 'S4 · Nacht',
    summary: 'Stärkere Gravitation, abgedunkelter Sektor mit Bord-Scheinwerfern und glühende Meteoriten.',
    gravityMult: 1.24,
    dragMult: 1.05,
    fuelEnabled: true,
    movingPads: true,
    windEnabled: false,
    nightMode: true,
    meteorsEnabled: true,
    skyZenith: 0x040812,
    skyHorizon: 0x0d2633,
    skyAbyss: 0x02040a,
    skyNebula: 0x133c44,
    fogColor: 0x081721,
    keyLightColor: 0x93d5ff,
    keyLightIntensity: 0.72,
    hemiSky: 0x47829e,
    hemiGround: 0x0a131c,
    hemiIntensity: 0.42,
  },
];

export const UPGRADE_CATALOG: UpgradeOption[] = [
  {
    id: 'brakeBoost',
    title: 'Turbo-Bremsdüsen',
    effect: '+22% Schub & Gegenschub',
    detail: 'Präziseres Abbremsen vor der Landung und mehr Reserve bei starker Gravitation.',
  },
  {
    id: 'thermoBox',
    title: 'Isolier-Thermobox',
    effect: '+20% Lieferzeit & Trinkgeld',
    detail: 'Hält Pizzen länger heiss und steigert den Zeit-Bonus pro Lieferung.',
  },
  {
    id: 'reinforcedHull',
    title: 'Titan-Rumpf & Reparatur',
    effect: '100% Rumpf & -25% Schaden',
    detail: 'Sofortige Vollreparatur plus deutlich stabilere Hülle gegen Rempler.',
  },
  {
    id: 'fuelSaver',
    title: 'Öko-Reaktor',
    effect: '-25% Treibstoffverbrauch',
    detail: 'Längere Reichweite zwischen Tankstopps auf P1 & P6 und schnelleres Auftanken.',
  },
];

export function getShiftForDeliveries(deliveries: number): ShiftConfig {
  const shiftNumber = Math.floor(deliveries / 5);
  const base = SHIFT_ROTATION[shiftNumber % SHIFT_ROTATION.length];
  if (shiftNumber < SHIFT_ROTATION.length) {
    return base;
  }
  // Beyond Pizza 20, keep rotating shifts with escalated shift number & fuel/moving pads active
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
