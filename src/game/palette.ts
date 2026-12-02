import * as THREE from 'three';

/**
 * Single Source of Truth Art Bible for Space Pizza:
 * "Crisp Ceramic-White, Vibrant Pizza-Orange & Cyan-Trimmed Flat-Shaded Low-Poly"
 * Harmonized directly with the orbital hangar diorama & low-poly upgrade renders.
 */
export const PALETTE = {
  // Deep Crisp Midnight Space Backdrop (no muddy washed-out haze)
  spaceZenith: 0x060c1a,
  spaceHorizon: 0x101c33,
  spaceAbyss: 0x040812,
  fogColor: 0x091122,

  // 60% Crisp Aerospace Neutrals (calibrated satin off-white so matte hulls NEVER trigger HDR bloom)
  ceramicCream: 0xbcc7d4, // Clean matte ceramic off-white (shuttle, pad rims, modular bays)
  warmStone: 0xa4b2c2, // Cool light grey-white trim
  graphiteSlate: 0x243148, // Crisp mid-dark slate hull & frames
  deepHull: 0x131c2d, // Deep charcoal-navy landing deck & undercarriage
  alloySteel: 0x647692, // Brushed steel trusses, masts, landing gear
  basaltRock: 0x738198, // Bright flat-shaded low-poly asteroid grey (pops crisply against dark sky!)

  // 30% Signature Space-Pizza Orange & Industrial Accents
  saffronGold: 0xf97316, // Vibrant Space-Pizza Orange (nosecone, stripes, tailfin, pipes)
  terracottaRed: 0xea580c, // Deep vibrant burnt-orange / tomato accent
  rustCopper: 0xd97706, // Warm golden-orange thruster collars & beacons
  cargoBlue: 0x2b6cb0, // Industrial blue shipping containers (matches hangar dock!)

  // 10% Functional Emissive Signals
  warmWindow: 0xfde047, // Bright warm gold window & beacon glow
  ovenAmber: 0xffa726, // Glowing amber runway strips & corner domes
  mintTeal: 0x34d399, // Crisp emerald delivery / eco-reactor signal
  skyHolo: 0x38bdf8, // Electric cyan catwalk trim & orbital ring glow
  signalCoral: 0xf43f5e, // High-contrast warning / tail-light red
} as const;

export const PALETTE_HEX = {
  ceramicCream: '#b8c4d2',
  graphiteSlate: '#243148',
  deepHull: '#131c2d',
  alloySteel: '#647692',
  saffronGold: '#f97316',
  terracottaRed: '#ea580c',
  warmWindow: '#fde047',
  ovenAmber: '#fbbf24',
  mintTeal: '#34d399',
  skyHolo: '#38bdf8',
  signalCoral: '#f43f5e',
} as const;

export interface SharedMaterials {
  ceramic: THREE.MeshStandardMaterial;
  warmStone: THREE.MeshStandardMaterial;
  graphite: THREE.MeshStandardMaterial;
  deepHull: THREE.MeshStandardMaterial;
  alloy: THREE.MeshStandardMaterial;
  saffron: THREE.MeshStandardMaterial;
  terracotta: THREE.MeshStandardMaterial;
  copper: THREE.MeshStandardMaterial;
  cargoBlue: THREE.MeshStandardMaterial;
  canopy: THREE.MeshStandardMaterial;
  windowGlow: THREE.MeshStandardMaterial;
  ovenGlow: THREE.MeshStandardMaterial;
  tealGlow: THREE.MeshStandardMaterial;
  cyanGlow: THREE.MeshStandardMaterial;
  coralGlow: THREE.MeshStandardMaterial;
  basalt: THREE.MeshStandardMaterial;
  oreCrystal: THREE.MeshStandardMaterial;
  dispose: () => void;
}

/**
 * Shared flat-shaded low-poly PBR material library with clean toy-like matte shading
 * so every 3D polygon facet reads razor-sharp like a Blender low-poly diorama.
 */
