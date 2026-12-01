import * as THREE from 'three';

/**
 * Single Source of Truth Art Bible for Space Pizza:
 * "Cassette-Orbital Faceted Low-Poly"
 * Every 3D asset, texture, and radar element draws from this exact palette
 * and unified faceted matte-satin PBR finish.
 */
export const PALETTE = {
  // Atmosphere & Space Backdrop
  spaceZenith: 0x0b1224,
  spaceHorizon: 0x1c2744,
  spaceAbyss: 0x070b16,
  fogColor: 0x131c33,

  // 60% Architectural Neutrals
  ceramicCream: 0xe8e0d2,
  warmStone: 0xc9bfb0,
  graphiteSlate: 0x263044,
  deepHull: 0x192131,
  alloySteel: 0x5d6d85,
  basaltRock: 0x3b455c,

  // 30% Brand & Retro-Courier Accents
  saffronGold: 0xf2a93b,
  terracottaRed: 0xd94b38,
  rustCopper: 0xb85a3a,

  // 10% Functional Emissive Signals
  warmWindow: 0xffd57e,
  ovenAmber: 0xff9f38,
  mintTeal: 0x38d9a9,
  skyHolo: 0x5cc8ff,
  signalCoral: 0xf45b69,
} as const;

export const PALETTE_HEX = {
  ceramicCream: '#e8e0d2',
  graphiteSlate: '#263044',
  deepHull: '#192131',
  alloySteel: '#5d6d85',
  saffronGold: '#f2a93b',
  terracottaRed: '#d94b38',
  warmWindow: '#ffd57e',
  mintTeal: '#38d9a9',
  skyHolo: '#5cc8ff',
  signalCoral: '#f45b69',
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
  canopy: THREE.MeshStandardMaterial;
  windowGlow: THREE.MeshStandardMaterial;
  ovenGlow: THREE.MeshStandardMaterial;
  tealGlow: THREE.MeshStandardMaterial;
  coralGlow: THREE.MeshStandardMaterial;
  basalt: THREE.MeshStandardMaterial;
  oreCrystal: THREE.MeshStandardMaterial;
  dispose: () => void;
}

/**
 * Shared faceted low-poly PBR material library so every asset shares identical
 * surface response, facet crispness, and color harmony.
 */
export function createSharedMaterials(): SharedMaterials {
  const ceramic = new THREE.MeshStandardMaterial({
    color: PALETTE.ceramicCream,
    roughness: 0.7,
    metalness: 0.08,
    flatShading: true,
  });
  const warmStone = new THREE.MeshStandardMaterial({
    color: PALETTE.warmStone,
    roughness: 0.76,
    metalness: 0.06,
    flatShading: true,
  });
  const graphite = new THREE.MeshStandardMaterial({
    color: PALETTE.graphiteSlate,
    roughness: 0.6,
    metalness: 0.34,
    flatShading: true,
  });
  const deepHull = new THREE.MeshStandardMaterial({
    color: PALETTE.deepHull,
    roughness: 0.66,
    metalness: 0.32,
    flatShading: true,
  });
  const alloy = new THREE.MeshStandardMaterial({
    color: PALETTE.alloySteel,
    roughness: 0.48,
    metalness: 0.48,
    flatShading: true,
  });
  const saffron = new THREE.MeshStandardMaterial({
    color: PALETTE.saffronGold,
    roughness: 0.48,
    metalness: 0.16,
    flatShading: true,
  });
  const terracotta = new THREE.MeshStandardMaterial({
    color: PALETTE.terracottaRed,
    roughness: 0.56,
    metalness: 0.12,
    flatShading: true,
  });
  const copper = new THREE.MeshStandardMaterial({
    color: PALETTE.rustCopper,
    roughness: 0.44,
    metalness: 0.52,
    flatShading: true,
  });
  const canopy = new THREE.MeshStandardMaterial({
    color: 0x264b68,
    emissive: 0x163852,
    emissiveIntensity: 0.38,
    roughness: 0.24,
    metalness: 0.35,
    flatShading: true,
  });
  const windowGlow = new THREE.MeshStandardMaterial({
    color: PALETTE.warmWindow,
    emissive: PALETTE.ovenAmber,
    emissiveIntensity: 0.85,
    roughness: 0.35,
    metalness: 0.05,
    flatShading: true,
  });
  const ovenGlow = new THREE.MeshStandardMaterial({
    color: PALETTE.ovenAmber,
    emissive: 0xe86f24,
    emissiveIntensity: 1.15,
    roughness: 0.35,
    flatShading: true,
  });
  const tealGlow = new THREE.MeshStandardMaterial({
    color: PALETTE.mintTeal,
    emissive: PALETTE.mintTeal,
    emissiveIntensity: 0.78,
    roughness: 0.32,
    flatShading: true,
  });
  const coralGlow = new THREE.MeshStandardMaterial({
    color: PALETTE.signalCoral,
    emissive: PALETTE.signalCoral,
    emissiveIntensity: 0.9,
    roughness: 0.35,
    flatShading: true,
  });
  const basalt = new THREE.MeshStandardMaterial({
    color: PALETTE.basaltRock,
    roughness: 0.84,
    metalness: 0.14,
    flatShading: true,
  });
  const oreCrystal = new THREE.MeshStandardMaterial({
    color: PALETTE.saffronGold,
    emissive: 0xd97706,
    emissiveIntensity: 0.45,
    roughness: 0.36,
    metalness: 0.28,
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
    canopy,
    windowGlow,
    ovenGlow,
    tealGlow,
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
    canopy,
    windowGlow,
    ovenGlow,
    tealGlow,
    coralGlow,
    basalt,
    oreCrystal,
    dispose: () => {
      for (const m of all) m.dispose();
    },
  };
}