export function createSharedMaterials(): SharedMaterials {
  const ceramic = new THREE.MeshStandardMaterial({
    color: PALETTE.ceramicCream,
    roughness: 0.84,
    metalness: 0.02,
    flatShading: true,
  });
  const warmStone = new THREE.MeshStandardMaterial({
    color: PALETTE.warmStone,
    roughness: 0.86,
    metalness: 0.03,
    flatShading: true,
  });
  const graphite = new THREE.MeshStandardMaterial({
    color: PALETTE.graphiteSlate,
    roughness: 0.62,
    metalness: 0.16,
    flatShading: true,
  });
  const deepHull = new THREE.MeshStandardMaterial({
    color: PALETTE.deepHull,
    roughness: 0.68,
    metalness: 0.14,
    flatShading: true,
  });
  const alloy = new THREE.MeshStandardMaterial({
    color: PALETTE.alloySteel,
    roughness: 0.56,
    metalness: 0.24,
    flatShading: true,
  });
  const saffron = new THREE.MeshStandardMaterial({
    color: PALETTE.saffronGold,
    roughness: 0.54,
    metalness: 0.06,
    flatShading: true,
  });
  const terracotta = new THREE.MeshStandardMaterial({
    color: PALETTE.terracottaRed,
    roughness: 0.56,
    metalness: 0.06,
    flatShading: true,
  });
  const copper = new THREE.MeshStandardMaterial({
    color: PALETTE.rustCopper,
    roughness: 0.5,
    metalness: 0.2,
    flatShading: true,
  });
  const cargoBlue = new THREE.MeshStandardMaterial({
    color: PALETTE.cargoBlue,
    roughness: 0.62,
    metalness: 0.1,
    flatShading: true,
  });
  const canopy = new THREE.MeshStandardMaterial({
    color: 0x3b729c,
    emissive: 0x1b4668,
    emissiveIntensity: 0.35,
    roughness: 0.28,
    metalness: 0.2,
    flatShading: true,
  });
  const windowGlow = new THREE.MeshStandardMaterial({
    color: PALETTE.warmWindow,
    emissive: PALETTE.ovenAmber,
    emissiveIntensity: 2.85,
    roughness: 0.28,
    metalness: 0.04,
    flatShading: true,
  });
  const ovenGlow = new THREE.MeshStandardMaterial({
    color: PALETTE.ovenAmber,
    emissive: 0xf97316,
    emissiveIntensity: 3.15,
    roughness: 0.26,
    metalness: 0.04,
    flatShading: true,
  });
  const tealGlow = new THREE.MeshStandardMaterial({
    color: PALETTE.mintTeal,
    emissive: PALETTE.mintTeal,
    emissiveIntensity: 2.95,
    roughness: 0.24,
    flatShading: true,
  });
  const cyanGlow = new THREE.MeshStandardMaterial({
    color: PALETTE.skyHolo,
    emissive: PALETTE.skyHolo,
    emissiveIntensity: 3.1,
    roughness: 0.22,
    flatShading: true,
  });
  const coralGlow = new THREE.MeshStandardMaterial({
    color: PALETTE.signalCoral,
    emissive: PALETTE.signalCoral,
    emissiveIntensity: 3.35,
    roughness: 0.24,
    flatShading: true,
  });
  const basalt = new THREE.MeshStandardMaterial({
    color: PALETTE.basaltRock,
    roughness: 0.82,
    metalness: 0.05,
    flatShading: true,
  });
  const oreCrystal = new THREE.MeshStandardMaterial({
    color: PALETTE.warmWindow,
    emissive: 0xfbbf24,
    emissiveIntensity: 3.0,
    roughness: 0.24,
    metalness: 0.22,
    flatShading: true,
  });

  const all = [
    ceramic,
    warmStone,
    graphite,
    deepHull,
    alloy,
    saffron,
    terracotta,
    copper,
    cargoBlue,
    canopy,
    windowGlow,
    ovenGlow,
    tealGlow,
    cyanGlow,
    coralGlow,
    basalt,
    oreCrystal,
  ];

  return {
    ceramic,
    warmStone,
    graphite,
    deepHull,
    alloy,
    saffron,
    terracotta,
    copper,
    cargoBlue,
    canopy,
    windowGlow,
    ovenGlow,
    tealGlow,
    cyanGlow,
    coralGlow,
    basalt,
    oreCrystal,
    dispose: () => {
      for (const m of all) m.dispose();
    },
  };
}
