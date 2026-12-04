import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { CockpitDashDisplay } from './cockpitDisplay';
import { getPlatformHouseTransform } from './levelData';
import { createSharedMaterials, PALETTE, type SharedMaterials } from './palette';
import { CUSTOMER_PORTRAITS } from './portraits';
import {
  createFuelSignTexture,
  createGarageSignTexture,
  createGlowSpriteTexture,
  createLandingReticleTexture,
  createPadDeckTexture,
  createPizzaSignTexture,
} from './textures';
import type {
  CameraMode,
  GoodieKind,
  ObstacleState,
  PlatformDef,
  TrafficVehicleState,
  WorldState,
} from './types';

interface PlatformVisual {
  def: PlatformDef;
  group: THREE.Group;
  beaconMesh: THREE.Mesh;
  beaconMat: THREE.MeshBasicMaterial;
  rimLights: THREE.MeshStandardMaterial;
  beaconCapMat: THREE.MeshStandardMaterial;
  landingHalos: THREE.Sprite[];
  landingHaloMat: THREE.SpriteMaterial;
  portraitGroup: THREE.Group;
  portraitSprite: THREE.Sprite;
  portraitMat: THREE.SpriteMaterial;
  portraitGlow: THREE.Sprite;
  portraitGlowMat: THREE.SpriteMaterial;
  portraitBaseY: number;
  currentPortraitPath: string | null;
  dishSpinner?: THREE.Object3D;
  fuelGaugeMat?: THREE.MeshStandardMaterial;
}

interface ObstacleVisual {
  id: string;
  group: THREE.Group;
  spinner?: THREE.Object3D;
  glowHalos?: Array<{ sprite: THREE.Sprite; baseScale: number; phase: number }>;
}

interface MeteorVisual {
  id: string;
  group: THREE.Group;
}

interface WindStreak {
  x: number;
  y: number;
  z: number;
  speed: number;
  len: number;
}

interface ExhaustParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
}

// Reusable math objects at module scope (zero GC in render loop)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _quatA = new THREE.Quaternion();
const _yUp = new THREE.Vector3(0, 1, 0);
const _localEye = new THREE.Vector3();
const _localLook = new THREE.Vector3();
const _worldUp = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _tmpColor = new THREE.Color();

export function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class SpacePizzaScene3D {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly isSoftwareGl: boolean;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;

  private readonly mats: SharedMaterials;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly fog: THREE.FogExp2;
  private skyUniforms!: {
    uZenith: { value: THREE.Color };
    uHorizon: { value: THREE.Color };
    uAbyss: { value: THREE.Color };
    uNebula: { value: THREE.Color };
  };
  private floorGridUniforms!: {
    uTime: { value: number };
    uShipPos: { value: THREE.Vector3 };
  };
  private sideWallUniforms!: {
    uTime: { value: number };
    uShipPos: { value: THREE.Vector3 };
    uRadius: { value: number };
  };
  private sideBoundaryCylinder!: THREE.Mesh;
  private readonly sideBoundaryRadius = 53.2;

  private readonly shipGroup: THREE.Group;
  private readonly exteriorShipGroup: THREE.Group;
  private readonly cockpitGroup: THREE.Group;
  private readonly cockpitDisplay: CockpitDashDisplay;
  private readonly cockpitStick: THREE.Group;
  private readonly cockpitThrottle: THREE.Group;
  private readonly cockpitThrustBar: THREE.Mesh;
  private readonly cockpitSpeedMat: THREE.MeshStandardMaterial;
  private readonly cockpitPizzaCharm: THREE.Group;
  private readonly cockpitFrontLegs: THREE.Group[] = [];
  private readonly landingStruts: THREE.Group[] = [];
  private readonly mainFlame: THREE.Mesh;
  private readonly mainFlameGlow: THREE.Sprite;
  private readonly rearFlames: THREE.Mesh[] = [];
  private readonly rearFlameGlows: THREE.Sprite[] = [];
  private readonly retroFlames: THREE.Mesh[] = [];
  private readonly retroFlameGlows: THREE.Sprite[] = [];
  private readonly shipThrusterLight: THREE.PointLight;
  private readonly shipHeadlight: THREE.SpotLight;
  private readonly headlightBeamMat: THREE.MeshBasicMaterial;
  private readonly headlightBeams: THREE.Mesh[] = [];
  private readonly headlightHalos: THREE.Sprite[] = [];
  private readonly guideLine: THREE.Line;
  private readonly guideRing: THREE.Mesh;
  private readonly guideRingMat: THREE.MeshBasicMaterial;
  private readonly hotBoxGlowMat: THREE.MeshStandardMaterial;

  private readonly glowTex: THREE.CanvasTexture;
  private readonly portraitTextures: Map<string, THREE.Texture> = new Map();

  private readonly platformVisuals: Map<number, PlatformVisual> = new Map();
  private readonly obstacleVisuals: Map<string, ObstacleVisual> = new Map();
  private readonly meteorVisuals: Map<string, MeteorVisual> = new Map();
  private readonly trafficVisuals: Map<string, THREE.Group> = new Map();
  private readonly bgRadarDishes: THREE.Object3D[] = [];
  private readonly bgWarningHalos: Array<{ sprite: THREE.Sprite; phase: number }> = [];
  private readonly policeVisual: {
    group: THREE.Group;
    blueMat: THREE.MeshStandardMaterial;
    redMat: THREE.MeshStandardMaterial;
    sirenLight: THREE.PointLight;
    blueHalo: THREE.Sprite;
    redHalo: THREE.Sprite;
    boostFlames: THREE.Mesh[];
    boostGlows: THREE.Sprite[];
  };
  private readonly fuelTankerVisual: {
    group: THREE.Group;
    beaconMat: THREE.MeshStandardMaterial;
    beaconHalo: THREE.Sprite;
    hoseBeam: THREE.Mesh;
    hoseMat: THREE.MeshBasicMaterial;
    hoverGlows: THREE.Sprite[];
  };
  private readonly goodieVisuals: Map<
    string,
    {
      group: THREE.Group;
      variants: Record<GoodieKind, THREE.Group>;
      ring: THREE.Mesh;
      ringMat: THREE.MeshStandardMaterial;
      halo: THREE.Sprite;
      haloMat: THREE.SpriteMaterial;
    }
  > = new Map();

  // Instanced faceted exhaust particles
  private readonly exhaustMesh: THREE.InstancedMesh;
  private readonly exhaustParticles: ExhaustParticle[] = [];
  private readonly maxParticles = 72;

  // Instanced lunar landing & hover dust ring particles
  private readonly dustMesh: THREE.InstancedMesh;
  private readonly dustParticles: ExhaustParticle[] = [];
  private readonly maxDust = 64;

  // Instanced solar wind streaks (Shift 3+)
  private readonly windMesh: THREE.InstancedMesh;
  private readonly windStreaks: WindStreak[] = [];
  private readonly maxWindStreaks = 32;

  // Reusable 3D crash explosion debris + tumbling pizza boxes (zero per-frame allocations)
  private readonly wreckGroup: THREE.Group;
  private readonly wreckPieces: Array<{
    mesh: THREE.Object3D;
    vx: number;
    vy: number;
    vz: number;
    rx: number;
    ry: number;
    rz: number;
  }> = [];
  private readonly wreckFlashMesh: THREE.Mesh;
  private readonly wreckFlashMat: THREE.MeshBasicMaterial;
  private readonly wreckLight: THREE.PointLight;
  private wreckActive = false;
  private wreckElapsed = 0;

  // Camera smooth state
  private camPos = new THREE.Vector3(0, 12, 44);
  private camLook = new THREE.Vector3(0, 6, 28);
  private headSwayX = 0;
  private headSwayY = 0;
  private headSwayZ = 0;
  private cockpitPitchDip = 0;
  private charmSwingX = 0;
  private charmSwingZ = 0;
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(container: HTMLElement, world: WorldState) {
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);
    const effectiveDpr = this.computeEffectivePixelRatio(width, height);
    this.renderer.setPixelRatio(effectiveDpr);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.renderer.setSize(width, height);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(PALETTE.fogColor);
    this.fog = new THREE.FogExp2(PALETTE.fogColor, 0.0024);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(56, width / height, 0.08, 420);
    this.camera.position.copy(this.camPos);

    // GPU-only HDR Post-Processing Selective Neon Bloom
    // Half-resolution bloom + 2x MSAA + adaptive pixel budget keeps Ultrawide monitors silky smooth!
    // High threshold (1.55) keeps all matte ceramic-white hulls, pad rims & signs 100% crisp & un-bloomed,
    // while true HDR neon emissives (>2.4) radiate clean colorful halos!
    if (!this.isSoftwareGl) {
      const renderTarget = new THREE.WebGLRenderTarget(width, height, {
        type: THREE.HalfFloatType,
        samples: 2,
      });
      this.composer = new EffectComposer(this.renderer, renderTarget);
      this.composer.setPixelRatio(effectiveDpr);
      this.composer.setSize(width, height);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5))),
        0.54, // crisp selective neon halo strength
        0.42, // tight clean glow spread
        1.55 // high HDR threshold: matte white NEVER blooms, only true emissive neon glows!
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
      this.disposables.push(renderTarget);
    }

    // Subtle studio environment reflection (kept calm so matte off-white stays below bloom threshold)
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.06).texture;
    this.scene.environment = envTex;
    this.scene.environmentIntensity = 0.24;
    this.disposables.push(envTex);
    pmremGenerator.dispose();

    // Shared faceted low-poly PBR material library (single cohesive style)
    this.mats = createSharedMaterials();

    // Crisp toy-like Blender diorama 3-point lighting rig (dynamically lerped per 5-pizza shift)
    this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x162038, 0.68);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff5e4, 1.48);
    this.keyLight.position.set(42, 68, 38);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = 1024;
    this.keyLight.shadow.mapSize.height = 1024;
    this.keyLight.shadow.camera.near = 10;
    this.keyLight.shadow.camera.far = 170;
    const d = 62;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.72);
    this.rimLight.position.set(-48, 28, -50);
    this.scene.add(this.rimLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const pizzaSignTex = createPizzaSignTexture(maxAniso);
    const fuelSignTex = createFuelSignTexture(maxAniso);
    const garageSignTex = createGarageSignTexture(maxAniso);
    this.glowTex = createGlowSpriteTexture();
    this.disposables.push(pizzaSignTex, fuelSignTex, garageSignTex, this.glowTex);

    // Preload low-poly customer portrait JPGs for floating 3D roof billboards
    const texLoader = new THREE.TextureLoader();
    for (const path of CUSTOMER_PORTRAITS) {
      const tex = texLoader.load(path);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = Math.min(8, maxAniso);
      this.portraitTextures.set(path, tex);
      this.disposables.push(tex);
    }

    // Build cohesive atmospheric sky-dome, faceted ringed planet, and modular orbital ring
    this.buildSpaceEnvironment();

    // Build all modular octagonal landing platforms & Ceramic-Slate outpost houses
    for (const pad of world.platforms) {
      const vis = this.buildPlatform(pad, maxAniso, pizzaSignTex, fuelSignTex, garageSignTex);
      this.platformVisuals.set(pad.id, vis);
      this.scene.add(vis.group);
    }

    // Build unified faceted obstacles (drones & mineral asteroids)
    for (const obs of world.obstacles) {
      const vis = this.buildObstacle(obs);
      this.obstacleVisuals.set(obs.id, vis);
      this.scene.add(vis.group);
    }

    // Build pool of 4 glowing faceted meteors (active in Night Shift / Shift 4+)
    for (const m of world.meteors) {
      const vis = this.buildMeteor(m.id, m.radius);
      this.meteorVisuals.set(m.id, vis);
      this.scene.add(vis.group);
    }

    // Build Fifth-Element style flying orbital traffic hover-cars
    for (const car of world.traffic) {
      const carGroup = this.buildTrafficVehicle(car);
      this.trafficVisuals.set(car.id, carGroup);
      this.scene.add(carGroup);
    }

    // Build Space-Polizei Interceptor Cruiser (patrols & chases after traffic bumps!)
    this.policeVisual = this.buildPoliceCruiser();
    this.scene.add(this.policeVisual.group);

    // Build Tankwart Ben's Emergency Flying Fuel Tanker Truck (arrives when stranded with 0% fuel!)
    this.fuelTankerVisual = this.buildFuelTankerTruck();
    this.fuelTankerVisual.group.visible = false;
    this.fuelTankerVisual.hoseBeam.visible = false;
    this.scene.add(this.fuelTankerVisual.group);
    this.scene.add(this.fuelTankerVisual.hoseBeam);

    // Build floating collectible 3D Goodies (Gold Tip Coin, Mini Fuel Cell, Time Crystal, Nano Repair)
    for (const g of world.goodies) {
      const vis = this.buildGoodieVisual();
      this.goodieVisuals.set(g.id, vis);
      this.scene.add(vis.group);
    }

    // Build unified faceted Space Pizza Courier Ship + First-Person Cockpit Interior
    const shipParts = this.buildShip(pizzaSignTex);
    this.shipGroup = shipParts.group;
    this.exteriorShipGroup = shipParts.exteriorGroup;
    this.landingStruts = shipParts.struts;
    this.mainFlame = shipParts.mainFlame;
    this.mainFlameGlow = shipParts.mainFlameGlow;
    this.rearFlames = shipParts.rearFlames;
    this.rearFlameGlows = shipParts.rearFlameGlows;
    this.retroFlames = shipParts.retroFlames;
    this.retroFlameGlows = shipParts.retroFlameGlows;
    this.shipThrusterLight = shipParts.thrusterLight;
    this.shipHeadlight = shipParts.headlight;
    this.headlightBeamMat = shipParts.headlightBeamMat;
    this.headlightBeams = shipParts.headlightBeams;
    this.headlightHalos = shipParts.headlightHalos;
    this.hotBoxGlowMat = shipParts.hotBoxGlowMat;

    this.cockpitDisplay = new CockpitDashDisplay(maxAniso);
    this.disposables.push(this.cockpitDisplay);
    const cockpitParts = this.buildCockpit(this.cockpitDisplay.texture);
    this.cockpitGroup = cockpitParts.group;
    this.cockpitStick = cockpitParts.stick;
    this.cockpitThrottle = cockpitParts.throttle;
    this.cockpitThrustBar = cockpitParts.thrustBar;
    this.cockpitSpeedMat = cockpitParts.speedMat;
    this.cockpitPizzaCharm = cockpitParts.pizzaCharm;
    this.cockpitFrontLegs = cockpitParts.frontLegs;
    this.cockpitGroup.visible = false;
    this.shipGroup.add(this.cockpitGroup);

    this.scene.add(this.shipGroup);

    // Build vertical downward landing guide laser + octagonal alignment reticle
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -10, 0),
    ]);
    const lineMat = new THREE.LineBasicMaterial({
      color: PALETTE.mintTeal,
      transparent: true,
      opacity: 0.55,
    });
    this.guideLine = new THREE.Line(lineGeo, lineMat);
    this.scene.add(this.guideLine);
    this.disposables.push(lineGeo, lineMat);

    const reticleTex = createLandingReticleTexture();
    const ringGeo = new THREE.PlaneGeometry(3.6, 3.6);
    this.guideRingMat = new THREE.MeshBasicMaterial({
      map: reticleTex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.guideRing = new THREE.Mesh(ringGeo, this.guideRingMat);
    this.guideRing.rotation.x = -Math.PI / 2;
    this.scene.add(this.guideRing);
    this.disposables.push(reticleTex, ringGeo, this.guideRingMat);

    // Build instanced faceted diamond exhaust particle pool
    const partGeo = new THREE.OctahedronGeometry(0.24, 0);
    const partMat = new THREE.MeshBasicMaterial({
      color: PALETTE.warmWindow,
      transparent: true,
      opacity: 0.82,
    });
    this.exhaustMesh = new THREE.InstancedMesh(partGeo, partMat, this.maxParticles);
    this.exhaustMesh.frustumCulled = false;
    for (let i = 0; i < this.maxParticles; i++) {
      this.exhaustParticles.push({
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
        scale: 0.001,
      });
      _dummy.position.set(0, -999, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.exhaustMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.exhaustMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.exhaustMesh);
    this.disposables.push(partGeo, partMat);

    // Build instanced low-poly landing & hover dust puff pool
    const dustGeo = new THREE.DodecahedronGeometry(0.32, 0);
    const dustMat = new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      emissive: 0x94a3b8,
      emissiveIntensity: 0.22,
      roughness: 0.92,
      metalness: 0.0,
      transparent: true,
      opacity: 0.56,
      flatShading: true,
      depthWrite: false,
    });
    this.dustMesh = new THREE.InstancedMesh(dustGeo, dustMat, this.maxDust);
    this.dustMesh.frustumCulled = false;
    for (let i = 0; i < this.maxDust; i++) {
      this.dustParticles.push({
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.75,
        scale: 0.001,
      });
      _dummy.position.set(0, -999, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.dustMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.dustMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.dustMesh);
    this.disposables.push(dustGeo, dustMat);

    // Build instanced solar wind gust streaks (Shift 3+)
    const windGeo = new THREE.BoxGeometry(3.2, 0.06, 0.06);
    const windMat = new THREE.MeshBasicMaterial({
      color: PALETTE.warmWindow,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.windMesh = new THREE.InstancedMesh(windGeo, windMat, this.maxWindStreaks);
    this.windMesh.frustumCulled = false;
    this.windMesh.visible = false;
    for (let i = 0; i < this.maxWindStreaks; i++) {
      this.windStreaks.push({
        x: (Math.random() - 0.5) * 64,
        y: 2 + Math.random() * 34,
        z: (Math.random() - 0.5) * 64,
        speed: 22 + Math.random() * 14,
        len: 0.7 + Math.random() * 0.9,
      });
      _dummy.position.set(0, -999, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.windMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.windMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.windMesh);
    this.disposables.push(windGeo, windMat);

    // Build reusable 3D explosion wreckage + flying pizza boxes (Punkt 4)
    const wreck = this.buildWreckagePool();
    this.wreckGroup = wreck.group;
    this.wreckPieces = wreck.pieces;
    this.wreckFlashMesh = wreck.flashMesh;
    this.wreckFlashMat = wreck.flashMat;
    this.wreckLight = wreck.light;
    this.wreckGroup.visible = false;
    this.scene.add(this.wreckGroup);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private createGlowHalo(
    colorHex: number,
    scale: number,
    opacity = 0.85
  ): THREE.Sprite {
    const mat = new THREE.SpriteMaterial({
      map: this.glowTex,
      color: colorHex,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.disposables.push(mat);
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(scale, scale, 1);
    return sprite;
  }

  private buildWreckagePool() {
    const group = new THREE.Group();
    const { saffron, terracotta, ceramic, graphite, copper, alloy } = this.mats;

    const pieces: Array<{
      mesh: THREE.Object3D;
      vx: number;
      vy: number;
      vz: number;
      rx: number;
      ry: number;
      rz: number;
    }> = [];

    // 14 faceted low-poly ship wreckage chunks (hull plates, nacelle tubes, hot-box panels, nozzle shards)
    const shardBoxGeo = new THREE.BoxGeometry(0.68, 0.24, 0.54);
    const shardStripGeo = new THREE.BoxGeometry(0.92, 0.14, 0.28);
    const shardPodGeo = new THREE.CylinderGeometry(0.22, 0.28, 0.84, 6);
    const shardConeGeo = new THREE.TetrahedronGeometry(0.46, 0);
    const shardMats = [saffron, terracotta, ceramic, graphite, copper, alloy];
    const shardGeos = [shardBoxGeo, shardStripGeo, shardPodGeo, shardConeGeo];

    for (let i = 0; i < 14; i++) {
      const geo = shardGeos[i % shardGeos.length];
      const mat = shardMats[i % shardMats.length];
      const mesh = new THREE.Mesh(geo, mat);
      mesh.scale.setScalar(0.75 + (i % 3) * 0.28);
      group.add(mesh);
      pieces.push({ mesh, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0 });
    }

    // 6 tumbling low-poly Space Pizza Boxes bursting out of the cargo bay!
    const pizzaBoxGeo = new THREE.BoxGeometry(0.66, 0.11, 0.66);
    const pizzaLidStripeGeo = new THREE.BoxGeometry(0.44, 0.025, 0.16);
    for (let i = 0; i < 6; i++) {
      const boxGroup = new THREE.Group();
      const box = new THREE.Mesh(pizzaBoxGeo, ceramic);
      boxGroup.add(box);
      const stripe = new THREE.Mesh(pizzaLidStripeGeo, terracotta);
      stripe.position.y = 0.068;
      boxGroup.add(stripe);
      group.add(boxGroup);
      pieces.push({ mesh: boxGroup, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0 });
    }

    // Faceted expanding/fading blast core flash + blast PointLight
    const flashGeo = new THREE.IcosahedronGeometry(1.15, 0);
    const flashMat = new THREE.MeshBasicMaterial({
      color: PALETTE.warmWindow,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const flashMesh = new THREE.Mesh(flashGeo, flashMat);
    group.add(flashMesh);

    const light = new THREE.PointLight(PALETTE.ovenAmber, 0, 26, 1.5);
    group.add(light);

    this.disposables.push(
      shardBoxGeo,
      shardStripGeo,
      shardPodGeo,
      shardConeGeo,
      pizzaBoxGeo,
      pizzaLidStripeGeo,
      flashGeo,
      flashMat
    );

    return { group, pieces, flashMesh, flashMat, light };
  }

  public triggerExplosion(x: number, y: number, z: number): void {
    this.wreckActive = true;
    this.wreckElapsed = 0;
    this.wreckGroup.visible = true;

    this.wreckFlashMesh.position.set(x, y, z);
    this.wreckFlashMesh.scale.setScalar(0.8);
    this.wreckFlashMesh.visible = true;
    this.wreckFlashMat.opacity = 0.95;
    this.wreckLight.position.set(x, y, z);
    this.wreckLight.intensity = 14;

    const count = this.wreckPieces.length;
    for (let i = 0; i < count; i++) {
      const p = this.wreckPieces[i];
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const elev = -0.25 + Math.random() * 1.15;
      const spd = 4.6 + Math.random() * 6.8;
      p.mesh.position.set(
        x + (Math.random() - 0.5) * 0.55,
        y + (Math.random() - 0.5) * 0.45,
        z + (Math.random() - 0.5) * 0.55
      );
      p.mesh.rotation.set(
        Math.random() * Math.PI * 2,
        Math.random() * Math.PI * 2,
        Math.random() * Math.PI * 2
      );
      p.vx = Math.cos(angle) * spd;
      p.vy = elev * spd + 1.8;
      p.vz = Math.sin(angle) * spd;
      p.rx = (Math.random() - 0.5) * 8.5;
      p.ry = (Math.random() - 0.5) * 8.5;
      p.rz = (Math.random() - 0.5) * 8.5;
    }

    // Burst of diamond plasma sparks
    for (let i = 0; i < 28; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 4 + Math.random() * 9;
      this.spawnExhaustParticle(
        x,
        y,
        z,
        Math.cos(a) * sp,
        (Math.random() - 0.25) * sp,
        Math.sin(a) * sp,
        1.15 + Math.random() * 0.75
      );
    }
  }

  /** Spawns a 360° expanding lunar dust puff ring across a landing pad deck on touchdown/liftoff */
  public triggerLandingDust(x: number, y: number, z: number, intensity = 1): void {
    const count = Math.round(16 + intensity * 10);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const spd = (2.6 + Math.random() * 3.8) * intensity;
      this.spawnDustParticle(
        x + Math.cos(a) * 0.65,
        y - 0.88,
        z + Math.sin(a) * 0.65,
        Math.cos(a) * spd,
        0.55 + Math.random() * 1.45,
        Math.sin(a) * spd,
        0.85 + Math.random() * 0.75
      );
    }
  }

  /** Spawns celebratory glowing sparks when collecting a floating mid-air Goodie */
  public triggerGoodieBurst(x: number, y: number, z: number, _kind: GoodieKind): void {
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + Math.random() * 0.3;
      const sp = 3.2 + Math.random() * 5.2;
      this.spawnExhaustParticle(
        x,
        y,
        z,
        Math.cos(a) * sp,
        (Math.random() - 0.3) * sp,
        Math.sin(a) * sp,
        0.95 + Math.random() * 0.45
      );
    }
  }

  private spawnDustParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    scale: number
  ): void {
    for (let i = 0; i < this.maxDust; i++) {
      const p = this.dustParticles[i];
      if (p.life <= 0) {
        p.x = x;
        p.y = y;
        p.z = z;
        p.vx = vx;
        p.vy = vy;
        p.vz = vz;
        p.maxLife = 0.55 + Math.random() * 0.42;
        p.life = p.maxLife;
        p.scale = scale;
        return;
      }
    }
  }

  private buildGoodieVisual() {
    const group = new THREE.Group();
    const { ceramic, alloy, graphite } = this.mats;

    // 1. Gold Tip Coin variant
    const tipGroup = new THREE.Group();
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 3.1,
      roughness: 0.22,
      metalness: 0.45,
      flatShading: true,
    });
    const coinGeo = new THREE.CylinderGeometry(0.72, 0.72, 0.22, 10);
    coinGeo.rotateX(Math.PI / 2);
    tipGroup.add(new THREE.Mesh(coinGeo, coinMat));
    const coinCoreGeo = new THREE.OctahedronGeometry(0.36, 0);
    tipGroup.add(new THREE.Mesh(coinCoreGeo, ceramic));
    group.add(tipGroup);

    // 2. Mini Fuel Canister variant
    const fuelGroup = new THREE.Group();
    const fuelBodyMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 2.65,
      roughness: 0.32,
      metalness: 0.25,
      flatShading: true,
    });
    const fuelBandMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 3.25,
      roughness: 0.2,
      flatShading: true,
    });
    const canGeo = new THREE.CylinderGeometry(0.42, 0.46, 1.05, 10);
    fuelGroup.add(new THREE.Mesh(canGeo, fuelBodyMat));
    const canBandGeo = new THREE.CylinderGeometry(0.47, 0.47, 0.24, 10);
    fuelGroup.add(new THREE.Mesh(canBandGeo, fuelBandMat));
    const canCapGeo = new THREE.BoxGeometry(0.55, 0.18, 0.2);
    const canCap = new THREE.Mesh(canCapGeo, alloy);
    canCap.position.y = 0.6;
    fuelGroup.add(canCap);
    group.add(fuelGroup);

    // 3. Time Warp Crystal variant (electric cyan hourglass)
    const timeGroup = new THREE.Group();
    const timeMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x38bdf8,
      emissiveIntensity: 3.3,
      roughness: 0.18,
      metalness: 0.2,
      flatShading: true,
    });
    const coneGeo = new THREE.ConeGeometry(0.5, 0.65, 6);
    const topCone = new THREE.Mesh(coneGeo, timeMat);
    topCone.position.y = 0.34;
    topCone.rotation.x = Math.PI;
    timeGroup.add(topCone);
    const botCone = new THREE.Mesh(coneGeo, timeMat);
    botCone.position.y = -0.34;
    timeGroup.add(botCone);
    const capPlateGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.1, 6);
    for (const cy of [-0.66, 0.66]) {
      const plate = new THREE.Mesh(capPlateGeo, graphite);
      plate.position.y = cy;
      timeGroup.add(plate);
    }
    group.add(timeGroup);

    // 4. Nano-Repair Hull Cross variant
    const repairGroup = new THREE.Group();
    const repairMat = new THREE.MeshStandardMaterial({
      color: 0x6ee7b7,
      emissive: 0x10b981,
      emissiveIntensity: 3.2,
      roughness: 0.22,
      metalness: 0.15,
      flatShading: true,
    });
    const barVGeo = new THREE.BoxGeometry(0.32, 1.05, 0.26);
    const barHGeo = new THREE.BoxGeometry(1.05, 0.32, 0.26);
    repairGroup.add(new THREE.Mesh(barVGeo, repairMat));
    repairGroup.add(new THREE.Mesh(barHGeo, repairMat));
    group.add(repairGroup);

    // Orbiting glowing ring + soft additive halo sprite
    const ringGeo = new THREE.TorusGeometry(1.05, 0.06, 6, 20);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xfbbf24,
      emissiveIntensity: 3.0,
      roughness: 0.2,
      flatShading: true,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    group.add(ring);

    const haloMat = new THREE.SpriteMaterial({
      map: this.glowTex,
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.scale.setScalar(3.4);
    group.add(halo);

    this.disposables.push(
      coinMat,
      coinGeo,
      coinCoreGeo,
      fuelBodyMat,
      fuelBandMat,
      canGeo,
      canBandGeo,
      canCapGeo,
      timeMat,
      coneGeo,
      capPlateGeo,
      repairMat,
      barVGeo,
      barHGeo,
      ringGeo,
      ringMat,
      haloMat
    );

    return {
      group,
      variants: {
        tip: tipGroup,
        fuel: fuelGroup,
        time: timeGroup,
        repair: repairGroup,
      } as Record<GoodieKind, THREE.Group>,
      ring,
      ringMat,
      halo,
      haloMat,
    };
  }

  private buildTrafficVehicle(car: TrafficVehicleState): THREE.Group {
    const group = new THREE.Group();
    const { graphite, deepHull, ceramic, alloy, canopy, windowGlow, coralGlow, tealGlow } = this.mats;

    const paintMat = new THREE.MeshStandardMaterial({
      color: car.colorHex,
      roughness: 0.44,
      metalness: 0.26,
      flatShading: true,
    });
    this.disposables.push(paintMat);

    const isVan = car.style === 'van';
    const isCoupe = car.style === 'coupe';
    const isCab = car.style === 'cab';

    // 1. Primary sculpted low-poly hover-car body (facing -Z)
    const bodyLen = isVan ? 2.95 : isCoupe ? 2.65 : 2.55;
    const bodyW = isVan ? 1.42 : 1.24;
    const bodyH = isVan ? 0.74 : isCoupe ? 0.44 : 0.54;
    const bodyGeo = new THREE.BoxGeometry(bodyW, bodyH, bodyLen);
    const body = new THREE.Mesh(bodyGeo, paintMat);
    group.add(body);

    // Lower graphite hover skirt / bumper chassis
    const skirtGeo = new THREE.BoxGeometry(bodyW + 0.14, 0.2, bodyLen + 0.12);
    const skirt = new THREE.Mesh(skirtGeo, graphite);
    skirt.position.y = -bodyH * 0.5 - 0.04;
    group.add(skirt);

    // 2. Faceted cabin greenhouse & roof detail
    const cabLen = isVan ? 1.95 : isCoupe ? 1.15 : 1.35;
    const cabH = isVan ? 0.44 : isCoupe ? 0.34 : 0.4;
    const cabGeo = new THREE.BoxGeometry(bodyW * 0.82, cabH, cabLen);
    const cab = new THREE.Mesh(cabGeo, canopy);
    cab.position.set(0, bodyH * 0.5 + cabH * 0.45, isVan ? -0.15 : 0.08);
    group.add(cab);

    const roofGeo = new THREE.BoxGeometry(bodyW * 0.72, 0.09, cabLen * 0.88);
    const roof = new THREE.Mesh(roofGeo, isVan ? ceramic : paintMat);
    roof.position.set(0, bodyH * 0.5 + cabH + 0.02, isVan ? -0.15 : 0.08);
    group.add(roof);

    // Signature style accents (Fifth-Element checkered taxi sign / coupe fins / van cargo rack)
    if (isCab) {
      const taxiSignGeo = new THREE.BoxGeometry(0.46, 0.16, 0.16);
      const taxiSign = new THREE.Mesh(taxiSignGeo, windowGlow);
      taxiSign.position.set(0, bodyH * 0.5 + cabH + 0.15, 0.04);
      group.add(taxiSign);

      const stripeGeo = new THREE.BoxGeometry(bodyW + 0.04, 0.12, bodyLen * 0.88);
      const stripe = new THREE.Mesh(stripeGeo, deepHull);
      stripe.position.y = -0.02;
      group.add(stripe);
      this.disposables.push(taxiSignGeo, stripeGeo);
    } else if (isCoupe) {
      const finGeo = new THREE.BoxGeometry(0.1, 0.34, 0.72);
      for (const side of [-1, 1]) {
        const fin = new THREE.Mesh(finGeo, alloy);
        fin.position.set(side * (bodyW * 0.48), bodyH * 0.45, bodyLen * 0.32);
        group.add(fin);
      }
      this.disposables.push(finGeo);
    } else if (isVan) {
      const rackGeo = new THREE.BoxGeometry(bodyW * 0.6, 0.14, 0.9);
      const rack = new THREE.Mesh(rackGeo, alloy);
      rack.position.set(0, bodyH * 0.5 + cabH + 0.12, 0.35);
      group.add(rack);
      this.disposables.push(rackGeo);
    }

    // 3. Dual warm headlights (-Z) + additive headlight glow halos & full-width crimson tail-light bar (+Z)
    const headGeo = new THREE.BoxGeometry(0.28, 0.14, 0.08);
    for (const side of [-1, 1]) {
      const lamp = new THREE.Mesh(headGeo, windowGlow);
      lamp.position.set(side * (bodyW * 0.32), -0.02, -bodyLen * 0.5 - 0.03);
      group.add(lamp);

      const headHalo = this.createGlowHalo(0xfff2c2, 0.82, 0.56);
      headHalo.position.set(side * (bodyW * 0.32), -0.02, -bodyLen * 0.5 - 0.12);
      group.add(headHalo);
    }

    const tailGeo = new THREE.BoxGeometry(bodyW * 0.86, 0.14, 0.08);
    const tailBar = new THREE.Mesh(tailGeo, coralGlow);
    tailBar.position.set(0, 0.02, bodyLen * 0.5 + 0.03);
    group.add(tailBar);

    for (const side of [-1, 1]) {
      const tailHalo = this.createGlowHalo(0xff2d4d, 0.96, 0.72);
      tailHalo.position.set(side * (bodyW * 0.28), 0.02, bodyLen * 0.5 + 0.12);
      group.add(tailHalo);
    }

    // 4. Twin underside glowing anti-grav hover pads
    const padGeo = new THREE.CylinderGeometry(0.26, 0.18, 0.14, 6);
    for (const pz of [-bodyLen * 0.3, bodyLen * 0.3]) {
      const hoverPad = new THREE.Mesh(padGeo, tealGlow);
      hoverPad.position.set(0, -bodyH * 0.5 - 0.16, pz);
      group.add(hoverPad);
    }

    this.disposables.push(bodyGeo, skirtGeo, cabGeo, roofGeo, headGeo, tailGeo, padGeo);
    return group;
  }

  private buildFuelTankerTruck() {
    const group = new THREE.Group();
    const { graphite, alloy, ceramic, canopy, windowGlow, coralGlow, tealGlow } = this.mats;

    const tankRedMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.34,
      metalness: 0.32,
      flatShading: true,
    });
    const hazardYellowMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.42,
      metalness: 0.16,
      flatShading: true,
    });
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.8,
      roughness: 0.2,
      metalness: 0.1,
    });

    // 1. Heavy graphite hover chassis & front bumper (truck faces -Z)
    const chassisGeo = new THREE.BoxGeometry(1.72, 0.34, 4.15);
    const chassis = new THREE.Mesh(chassisGeo, graphite);
    chassis.position.set(0, -0.32, 0.05);
    group.add(chassis);

    const bumperGeo = new THREE.BoxGeometry(1.78, 0.24, 0.28);
    const bumper = new THREE.Mesh(bumperGeo, alloy);
    bumper.position.set(0, -0.34, -2.08);
    group.add(bumper);

    // 2. Pressurized cylindrical red fuel tank (rear section) + end caps + yellow hazard bands + chrome ribs
    const tankGeo = new THREE.CylinderGeometry(0.76, 0.76, 2.45, 14);
    tankGeo.rotateX(Math.PI / 2);
    const tank = new THREE.Mesh(tankGeo, tankRedMat);
    tank.position.set(0, 0.52, 0.78);
    group.add(tank);

    const tankCapGeo = new THREE.CylinderGeometry(0.64, 0.76, 0.22, 14);
    tankCapGeo.rotateX(Math.PI / 2);
    for (const endZ of [-0.52, 2.08]) {
      const cap = new THREE.Mesh(tankCapGeo, alloy);
      cap.position.set(0, 0.52, endZ);
      if (endZ < 0) cap.rotation.y = Math.PI;
      group.add(cap);
    }

    const bandGeo = new THREE.CylinderGeometry(0.79, 0.79, 0.26, 14);
    bandGeo.rotateX(Math.PI / 2);
    for (const bz of [0.15, 1.4]) {
      const band = new THREE.Mesh(bandGeo, hazardYellowMat);
      band.position.set(0, 0.52, bz);
      group.add(band);
    }

    const hatchGeo = new THREE.CylinderGeometry(0.24, 0.28, 0.16, 8);
    const hatch = new THREE.Mesh(hatchGeo, alloy);
    hatch.position.set(0, 1.32, 0.78);
    group.add(hatch);

    // 3. Forward truck cab (ceramic cream + yellow safety stripe + dark tinted windshield)
    const cabGeo = new THREE.BoxGeometry(1.58, 1.06, 1.24);
    const cab = new THREE.Mesh(cabGeo, ceramic);
    cab.position.set(0, 0.36, -1.32);
    group.add(cab);

    const cabStripeGeo = new THREE.BoxGeometry(1.62, 0.2, 1.28);
    const cabStripe = new THREE.Mesh(cabStripeGeo, hazardYellowMat);
    cabStripe.position.set(0, 0.05, -1.32);
    group.add(cabStripe);

    const windGeo = new THREE.BoxGeometry(1.42, 0.44, 0.94);
    const windshield = new THREE.Mesh(windGeo, canopy);
    windshield.position.set(0, 0.56, -1.52);
    group.add(windshield);

    // 4. Roof amber emergency beacon + sprite halo
    const beaconGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.24, 8);
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.set(0, 1.0, -1.25);
    group.add(beacon);

    const beaconHaloMat = new THREE.SpriteMaterial({
      map: this.glowTex,
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beaconHalo = new THREE.Sprite(beaconHaloMat);
    beaconHalo.position.set(0, 1.08, -1.25);
    beaconHalo.scale.setScalar(2.4);
    group.add(beaconHalo);

    // 5. Headlights & rear tail bar
    const headGeo = new THREE.BoxGeometry(0.32, 0.16, 0.08);
    for (const sx of [-0.52, 0.52]) {
      const head = new THREE.Mesh(headGeo, windowGlow);
      head.position.set(sx, -0.02, -1.96);
      group.add(head);
    }
    const tailGeo = new THREE.BoxGeometry(1.42, 0.14, 0.08);
    const tail = new THREE.Mesh(tailGeo, coralGlow);
    tail.position.set(0, -0.14, 2.15);
    group.add(tail);

    // 6. Four corner anti-grav hover pods with underside thruster glows
    const podGeo = new THREE.CylinderGeometry(0.32, 0.24, 0.26, 8);
    const hoverGlows: THREE.Sprite[] = [];
    const podOffsets: Array<[number, number]> = [
      [-0.86, -1.25],
      [0.86, -1.25],
      [-0.86, 1.35],
      [0.86, 1.35],
    ];
    for (const [px, pz] of podOffsets) {
      const pod = new THREE.Mesh(podGeo, tealGlow);
      pod.position.set(px, -0.48, pz);
      group.add(pod);
      const glowMat = new THREE.SpriteMaterial({
        map: this.glowTex,
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const glow = new THREE.Sprite(glowMat);
      glow.position.set(px, -0.68, pz);
      glow.scale.setScalar(1.45);
      group.add(glow);
      hoverGlows.push(glow);
      this.disposables.push(glowMat);
    }

    // 7. World-space glowing fuel transfer hose beam (visible only while actively refueling!)
    const hoseGeo = new THREE.CylinderGeometry(0.11, 0.11, 1, 8);
    const hoseMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const hoseBeam = new THREE.Mesh(hoseGeo, hoseMat);
    hoseBeam.renderOrder = 4;

    this.disposables.push(
      tankRedMat,
      hazardYellowMat,
      beaconMat,
      beaconHaloMat,
      chassisGeo,
      bumperGeo,
      tankGeo,
      tankCapGeo,
      bandGeo,
      hatchGeo,
      cabGeo,
      cabStripeGeo,
      windGeo,
      beaconGeo,
      headGeo,
      tailGeo,
      podGeo,
      hoseGeo,
      hoseMat
    );

    return { group, beaconMat, beaconHalo, hoseBeam, hoseMat, hoverGlows };
  }

  private buildPoliceCruiser() {
    const group = new THREE.Group();
    const { deepHull, ceramic, graphite, alloy, canopy, windowGlow, coralGlow } = this.mats;

    // 1. Sleek authoritative Space-Polizei Interceptor hull (deep navy + ceramic white doors)
    const bodyGeo = new THREE.BoxGeometry(1.42, 0.54, 2.95);
    const body = new THREE.Mesh(bodyGeo, deepHull);
    group.add(body);

    const doorBandGeo = new THREE.BoxGeometry(1.48, 0.42, 1.24);
    const doorBand = new THREE.Mesh(doorBandGeo, ceramic);
    doorBand.position.set(0, 0.02, 0.05);
    group.add(doorBand);

    const noseGeo = new THREE.BoxGeometry(1.18, 0.34, 0.52);
    const nose = new THREE.Mesh(noseGeo, graphite);
    nose.position.set(0, -0.06, -1.62);
    group.add(nose);

    // Faceted windshield cabin
    const cabGeo = new THREE.BoxGeometry(1.16, 0.44, 1.32);
    const cab = new THREE.Mesh(cabGeo, canopy);
    cab.position.set(0, 0.44, 0.08);
    group.add(cab);

    const roofGeo = new THREE.BoxGeometry(1.06, 0.09, 1.12);
    const roof = new THREE.Mesh(roofGeo, ceramic);
    roof.position.set(0, 0.68, 0.08);
    group.add(roof);

    // 2. Twin armored pursuit engine pods + glowing blue boost cones
    const podGeo = new THREE.CylinderGeometry(0.22, 0.28, 1.55, 6);
    podGeo.rotateX(Math.PI / 2);
    const flameGeo = new THREE.ConeGeometry(0.2, 0.95, 5);
    flameGeo.rotateX(Math.PI / 2);
    const flameMat = new THREE.MeshBasicMaterial({
      color: PALETTE.skyHolo,
      transparent: true,
      opacity: 0.9,
    });
    const boostFlames: THREE.Mesh[] = [];
    const boostGlows: THREE.Sprite[] = [];
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(podGeo, graphite);
      pod.position.set(side * 0.92, -0.04, 0.35);
      group.add(pod);

      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.set(side * 0.92, -0.04, 1.55);
      group.add(flame);
      boostFlames.push(flame);

      const boostGlow = this.createGlowHalo(0x38bdf8, 1.45, 0.78);
      boostGlow.position.set(side * 0.92, -0.04, 1.52);
      group.add(boostGlow);
      boostGlows.push(boostGlow);
    }

    // 3. Alternating Blue / Red Roof Strobe Flash Lightbar + Crisp Glow Halos + PointLight!
    const barBaseGeo = new THREE.BoxGeometry(0.96, 0.08, 0.22);
    const barBase = new THREE.Mesh(barBaseGeo, alloy);
    barBase.position.set(0, 0.76, -0.06);
    group.add(barBase);

    const blueMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x2563eb,
      emissiveIntensity: 1.8,
      roughness: 0.25,
      flatShading: true,
    });
    const redMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 0.2,
      roughness: 0.25,
      flatShading: true,
    });
    const lensGeo = new THREE.BoxGeometry(0.38, 0.14, 0.24);
    const blueLens = new THREE.Mesh(lensGeo, blueMat);
    blueLens.position.set(-0.24, 0.85, -0.06);
    group.add(blueLens);

    const redLens = new THREE.Mesh(lensGeo, redMat);
    redLens.position.set(0.24, 0.85, -0.06);
    group.add(redLens);

    // Crisp alternating strobe halos directly on the blue & red roof beacons
    const blueHalo = this.createGlowHalo(0x3b82f6, 2.2, 0.9);
    blueHalo.position.set(-0.24, 0.88, -0.06);
    group.add(blueHalo);

    const redHalo = this.createGlowHalo(0xef4444, 2.2, 0.1);
    redHalo.position.set(0.24, 0.88, -0.06);
    group.add(redHalo);

    const sirenLight = new THREE.PointLight(0x3b82f6, 1.5, 22, 1.6);
    sirenLight.position.set(0, 1.15, -0.06);
    group.add(sirenLight);

    // Headlights & crimson rear brake bar + additive halos
    const headGeo = new THREE.BoxGeometry(0.3, 0.14, 0.08);
    for (const side of [-1, 1]) {
      const lamp = new THREE.Mesh(headGeo, windowGlow);
      lamp.position.set(side * 0.42, -0.02, -1.89);
      group.add(lamp);

      const hHalo = this.createGlowHalo(0xfff2c2, 0.9, 0.62);
      hHalo.position.set(side * 0.42, -0.02, -1.96);
      group.add(hHalo);
    }
    const tailGeo = new THREE.BoxGeometry(1.18, 0.14, 0.08);
    const tailBar = new THREE.Mesh(tailGeo, coralGlow);
    tailBar.position.set(0, 0.04, 1.5);
    group.add(tailBar);

    for (const side of [-1, 1]) {
      const tHalo = this.createGlowHalo(0xff2d4d, 1.0, 0.72);
      tHalo.position.set(side * 0.38, 0.04, 1.6);
      group.add(tHalo);
    }

    this.disposables.push(
      bodyGeo,
      doorBandGeo,
      noseGeo,
      cabGeo,
      roofGeo,
      podGeo,
      flameGeo,
      flameMat,
      barBaseGeo,
      blueMat,
      redMat,
      lensGeo,
      headGeo,
      tailGeo
    );

    return {
      group,
      blueMat,
      redMat,
      sirenLight,
      blueHalo,
      redHalo,
      boostFlames,
      boostGlows,
    };
  }

  private buildSpaceEnvironment(): void {
    // 1. Atmospheric gradient sky-dome with warm cosmic twilight horizon (no flat black void)
    const skyGeo = new THREE.SphereGeometry(280, 24, 16);
    this.skyUniforms = {
      uZenith: { value: new THREE.Color(PALETTE.spaceZenith) },
      uHorizon: { value: new THREE.Color(PALETTE.spaceHorizon) },
      uAbyss: { value: new THREE.Color(PALETTE.spaceAbyss) },
      uNebula: { value: new THREE.Color(0x2d2444) },
    };
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: this.skyUniforms,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vWorldDir;
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uAbyss;
        uniform vec3 uNebula;
        void main() {
          float h = vWorldDir.y;
          vec3 col = h >= 0.0
            ? mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.65))
            : mix(uHorizon, uAbyss, pow(clamp(-h, 0.0, 1.0), 0.72));
          float band = smoothstep(0.35, -0.05, abs(vWorldDir.y - 0.14 + vWorldDir.x * 0.22));
          col = mix(col, uNebula, band * 0.34);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(skyDome);
    this.disposables.push(skyGeo, skyMat);

    // 2. Instanced faceted star clusters in harmonized warm-cream & cool-sky tones
    const starCount = 320;
    const starGeo = new THREE.OctahedronGeometry(0.34, 0);
    const starMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
    const stars = new THREE.InstancedMesh(starGeo, starMat, starCount);
    stars.frustumCulled = false;
    const starPalette = [0xe8e0d2, 0xbbe0ff, 0xffd57e, 0xf2a93b];
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 135 + Math.random() * 110;
      _dummy.position.set(
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.cos(phi) + 18,
        r * Math.sin(phi) * Math.sin(theta)
      );
      _dummy.scale.setScalar(0.45 + Math.random() * 1.15);
      _dummy.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      _dummy.updateMatrix();
      stars.setMatrixAt(i, _dummy.matrix);
      _color.setHex(starPalette[i % starPalette.length]);
      stars.setColorAt(i, _color);
    }
    stars.instanceMatrix.needsUpdate = true;
    if (stars.instanceColor) stars.instanceColor.needsUpdate = true;
    this.scene.add(stars);
    this.disposables.push(starGeo, starMat);

    // 3. Signature faceted ringed planet + companion moon in matching terracotta/saffron/ceramic palette
    const planetGroup = new THREE.Group();
    planetGroup.position.set(-84, 52, -138);

    const planetGeo = new THREE.IcosahedronGeometry(25, 2);
    const planetMat = new THREE.MeshStandardMaterial({
      color: 0xc96248,
      roughness: 0.78,
      metalness: 0.08,
      flatShading: true,
    });
    const planet = new THREE.Mesh(planetGeo, planetMat);
    planetGroup.add(planet);

    const innerRingGeo = new THREE.RingGeometry(31, 37, 24);
    const innerRingMat = new THREE.MeshStandardMaterial({
      color: PALETTE.ceramicCream,
      roughness: 0.7,
      metalness: 0.1,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.58,
      flatShading: true,
    });
    const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
    innerRing.rotation.x = Math.PI * 0.42;
    innerRing.rotation.y = 0.24;
    planetGroup.add(innerRing);

    const outerRingGeo = new THREE.RingGeometry(39, 46, 24);
    const outerRingMat = new THREE.MeshStandardMaterial({
      color: PALETTE.saffronGold,
      roughness: 0.65,
      metalness: 0.12,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.48,
      flatShading: true,
    });
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.rotation.x = Math.PI * 0.42;
    outerRing.rotation.y = 0.24;
    planetGroup.add(outerRing);

    const moonGeo = new THREE.IcosahedronGeometry(6.5, 1);
    const moon = new THREE.Mesh(moonGeo, this.mats.warmStone);
    moon.position.set(42, 16, 18);
    planetGroup.add(moon);

    this.scene.add(planetGroup);
    this.disposables.push(planetGeo, planetMat, innerRingGeo, innerRingMat, outerRingGeo, outerRingMat, moonGeo);

    // 4. Modular faceted orbital megastructure ring around the lower horizon
    const stationRingGroup = new THREE.Group();
    stationRingGroup.position.set(0, -18, -4);

    const ringGeo = new THREE.TorusGeometry(96, 1.35, 6, 32);
    const ringMesh = new THREE.Mesh(ringGeo, this.mats.graphite);
    ringMesh.rotation.x = Math.PI * 0.5;
    stationRingGroup.add(ringMesh);

    // 16 instanced habitat ribs around the orbital ring for cohesive industrial scale
    const ribGeo = new THREE.BoxGeometry(4.2, 3.2, 6.2);
    const ribs = new THREE.InstancedMesh(ribGeo, this.mats.alloy, 16);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      _dummy.position.set(Math.cos(a) * 96, 0, Math.sin(a) * 96);
      _dummy.rotation.set(0, -a, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      ribs.setMatrixAt(i, _dummy.matrix);
    }
    ribs.instanceMatrix.needsUpdate = true;
    ribs.computeBoundingSphere();
    stationRingGroup.add(ribs);

    this.scene.add(stationRingGroup);
    this.disposables.push(ringGeo, ribGeo);

    // 4b. Signature Low-Poly Orbital Control Ring-Station Tower (matches hangar skyline!)
    const towerGroup = new THREE.Group();
    towerGroup.position.set(-64, 24, -76);
    towerGroup.scale.setScalar(1.35);

    const spireLowerGeo = new THREE.CylinderGeometry(2.2, 0.9, 14, 6);
    const spireLower = new THREE.Mesh(spireLowerGeo, this.mats.alloy);
    spireLower.position.y = -7;
    towerGroup.add(spireLower);

    const spireCoreGeo = new THREE.CylinderGeometry(3.0, 2.5, 11, 8);
    const spireCore = new THREE.Mesh(spireCoreGeo, this.mats.warmStone);
    spireCore.position.y = 4.5;
    towerGroup.add(spireCore);

    const habRingGeo = new THREE.TorusGeometry(7.2, 1.45, 6, 12);
    habRingGeo.rotateX(Math.PI / 2);
    const habRing = new THREE.Mesh(habRingGeo, this.mats.ceramic);
    habRing.position.y = 3.5;
    towerGroup.add(habRing);

    const habGlowGeo = new THREE.TorusGeometry(7.2, 0.42, 5, 12);
    habGlowGeo.rotateX(Math.PI / 2);
    const habGlow = new THREE.Mesh(habGlowGeo, this.mats.cyanGlow);
    habGlow.position.y = 3.5;
    towerGroup.add(habGlow);

    const finSpireGeo = new THREE.BoxGeometry(1.1, 8.8, 2.2);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const fin = new THREE.Mesh(finSpireGeo, this.mats.warmStone);
      fin.position.set(Math.cos(a) * 2.8, 12.2, Math.sin(a) * 2.8);
      fin.rotation.y = -a;
      towerGroup.add(fin);
    }
    const needleGeo = new THREE.CylinderGeometry(0.18, 0.55, 7.5, 5);
    const needle = new THREE.Mesh(needleGeo, this.mats.ceramic);
    needle.position.y = 16.5;
    towerGroup.add(needle);

    this.scene.add(towerGroup);
    this.disposables.push(spireLowerGeo, spireCoreGeo, habRingGeo, habGlowGeo, finSpireGeo, needleGeo);

    // 5. Lethal Lower Sector Boundary: Glowing Red Energy Field & Proximity Warning Rings at y = -4
    const floorY = -4.0;
    this.floorGridUniforms = {
      uTime: { value: 0 },
      uShipPos: { value: new THREE.Vector3(0, 6, 28) },
    };

    const dangerGridGeo = new THREE.PlaneGeometry(118, 118, 1, 1);
    dangerGridGeo.rotateX(-Math.PI / 2);
    const dangerGridMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      fog: false,
      uniforms: this.floorGridUniforms,
      vertexShader: `
        varying vec2 vWorldXZ;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldXZ = worldPos.xz;
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        varying vec2 vWorldXZ;
        uniform float uTime;
        uniform vec3 uShipPos;

        void main() {
          float r = length(vWorldXZ);
          float outerMask = 1.0 - smoothstep(49.0, 57.5, r);
          if (outerMask <= 0.001) discard;

          // Subtle travelling crimson energy shimmer across the lower boundary
          float wave = 0.5 + 0.5 * sin(vWorldXZ.x * 0.13 + vWorldXZ.y * 0.13 - uTime * 2.4);

          // Proximity warning flare & expanding danger rings directly underneath the ship
          float shipDist = length(vWorldXZ - uShipPos.xz);
          float heightAbove = max(0.0, uShipPos.y - (-4.0));
          float lowFactor = clamp(1.0 - heightAbove / 11.5, 0.0, 1.0);
          float critFactor = clamp(1.0 - heightAbove / 5.5, 0.0, 1.0);

          float hotspot = exp(-shipDist * shipDist / 72.0) * (0.18 + 1.25 * lowFactor);
          float ringPhase = abs(fract(shipDist * 0.22 - uTime * 1.55) - 0.5);
          float warningRings = (1.0 - smoothstep(0.0, 0.18, ringPhase)) * exp(-shipDist * 0.09) * (0.18 + 0.95 * lowFactor);

          // Soft crimson outer perimeter energy halo
          float rimGlow = smoothstep(47.0, 54.5, r) * (1.0 - smoothstep(54.5, 57.5, r)) * 0.62 * (0.72 + 0.28 * wave);

          float intensity = rimGlow + hotspot * 0.72 + warningRings * 0.95;

          vec3 col = mix(vec3(0.95, 0.11, 0.13), vec3(1.0, 0.45, 0.18), clamp(hotspot * critFactor + warningRings * 0.45, 0.0, 1.0));
          float alpha = clamp(intensity * outerMask * (0.45 + 0.48 * lowFactor), 0.0, 0.92);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const dangerGridMesh = new THREE.Mesh(dangerGridGeo, dangerGridMat);
    dangerGridMesh.position.y = floorY;
    dangerGridMesh.renderOrder = 2;
    this.scene.add(dangerGridMesh);

    // Subtle crimson circular hazard perimeter frame ringing the lower boundary
    const boundaryGeo = new THREE.RingGeometry(53.2, 55.2, 64);
    boundaryGeo.rotateX(-Math.PI / 2);
    const boundaryMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const boundaryRing = new THREE.Mesh(boundaryGeo, boundaryMat);
    boundaryRing.position.y = floorY + 0.04;
    this.scene.add(boundaryRing);

    // Crisp bright flat-shaded low-poly icosahedron asteroid clusters framing the skyline
    const outerRockGeo = new THREE.IcosahedronGeometry(3.4, 0);
    const outerRocks = new THREE.InstancedMesh(outerRockGeo, this.mats.basalt, 34);
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2 + 0.14;
      const dist = 64 + (i % 4) * 13;
      const y = -6 + Math.sin(i * 1.7) * 24 + (i % 3 === 0 ? 12 : 0);
      _dummy.position.set(Math.cos(a) * dist, y, Math.sin(a) * dist);
      _dummy.rotation.set(i * 0.7, i * 1.1, i * 0.4);
      _dummy.scale.set(
        0.55 + (i % 4) * 0.36,
        0.5 + ((i + 1) % 3) * 0.34,
        0.6 + ((i + 2) % 3) * 0.32
      );
      _dummy.updateMatrix();
      outerRocks.setMatrixAt(i, _dummy.matrix);
    }
    outerRocks.instanceMatrix.needsUpdate = true;
    outerRocks.computeBoundingSphere();
    this.scene.add(outerRocks);
    this.disposables.push(dangerGridGeo, dangerGridMat, boundaryGeo, boundaryMat, outerRockGeo);

    // 5b. Proximity-Triggered ROUND (Cylindrical) Red Side-Boundary Energy Grid (invisible unless near edge!)
    this.sideWallUniforms = {
      uTime: { value: 0 },
      uShipPos: { value: new THREE.Vector3(0, 6, 28) },
      uRadius: { value: this.sideBoundaryRadius },
    };
    const sideWallHeight = 48;
    const sideCylinderGeo = new THREE.CylinderGeometry(
      this.sideBoundaryRadius,
      this.sideBoundaryRadius,
      sideWallHeight,
      72,
      1,
      true
    );
    const sideWallMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      fog: false,
      uniforms: this.sideWallUniforms,
      vertexShader: `
        varying vec3 vWorldPos;
        varying vec2 vCylUv;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldPos = worldPos.xyz;
          vCylUv = uv;
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        varying vec3 vWorldPos;
        varying vec2 vCylUv;
        uniform float uTime;
        uniform vec3 uShipPos;
        uniform float uRadius;

        void main() {
          float shipR = length(uShipPos.xz);
          float wallDist = max(0.0, uRadius - shipR);
          // Strictly invisible unless the shuttle approaches within 15.5 units of the circular boundary
          if (wallDist > 15.5) discard;

          float prox = 1.0 - smoothstep(0.6, 15.5, wallDist);

          // Exact cylindrical geodesic distance (circumferential arc + vertical height) to ship's wall projection
          vec2 shipDir = uShipPos.xz / max(0.001, shipR);
          vec2 fragDir = normalize(vWorldPos.xz);
          float cosAngle = clamp(dot(shipDir, fragDir), -1.0, 1.0);
          float arcDist = acos(cosAngle) * uRadius;
          float vertDist = vWorldPos.y - uShipPos.y;
          float surfaceDist = length(vec2(arcDist, vertDist));

          // Localized curved energy window that manifests and expands as the ship gets closer
          float manifestRadius = mix(6.0, 27.0, prox);
          float radialMask = 1.0 - smoothstep(manifestRadius * 0.25, manifestRadius, surfaceDist);
          if (radialMask <= 0.002) discard;

          // Seamless 360-degree integer-wrapped sci-fi lattice grid (112 cols x 16 rows ≈ 3m x 3m squares)
          vec2 majorGrid = vec2(vCylUv.x * 112.0, vCylUv.y * 16.0);
          vec2 cell = abs(fract(majorGrid - 0.5) - 0.5) / 0.5;
          float majorLines = max(
            1.0 - smoothstep(0.0, 0.08, cell.x),
            1.0 - smoothstep(0.0, 0.08, cell.y)
          );
          vec2 subGrid = vec2(vCylUv.x * 224.0, vCylUv.y * 32.0);
          vec2 subCell = abs(fract(subGrid - 0.5) - 0.5) / 0.5;
          float minorLines = max(
            1.0 - smoothstep(0.0, 0.048, subCell.x),
            1.0 - smoothstep(0.0, 0.048, subCell.y)
          ) * 0.34;

          // Animated expanding crimson warning pulse rings radiating across the curved barrier
          float pulseRingPhase = abs(fract(surfaceDist * 0.19 - uTime * (1.2 + prox * 1.4)) - 0.5);
          float pulseRing = (1.0 - smoothstep(0.0, 0.14, pulseRingPhase)) * (0.4 + 0.6 * prox);
          float scanFlicker = 0.86 + 0.14 * sin(vWorldPos.y * 2.2 - uTime * 9.0);

          // Glowing barrier core fill right in front of the shuttle
          float coreGlow = exp(-surfaceDist * surfaceDist / (36.0 + 92.0 * prox)) * (0.18 + 0.32 * prox);
          float gridIntensity = (majorLines * 1.15 + minorLines + pulseRing * 0.65) * scanFlicker + coreGlow;

          vec3 crimson = vec3(1.0, 0.08, 0.12);
          vec3 hotAlert = vec3(1.0, 0.42, 0.24);
          vec3 col = mix(crimson, hotAlert, clamp(majorLines * prox * 0.65 + pulseRing * 0.45, 0.0, 1.0));

          float alpha = clamp(gridIntensity * radialMask * pow(prox, 0.85) * 0.95, 0.0, 0.95);
          if (alpha <= 0.004) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    this.sideBoundaryCylinder = new THREE.Mesh(sideCylinderGeo, sideWallMat);
    this.sideBoundaryCylinder.position.set(0, 20, 0);
    this.sideBoundaryCylinder.visible = false; // Zero GPU draw cost while safely inside the sector
    this.sideBoundaryCylinder.renderOrder = 3;
    this.scene.add(this.sideBoundaryCylinder);
    this.disposables.push(sideCylinderGeo, sideWallMat);

    // 6. Outer Horizon Industrial Orbital Platforms (Cranes, Containers, Radar Towers & Cyan Catwalks)
    this.buildOuterIndustrialPlatforms();
  }

  private buildOuterIndustrialPlatforms(): void {
    const {
      ceramic,
      warmStone,
      graphite,
      deepHull,
      alloy,
      saffron,
      terracotta,
      cargoBlue,
      windowGlow,
      ovenGlow,
      cyanGlow,
      coralGlow,
    } = this.mats;

    // Shared reusable geometries for all outer orbital industrial complexes (low draw-call footprint)
    const deckGeo = new THREE.BoxGeometry(16, 1.3, 12);
    const deckTrimGeo = new THREE.BoxGeometry(16.7, 0.42, 12.7);
    const deckUnderGeo = new THREE.CylinderGeometry(5.2, 2.2, 4.4, 8);
    const cyanRailGeo = new THREE.BoxGeometry(16.9, 0.16, 0.22);
    const orangeBarGeo = new THREE.BoxGeometry(0.28, 0.28, 3.6);

    const hangarBodyGeo = new THREE.BoxGeometry(6.8, 3.4, 5.2);
    const hangarRoofGeo = new THREE.BoxGeometry(7.2, 0.42, 5.6);
    const hangarDoorGeo = new THREE.BoxGeometry(3.4, 2.2, 0.25);
    const hangarPipeGeo = new THREE.CylinderGeometry(0.22, 0.22, 3.6, 6);
    const windowStripGeo = new THREE.BoxGeometry(1.4, 0.8, 0.16);

    const containerGeo = new THREE.BoxGeometry(3.6, 2.2, 2.1);
    const containerRibGeo = new THREE.BoxGeometry(0.18, 2.24, 2.18);
    const crateGeo = new THREE.BoxGeometry(1.05, 0.95, 1.05);
    const podGeo = new THREE.BoxGeometry(2.6, 2.1, 3.2);
    const podBandGeo = new THREE.BoxGeometry(2.7, 0.36, 3.3);
    const barrierGeo = new THREE.BoxGeometry(2.1, 0.72, 0.26);

    const craneColGeo = new THREE.BoxGeometry(0.42, 7.6, 0.42);
    const craneBeamGeo = new THREE.BoxGeometry(8.8, 0.65, 0.85);
    const craneBraceGeo = new THREE.BoxGeometry(0.18, 1.45, 0.18);
    const craneTrolleyGeo = new THREE.BoxGeometry(1.3, 0.55, 1.05);
    const cableGeo = new THREE.CylinderGeometry(0.05, 0.05, 2.8, 4);
    const hookGeo = new THREE.OctahedronGeometry(0.45, 0);

    const mastGeo = new THREE.CylinderGeometry(0.22, 0.46, 11.5, 4);
    const mastRingGeo = new THREE.BoxGeometry(1.15, 0.22, 1.15);
    const dishGeo = new THREE.CylinderGeometry(1.65, 0.26, 0.62, 8);
    dishGeo.rotateX(Math.PI * 0.38);
    const beaconBulbGeo = new THREE.OctahedronGeometry(0.28, 0);

    const bridgeDeckGeo = new THREE.BoxGeometry(14.5, 0.52, 4.4);
    const bridgeRailGeo = new THREE.BoxGeometry(14.5, 0.18, 0.2);
    const chevronGeo = new THREE.BoxGeometry(1.4, 0.06, 2.8);
    const pipeCurveGeo = new THREE.BoxGeometry(1.1, 2.6, 0.36);

    this.disposables.push(
      deckGeo,
      deckTrimGeo,
      deckUnderGeo,
      cyanRailGeo,
      orangeBarGeo,
      hangarBodyGeo,
      hangarRoofGeo,
      hangarDoorGeo,
      hangarPipeGeo,
      windowStripGeo,
      containerGeo,
      containerRibGeo,
      crateGeo,
      podGeo,
      podBandGeo,
      barrierGeo,
      craneColGeo,
      craneBeamGeo,
      craneBraceGeo,
      craneTrolleyGeo,
      cableGeo,
      hookGeo,
      mastGeo,
      mastRingGeo,
      dishGeo,
      beaconBulbGeo,
      bridgeDeckGeo,
      bridgeRailGeo,
      chevronGeo,
      pipeCurveGeo
    );

    const buildContainer = (isBlue: boolean): THREE.Group => {
      const c = new THREE.Group();
      const body = new THREE.Mesh(containerGeo, isBlue ? cargoBlue : ceramic);
      body.position.y = 1.1;
      c.add(body);
      for (const rx of [-1.2, -0.4, 0.4, 1.2]) {
        const rib = new THREE.Mesh(containerRibGeo, isBlue ? graphite : warmStone);
        rib.position.set(rx, 1.1, 0);
        c.add(rib);
      }
      if (isBlue) {
        const glow = new THREE.Mesh(windowStripGeo, windowGlow);
        glow.position.set(0.6, 1.05, 1.06);
        c.add(glow);
      } else {
        const stripe = new THREE.Mesh(orangeBarGeo, saffron);
        stripe.rotation.y = Math.PI / 2;
        stripe.position.set(0, 1.85, 1.02);
        c.add(stripe);
      }
      return c;
    };

    const buildGantryCrane = (): THREE.Group => {
      const crane = new THREE.Group();
      for (const sx of [-4.0, 4.0]) {
        for (const sz of [-0.45, 0.45]) {
          const col = new THREE.Mesh(craneColGeo, alloy);
          col.position.set(sx, 3.8, sz);
          crane.add(col);
        }
        const foot = new THREE.Mesh(crateGeo, saffron);
        foot.scale.set(1.25, 0.65, 1.45);
        foot.position.set(sx, 0.34, 0);
        crane.add(foot);
      }
      const topBeam = new THREE.Mesh(craneBeamGeo, alloy);
      topBeam.position.set(0, 7.65, 0);
      crane.add(topBeam);

      const topTrim = new THREE.Mesh(craneBeamGeo, graphite);
      topTrim.scale.set(1.02, 0.35, 1.12);
      topTrim.position.set(0, 8.05, 0);
      crane.add(topTrim);

      for (let i = -3; i <= 3; i++) {
        const brace = new THREE.Mesh(craneBraceGeo, graphite);
        brace.position.set(i * 1.15, 7.65, 0.44);
        brace.rotation.z = i % 2 === 0 ? 0.62 : -0.62;
        crane.add(brace);
      }

      const trolley = new THREE.Mesh(craneTrolleyGeo, saffron);
      trolley.position.set(0.8, 7.2, 0);
      crane.add(trolley);

      const cable = new THREE.Mesh(cableGeo, warmStone);
      cable.position.set(0.8, 5.65, 0);
      crane.add(cable);

      const hook = new THREE.Mesh(hookGeo, ovenGlow);
      hook.position.set(0.8, 4.15, 0);
      crane.add(hook);

      return crane;
    };

    const buildRadarTower = (phaseOffset: number): THREE.Group => {
      const tower = new THREE.Group();
      const mast = new THREE.Mesh(mastGeo, alloy);
      mast.position.y = 5.75;
      tower.add(mast);

      for (const ry of [2.5, 5.4, 8.4]) {
        const ring = new THREE.Mesh(mastRingGeo, graphite);
        ring.position.y = ry;
        tower.add(ring);
      }

      const dishPivot = new THREE.Group();
      dishPivot.position.set(0, 8.9, 0);
      const dish = new THREE.Mesh(dishGeo, ceramic);
      dish.position.set(0, 0, 0.72);
      dishPivot.add(dish);
      const feed = new THREE.Mesh(beaconBulbGeo, saffron);
      feed.position.set(0, 0.12, 1.15);
      dishPivot.add(feed);
      tower.add(dishPivot);
      this.bgRadarDishes.push(dishPivot);

      const beacon = new THREE.Mesh(beaconBulbGeo, coralGlow);
      beacon.position.y = 11.75;
      tower.add(beacon);

      const beaconHalo = this.createGlowHalo(0xff3355, 2.2, 0.72);
      beaconHalo.position.y = 11.75;
      tower.add(beaconHalo);
      this.bgWarningHalos.push({ sprite: beaconHalo, phase: phaseOffset });

      return tower;
    };

    const buildHangarModule = (): THREE.Group => {
      const h = new THREE.Group();
      const body = new THREE.Mesh(hangarBodyGeo, ceramic);
      body.position.y = 1.7;
      h.add(body);

      const roof = new THREE.Mesh(hangarRoofGeo, warmStone);
      roof.position.y = 3.55;
      h.add(roof);

      const roofStripe = new THREE.Mesh(orangeBarGeo, saffron);
      roofStripe.scale.set(1.2, 1.1, 1.85);
      roofStripe.rotation.y = Math.PI / 2;
      roofStripe.position.set(0, 3.82, 0);
      h.add(roofStripe);

      const doorFrame = new THREE.Mesh(hangarDoorGeo, deepHull);
      doorFrame.position.set(0, 1.1, 2.58);
      h.add(doorFrame);

      const doorGlow = new THREE.Mesh(windowStripGeo, cyanGlow);
      doorGlow.scale.set(1.9, 1.2, 1);
      doorGlow.position.set(0, 1.2, 2.66);
      h.add(doorGlow);

      for (const sx of [-3.48, 3.48]) {
        const pipe = new THREE.Mesh(hangarPipeGeo, saffron);
        pipe.position.set(sx, 1.75, 2.3);
        h.add(pipe);
      }
      return h;
    };

    const buildDeckBase = (scaleX = 1, scaleZ = 1): THREE.Group => {
      const b = new THREE.Group();
      const deck = new THREE.Mesh(deckGeo, deepHull);
      deck.scale.set(scaleX, 1, scaleZ);
      deck.position.y = -0.65;
      b.add(deck);

      const trim = new THREE.Mesh(deckTrimGeo, ceramic);
      trim.scale.set(scaleX, 1, scaleZ);
      trim.position.y = -0.25;
      b.add(trim);

      const under = new THREE.Mesh(deckUnderGeo, graphite);
      under.scale.set(scaleX * 0.9, 1, scaleZ * 0.9);
      under.position.y = -3.45;
      b.add(under);

      for (const sz of [-6.32 * scaleZ, 6.32 * scaleZ]) {
        const rail = new THREE.Mesh(cyanRailGeo, cyanGlow);
        rail.scale.set(scaleX, 1, 1);
        rail.position.set(0, 0.05, sz);
        b.add(rail);
      }
      return b;
    };

    const buildCatwalkBridge = (): THREE.Group => {
      const br = new THREE.Group();
      const deck = new THREE.Mesh(bridgeDeckGeo, deepHull);
      br.add(deck);

      for (const sz of [-2.18, 2.18]) {
        const rail = new THREE.Mesh(bridgeRailGeo, cyanGlow);
        rail.position.set(0, 0.34, sz);
        br.add(rail);
      }
      for (const cx of [-4.2, 0, 4.2]) {
        const chev = new THREE.Mesh(chevronGeo, saffron);
        chev.position.set(cx, 0.29, 0);
        br.add(chev);
      }
      for (const px of [-3.5, 3.5]) {
        const pipe = new THREE.Mesh(pipeCurveGeo, terracotta);
        pipe.position.set(px, -1.5, 0);
        br.add(pipe);
      }
      return br;
    };

    // Complex 1: Front-Right Orbital Hangar, Gantry Crane & Radar Bay (iconic reference skyline!)
    const complex1 = new THREE.Group();
    complex1.position.set(66, -3, -44);
    complex1.rotation.y = -Math.PI * 0.34;
    complex1.scale.setScalar(1.18);
    complex1.add(buildDeckBase(1.18, 1.15));

    const hangar1 = buildHangarModule();
    hangar1.position.set(-3.4, 0, -2.2);
    complex1.add(hangar1);

    const crane1 = buildGantryCrane();
    crane1.position.set(3.2, 0, -1.5);
    complex1.add(crane1);

    const cont1a = buildContainer(true);
    cont1a.position.set(-5.8, 0, 3.6);
    cont1a.rotation.y = 0.12;
    complex1.add(cont1a);

    const cont1b = buildContainer(false);
    cont1b.position.set(-5.8, 2.2, 3.6);
    cont1b.rotation.y = 0.12;
    complex1.add(cont1b);

    const barrier1 = new THREE.Mesh(barrierGeo, saffron);
    barrier1.position.set(2.8, 0.36, 4.8);
    complex1.add(barrier1);

    const crate1 = new THREE.Mesh(crateGeo, ceramic);
    crate1.position.set(5.4, 0.48, 4.0);
    complex1.add(crate1);

    const radar1 = buildRadarTower(0.4);
    radar1.position.set(7.6, 0, -5.2);
    complex1.add(radar1);

    const bridge1 = buildCatwalkBridge();
    bridge1.position.set(-15.5, -0.35, 1.5);
    complex1.add(bridge1);

    this.scene.add(complex1);

    // Complex 2: Left Horizon Industrial Logistics Yard & Modular Cargo Pods with Cyan Catwalk
    const complex2 = new THREE.Group();
    complex2.position.set(-68, 3, -24);
    complex2.rotation.y = Math.PI * 0.42;
    complex2.scale.setScalar(1.15);
    complex2.add(buildDeckBase(1.22, 1.05));

    for (let i = 0; i < 3; i++) {
      const pod = new THREE.Mesh(podGeo, ceramic);
      pod.position.set(-5.4 + i * 3.3, 1.05, -2.6);
      complex2.add(pod);
      const band = new THREE.Mesh(podBandGeo, saffron);
      band.position.set(-5.4 + i * 3.3, 1.8, -2.6);
      complex2.add(band);
    }

    const cont2a = buildContainer(true);
    cont2a.position.set(4.8, 0, 2.4);
    cont2a.rotation.y = Math.PI / 2;
    complex2.add(cont2a);

    const cont2b = buildContainer(true);
    cont2b.position.set(1.2, 0, 3.2);
    complex2.add(cont2b);

    const crane2 = buildGantryCrane();
    crane2.scale.setScalar(0.86);
    crane2.position.set(4.5, 0, -2.4);
    complex2.add(crane2);

    const radar2 = buildRadarTower(2.1);
    radar2.position.set(-7.8, 0, 4.2);
    complex2.add(radar2);

    const bridge2 = buildCatwalkBridge();
    bridge2.position.set(16.2, -0.35, 0);
    complex2.add(bridge2);

    this.scene.add(complex2);

    // Complex 3: Rear-Right Cargo Crane & Maintenance Bay
    const complex3 = new THREE.Group();
    complex3.position.set(66, 7, 38);
    complex3.rotation.y = -Math.PI * 0.72;
    complex3.scale.setScalar(1.12);
    complex3.add(buildDeckBase(1.08, 1.0));

    const hangar3 = buildHangarModule();
    hangar3.position.set(2.8, 0, -2.0);
    complex3.add(hangar3);

    const crane3 = buildGantryCrane();
    crane3.scale.setScalar(0.92);
    crane3.position.set(-3.2, 0, 1.2);
    complex3.add(crane3);

    const cont3 = buildContainer(true);
    cont3.position.set(-3.4, 0, -3.2);
    complex3.add(cont3);

    const radar3 = buildRadarTower(3.9);
    radar3.position.set(-7.2, 0, -4.6);
    complex3.add(radar3);

    this.scene.add(complex3);

    // Complex 4: Rear-Left Orbital Container Depot & Comms Array
    const complex4 = new THREE.Group();
    complex4.position.set(-64, -5, 42);
    complex4.rotation.y = Math.PI * 0.76;
    complex4.scale.setScalar(1.15);
    complex4.add(buildDeckBase(1.1, 1.0));

    for (let i = 0; i < 2; i++) {
      const cBlue = buildContainer(true);
      cBlue.position.set(-3.8 + i * 4.4, 0, -2.2);
      complex4.add(cBlue);
      const cWhite = buildContainer(false);
      cWhite.position.set(-3.8 + i * 4.4, 2.2, -2.2);
      complex4.add(cWhite);
    }
    const pod4 = new THREE.Mesh(podGeo, ceramic);
    pod4.position.set(4.8, 1.05, 2.4);
    complex4.add(pod4);
    const band4 = new THREE.Mesh(podBandGeo, terracotta);
    band4.position.set(4.8, 1.8, 2.4);
    complex4.add(band4);

    const radar4 = buildRadarTower(5.4);
    radar4.position.set(6.8, 0, -3.8);
    complex4.add(radar4);

    this.scene.add(complex4);
  }

  private buildShip(pizzaSignTex: THREE.CanvasTexture) {
    const group = new THREE.Group();
    const exteriorGroup = new THREE.Group();
    group.add(exteriorGroup);
    const { saffron, ceramic, terracotta, graphite, deepHull, alloy, copper, canopy } = this.mats;

    const hotBoxGlowMat = new THREE.MeshStandardMaterial({
      color: PALETTE.ovenAmber,
      emissive: 0xf97316,
      emissiveIntensity: 1.0,
      roughness: 0.35,
      flatShading: true,
    });

    // 1. Sleek Ceramic-White Low-Poly Space-Pizza Shuttle Fuselage (exact match to hangar diorama!)
    const hullShape = new THREE.Shape();
    hullShape.moveTo(-0.88, -0.34);
    hullShape.lineTo(0.88, -0.34);
    hullShape.lineTo(1.06, 0.02);
    hullShape.lineTo(0.72, 0.52);
    hullShape.lineTo(-0.72, 0.52);
    hullShape.lineTo(-1.06, 0.02);
    hullShape.closePath();

    const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
      depth: 2.28,
      bevelEnabled: true,
      bevelThickness: 0.22,
      bevelSize: 0.14,
      bevelSegments: 1,
    });
    hullGeo.center();
    const hull = new THREE.Mesh(hullGeo, ceramic);
    hull.castShadow = !this.isSoftwareGl;
    hull.receiveShadow = true;
    exteriorGroup.add(hull);

    // Vibrant Space-Pizza Orange lower belly fairing & side racing stripes
    const bellyGeo = new THREE.BoxGeometry(1.78, 0.22, 2.34);
    const belly = new THREE.Mesh(bellyGeo, saffron);
    belly.position.set(0, -0.38, 0.0);
    exteriorGroup.add(belly);

    const spineStripeGeo = new THREE.BoxGeometry(0.68, 0.1, 1.56);
    const spineStripe = new THREE.Mesh(spineStripeGeo, saffron);
    spineStripe.position.set(0, 0.68, 0.26);
    exteriorGroup.add(spineStripe);

    const sideStripeGeo = new THREE.BoxGeometry(0.06, 0.16, 1.85);
    for (const side of [-1, 1]) {
      const s = new THREE.Mesh(sideStripeGeo, saffron);
      s.position.set(side * 1.19, -0.02, 0.12);
      exteriorGroup.add(s);
    }

    // 2. Sculpted Forward-Tapering Ceramic Nose + Vibrant Orange Nosecone Cap (facing -Z!)
    // rotateX(-Math.PI / 2) maps cylinder +Y (radiusTop = narrow) to -Z (forward tip)!
    const noseMidGeo = new THREE.CylinderGeometry(0.62, 0.96, 0.74, 6);
    noseMidGeo.rotateX(-Math.PI / 2);
    const noseMid = new THREE.Mesh(noseMidGeo, ceramic);
    noseMid.scale.set(1.06, 0.58, 1);
    noseMid.position.set(0, -0.04, -1.42);
    noseMid.castShadow = !this.isSoftwareGl;
    exteriorGroup.add(noseMid);

    const noseGeo = new THREE.CylinderGeometry(0.28, 0.62, 0.56, 6);
    noseGeo.rotateX(-Math.PI / 2);
    const nose = new THREE.Mesh(noseGeo, saffron);
    nose.scale.set(1.06, 0.56, 1);
    nose.position.set(0, -0.09, -2.02);
    nose.castShadow = !this.isSoftwareGl;
    exteriorGroup.add(nose);

    const noseTipGeo = new THREE.CylinderGeometry(0.1, 0.28, 0.22, 6);
    noseTipGeo.rotateX(-Math.PI / 2);
    const noseTip = new THREE.Mesh(noseTipGeo, ceramic);
    noseTip.scale.set(1.05, 0.56, 1);
    noseTip.position.set(0, -0.11, -2.38);
    exteriorGroup.add(noseTip);

    // 3. Swept Ceramic-White Delta Wings with Vibrant Orange Wingtip Trim (signature shuttle silhouette!)
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0.85);
    wingShape.lineTo(1.22, 0.72);
    wingShape.lineTo(1.12, 0.18);
    wingShape.lineTo(0, -0.68);
    wingShape.closePath();

    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.12,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 1,
    });
    wingGeo.rotateX(Math.PI / 2);

    // Slightly taller orange armored wingtip caps enveloping outer wing edges cleanly (zero coplanar Z-fighting)
    const wingTipGeo = new THREE.BoxGeometry(0.22, 0.24, 0.62);
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(wingGeo, ceramic);
      wing.scale.set(side, 1, 1);
      wing.position.set(side * 0.86, -0.14, 0.25);
      wing.castShadow = !this.isSoftwareGl;
      exteriorGroup.add(wing);

      const tip = new THREE.Mesh(wingTipGeo, saffron);
      tip.position.set(side * 2.1, -0.2, 0.7);
      tip.rotation.y = side * -0.16;
      exteriorGroup.add(tip);
    }

    // 4. Tall Swept Vibrant-Orange Shuttle Vertical Tailfin with White Leading Edge
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(0.86, 0);
    finShape.lineTo(1.18, 1.05);
    finShape.lineTo(0.66, 1.05);
    finShape.closePath();
    const finGeo = new THREE.ExtrudeGeometry(finShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.025,
      bevelSegments: 1,
    });
    finGeo.rotateY(-Math.PI / 2);
    const tailFin = new THREE.Mesh(finGeo, saffron);
    tailFin.position.set(0.07, 0.62, 0.36);
    tailFin.castShadow = !this.isSoftwareGl;
    exteriorGroup.add(tailFin);

    // 5. Sleek Sloped Faceted Blue-Tinted Shuttle Cockpit Windshield + Ceramic Canopy Frame
    const canopyGeo = new THREE.BoxGeometry(1.36, 0.44, 0.96);
    const canopyMesh = new THREE.Mesh(canopyGeo, canopy);
    canopyMesh.position.set(0, 0.34, -1.04);
    canopyMesh.rotation.x = 0.44;
    exteriorGroup.add(canopyMesh);

    const canopyFrameGeo = new THREE.BoxGeometry(0.09, 0.48, 0.98);
    const canopyFrame = new THREE.Mesh(canopyFrameGeo, ceramic);
    canopyFrame.position.set(0, 0.36, -1.04);
    canopyFrame.rotation.x = 0.44;
    exteriorGroup.add(canopyFrame);

    // 6. Compact Rear Glowing Pizza Hot-Box Emblem & Mini Roof PIZZA Badge
    const signMat = new THREE.MeshStandardMaterial({
      map: pizzaSignTex,
      emissive: PALETTE.warmWindow,
      emissiveMap: pizzaSignTex,
      emissiveIntensity: 0.18,
      roughness: 0.72,
      flatShading: true,
    });
    const signGeo = new THREE.BoxGeometry(0.86, 0.28, 0.18);
    const signMesh = new THREE.Mesh(signGeo, signMat);
    signMesh.position.set(0, 0.9, -0.18);
    exteriorGroup.add(signMesh);

    const hotBoxGeo = new THREE.BoxGeometry(1.16, 0.36, 0.72);
    const hotBox = new THREE.Mesh(hotBoxGeo, terracotta);
    hotBox.position.set(0, 0.54, 0.88);
    exteriorGroup.add(hotBox);

    const heatStripGeo = new THREE.BoxGeometry(1.22, 0.12, 0.54);
    const heatStrip = new THREE.Mesh(heatStripGeo, hotBoxGlowMat);
    heatStrip.position.set(0, 0.54, 0.88);
    exteriorGroup.add(heatStrip);

    // 7. Twin Faceted Rear Rocket Thruster Bells + Fiery Red-Orange Low-Poly Exhaust Cones
    const podGeo = new THREE.CylinderGeometry(0.24, 0.34, 0.62, 6);
    podGeo.rotateX(Math.PI / 2);
    const nozzleGeo = new THREE.CylinderGeometry(0.2, 0.28, 0.22, 6);
    nozzleGeo.rotateX(Math.PI / 2);
    const flameGeo = new THREE.ConeGeometry(0.24, 1.18, 5);
    flameGeo.rotateX(Math.PI / 2);
    const flameCoreGeo = new THREE.ConeGeometry(0.13, 0.74, 5);
    flameCoreGeo.rotateX(Math.PI / 2);

    const rearFlameMat = new THREE.MeshBasicMaterial({
      color: 0xff5a1f,
      transparent: true,
      opacity: 0.92,
    });
    const rearCoreMat = new THREE.MeshBasicMaterial({
      color: 0xffe066,
      transparent: true,
      opacity: 0.96,
    });
    const retroFlameMat = new THREE.MeshBasicMaterial({
      color: PALETTE.ovenAmber,
      transparent: true,
      opacity: 0.88,
    });

    const rearFlames: THREE.Mesh[] = [];
    const rearFlameGlows: THREE.Sprite[] = [];
    const retroFlames: THREE.Mesh[] = [];
    const retroFlameGlows: THREE.Sprite[] = [];
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(podGeo, graphite);
      pod.position.set(side * 0.48, 0.04, 1.44);
      exteriorGroup.add(pod);

      const collar = new THREE.Mesh(nozzleGeo, copper);
      collar.position.set(side * 0.48, 0.04, 1.72);
      exteriorGroup.add(collar);

      const rearFlame = new THREE.Mesh(flameGeo, rearFlameMat);
      rearFlame.position.set(side * 0.48, 0.04, 2.34);
      rearFlame.visible = false;
      const rearCore = new THREE.Mesh(flameCoreGeo, rearCoreMat);
      rearCore.position.set(0, 0, -0.18);
      rearFlame.add(rearCore);
      exteriorGroup.add(rearFlame);
      rearFlames.push(rearFlame);

      const rearGlow = this.createGlowHalo(0xff6b1a, 1.75, 0.88);
      rearGlow.position.set(side * 0.48, 0.04, 2.05);
      rearGlow.visible = false;
      exteriorGroup.add(rearGlow);
      rearFlameGlows.push(rearGlow);

      const retroFlame = new THREE.Mesh(flameGeo, retroFlameMat);
      retroFlame.rotation.y = Math.PI;
      retroFlame.position.set(side * 0.86, -0.1, -1.25);
      retroFlame.visible = false;
      exteriorGroup.add(retroFlame);
      retroFlames.push(retroFlame);

      const retroGlow = this.createGlowHalo(0xf97316, 1.4, 0.82);
      retroGlow.position.set(side * 0.86, -0.1, -1.15);
      retroGlow.visible = false;
      exteriorGroup.add(retroGlow);
      retroFlameGlows.push(retroGlow);
    }

    // 8. Forward Twin Faceted Headlights tucked cleanly onto the tapered nose + Volumetric Long-Range Beams
    const headlightGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.12, 6);
    headlightGeo.rotateX(Math.PI / 2);

    // Soft longitudinal alpha-fade gradient texture so twin searchlight cones feather cleanly into darkness
    const beamCanvas = document.createElement('canvas');
    beamCanvas.width = 4;
    beamCanvas.height = 128;
    const beamCtx = beamCanvas.getContext('2d');
    if (beamCtx) {
      const grad = beamCtx.createLinearGradient(0, 0, 0, 128);
      grad.addColorStop(0.0, 'rgba(255, 248, 224, 0.95)');
      grad.addColorStop(0.18, 'rgba(255, 244, 210, 0.55)');
      grad.addColorStop(0.55, 'rgba(230, 240, 255, 0.18)');
      grad.addColorStop(1.0, 'rgba(210, 232, 255, 0.0)');
      beamCtx.fillStyle = grad;
      beamCtx.fillRect(0, 0, 4, 128);
    }
    const headlightBeamTex = new THREE.CanvasTexture(beamCanvas);
    headlightBeamTex.colorSpace = THREE.SRGBColorSpace;

    const beamLength = 42;
    const headlightBeamGeo = new THREE.ConeGeometry(3.2, beamLength, 14, 1, true);
    headlightBeamGeo.translate(0, -beamLength * 0.5, 0);
    headlightBeamGeo.rotateX(Math.PI / 2);

    const headlightBeamMat = new THREE.MeshBasicMaterial({
      map: headlightBeamTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const headlightHalos: THREE.Sprite[] = [];
    const headlightBeams: THREE.Mesh[] = [];
    for (const side of [-0.36, 0.36]) {
      const lamp = new THREE.Mesh(headlightGeo, this.mats.windowGlow);
      lamp.position.set(side, -0.1, -2.06);
      exteriorGroup.add(lamp);

      const lampHalo = this.createGlowHalo(0xfff3c4, 0.82, 0.54);
      lampHalo.position.set(side, -0.1, -2.14);
      exteriorGroup.add(lampHalo);
      headlightHalos.push(lampHalo);

      const beam = new THREE.Mesh(headlightBeamGeo, headlightBeamMat);
      beam.position.set(side, -0.1, -2.14);
      beam.rotation.x = -0.03;
      beam.rotation.y = side > 0 ? -0.035 : 0.035;
      beam.visible = false;
      exteriorGroup.add(beam);
      headlightBeams.push(beam);
    }

    const headlight = new THREE.SpotLight(0xfff5db, 0, 175, Math.PI * 0.25, 0.42, 0.45);
    headlight.position.set(0, 0.08, -2.18);
    headlight.castShadow = false;
    const headlightTarget = new THREE.Object3D();
    headlightTarget.position.set(0, -1.6, -55);
    group.add(headlightTarget);
    headlight.target = headlightTarget;
    group.add(headlight);

    // 9. Underside Anti-Gravity Lift Bell + Faceted Amber Plasma Cone + Thruster Glow Halo
    const bellGeo = new THREE.CylinderGeometry(0.42, 0.6, 0.38, 8);
    const bell = new THREE.Mesh(bellGeo, deepHull);
    bell.position.set(0, -0.58, 0.08);
    exteriorGroup.add(bell);

    const mainFlameGeo = new THREE.ConeGeometry(0.5, 1.82, 6);
    mainFlameGeo.rotateX(Math.PI);
    const mainFlameMat = new THREE.MeshBasicMaterial({
      color: PALETTE.ovenAmber,
      transparent: true,
      opacity: 0.92,
    });
    const mainFlame = new THREE.Mesh(mainFlameGeo, mainFlameMat);
    mainFlame.position.set(0, -1.56, 0.08);
    mainFlame.visible = false;
    exteriorGroup.add(mainFlame);

    const mainFlameGlow = this.createGlowHalo(0xffa726, 2.2, 0.88);
    mainFlameGlow.position.set(0, -1.22, 0.08);
    mainFlameGlow.visible = false;
    exteriorGroup.add(mainFlameGlow);

    // Thruster ground bounce light stays active in both Chase & Cockpit modes
    const thrusterLight = new THREE.PointLight(PALETTE.ovenAmber, 0, 14, 1.8);
    thrusterLight.position.set(0, -1.2, 0.08);
    group.add(thrusterLight);

    // 10. Four Articulated Hexagonal Landing Struts (cleanly matches physics collider!)
    const struts: THREE.Group[] = [];
    const strutGeo = new THREE.CylinderGeometry(0.07, 0.08, 0.78, 6);
    const footGeo = new THREE.CylinderGeometry(0.24, 0.28, 0.12, 6);
    const strutPositions: Array<[number, number, number]> = [
      [-0.84, -0.4, -0.76],
      [0.84, -0.4, -0.76],
      [-0.84, -0.4, 0.8],
      [0.84, -0.4, 0.8],
    ];
    for (const [sx, sy, sz] of strutPositions) {
      const pivot = new THREE.Group();
      pivot.position.set(sx, sy, sz);
      const leg = new THREE.Mesh(strutGeo, alloy);
      leg.position.set(Math.sign(sx) * 0.14, -0.32, 0);
      leg.rotation.z = Math.sign(sx) * 0.34;
      pivot.add(leg);

      const foot = new THREE.Mesh(footGeo, graphite);
      foot.position.set(Math.sign(sx) * 0.28, -0.64, 0);
      pivot.add(foot);

      exteriorGroup.add(pivot);
      struts.push(pivot);
    }

    this.disposables.push(
      hotBoxGlowMat,
      hullGeo,
      bellyGeo,
      spineStripeGeo,
      sideStripeGeo,
      noseMidGeo,
      noseGeo,
      noseTipGeo,
      wingGeo,
      wingTipGeo,
      finGeo,
      canopyGeo,
      canopyFrameGeo,
      signMat,
      signGeo,
      hotBoxGeo,
      heatStripGeo,
      podGeo,
      nozzleGeo,
      flameGeo,
      flameCoreGeo,
      rearFlameMat,
      rearCoreMat,
      retroFlameMat,
      headlightGeo,
      headlightBeamTex,
      headlightBeamGeo,
      headlightBeamMat,
      bellGeo,
      mainFlameGeo,
      mainFlameMat,
      strutGeo,
      footGeo
    );

    return {
      group,
      exteriorGroup,
      struts,
      mainFlame,
      mainFlameGlow,
      rearFlames,
      rearFlameGlows,
      retroFlames,
      retroFlameGlows,
      thrusterLight,
      headlight,
      headlightBeamMat,
      headlightBeams,
      headlightHalos,
      hotBoxGlowMat,
    };
  }

  private buildCockpit(dashTexture: THREE.CanvasTexture) {
    // Open panoramic Crane-Cab / Glass-Floor Gondola ("Kran-Kanzel") mounted at the forward glass nose!
    // Zero center hood and zero center dashboard wall -> unobstructed forward & downward sightlines for landing.
    const group = new THREE.Group();
    group.position.set(0, 0.56, -0.58);
    const { graphite, deepHull, ceramic, alloy, saffron, terracotta, ovenGlow } = this.mats;

    // 1. Wide-Set Panoramic Crane-Cab Outer Structural Cage (keeps middle 85% + glass floor wide open)
    const pillarGeo = new THREE.BoxGeometry(0.044, 1.44, 0.05);
    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(pillarGeo, graphite);
      pillar.position.set(side * 1.02, -0.06, -0.78);
      pillar.rotation.z = side * 0.14;
      pillar.rotation.x = -0.16;
      group.add(pillar);
    }

    // Lower chin-glass angled corner ribs framing the glass floor window
    const chinRibGeo = new THREE.BoxGeometry(0.04, 0.78, 0.044);
    for (const side of [-1, 1]) {
      const rib = new THREE.Mesh(chinRibGeo, graphite);
      rib.position.set(side * 0.8, -0.88, -0.68);
      rib.rotation.z = -side * 0.48;
      rib.rotation.x = 0.44;
      group.add(rib);
    }

    // High overhead crane visor brow + ceramic accent strip
    const browGeo = new THREE.BoxGeometry(1.88, 0.052, 0.14);
    const brow = new THREE.Mesh(browGeo, graphite);
    brow.position.set(0, 0.66, -0.66);
    group.add(brow);

    const browTrimGeo = new THREE.BoxGeometry(1.66, 0.018, 0.04);
    const browTrim = new THREE.Mesh(browTrimGeo, ceramic);
    browTrim.position.set(0, 0.625, -0.6);
    group.add(browTrim);

    // Slim lower crane chin-sill rail far down at floor edge (industrial saffron bar + corner brackets)
    const chinRailGeo = new THREE.BoxGeometry(1.16, 0.032, 0.042);
    const chinRail = new THREE.Mesh(chinRailGeo, saffron);
    chinRail.position.set(0, -1.12, -0.82);
    group.add(chinRail);

    // Subtle translucent glass-floor corner etchings so the floor window reads cleanly as glass
    const glassTintMat = new THREE.MeshBasicMaterial({
      color: PALETTE.skyHolo,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    });
    const floorEtchGeo = new THREE.BoxGeometry(0.14, 0.008, 0.012);
    for (const side of [-1, 1]) {
      const etch = new THREE.Mesh(floorEtchGeo, glassTintMat);
      etch.position.set(side * 0.34, -0.96, -0.86);
      group.add(etch);
    }

    // Compact helicopter/crane foot pedals tucked wide at the lower glass-floor edges
    const pedalGeo = new THREE.BoxGeometry(0.14, 0.035, 0.09);
    const pedalStemGeo = new THREE.CylinderGeometry(0.014, 0.016, 0.18, 5);
    for (const side of [-1, 1]) {
      const pedal = new THREE.Mesh(pedalGeo, alloy);
      pedal.position.set(side * 0.48, -0.96, -0.78);
      pedal.rotation.x = 0.45;
      group.add(pedal);

      const stem = new THREE.Mesh(pedalStemGeo, graphite);
      stem.position.set(side * 0.48, -1.04, -0.74);
      group.add(stem);
    }

    // 2. Visible Articulated Front Landing Skids (peek into bottom-left & bottom-right floor view!)
    const frontLegs: THREE.Group[] = [];
    const legStrutGeo = new THREE.CylinderGeometry(0.045, 0.055, 0.62, 6);
    const legShoeGeo = new THREE.CylinderGeometry(0.17, 0.21, 0.08, 6);
    const legTipGeo = new THREE.BoxGeometry(0.18, 0.025, 0.18);
    for (const side of [-1, 1]) {
      const legPivot = new THREE.Group();
      legPivot.position.set(side * 0.96, -0.92, -0.88);

      const strut = new THREE.Mesh(legStrutGeo, alloy);
      strut.position.set(side * 0.08, -0.26, 0);
      strut.rotation.z = side * 0.24;
      legPivot.add(strut);

      const shoe = new THREE.Mesh(legShoeGeo, graphite);
      shoe.position.set(side * 0.16, -0.56, 0);
      legPivot.add(shoe);

      const tip = new THREE.Mesh(legTipGeo, saffron);
      tip.position.set(side * 0.16, -0.51, 0);
      legPivot.add(tip);

      group.add(legPivot);
      frontLegs.push(legPivot);
    }

    // 3. Left Crane Armrest Console (Angled Belly-Cam / Nav MFD + 3D Thrust Bar + Throttle Lever)
    // Tucked cleanly to the left flank so center & downward floor sightlines remain 100% open!
    const sidePodGeo = new THREE.BoxGeometry(0.42, 0.16, 0.56);
    const sideTrimGeo = new THREE.BoxGeometry(0.44, 0.024, 0.58);

    const leftConsole = new THREE.Group();
    leftConsole.position.set(-0.84, -0.54, -0.64);
    leftConsole.rotation.y = 0.44;
    const leftPod = new THREE.Mesh(sidePodGeo, graphite);
    leftConsole.add(leftPod);
    const leftTrim = new THREE.Mesh(sideTrimGeo, ceramic);
    leftTrim.position.y = 0.092;
    leftConsole.add(leftTrim);
    group.add(leftConsole);

    // Compact Left-Mounted Angled MFD Screen (Belly-Cam / Nav Compass)
    const bezelGroup = new THREE.Group();
    bezelGroup.position.set(-0.74, -0.32, -0.76);
    bezelGroup.rotation.y = 0.44;
    bezelGroup.rotation.x = -0.18;

    const bezelGeo = new THREE.BoxGeometry(0.44, 0.28, 0.036);
    const bezel = new THREE.Mesh(bezelGeo, deepHull);
    bezelGroup.add(bezel);

    const screenGeo = new THREE.PlaneGeometry(0.4, 0.248);
    const screenMat = new THREE.MeshBasicMaterial({ map: dashTexture });
    const screen = new THREE.Mesh(screenGeo, screenMat);
    screen.position.z = 0.022; // Strictly forward of bezel front (0.018) -> zero Z-fighting
    bezelGroup.add(screen);
    group.add(bezelGroup);

    // Live 3D Oven-Amber Thruster Power Bar mounted beside left pillar
    const gaugeBackGeo = new THREE.BoxGeometry(0.085, 0.25, 0.028);
    const leftGaugeBack = new THREE.Mesh(gaugeBackGeo, deepHull);
    leftGaugeBack.position.set(-0.96, -0.22, -0.75);
    leftGaugeBack.rotation.y = 0.48;
    group.add(leftGaugeBack);

    const thrustBarGeo = new THREE.BoxGeometry(0.048, 0.2, 0.022);
    thrustBarGeo.translate(0, 0.1, 0); // Pivot at bottom so scale.y grows upward
    const thrustBar = new THREE.Mesh(thrustBarGeo, ovenGlow);
    thrustBar.position.set(-0.945, -0.32, -0.735);
    thrustBar.rotation.y = 0.48;
    thrustBar.scale.y = 0.05;
    group.add(thrustBar);

    // Animated Throttle Lever on Left Armrest
    const throttle = new THREE.Group();
    throttle.position.set(-0.78, -0.46, -0.52);
    const throttleArmGeo = new THREE.CylinderGeometry(0.016, 0.02, 0.17, 6);
    const throttleArm = new THREE.Mesh(throttleArmGeo, alloy);
    throttleArm.position.y = 0.085;
    throttle.add(throttleArm);
    const throttleHandleGeo = new THREE.BoxGeometry(0.11, 0.036, 0.046);
    const throttleHandle = new THREE.Mesh(throttleHandleGeo, saffron);
    throttleHandle.position.y = 0.17;
    throttle.add(throttleHandle);
    group.add(throttle);

    // 4. Right Crane Armrest Console (Animated Flight Stick + Live 3D Safe-Landing Speed Pillar LED)
    const rightConsole = new THREE.Group();
    rightConsole.position.set(0.84, -0.54, -0.64);
    rightConsole.rotation.y = -0.44;
    const rightPod = new THREE.Mesh(sidePodGeo, graphite);
    rightConsole.add(rightPod);
    const rightTrim = new THREE.Mesh(sideTrimGeo, ceramic);
    rightTrim.position.y = 0.092;
    rightConsole.add(rightTrim);
    group.add(rightConsole);

    const rightGaugeBack = new THREE.Mesh(gaugeBackGeo, deepHull);
    rightGaugeBack.position.set(0.92, -0.22, -0.75);
    rightGaugeBack.rotation.y = -0.48;
    group.add(rightGaugeBack);

    const speedMat = new THREE.MeshStandardMaterial({
      color: PALETTE.mintTeal,
      emissive: PALETTE.mintTeal,
      emissiveIntensity: 1.05,
      roughness: 0.3,
      flatShading: true,
    });
    const speedBarGeo = new THREE.BoxGeometry(0.052, 0.2, 0.024);
    const speedBar = new THREE.Mesh(speedBarGeo, speedMat);
    speedBar.position.set(0.905, -0.22, -0.732);
    speedBar.rotation.y = -0.48;
    group.add(speedBar);

    const stick = new THREE.Group();
    stick.position.set(0.72, -0.48, -0.58);
    const stickBootGeo = new THREE.CylinderGeometry(0.036, 0.068, 0.065, 6);
    const stickBoot = new THREE.Mesh(stickBootGeo, deepHull);
    stickBoot.position.y = 0.03;
    stick.add(stickBoot);

    const stickShaftGeo = new THREE.CylinderGeometry(0.016, 0.02, 0.2, 6);
    const stickShaft = new THREE.Mesh(stickShaftGeo, graphite);
    stickShaft.position.y = 0.13;
    stick.add(stickShaft);

    const stickGripGeo = new THREE.CylinderGeometry(0.03, 0.025, 0.1, 6);
    const stickGrip = new THREE.Mesh(stickGripGeo, terracotta);
    stickGrip.position.y = 0.22;
    stick.add(stickGrip);

    const triggerGeo = new THREE.BoxGeometry(0.02, 0.02, 0.025);
    const trigger = new THREE.Mesh(triggerGeo, saffron);
    trigger.position.set(0, 0.25, 0.026);
    stick.add(trigger);
    group.add(stick);

    // 5. Signature Space Pizza Charm: Faceted Low-Poly Hanging Pizza Slice tucked at Upper-Right Visor Rail
    const pizzaCharm = new THREE.Group();
    pizzaCharm.position.set(0.66, 0.62, -0.66);

    const stringGeo = new THREE.CylinderGeometry(0.004, 0.004, 0.09, 4);
    const stringMesh = new THREE.Mesh(stringGeo, alloy);
    stringMesh.position.y = -0.045;
    pizzaCharm.add(stringMesh);

    const sliceGeo = new THREE.ConeGeometry(0.052, 0.095, 3);
    sliceGeo.rotateX(Math.PI);
    sliceGeo.scale(1, 1, 0.22);
    const sliceMesh = new THREE.Mesh(sliceGeo, saffron);
    sliceMesh.position.y = -0.132;
    pizzaCharm.add(sliceMesh);

    const crustGeo = new THREE.BoxGeometry(0.09, 0.018, 0.022);
    const crustMesh = new THREE.Mesh(crustGeo, this.mats.warmStone);
    crustMesh.position.y = -0.088;
    pizzaCharm.add(crustMesh);

    const pepGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.02, 5);
    pepGeo.rotateX(Math.PI / 2);
    const pep1 = new THREE.Mesh(pepGeo, terracotta);
    pep1.position.set(-0.013, -0.122, 0.004);
    pizzaCharm.add(pep1);
    const pep2 = new THREE.Mesh(pepGeo, terracotta);
    pep2.position.set(0.013, -0.138, 0.004);
    pizzaCharm.add(pep2);
    group.add(pizzaCharm);

    // Subtle warm cockpit console bounce light so side consoles stay legible in Night Shift
    const cabinLight = new THREE.PointLight(PALETTE.warmWindow, 0.45, 2.8, 1.5);
    cabinLight.position.set(0, -0.1, -0.58);
    group.add(cabinLight);

    this.disposables.push(
      pillarGeo,
      chinRibGeo,
      browGeo,
      browTrimGeo,
      chinRailGeo,
      glassTintMat,
      floorEtchGeo,
      pedalGeo,
      pedalStemGeo,
      legStrutGeo,
      legShoeGeo,
      legTipGeo,
      sidePodGeo,
      sideTrimGeo,
      bezelGeo,
      screenGeo,
      screenMat,
      gaugeBackGeo,
      thrustBarGeo,
      throttleArmGeo,
      throttleHandleGeo,
      speedMat,
      speedBarGeo,
      stickBootGeo,
      stickShaftGeo,
      stickGripGeo,
      triggerGeo,
      stringGeo,
      sliceGeo,
      crustGeo,
      pepGeo
    );

    return {
      group,
      stick,
      throttle,
      thrustBar,
      speedMat,
      pizzaCharm,
      frontLegs,
    };
  }

  private buildPlatform(
    def: PlatformDef,
    maxAniso: number,
    pizzaSignTex: THREE.CanvasTexture,
    fuelSignTex: THREE.CanvasTexture,
    garageSignTex: THREE.CanvasTexture
  ): PlatformVisual {
    const group = new THREE.Group();
    group.position.set(def.x, def.y, def.z);
    const {
      ceramic,
      graphite,
      deepHull,
      alloy,
      terracotta,
      saffron,
      cargoBlue,
      windowGlow,
      ovenGlow,
      tealGlow,
      cyanGlow,
    } = this.mats;

    const deckTex = createPadDeckTexture(
      def.code,
      def.accentColor,
      Boolean(def.isPizzeria),
      maxAniso,
      Boolean(def.isFuelStation),
      Boolean(def.isGarage)
    );
    const deckMat = new THREE.MeshStandardMaterial({
      map: deckTex,
      roughness: 0.86,
      metalness: 0.03,
      flatShading: true,
    });
    const rimLights = new THREE.MeshStandardMaterial({
      color: def.accentColor,
      emissive: def.accentColor,
      emissiveIntensity: 1.0,
      roughness: 0.3,
      flatShading: true,
    });
    const beaconCapMat = new THREE.MeshStandardMaterial({
      color: def.isPizzeria ? PALETTE.ovenAmber : def.accentColor,
      emissive: def.isPizzeria ? 0xf97316 : def.accentColor,
      emissiveIntensity: 0.65,
      roughness: 0.25,
      flatShading: true,
    });
    const landingHaloMat = new THREE.SpriteMaterial({
      map: this.glowTex,
      color: def.isPizzeria ? 0xfbbf24 : def.accentColor,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const landingHalos: THREE.Sprite[] = [];

    // 1. Main faceted octagonal landing deck slab (top surface at y = 0)
    const deckGeo = new THREE.CylinderGeometry(def.radius, def.radius * 0.96, 0.56, 8);
    const deckMesh = new THREE.Mesh(deckGeo, [graphite, deckMat, deepHull]);
    deckMesh.position.y = -0.28;
    deckMesh.receiveShadow = true;
    deckMesh.castShadow = !this.isSoftwareGl;
    group.add(deckMesh);

    // 2. Crisp Ceramic-White Raised Octagonal Outer Rim Collar & Orange Under-Deck Conduit Pipes!
    const rimCollarGeo = new THREE.CylinderGeometry(
      def.radius * 1.055,
      def.radius * 1.01,
      0.34,
      8,
      1,
      true
    );
    const rimCollar = new THREE.Mesh(rimCollarGeo, ceramic);
    rimCollar.position.y = -0.17;
    group.add(rimCollar);

    const underGeo = new THREE.CylinderGeometry(def.radius * 0.72, def.radius * 0.42, 1.55, 8);
    const underMesh = new THREE.Mesh(underGeo, deepHull);
    underMesh.position.y = -1.32;
    group.add(underMesh);

    // Signature angled orange industrial conduit pipes strictly underneath the platform deck
    const pipeGeo = new THREE.CylinderGeometry(0.13, 0.13, 1.62, 6);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 8;
      const pipe = new THREE.Mesh(pipeGeo, saffron);
      pipe.position.set(Math.cos(a) * def.radius * 0.62, -1.34, Math.sin(a) * def.radius * 0.62);
      pipe.rotation.order = 'YXZ';
      pipe.rotation.y = -a;
      pipe.rotation.z = -0.44;
      group.add(pipe);
    }

    // Glowing cyan anti-gravity hover core under every floating platform
    const hoverCoreGeo = new THREE.CylinderGeometry(def.radius * 0.38, def.radius * 0.26, 0.34, 8);
    const hoverCore = new THREE.Mesh(hoverCoreGeo, cyanGlow);
    hoverCore.position.y = -2.22;
    group.add(hoverCore);

    // 4 Glowing Corner Dome Landing Beacons + Additive Landing Glow Halos (flare brightly on active landing pads!)
    const bollardBaseGeo = new THREE.CylinderGeometry(0.24, 0.3, 0.16, 8);
    const bollardCapGeo = new THREE.SphereGeometry(0.21, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.65);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const bx = Math.cos(a) * (def.radius - 0.36);
      const bz = Math.sin(a) * (def.radius - 0.36);
      const base = new THREE.Mesh(bollardBaseGeo, graphite);
      base.position.set(bx, 0.08, bz);
      group.add(base);
      const cap = new THREE.Mesh(bollardCapGeo, beaconCapMat);
      cap.position.set(bx, 0.16, bz);
      group.add(cap);

      const halo = new THREE.Sprite(landingHaloMat);
      halo.position.set(bx, 0.28, bz);
      halo.scale.set(0.75, 0.75, 1);
      group.add(halo);
      landingHalos.push(halo);
    }

    // 3. Cohesive Modular Orbital Hangar / Outpost Bay in Ceramic White, Orange & Cyan Trim
    const houseTf = getPlatformHouseTransform(def);
    const houseAnchor = new THREE.Group();
    houseAnchor.position.set(houseTf.localX, 0, houseTf.localZ);
    houseAnchor.rotation.y = houseTf.rotY;

    // Grounded cantilevered steel dock deck + ceramic bumper + electric cyan edge trim!
    const porchW = def.isFuelStation ? 4.9 : 4.1;
    const porchGeo = new THREE.BoxGeometry(porchW, 0.4, 3.36);
    const porch = new THREE.Mesh(porchGeo, graphite);
    porch.position.set(0, -0.34, -0.1);
    porch.receiveShadow = true;
    houseAnchor.add(porch);

    const porchTrimGeo = new THREE.BoxGeometry(porchW + 0.12, 0.09, 3.48);
    const porchTrim = new THREE.Mesh(porchTrimGeo, ceramic);
    porchTrim.position.set(0, -0.1, -0.1);
    porchTrim.receiveShadow = true;
    houseAnchor.add(porchTrim);

    const porchTopGeo = new THREE.BoxGeometry(porchW - 0.14, 0.04, 3.22);
    const porchTop = new THREE.Mesh(porchTopGeo, deepHull);
    porchTop.position.set(0, -0.04, -0.1);
    porchTop.receiveShadow = true;
    houseAnchor.add(porchTop);

    // Electric cyan neon strip lighting up the dock porch front edge (signature hangar look!)
    const cyanEdgeGeo = new THREE.BoxGeometry(porchW - 0.24, 0.06, 0.08);
    const cyanEdge = new THREE.Mesh(cyanEdgeGeo, cyanGlow);
    cyanEdge.position.set(0, -0.06, 1.56);
    houseAnchor.add(cyanEdge);

    const braceGeo = new THREE.BoxGeometry(2.2, 0.26, 1.9);
    const brace = new THREE.Mesh(braceGeo, deepHull);
    brace.position.set(0, -0.95, 0.35);
    brace.rotation.x = 0.55;
    houseAnchor.add(brace);

    // Modular White Hangar / Outpost Building
    const cabinGeo = new THREE.BoxGeometry(2.96, 2.04, 2.14);
    const cabin = new THREE.Mesh(cabinGeo, ceramic);
    cabin.position.set(0, 1.0, -0.35);
    cabin.castShadow = !this.isSoftwareGl;
    cabin.receiveShadow = true;
    houseAnchor.add(cabin);

    const plinthGeo = new THREE.BoxGeometry(3.08, 0.28, 2.26);
    const plinth = new THREE.Mesh(plinthGeo, graphite);
    plinth.position.set(0, 0.12, -0.35);
    houseAnchor.add(plinth);

    const ribGeo = new THREE.BoxGeometry(0.18, 2.06, 0.18);
    for (const rx of [-1.44, 1.44]) {
      for (const rz of [-1.38, 0.68]) {
        const rib = new THREE.Mesh(ribGeo, graphite);
        rib.position.set(rx, 1.01, rz);
        houseAnchor.add(rib);
      }
    }

    // Vibrant Roofline Accent Fascia
    const fasciaGeo = new THREE.BoxGeometry(3.12, 0.22, 2.3);
    const fascia = new THREE.Mesh(
      fasciaGeo,
      def.isPizzeria ? saffron : def.isFuelStation ? terracotta : rimLights
    );
    fascia.position.set(0, 1.94, -0.35);
    houseAnchor.add(fascia);

    // Recessed Airlock Door & Glowing Bay Window
    const doorFrameGeo = new THREE.BoxGeometry(0.92, 1.44, 0.16);
    const doorFrame = new THREE.Mesh(doorFrameGeo, alloy);
    doorFrame.position.set(-0.56, 0.7, 0.72);
    houseAnchor.add(doorFrame);

    const doorPanelGeo = new THREE.BoxGeometry(0.7, 1.24, 0.18);
    const doorPanel = new THREE.Mesh(doorPanelGeo, deepHull);
    doorPanel.position.set(-0.56, 0.66, 0.74);
    houseAnchor.add(doorPanel);

    const winFrameGeo = new THREE.BoxGeometry(1.18, 0.76, 0.16);
    const winFrame = new THREE.Mesh(winFrameGeo, graphite);
    winFrame.position.set(0.58, 1.15, 0.72);
    houseAnchor.add(winFrame);

    const winPaneGeo = new THREE.BoxGeometry(0.98, 0.56, 0.18);
    const frontWin = new THREE.Mesh(winPaneGeo, def.isPizzeria ? ovenGlow : cyanGlow);
    frontWin.position.set(0.58, 1.15, 0.74);
    houseAnchor.add(frontWin);

    const sideFrameGeo = new THREE.BoxGeometry(0.12, 0.72, 1.12);
    const sideWinGeo = new THREE.BoxGeometry(0.16, 0.56, 0.96);
    for (const sx of [-1.48, 1.48]) {
      const sFrame = new THREE.Mesh(sideFrameGeo, graphite);
      sFrame.position.set(sx, 1.15, -0.35);
      houseAnchor.add(sFrame);
      const sPane = new THREE.Mesh(sideWinGeo, windowGlow);
      sPane.position.set(sx + Math.sign(sx) * 0.02, 1.15, -0.35);
      houseAnchor.add(sPane);
    }

    const awningGeo = new THREE.BoxGeometry(2.88, 0.14, 0.66);
    const awning = new THREE.Mesh(
      awningGeo,
      def.isPizzeria ? saffron : def.isFuelStation ? terracotta : graphite
    );
    awning.position.set(0, 1.66, 0.96);
    awning.rotation.x = 0.16;
    houseAnchor.add(awning);

    // Side Industrial Blue Shipping Container / Stacked White Cargo Cubes (omitted on Tankstelle where pumps flank left & right!)
    const crateGeo = new THREE.BoxGeometry(0.72, 0.66, 1.12);
    const crateStripeGeo = new THREE.BoxGeometry(0.76, 0.12, 1.16);
    if (!def.isFuelStation) {
      const crate = new THREE.Mesh(crateGeo, def.id % 2 === 1 ? cargoBlue : ceramic);
      crate.position.set(-1.66, 0.31, 0.52);
      houseAnchor.add(crate);

      const crateStripe = new THREE.Mesh(crateStripeGeo, saffron);
      crateStripe.position.set(-1.66, 0.52, 0.52);
      houseAnchor.add(crateStripe);
    }

    // Roof Architecture: P1 Vesuvio Base gets the iconic overhead Gantry Crane Truss + PIZZA sign;
    // Outpost stations get chamfered modular roofs + rotating radar dishes or solar arrays!
    let dishSpinner: THREE.Object3D | undefined;
    if (def.isPizzeria) {
      const roofSlabGeo = new THREE.BoxGeometry(3.16, 0.24, 2.36);
      const roofSlab = new THREE.Mesh(roofSlabGeo, ceramic);
      roofSlab.position.set(0, 2.16, -0.35);
      houseAnchor.add(roofSlab);

      // Iconic Low-Poly Overhead Steel Gantry Crane Frame beside the Vesuvio Bay!
      const craneLegGeo = new THREE.BoxGeometry(0.14, 2.45, 0.14);
      const craneBeamGeo = new THREE.BoxGeometry(2.2, 0.24, 0.22);
      const craneHookGeo = new THREE.OctahedronGeometry(0.16, 0);
      for (const cx of [1.25, 3.15]) {
        const leg = new THREE.Mesh(craneLegGeo, alloy);
        leg.position.set(cx, 1.2, -0.35);
        houseAnchor.add(leg);
      }
      const beam = new THREE.Mesh(craneBeamGeo, alloy);
      beam.position.set(2.2, 2.42, -0.35);
      houseAnchor.add(beam);
      const hook = new THREE.Mesh(craneHookGeo, saffron);
      hook.position.set(2.2, 1.98, -0.35);
      houseAnchor.add(hook);

      const miniSignMat = new THREE.MeshStandardMaterial({
        map: pizzaSignTex,
        emissive: PALETTE.warmWindow,
        emissiveMap: pizzaSignTex,
        emissiveIntensity: 0.22,
        roughness: 0.72,
        flatShading: true,
      });
      const miniSignGeo = new THREE.BoxGeometry(1.55, 0.52, 0.16);
      const miniSign = new THREE.Mesh(miniSignGeo, miniSignMat);
      miniSign.position.set(0, 2.54, 0.68);
      houseAnchor.add(miniSign);

      this.disposables.push(
        roofSlabGeo,
        craneLegGeo,
        craneBeamGeo,
        craneHookGeo,
        miniSignMat,
        miniSignGeo
      );
    } else if (def.isFuelStation) {
      // Dedicated Orbital-Tankstelle: Signal-Red Silos, Bright Yellow Side Stripes & Red/Yellow TANK Sign!
      const fuelRedMat = new THREE.MeshStandardMaterial({
        color: 0xe11d48,
        emissive: 0x7f1d1d,
        emissiveIntensity: 0.28,
        roughness: 0.42,
        metalness: 0.14,
        flatShading: true,
      });
      const fuelYellowMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xca8a04,
        emissiveIntensity: 0.45,
        roughness: 0.36,
        metalness: 0.1,
        flatShading: true,
      });

      // Bold bright yellow side racing stripes wrapping the station cabin & outer pad edge!
      const sideStripeGeo = new THREE.BoxGeometry(3.06, 0.22, 2.22);
      const sideStripeLower = new THREE.Mesh(sideStripeGeo, fuelYellowMat);
      sideStripeLower.position.set(0, 0.44, -0.35);
      houseAnchor.add(sideStripeLower);

      const sideStripeUpper = new THREE.Mesh(sideStripeGeo, fuelYellowMat);
      sideStripeUpper.position.set(0, 1.72, -0.35);
      houseAnchor.add(sideStripeUpper);

      const padStripeGeo = new THREE.CylinderGeometry(
        def.radius * 1.058,
        def.radius * 1.022,
        0.16,
        8,
        1,
        true
      );
      const padStripe = new THREE.Mesh(padStripeGeo, fuelYellowMat);
      padStripe.position.y = -0.18;
      group.add(padStripe);

      const roofSlabGeo = new THREE.BoxGeometry(3.28, 0.24, 2.48);
      const roofSlab = new THREE.Mesh(roofSlabGeo, fuelRedMat);
      roofSlab.position.set(0, 2.16, -0.35);
      houseAnchor.add(roofSlab);

      // Twin Signal-Red Pressurized Fuel Silos with Bright Yellow Bands
      const tankGeo = new THREE.CylinderGeometry(0.42, 0.42, 2.34, 8);
      tankGeo.rotateZ(Math.PI / 2);
      const bandGeo = new THREE.CylinderGeometry(0.455, 0.455, 0.28, 8);
      bandGeo.rotateZ(Math.PI / 2);
      for (const tz of [-0.82, 0.08]) {
        const tank = new THREE.Mesh(tankGeo, fuelRedMat);
        tank.position.set(0, 2.68, tz);
        houseAnchor.add(tank);
        for (const bx of [-0.66, 0.66]) {
          const band = new THREE.Mesh(bandGeo, fuelYellowMat);
          band.position.set(bx, 2.68, tz);
          houseAnchor.add(band);
        }
      }

      const tankSignMat = new THREE.MeshStandardMaterial({
        map: fuelSignTex,
        emissive: 0xfacc15,
        emissiveMap: fuelSignTex,
        emissiveIntensity: 0.65,
        roughness: 0.35,
        flatShading: true,
      });
      const tankSignGeo = new THREE.BoxGeometry(1.85, 0.58, 0.16);
      const tankSign = new THREE.Mesh(tankSignGeo, tankSignMat);
      tankSign.position.set(0, 2.68, 0.72);
      houseAnchor.add(tankSign);

      this.disposables.push(
        fuelRedMat,
        fuelYellowMat,
        sideStripeGeo,
        padStripeGeo,
        roofSlabGeo,
        tankGeo,
        bandGeo,
        tankSignMat,
        tankSignGeo
      );
    } else if (def.isGarage) {
      // Dedicated Orbital-Garage (GAR): Electric-Blue & Safety-Yellow Workshop, Roll-Up Bay Door & Rotating 3D Wrench!
      const garageBlueMat = new THREE.MeshStandardMaterial({
        color: 0x1d4ed8,
        emissive: 0x1e3a8a,
        emissiveIntensity: 0.35,
        roughness: 0.4,
        metalness: 0.18,
        flatShading: true,
      });
      const garageYellowMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xca8a04,
        emissiveIntensity: 0.45,
        roughness: 0.34,
        metalness: 0.14,
        flatShading: true,
      });

      // Bold workshop blue & yellow cabin stripes + blue outer pad edge band
      const stripeGeo = new THREE.BoxGeometry(3.06, 0.22, 2.22);
      const lowerStripe = new THREE.Mesh(stripeGeo, garageBlueMat);
      lowerStripe.position.set(0, 0.44, -0.35);
      houseAnchor.add(lowerStripe);

      const upperStripe = new THREE.Mesh(stripeGeo, garageYellowMat);
      upperStripe.position.set(0, 1.72, -0.35);
      houseAnchor.add(upperStripe);

      const padBandGeo = new THREE.CylinderGeometry(
        def.radius * 1.058,
        def.radius * 1.022,
        0.16,
        8,
        1,
        true
      );
      const padBand = new THREE.Mesh(padBandGeo, garageBlueMat);
      padBand.position.y = -0.18;
      group.add(padBand);

      // Ribbed roll-up steel garage door inset across the workshop front
      const rollDoorGeo = new THREE.BoxGeometry(1.18, 1.24, 0.12);
      const rollDoor = new THREE.Mesh(rollDoorGeo, alloy);
      rollDoor.position.set(0.56, 0.66, 0.72);
      houseAnchor.add(rollDoor);

      const roofSlabGeo = new THREE.BoxGeometry(3.26, 0.24, 2.46);
      const roofSlab = new THREE.Mesh(roofSlabGeo, garageBlueMat);
      roofSlab.position.set(0, 2.16, -0.35);
      houseAnchor.add(roofSlab);

      const garageSignMat = new THREE.MeshStandardMaterial({
        map: garageSignTex,
        emissive: 0x38bdf8,
        emissiveMap: garageSignTex,
        emissiveIntensity: 0.6,
        roughness: 0.35,
        flatShading: true,
      });
      const garageSignGeo = new THREE.BoxGeometry(1.9, 0.56, 0.16);
      const garageSign = new THREE.Mesh(garageSignGeo, garageSignMat);
      garageSign.position.set(0, 2.66, 0.72);
      houseAnchor.add(garageSign);

      // Rotating Giant 3D Low-Poly Golden Wrench atop the Garage roof!
      const wrenchSpinner = new THREE.Group();
      wrenchSpinner.position.set(0, 3.22, -0.52);
      const wrenchShaftGeo = new THREE.BoxGeometry(1.85, 0.26, 0.18);
      const wrenchShaft = new THREE.Mesh(wrenchShaftGeo, garageYellowMat);
      wrenchSpinner.add(wrenchShaft);
      const wrenchHeadGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.2, 6);
      wrenchHeadGeo.rotateX(Math.PI / 2);
      for (const wx of [-0.95, 0.95]) {
        const wHead = new THREE.Mesh(wrenchHeadGeo, garageYellowMat);
        wHead.position.set(wx, 0, 0);
        wrenchSpinner.add(wHead);
      }
      wrenchSpinner.rotation.z = 0.25;
      houseAnchor.add(wrenchSpinner);
      dishSpinner = wrenchSpinner;

      this.disposables.push(
        garageBlueMat,
        garageYellowMat,
        stripeGeo,
        padBandGeo,
        rollDoorGeo,
        roofSlabGeo,
        garageSignMat,
        garageSignGeo,
        wrenchShaftGeo,
        wrenchHeadGeo
      );
    } else {
      const roofCapGeo = new THREE.CylinderGeometry(1.52, 2.12, 0.52, 4);
      roofCapGeo.rotateY(Math.PI / 4);
      const roofCap = new THREE.Mesh(roofCapGeo, ceramic);
      roofCap.scale.set(1.06, 1, 0.78);
      roofCap.position.set(0, 2.28, -0.35);
      houseAnchor.add(roofCap);

      const mastGeo = new THREE.CylinderGeometry(0.08, 0.12, 0.85, 6);
      const mast = new THREE.Mesh(mastGeo, alloy);
      mast.position.set(0.6, 2.86, -0.4);
      houseAnchor.add(mast);

      if (def.id % 2 === 0) {
        const dishGroup = new THREE.Group();
        dishGroup.position.set(0.6, 3.34, -0.4);
        const dishGeo = new THREE.ConeGeometry(0.72, 0.36, 8, 1, true);
        dishGeo.rotateX(Math.PI * 0.32);
        const dish = new THREE.Mesh(dishGeo, ceramic);
        dishGroup.add(dish);
        const tipGeo = new THREE.OctahedronGeometry(0.14, 0);
        const tip = new THREE.Mesh(tipGeo, cyanGlow);
        tip.position.set(0, 0.14, 0.24);
        dishGroup.add(tip);
        houseAnchor.add(dishGroup);
        dishSpinner = dishGroup;
        this.disposables.push(dishGeo, tipGeo);
      } else {
        const panelGeo = new THREE.BoxGeometry(1.95, 0.08, 0.76);
        const panelMat = new THREE.MeshStandardMaterial({
          color: 0x1d4ed8,
          emissive: 0x1e40af,
          emissiveIntensity: 0.45,
          roughness: 0.34,
          metalness: 0.32,
          flatShading: true,
        });
        const panel = new THREE.Mesh(panelGeo, panelMat);
        panel.position.set(0.55, 3.2, -0.4);
        panel.rotation.x = 0.28;
        houseAnchor.add(panel);
        this.disposables.push(panelGeo, panelMat);
      }

      this.disposables.push(roofCapGeo, mastGeo);
    }

    this.disposables.push(pipeGeo, cyanEdgeGeo, crateGeo, crateStripeGeo);

    // 4. Floating 3D Customer Portrait Billboard above the house roof (active delivery targets only)
    const portraitBaseY = 4.3;
    const portraitGroup = new THREE.Group();
    portraitGroup.position.set(0, portraitBaseY, 0);

    const portraitGlowMat = new THREE.SpriteMaterial({
      map: this.glowTex,
      color: 0x34d399,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const portraitGlow = new THREE.Sprite(portraitGlowMat);
    portraitGlow.scale.set(3.4, 3.4, 1);
    portraitGlow.position.set(0, 0, -0.05);
    portraitGroup.add(portraitGlow);

    const portraitMat = new THREE.SpriteMaterial({
      map: null,
      color: 0xffffff,
      transparent: false,
      depthTest: true,
      depthWrite: true,
      fog: false,
    });
    const portraitSprite = new THREE.Sprite(portraitMat);
    portraitSprite.scale.set(2.25, 2.25, 1);
    portraitGroup.add(portraitSprite);

    // Crisp pointer diamond below the portrait anchoring it visually to the house roof
    const pointerGeo = new THREE.ConeGeometry(0.24, 0.42, 4);
    pointerGeo.rotateX(Math.PI);
    const pointerMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
    });
    const pointerMesh = new THREE.Mesh(pointerGeo, pointerMat);
    pointerMesh.position.set(0, -1.36, 0);
    portraitGroup.add(pointerMesh);

    portraitGroup.visible = false;
    houseAnchor.add(portraitGroup);
    group.add(houseAnchor);

    // 4b. Dual Signal-Red Fuel Pumps ("Rote Tanksäulen") mounted LEFT & RIGHT beside the Tankstelle building!
    // Keeps the entire octagonal landing deck 100% clear for approach & touchdown.
    let fuelGaugeMat: THREE.MeshStandardMaterial | undefined;
    if (def.hasFuelPump) {
      const pumpRedMat = new THREE.MeshStandardMaterial({
        color: 0xe11d48,
        emissive: 0x7f1d1d,
        emissiveIntensity: 0.3,
        roughness: 0.4,
        metalness: 0.14,
        flatShading: true,
      });
      const pumpYellowMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xca8a04,
        emissiveIntensity: 0.48,
        roughness: 0.35,
        metalness: 0.1,
        flatShading: true,
      });

      const islandGeo = new THREE.BoxGeometry(0.86, 0.14, 0.72);
      const islandStripeGeo = new THREE.BoxGeometry(0.92, 0.07, 0.76);
      const pumpBodyGeo = new THREE.BoxGeometry(0.64, 1.38, 0.44);
      const pumpSideStripeGeo = new THREE.BoxGeometry(0.68, 0.16, 0.48);
      const pumpCapGeo = new THREE.BoxGeometry(0.74, 0.18, 0.54);
      const gaugeGeo = new THREE.BoxGeometry(0.38, 0.46, 0.06);
      const hoseGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.84, 5);

      fuelGaugeMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfacc15,
        emissiveIntensity: 0.55,
        roughness: 0.3,
        flatShading: true,
      });

      // One signal-red fuel pump on the LEFT (-1.94) and one on the RIGHT (+1.94) flank of the building
      for (const side of [-1, 1]) {
        const pumpGroup = new THREE.Group();
        pumpGroup.position.set(side * 1.94, 0, 0.28);

        const island = new THREE.Mesh(islandGeo, graphite);
        island.position.y = 0.07;
        pumpGroup.add(island);

        const islandStripe = new THREE.Mesh(islandStripeGeo, pumpYellowMat);
        islandStripe.position.y = 0.07;
        pumpGroup.add(islandStripe);

        const body = new THREE.Mesh(pumpBodyGeo, pumpRedMat);
        body.position.y = 0.83;
        pumpGroup.add(body);

        for (const sy of [0.44, 1.22]) {
          const stripe = new THREE.Mesh(pumpSideStripeGeo, pumpYellowMat);
          stripe.position.y = sy;
          pumpGroup.add(stripe);
        }

        const cap = new THREE.Mesh(pumpCapGeo, pumpYellowMat);
        cap.position.y = 1.6;
        pumpGroup.add(cap);

        const gauge = new THREE.Mesh(gaugeGeo, fuelGaugeMat);
        gauge.position.set(0, 0.88, 0.23);
        pumpGroup.add(gauge);

        const hose = new THREE.Mesh(hoseGeo, deepHull);
        hose.position.set(side * 0.37, 0.8, 0.05);
        hose.rotation.z = -side * 0.18;
        pumpGroup.add(hose);

        houseAnchor.add(pumpGroup);
      }

      this.disposables.push(
        pumpRedMat,
        pumpYellowMat,
        islandGeo,
        islandStripeGeo,
        pumpBodyGeo,
        pumpSideStripeGeo,
        pumpCapGeo,
        fuelGaugeMat,
        gaugeGeo,
        hoseGeo
      );
    }

    // 5. Octagonal translucent holographic beacon column for active target pad
    const beaconGeo = new THREE.CylinderGeometry(
      def.radius * 0.88,
      def.radius * 0.94,
      15,
      8,
      1,
      true
    );
    const beaconMat = new THREE.MeshBasicMaterial({
      color: PALETTE.mintTeal,
      transparent: true,
      opacity: 0.15,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
    beaconMesh.position.y = 7.5;
    beaconMesh.visible = false;
    group.add(beaconMesh);

    this.disposables.push(
      deckTex,
      deckMat,
      rimLights,
      beaconCapMat,
      landingHaloMat,
      deckGeo,
      rimCollarGeo,
      underGeo,
      hoverCoreGeo,
      bollardBaseGeo,
      bollardCapGeo,
      porchGeo,
      porchTrimGeo,
      porchTopGeo,
      braceGeo,
      cabinGeo,
      plinthGeo,
      ribGeo,
      fasciaGeo,
      doorFrameGeo,
      doorPanelGeo,
      winFrameGeo,
      winPaneGeo,
      sideFrameGeo,
      sideWinGeo,
      awningGeo,
      portraitGlowMat,
      portraitMat,
      pointerGeo,
      pointerMat,
      beaconGeo,
      beaconMat
    );

    return {
      def,
      group,
      beaconMesh,
      beaconMat,
      rimLights,
      beaconCapMat,
      landingHalos,
      landingHaloMat,
      portraitGroup,
      portraitSprite,
      portraitMat,
      portraitGlow,
      portraitGlowMat,
      portraitBaseY,
      currentPortraitPath: null,
      dishSpinner,
      fuelGaugeMat,
    };
  }

  private buildMeteor(id: string, radius: number): MeteorVisual {
    const group = new THREE.Group();
    group.visible = false;

    const rockGeo = new THREE.IcosahedronGeometry(radius, 0);
    const rock = new THREE.Mesh(rockGeo, this.mats.basalt);
    group.add(rock);

    const coreGeo = new THREE.OctahedronGeometry(radius * 0.88, 0);
    const coreMat = new THREE.MeshStandardMaterial({
      color: PALETTE.ovenAmber,
      emissive: 0xff6229,
      emissiveIntensity: 1.5,
      roughness: 0.35,
      flatShading: true,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    core.scale.set(1.12, 0.72, 1.12);
    group.add(core);

    this.disposables.push(rockGeo, coreGeo, coreMat);
    return { id, group };
  }

  private buildObstacle(obs: ObstacleState): ObstacleVisual {
    const group = new THREE.Group();
    group.position.set(obs.x, obs.y, obs.z);
    const { graphite, ceramic, alloy, coralGlow, windowGlow, basalt, oreCrystal } = this.mats;

    if (obs.kind === 'drone') {
      // Cohesive Ceramic + Graphite hexagonal orbital cargo drone with glowing spinning crimson gyro ring & halos!
      const coreGeo = new THREE.CylinderGeometry(0.82, 0.96, 0.86, 6);
      const core = new THREE.Mesh(coreGeo, graphite);
      group.add(core);

      const capGeo = new THREE.CylinderGeometry(0.58, 0.82, 0.34, 6);
      const cap = new THREE.Mesh(capGeo, ceramic);
      cap.position.y = 0.56;
      group.add(cap);

      const finGeo = new THREE.BoxGeometry(2.5, 0.14, 0.44);
      const fin = new THREE.Mesh(finGeo, alloy);
      group.add(fin);

      const ringPivot = new THREE.Group();
      const ringGeo = new THREE.TorusGeometry(1.48, 0.12, 5, 12);
      ringGeo.rotateX(Math.PI / 2);
      const ring = new THREE.Mesh(ringGeo, coralGlow);
      ringPivot.add(ring);

      // Crisp glowing crimson aura shell wrapping the spinning red drone ring
      const ringAuraGeo = new THREE.TorusGeometry(1.48, 0.26, 6, 16);
      ringAuraGeo.rotateX(Math.PI / 2);
      const ringAuraMat = new THREE.MeshBasicMaterial({
        color: 0xff2e55,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      });
      const ringAura = new THREE.Mesh(ringAuraGeo, ringAuraMat);
      ringPivot.add(ringAura);

      // Orbiting bright red glow halos mounted directly on the spinning red ring
      const glowHalos: Array<{ sprite: THREE.Sprite; baseScale: number; phase: number }> = [];
      for (const side of [-1, 1]) {
        const ringHalo = this.createGlowHalo(0xff2e55, 1.55, 0.72);
        ringHalo.position.set(side * 1.48, 0, 0);
        ringPivot.add(ringHalo);
        glowHalos.push({ sprite: ringHalo, baseScale: 1.55, phase: obs.patrolPhase + (side > 0 ? 0 : Math.PI) });
      }
      group.add(ringPivot);

      const eyeGeo = new THREE.OctahedronGeometry(0.32, 0);
      const eye = new THREE.Mesh(eyeGeo, windowGlow);
      eye.position.set(0, 0.05, -0.96);
      group.add(eye);

      const eyeHalo = this.createGlowHalo(0xfde047, 1.05, 0.6);
      eyeHalo.position.set(0, 0.05, -1.08);
      group.add(eyeHalo);
      glowHalos.push({ sprite: eyeHalo, baseScale: 1.05, phase: obs.patrolPhase + 1.2 });

      this.disposables.push(coreGeo, capGeo, finGeo, ringGeo, ringAuraGeo, ringAuraMat, eyeGeo);
      return { id: obs.id, group, spinner: ringPivot, glowHalos };
    }

    // Stylized faceted basalt asteroid cluster with glowing golden ore crystal facets & shimmering halos
    const rockGeo = new THREE.DodecahedronGeometry(obs.radius, 1);
    const posAttr = rockGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      const vz = posAttr.getZ(i);
      const jitter = 0.86 + 0.24 * Math.sin(vx * 1.7 + vy * 2.1 + vz * 1.3);
      posAttr.setXYZ(i, vx * jitter, vy * jitter, vz * jitter);
    }
    rockGeo.computeVertexNormals();
    const rock = new THREE.Mesh(rockGeo, basalt);
    rock.castShadow = !this.isSoftwareGl;
    group.add(rock);

    const crystalGeo = new THREE.OctahedronGeometry(obs.radius * 0.38, 0);
    const c1 = new THREE.Mesh(crystalGeo, oreCrystal);
    c1.position.set(obs.radius * 0.54, obs.radius * 0.24, 0.25);
    c1.rotation.set(0.4, 0.6, 0.2);
    group.add(c1);

    const c2 = new THREE.Mesh(crystalGeo, oreCrystal);
    c2.scale.setScalar(0.65);
    c2.position.set(-obs.radius * 0.42, -obs.radius * 0.22, obs.radius * 0.4);
    c2.rotation.set(1.1, 0.3, 0.8);
    group.add(c2);

    const goldHalos: Array<{ sprite: THREE.Sprite; baseScale: number; phase: number }> = [];
    const g1Scale = obs.radius * 0.85;
    const g1 = this.createGlowHalo(0xffd54f, g1Scale, 0.58);
    g1.position.copy(c1.position);
    group.add(g1);
    goldHalos.push({ sprite: g1, baseScale: g1Scale, phase: obs.patrolPhase });

    const g2Scale = obs.radius * 0.64;
    const g2 = this.createGlowHalo(0xffd54f, g2Scale, 0.52);
    g2.position.copy(c2.position);
    group.add(g2);
    goldHalos.push({ sprite: g2, baseScale: g2Scale, phase: obs.patrolPhase + 1.8 });

    this.disposables.push(rockGeo, crystalGeo);
    return { id: obs.id, group, glowHalos: goldHalos };
  }

  private spawnExhaustParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    scale: number
  ): void {
    for (let i = 0; i < this.maxParticles; i++) {
      const p = this.exhaustParticles[i];
      if (p.life <= 0) {
        p.x = x + (Math.random() - 0.5) * 0.24;
        p.y = y + (Math.random() - 0.5) * 0.14;
        p.z = z + (Math.random() - 0.5) * 0.24;
        p.vx = vx + (Math.random() - 0.5) * 1.3;
        p.vy = vy + (Math.random() - 0.5) * 0.9;
        p.vz = vz + (Math.random() - 0.5) * 1.3;
        p.maxLife = 0.26 + Math.random() * 0.22;
        p.life = p.maxLife;
        p.scale = scale;
        return;
      }
    }
  }

  public syncAndRender(
    world: WorldState,
    dt: number,
    cameraMode: CameraMode = 'chase',
    lookDown = false
  ): void {
    const { ship, order } = world;
    const safeDt = Math.min(dt, 0.05);
    const isWrecked =
      world.phase === 'wrecked' ||
      (world.phase === 'gameover' && world.gameOverCause === 'fleet_destroyed');
    const isCockpit = cameraMode === 'cockpit' && world.phase !== 'title' && !isWrecked;

    // 1. Update ship transform (update world matrix immediately so cockpit camera is 100% frame-locked)
    this.shipGroup.position.set(ship.x, ship.y, ship.z);
    this.shipGroup.rotation.order = 'YXZ';
    this.shipGroup.rotation.set(ship.pitch, ship.yaw, ship.roll);
    this.shipGroup.updateMatrixWorld(true);

    this.exteriorShipGroup.visible = !isCockpit && !isWrecked;
    this.cockpitGroup.visible = isCockpit;

    // Animate 3D crash explosion wreckage & tumbling pizza boxes when active
    if (isWrecked && this.wreckActive) {
      this.wreckElapsed += safeDt;
      for (let i = 0; i < this.wreckPieces.length; i++) {
        const p = this.wreckPieces[i];
        p.vy -= 2.2 * safeDt;
        p.mesh.position.x += p.vx * safeDt;
        p.mesh.position.y += p.vy * safeDt;
        p.mesh.position.z += p.vz * safeDt;
        p.mesh.rotation.x += p.rx * safeDt;
        p.mesh.rotation.y += p.ry * safeDt;
        p.mesh.rotation.z += p.rz * safeDt;
      }
      const flashFrac = Math.max(0, 1 - this.wreckElapsed / 0.62);
      if (flashFrac > 0.01) {
        this.wreckFlashMesh.visible = true;
        this.wreckFlashMesh.scale.setScalar(0.8 + (1 - flashFrac) * 4.2);
        this.wreckFlashMesh.rotation.y += safeDt * 4.5;
        this.wreckFlashMat.opacity = flashFrac * 0.92;
        this.wreckLight.intensity = flashFrac * 14;
      } else {
        this.wreckFlashMesh.visible = false;
        this.wreckLight.intensity = 0;
      }
    } else if (!isWrecked && this.wreckActive) {
      this.wreckActive = false;
      this.wreckGroup.visible = false;
      this.wreckLight.intensity = 0;
    }

    // Retract / extend 4 exterior landing struts & 2 visible front crane landing skids smoothly
    const foldAngle = (1 - ship.gearAnim) * 1.25;
    this.landingStruts.forEach((strut, idx) => {
      const side = idx % 2 === 0 ? -1 : 1;
      strut.rotation.z = -side * foldAngle;
    });
    this.cockpitFrontLegs.forEach((leg, idx) => {
      const side = idx === 0 ? -1 : 1;
      leg.rotation.z = -side * foldAngle * 0.85;
    });

    // Hot-box glows warm when carrying a hot pizza
    this.hotBoxGlowMat.emissiveIntensity =
      order.phase === 'deliver' ? 0.95 + Math.sin(world.elapsed * 6) * 0.22 : 0.12;

    // Thruster flames & dynamic additive glow halos driven by residual spools
    const flicker = 0.86 + Math.random() * 0.28;
    if (ship.liftSpool > 0.04) {
      this.mainFlame.visible = true;
      this.mainFlame.scale.set(
        0.5 + ship.liftSpool * 0.55,
        (0.35 + ship.liftSpool * 0.92) * flicker,
        0.5 + ship.liftSpool * 0.55
      );
      this.mainFlameGlow.visible = true;
      const liftGlowScale = (1.65 + ship.liftSpool * 2.1) * (0.9 + flicker * 0.14);
      this.mainFlameGlow.scale.set(liftGlowScale, liftGlowScale, 1);
      (this.mainFlameGlow.material as THREE.SpriteMaterial).opacity = Math.min(
        0.95,
        0.35 + ship.liftSpool * 0.6
      );
      this.shipThrusterLight.intensity = ship.liftSpool * 1.85;
      if (Math.random() < ship.liftSpool * 0.85) {
        this.spawnExhaustParticle(
          ship.x,
          ship.y - 1.1,
          ship.z,
          ship.vx * 0.2,
          -6.5 - ship.liftSpool * 4,
          ship.vz * 0.2,
          0.92
        );
      }
    } else {
      this.mainFlame.visible = false;
      this.mainFlameGlow.visible = false;
      this.shipThrusterLight.intensity = 0;
    }

    const fwdX = -Math.sin(ship.yaw);
    const fwdZ = -Math.cos(ship.yaw);
    const rearDrive = Math.max(ship.forwardSpool, ship.boostSpool);

    this.rearFlames.forEach((flame, idx) => {
      flame.visible = rearDrive > 0.04;
      const glow = this.rearFlameGlows[idx];
      if (flame.visible) {
        const boostStretch = 1 + ship.boostSpool * 1.15;
        const boostWidth = 0.6 + ship.boostSpool * 0.32;
        flame.scale.set(
          boostWidth,
          boostWidth,
          (0.4 + rearDrive * 1.08) * boostStretch * flicker
        );
        glow.visible = true;
        const gScale =
          (1.15 + rearDrive * 1.45 + ship.boostSpool * 1.35) * (0.9 + flicker * 0.14);
        glow.scale.set(gScale, gScale, 1);
        const glowMat = glow.material as THREE.SpriteMaterial;
        glowMat.color.setHex(ship.boostSpool > 0.15 ? 0x38bdf8 : PALETTE.ovenAmber);
        glowMat.opacity = Math.min(0.98, 0.32 + rearDrive * 0.64);
      } else {
        glow.visible = false;
      }
    });
    if (rearDrive > 0.12 && Math.random() < Math.min(0.98, rearDrive * 0.65 + ship.boostSpool * 0.4)) {
      this.spawnExhaustParticle(
        ship.x - fwdX * 1.45,
        ship.y - 0.05,
        ship.z - fwdZ * 1.45,
        -fwdX * (7 + ship.boostSpool * 9),
        (Math.random() - 0.5) * ship.boostSpool * 1.6,
        -fwdZ * (7 + ship.boostSpool * 9),
        0.68 + ship.boostSpool * 0.42
      );
    }

    // Continuous lunar deck dust wash when hovering low over a landing pad with active lift thrust!
    if (
      ship.landedPadId === null &&
      ship.padDirectlyBelowId !== null &&
      ship.altitudeToPad < 3.8 &&
      ship.liftSpool > 0.25 &&
      Math.random() < ship.liftSpool * 0.62
    ) {
      const dustAngle = Math.random() * Math.PI * 2;
      const dustSpeed = 2.2 + Math.random() * 3.0;
      const deckY = ship.y - ship.altitudeToPad - 0.92;
      this.spawnDustParticle(
        ship.x + Math.cos(dustAngle) * 0.55,
        deckY,
        ship.z + Math.sin(dustAngle) * 0.55,
        Math.cos(dustAngle) * dustSpeed,
        0.35 + Math.random() * 0.9,
        Math.sin(dustAngle) * dustSpeed,
        0.65 + Math.random() * 0.55
      );
    }

    this.retroFlames.forEach((flame, idx) => {
      flame.visible = ship.reverseSpool > 0.04;
      const glow = this.retroFlameGlows[idx];
      if (flame.visible) {
        flame.scale.set(0.55, 0.55, (0.35 + ship.reverseSpool * 0.88) * flicker);
        glow.visible = true;
        const gScale = (0.95 + ship.reverseSpool * 1.15) * (0.9 + flicker * 0.14);
        glow.scale.set(gScale, gScale, 1);
        (glow.material as THREE.SpriteMaterial).opacity = Math.min(
          0.9,
          0.3 + ship.reverseSpool * 0.58
        );
      } else {
        glow.visible = false;
      }
    });

    // Update instanced faceted exhaust particles
    for (let i = 0; i < this.maxParticles; i++) {
      const p = this.exhaustParticles[i];
      if (p.life > 0) {
        p.life -= safeDt;
        p.x += p.vx * safeDt;
        p.y += p.vy * safeDt;
        p.z += p.vz * safeDt;
        const frac = Math.max(0, p.life / p.maxLife);
        _dummy.position.set(p.x, p.y, p.z);
        _dummy.rotation.set(p.life * 4, p.life * 6, 0);
        _dummy.scale.setScalar(p.scale * (0.25 + frac * 0.88));
        _dummy.updateMatrix();
        this.exhaustMesh.setMatrixAt(i, _dummy.matrix);
      } else {
        _dummy.position.set(0, -999, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.exhaustMesh.setMatrixAt(i, _dummy.matrix);
      }
    }
    this.exhaustMesh.instanceMatrix.needsUpdate = true;

    // Update instanced lunar touchdown & hover dust puffs
    const dustDrag = Math.exp(-2.8 * safeDt);
    for (let i = 0; i < this.maxDust; i++) {
      const p = this.dustParticles[i];
      if (p.life > 0) {
        p.life -= safeDt;
        p.vx *= dustDrag;
        p.vz *= dustDrag;
        p.vy = p.vy * dustDrag + 0.35 * safeDt;
        p.x += p.vx * safeDt;
        p.y += p.vy * safeDt;
        p.z += p.vz * safeDt;
        const frac = Math.max(0, p.life / p.maxLife);
        // Puff expands then vanishes smoothly as life approaches 0
        const swell = (1.0 + (1.0 - frac) * 1.15) * Math.min(1, frac * 2.4);
        _dummy.position.set(p.x, p.y, p.z);
        _dummy.rotation.set(p.life * 1.8, p.life * 2.3, 0);
        _dummy.scale.setScalar(Math.max(0.001, p.scale * swell));
        _dummy.updateMatrix();
        this.dustMesh.setMatrixAt(i, _dummy.matrix);
      } else {
        _dummy.position.set(0, -999, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.dustMesh.setMatrixAt(i, _dummy.matrix);
      }
    }
    this.dustMesh.instanceMatrix.needsUpdate = true;

    // Update floating 3D collectible Goodies (bobbing, spin, pulsing neon glow ring)
    for (const g of world.goodies) {
      const vis = this.goodieVisuals.get(g.id);
      if (!vis) continue;
      if (!g.active) {
        vis.group.visible = false;
        continue;
      }
      vis.group.visible = true;
      vis.group.position.set(g.x, g.y, g.z);
      vis.variants.tip.visible = g.kind === 'tip';
      vis.variants.fuel.visible = g.kind === 'fuel';
      vis.variants.time.visible = g.kind === 'time';
      vis.variants.repair.visible = g.kind === 'repair';

      const activeVar = vis.variants[g.kind];
      activeVar.rotation.y = g.rotY;
      activeVar.rotation.z = Math.sin(world.elapsed * 2.1 + g.bobPhase) * 0.16;

      vis.ring.rotation.x = Math.PI * 0.38 + Math.sin(world.elapsed * 1.8 + g.bobPhase) * 0.25;
      vis.ring.rotation.y = -g.rotY * 1.3;

      const glowHex =
        g.kind === 'tip'
          ? 0xfbbf24
          : g.kind === 'fuel'
            ? 0xef4444
            : g.kind === 'time'
              ? 0x38bdf8
              : 0x34d399;
      vis.ringMat.color.setHex(glowHex);
      vis.ringMat.emissive.setHex(glowHex);
      vis.haloMat.color.setHex(glowHex);
      const pulse = 3.0 + Math.sin(world.elapsed * 4.5 + g.bobPhase) * 0.55;
      vis.halo.scale.setScalar(pulse);
    }

    // 0. Smoothly lerp shift atmosphere (sky dome, fog, directional & hemisphere lights, headlight)
    const { shift } = world;
    const atmoLerp = Math.min(1, safeDt * 1.8);
    _tmpColor.setHex(shift.skyZenith);
    this.skyUniforms.uZenith.value.lerp(_tmpColor, atmoLerp);
    _tmpColor.setHex(shift.skyHorizon);
    this.skyUniforms.uHorizon.value.lerp(_tmpColor, atmoLerp);
    _tmpColor.setHex(shift.skyAbyss);
    this.skyUniforms.uAbyss.value.lerp(_tmpColor, atmoLerp);
    _tmpColor.setHex(shift.skyNebula);
    this.skyUniforms.uNebula.value.lerp(_tmpColor, atmoLerp);
    _tmpColor.setHex(shift.fogColor);
    this.fog.color.lerp(_tmpColor, atmoLerp);
    (this.scene.background as THREE.Color).copy(this.fog.color);

    _tmpColor.setHex(shift.keyLightColor);
    this.keyLight.color.lerp(_tmpColor, atmoLerp);
    this.keyLight.intensity = THREE.MathUtils.damp(
      this.keyLight.intensity,
      shift.keyLightIntensity,
      2.4,
      safeDt
    );

    _tmpColor.setHex(shift.hemiSky);
    this.hemiLight.color.lerp(_tmpColor, atmoLerp);
    _tmpColor.setHex(shift.hemiGround);
    this.hemiLight.groundColor.lerp(_tmpColor, atmoLerp);
    this.hemiLight.intensity = THREE.MathUtils.damp(
      this.hemiLight.intensity,
      shift.hemiIntensity,
      2.4,
      safeDt
    );

    this.rimLight.intensity = THREE.MathUtils.damp(
      this.rimLight.intensity,
      shift.nightMode ? 0.04 : 0.72,
      2.4,
      safeDt
    );

    this.scene.environmentIntensity = THREE.MathUtils.damp(
      this.scene.environmentIntensity,
      shift.nightMode ? 0.015 : 0.24,
      2.4,
      safeDt
    );

    this.fog.density = THREE.MathUtils.damp(
      this.fog.density,
      shift.nightMode ? 0.0046 : 0.0024,
      2.4,
      safeDt
    );

    const targetHeadlight = shift.nightMode ? 56 : 0;
    this.shipHeadlight.intensity = THREE.MathUtils.damp(
      this.shipHeadlight.intensity,
      targetHeadlight,
      3.5,
      safeDt
    );

    const targetBeamOpacity = shift.nightMode ? 0.24 : 0;
    this.headlightBeamMat.opacity = THREE.MathUtils.damp(
      this.headlightBeamMat.opacity,
      targetBeamOpacity,
      3.5,
      safeDt
    );
    const beamVisible = this.headlightBeamMat.opacity > 0.004;
    for (const beam of this.headlightBeams) {
      beam.visible = beamVisible;
    }

    const targetHaloScale = shift.nightMode ? 1.85 : 0.82;
    const targetHaloOpacity = shift.nightMode ? 0.94 : 0.54;
    for (const halo of this.headlightHalos) {
      const nextScale = THREE.MathUtils.damp(halo.scale.x, targetHaloScale, 3.5, safeDt);
      halo.scale.set(nextScale, nextScale, 1);
      (halo.material as THREE.SpriteMaterial).opacity = THREE.MathUtils.damp(
        (halo.material as THREE.SpriteMaterial).opacity,
        targetHaloOpacity,
        3.5,
        safeDt
      );
    }

    // 2. Update vertical landing alignment laser & octagonal projected reticle
    const padBelow = ship.padDirectlyBelowId
      ? world.platforms.find((p) => p.id === ship.padDirectlyBelowId)
      : null;

    if (padBelow && ship.landedPadId === null) {
      const targetY = padBelow.y + 0.04;
      const posAttr = this.guideLine.geometry.attributes.position as THREE.BufferAttribute;
      posAttr.setXYZ(0, ship.x, ship.y - 1.15, ship.z);
      posAttr.setXYZ(1, ship.x, targetY, ship.z);
      posAttr.needsUpdate = true;
      this.guideLine.visible = true;

      this.guideRing.visible = true;
      this.guideRing.position.set(ship.x, targetY, ship.z);
      this.guideRing.rotation.z = world.elapsed * 0.7;
      this.guideRing.scale.setScalar(isCockpit ? 1.18 : 1.0);
      this.guideRingMat.opacity = isCockpit ? 0.95 : 0.85;
      const safeColor =
        Math.abs(ship.vy) <= 7.4 && Math.hypot(ship.vx, ship.vz) <= 9.5
          ? PALETTE.mintTeal
          : PALETTE.saffronGold;
      this.guideRingMat.color.setHex(safeColor);
      (this.guideLine.material as THREE.LineBasicMaterial).color.setHex(safeColor);
    } else {
      this.guideLine.visible = false;
      this.guideRing.visible = false;
    }

    // 3. Update platforms (live moving positions!), multi-target VIP beacons, fuel gauges & waving customers
    for (const pad of world.platforms) {
      const vis = this.platformVisuals.get(pad.id);
      if (!vis) continue;
      vis.group.position.set(pad.x, pad.y, pad.z);

      const isPickupPad = order.phase === 'pickup' && pad.id === order.pickupPadId;
      const isDeliveryTarget = order.phase === 'deliver' && order.targetPadIds.includes(pad.id);
      const isActive = isPickupPad || isDeliveryTarget;
      const hasOrderedPizza = order.targetPadIds.includes(pad.id);

      const isGarageReady = Boolean(pad.isGarage) && world.garage.status === 'ready';
      const isGarageOrderable =
        Boolean(pad.isGarage) && world.garage.status === 'none' && ship.hull <= 20;
      const isGarageBeacon = isGarageReady || isGarageOrderable;

      vis.beaconMesh.visible = isActive || isGarageBeacon;

      if (vis.dishSpinner) {
        vis.dishSpinner.rotation.y += safeDt * (pad.isGarage ? 1.15 : 0.65);
      }

      if (vis.fuelGaugeMat) {
        if (shift.fuelEnabled) {
          const isRefuelingHere = ship.refueling && ship.landedPadId === pad.id;
          vis.fuelGaugeMat.emissiveIntensity = isRefuelingHere
            ? 1.8 + Math.sin(world.elapsed * 14) * 0.5
            : 1.05 + Math.sin(world.elapsed * 3) * 0.2;
        } else {
          vis.fuelGaugeMat.emissiveIntensity = 0.25;
        }
      }

      if (isActive) {
        const activeHex = isPickupPad ? 0xfbbf24 : PALETTE.mintTeal;
        const pulse = 0.5 + 0.5 * Math.sin(world.elapsed * 5.2);
        vis.beaconMat.color.setHex(isPickupPad ? PALETTE.saffronGold : PALETTE.mintTeal);
        vis.beaconMat.opacity = 0.12 + pulse * 0.07;
        vis.rimLights.emissiveIntensity = 2.35 + pulse * 0.85;
        vis.beaconCapMat.color.setHex(activeHex);
        vis.beaconCapMat.emissive.setHex(activeHex);
        vis.beaconCapMat.emissiveIntensity = 2.85 + pulse * 1.1;
        vis.landingHaloMat.color.setHex(activeHex);
        vis.landingHaloMat.opacity = 0.64 + pulse * 0.28;
        const hScale = 1.55 + pulse * 0.5;
        for (const h of vis.landingHalos) h.scale.set(hScale, hScale, 1);
      } else if (isGarageBeacon) {
        const pulse = 0.5 + 0.5 * Math.sin(world.elapsed * 6.0);
        const garHex = isGarageReady ? 0x34d399 : 0x38bdf8;
        vis.beaconMat.color.setHex(garHex);
        vis.beaconMat.opacity = 0.13 + pulse * 0.08;
        vis.rimLights.emissiveIntensity = 2.4 + pulse * 0.85;
        vis.beaconCapMat.color.setHex(garHex);
        vis.beaconCapMat.emissive.setHex(garHex);
        vis.beaconCapMat.emissiveIntensity = 2.85 + pulse * 1.1;
        vis.landingHaloMat.color.setHex(garHex);
        vis.landingHaloMat.opacity = 0.66 + pulse * 0.26;
        const hScale = 1.55 + pulse * 0.48;
        for (const h of vis.landingHalos) h.scale.set(hScale, hScale, 1);
      } else {
        vis.rimLights.emissiveIntensity = pad.isFuelStation && shift.fuelEnabled ? 1.8 : 0.7;
        vis.beaconCapMat.color.set(pad.isPizzeria ? PALETTE.ovenAmber : pad.accentColor);
        vis.beaconCapMat.emissive.set(pad.isPizzeria ? 0xf97316 : pad.accentColor);
        vis.beaconCapMat.emissiveIntensity = 0.85;
        vis.landingHaloMat.color.set(pad.isPizzeria ? 0xfbbf24 : pad.accentColor);
        vis.landingHaloMat.opacity = 0.08;
        for (const h of vis.landingHalos) h.scale.set(0.55, 0.55, 1);
      }

      // Show floating 3D customer portrait ONLY above active delivery target houses
      if (hasOrderedPizza) {
        const desiredPortrait = order.customerPortraits[pad.id] ?? CUSTOMER_PORTRAITS[0];
        vis.portraitGroup.visible = true;
        if (vis.currentPortraitPath !== desiredPortrait) {
          const nextTex = this.portraitTextures.get(desiredPortrait) ?? null;
          vis.portraitMat.map = nextTex;
          vis.portraitMat.needsUpdate = true;
          vis.currentPortraitPath = desiredPortrait;
        }
        const bobSpeed = 4.2;
        const bobAmp = 0.28;
        const pulse = 0.5 + 0.5 * Math.sin(world.elapsed * bobSpeed + pad.id);
        vis.portraitGroup.position.y =
          vis.portraitBaseY + Math.sin(world.elapsed * bobSpeed + pad.id) * bobAmp;
        const cardScale = 2.55 + pulse * 0.18;
        vis.portraitSprite.scale.set(cardScale, cardScale, 1);
        vis.portraitGlowMat.color.setHex(0x34d399);
        vis.portraitGlowMat.opacity = 0.52 + pulse * 0.22;
        const glowScale = cardScale * 1.55;
        vis.portraitGlow.scale.set(glowScale, glowScale, 1);
      } else {
        vis.portraitGroup.visible = false;
      }
    }

    // 4. Update obstacle transforms + shimmer gold asteroid crystals & pulsing red drone rings!
    for (const obs of world.obstacles) {
      const vis = this.obstacleVisuals.get(obs.id);
      if (!vis) continue;
      vis.group.position.set(obs.x, obs.y, obs.z);
      vis.group.rotation.y = obs.rotY;
      vis.group.rotation.x = obs.rotX;
      if (vis.spinner) {
        vis.spinner.rotation.y += safeDt * 3.8;
      }
      if (vis.glowHalos) {
        const isDrone = obs.kind === 'drone';
        const speedMult = isDrone ? 6.5 : 3.4;
        for (const h of vis.glowHalos) {
          const wave = 0.5 + 0.5 * Math.sin(world.elapsed * speedMult + h.phase);
          const s = h.baseScale * (0.86 + wave * 0.28);
          h.sprite.scale.set(s, s, 1);
          (h.sprite.material as THREE.SpriteMaterial).opacity = isDrone
            ? 0.58 + wave * 0.36
            : 0.45 + wave * 0.35;
        }
      }
    }

    // 4b. Update glowing meteors (Night Shift / Shift 4+)
    for (const m of world.meteors) {
      const vis = this.meteorVisuals.get(m.id);
      if (!vis) continue;
      vis.group.visible = m.active;
      if (m.active) {
        vis.group.position.set(m.x, m.y, m.z);
        vis.group.rotation.set(m.rotX, m.rotY, 0);
      }
    }

    // 4c. Update solar wind streaks (Shift 3+)
    const windStrength = Math.abs(world.windX);
    if (windStrength > 0.25) {
      this.windMesh.visible = true;
      const windDir = Math.sign(world.windX);
      for (let i = 0; i < this.maxWindStreaks; i++) {
        const s = this.windStreaks[i];
        s.x += windDir * s.speed * (0.45 + windStrength * 0.35) * safeDt;
        if (s.x > ship.x + 36) s.x = ship.x - 36;
        if (s.x < ship.x - 36) s.x = ship.x + 36;
        if (Math.abs(s.z - ship.z) > 36) {
          s.z = ship.z + (Math.random() - 0.5) * 64;
        }
        _dummy.position.set(s.x, s.y, s.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(s.len * Math.min(1.5, windStrength * 0.6), 1, 1);
        _dummy.updateMatrix();
        this.windMesh.setMatrixAt(i, _dummy.matrix);
      }
      this.windMesh.instanceMatrix.needsUpdate = true;
    } else {
      this.windMesh.visible = false;
    }

    // 4d. Update Fifth-Element flying hover-cars (position, yaw & angry bump wobble)
    for (const car of world.traffic) {
      const vis = this.trafficVisuals.get(car.id);
      if (!vis) continue;
      vis.position.set(car.x, car.y, car.z);
      vis.rotation.order = 'YXZ';
      const wobble = car.wobbleTimer > 0 ? Math.sin(car.wobbleTimer * 22) * 0.34 * (car.wobbleTimer / 1.6) : 0;
      vis.rotation.set(wobble * 0.5, car.yaw, wobble);
    }

    // 4e. Update Space-Polizei Cruiser + crisp alternating Blue / Red strobe flashes!
    const pol = world.police;
    this.policeVisual.group.position.set(pol.x, pol.y, pol.z);
    this.policeVisual.group.rotation.order = 'YXZ';
    this.policeVisual.group.rotation.set(pol.pitch, pol.yaw, pol.roll);
    const isBluePhase = Math.sin(pol.sirenPhase) >= 0;
    const isChasing = pol.behavior === 'chasing';

    if (isChasing) {
      this.policeVisual.blueMat.emissiveIntensity = isBluePhase ? 3.8 : 0.12;
      this.policeVisual.redMat.emissiveIntensity = isBluePhase ? 0.12 : 3.8;
      this.policeVisual.sirenLight.color.setHex(isBluePhase ? 0x3b82f6 : 0xef4444);
      this.policeVisual.sirenLight.intensity = 9.5;
      this.policeVisual.blueHalo.visible = isBluePhase;
      this.policeVisual.blueHalo.scale.setScalar(3.1);
      (this.policeVisual.blueHalo.material as THREE.SpriteMaterial).opacity = 0.94;
      this.policeVisual.redHalo.visible = !isBluePhase;
      this.policeVisual.redHalo.scale.setScalar(3.1);
      (this.policeVisual.redHalo.material as THREE.SpriteMaterial).opacity = 0.94;

      const boostScale = 0.9 + Math.random() * 0.4;
      this.policeVisual.boostFlames.forEach((fl, idx) => {
        fl.visible = true;
        fl.scale.set(1, 1, boostScale);
        const bg = this.policeVisual.boostGlows[idx];
        bg.visible = true;
        bg.scale.setScalar(1.45 + boostScale * 0.55);
        (bg.material as THREE.SpriteMaterial).opacity = 0.82;
      });
    } else {
      this.policeVisual.blueMat.emissiveIntensity = isBluePhase ? 2.4 : 0.12;
      this.policeVisual.redMat.emissiveIntensity = isBluePhase ? 0.12 : 2.4;
      this.policeVisual.sirenLight.color.setHex(isBluePhase ? 0x3b82f6 : 0xef4444);
      this.policeVisual.sirenLight.intensity = 2.6;
      this.policeVisual.blueHalo.visible = isBluePhase;
      this.policeVisual.blueHalo.scale.setScalar(2.25);
      (this.policeVisual.blueHalo.material as THREE.SpriteMaterial).opacity = 0.85;
      this.policeVisual.redHalo.visible = !isBluePhase;
      this.policeVisual.redHalo.scale.setScalar(2.25);
      (this.policeVisual.redHalo.material as THREE.SpriteMaterial).opacity = 0.85;

      this.policeVisual.boostFlames.forEach((fl, idx) => {
        fl.visible = true;
        fl.scale.set(0.6, 0.6, 0.45);
        const bg = this.policeVisual.boostGlows[idx];
        bg.visible = true;
        bg.scale.setScalar(0.95);
        (bg.material as THREE.SpriteMaterial).opacity = 0.48;
      });
    }

    // 4f. Animate Tankwart Ben's Emergency Space-Tankwagen & Fuel Transfer Beam
    const fr = world.fuelRescue;
    if (fr.stage !== 'idle') {
      this.fuelTankerVisual.group.visible = true;
      this.fuelTankerVisual.group.position.set(fr.x, fr.y, fr.z);
      this.fuelTankerVisual.group.rotation.set(
        fr.stage === 'approaching' ? 0.14 : fr.stage === 'departing' ? -0.18 : 0,
        fr.yaw,
        Math.sin(world.elapsed * 2.6) * 0.04
      );
      const isUnaffordable = fr.stage === 'unaffordable';
      const blink = Math.sin(fr.beaconPhase) > 0;
      const beaconHex = isUnaffordable ? 0xef4444 : 0xfbbf24;
      this.fuelTankerVisual.beaconMat.color.setHex(beaconHex);
      this.fuelTankerVisual.beaconMat.emissive.setHex(beaconHex);
      this.fuelTankerVisual.beaconMat.emissiveIntensity = blink ? 2.8 : 0.25;
      this.fuelTankerVisual.beaconHalo.visible = blink;
      (this.fuelTankerVisual.beaconHalo.material as THREE.SpriteMaterial).color.setHex(beaconHex);
      this.fuelTankerVisual.beaconHalo.scale.setScalar(blink ? 2.8 : 1.1);

      const pulseHover = 1.3 + Math.sin(world.elapsed * 14) * 0.18;
      for (const g of this.fuelTankerVisual.hoverGlows) {
        g.scale.setScalar(pulseHover);
      }

      if (fr.stage === 'refueling') {
        this.fuelTankerVisual.hoseBeam.visible = true;
        _vecA.set(fr.x, fr.y + 0.1, fr.z);
        _vecB.set(ship.x, ship.y + 0.25, ship.z);
        _vecC.subVectors(_vecB, _vecA);
        const hoseLen = _vecC.length();
        this.fuelTankerVisual.hoseBeam.position.copy(_vecA).addScaledVector(_vecC, 0.5);
        this.fuelTankerVisual.hoseBeam.scale.set(
          1 + Math.sin(world.elapsed * 18) * 0.22,
          hoseLen,
          1 + Math.sin(world.elapsed * 18) * 0.22
        );
        if (hoseLen > 0.001) {
          _vecC.divideScalar(hoseLen);
          _quatA.setFromUnitVectors(_yUp, _vecC);
          this.fuelTankerVisual.hoseBeam.quaternion.copy(_quatA);
        }
        this.fuelTankerVisual.hoseMat.opacity = 0.65 + 0.25 * Math.sin(world.elapsed * 16);
      } else {
        this.fuelTankerVisual.hoseBeam.visible = false;
      }
    } else {
      this.fuelTankerVisual.group.visible = false;
      this.fuelTankerVisual.hoseBeam.visible = false;
    }

    // 4g. Animate lower floor & round circular side-boundary crimson danger grid shader uniforms + outer radar dishes
    this.floorGridUniforms.uTime.value = world.elapsed;
    this.floorGridUniforms.uShipPos.value.set(ship.x, ship.y, ship.z);
    this.sideWallUniforms.uTime.value = world.elapsed;
    this.sideWallUniforms.uShipPos.value.set(ship.x, ship.y, ship.z);
    this.sideBoundaryCylinder.visible =
      Math.hypot(ship.x, ship.z) > this.sideBoundaryRadius - 15.8;
    for (let i = 0; i < this.bgRadarDishes.length; i++) {
      this.bgRadarDishes[i].rotation.y += safeDt * (0.45 + (i % 2) * 0.22);
    }
    for (const h of this.bgWarningHalos) {
      const blink = Math.sin(world.elapsed * 2.8 + h.phase) > 0.25 ? 1 : 0.15;
      (h.sprite.material as THREE.SpriteMaterial).opacity = 0.72 * blink;
      h.sprite.scale.setScalar(blink > 0.5 ? 2.2 : 1.0);
    }

    // 5. Camera Rig: Seamless First-Person Cockpit View OR Damped Third-Person Chase View
    const speed = Math.hypot(ship.vx, ship.vy, ship.vz);

    if (isCockpit) {
      // Animate cockpit flight stick, throttle lever, 3D gauges, hanging pizza charm & Belly-Cam MFD
      const stickPitch = (ship.reverseSpool - ship.forwardSpool) * 0.32;
      const stickRoll = Math.max(-0.36, Math.min(0.36, ship.yawVel * 0.24));
      this.cockpitStick.rotation.x = THREE.MathUtils.damp(
        this.cockpitStick.rotation.x,
        stickPitch,
        12,
        safeDt
      );
      this.cockpitStick.rotation.z = THREE.MathUtils.damp(
        this.cockpitStick.rotation.z,
        stickRoll,
        12,
        safeDt
      );

      this.cockpitThrottle.rotation.x = THREE.MathUtils.damp(
        this.cockpitThrottle.rotation.x,
        -0.18 - ship.liftSpool * 0.58,
        10,
        safeDt
      );

      this.cockpitThrustBar.scale.y = Math.max(0.05, ship.liftSpool);
      const safeLanding =
        Math.abs(ship.vy) <= 7.4 && Math.hypot(ship.vx, ship.vz) <= 9.5;
      this.cockpitSpeedMat.color.setHex(safeLanding ? PALETTE.mintTeal : PALETTE.saffronGold);
      this.cockpitSpeedMat.emissive.setHex(safeLanding ? PALETTE.mintTeal : PALETTE.saffronGold);

      // Hanging low-poly pizza charm reacts playfully to inertia & turns
      const targetCharmZ = Math.max(-0.48, Math.min(0.48, -ship.roll * 1.45 - ship.yawVel * 0.14));
      const targetCharmX = Math.max(
        -0.38,
        Math.min(0.38, (ship.forwardSpool - ship.reverseSpool) * 0.32 + Math.sin(world.elapsed * 2.4) * 0.03)
      );
      this.charmSwingZ = THREE.MathUtils.damp(this.charmSwingZ, targetCharmZ, 5.5, safeDt);
      this.charmSwingX = THREE.MathUtils.damp(this.charmSwingX, targetCharmX, 5.5, safeDt);
      this.cockpitPizzaCharm.rotation.set(this.charmSwingX, 0, this.charmSwingZ);

      // Refresh live dashboard MFD texture (Belly-Cam Landing Crosshair / Cruise Compass)
      this.cockpitDisplay.update(world, performance.now());

      // Subtle pilot head inertia sway inside the crane seat
      const targetSwayX = Math.max(-0.036, Math.min(0.036, -ship.yawVel * 0.02));
      const targetSwayY = Math.max(-0.032, Math.min(0.028, -ship.vy * 0.0036));
      const targetSwayZ = (ship.forwardSpool - ship.reverseSpool) * 0.03;
      this.headSwayX = THREE.MathUtils.damp(this.headSwayX, targetSwayX, 6.5, safeDt);
      this.headSwayY = THREE.MathUtils.damp(this.headSwayY, targetSwayY, 6.5, safeDt);
      this.headSwayZ = THREE.MathUtils.damp(this.headSwayZ, targetSwayZ, 6.5, safeDt);

      // Smart Crane-Cab Gaze: naturally angled downward over the glass floor,
      // smoothly dipping deeper when approaching a pad, hovering over a pad, descending, or holding F!
      let targetPitchDip = -0.2; // Comfortable crane-operator forward+down cruise overview (~11.5° down)
      if (ship.landedPadId !== null) {
        targetPitchDip = -0.14; // Level forward launch sightline while docked
      } else if (lookDown) {
        targetPitchDip = -0.82; // Manual crane floor inspection ("Bodenblick [F]")
      } else if (ship.padDirectlyBelowId !== null && ship.altitudeToPad < 16) {
        // Hovering directly over a platform: tilt down smoothly so the pad & reticle stay dead-center in the floor window
        const proximity = Math.max(0, Math.min(1, 1 - ship.altitudeToPad / 16));
        targetPitchDip = -0.44 - proximity * 0.24; // up to -0.68 rad (~39° down; with 80° FOV sees to -79° straight down!)
      } else {
        // Pre-dip gently when nearing any platform from above so it never slips below the view
        let nearApproach = false;
        for (const p of world.platforms) {
          const hd = Math.hypot(ship.x - p.x, ship.z - p.z);
          if (hd < p.radius + 11.5 && ship.y >= p.y - 1 && ship.y <= p.y + 18) {
            nearApproach = true;
            break;
          }
        }
        if (nearApproach) {
          targetPitchDip = -0.38;
        }
      }
      if (!lookDown && ship.landedPadId === null && ship.downSpool > 0.1) {
        targetPitchDip -= ship.downSpool * 0.14;
      }
      this.cockpitPitchDip = THREE.MathUtils.damp(this.cockpitPitchDip, targetPitchDip, 4.8, safeDt);

      // Eye position tracks pilot seat in the forward crane nose
      _localEye.set(this.headSwayX, 0.56 + this.headSwayY, -0.58 + this.headSwayZ);
      _localEye.applyMatrix4(this.shipGroup.matrixWorld);

      // Horizon-stabilized world-space look target (decoupled from braking ship.pitch nose-bobbing!)
      const cosDip = Math.cos(this.cockpitPitchDip);
      const sinDip = Math.sin(this.cockpitPitchDip);
      _localLook.set(
        _localEye.x + fwdX * cosDip * 20,
        _localEye.y + sinDip * 20,
        _localEye.z + fwdZ * cosDip * 20
      );

      // Gentle 18% roll coupling keeps horizon steady & prevents disorientation while banking
      _worldUp.set(-Math.sin(ship.roll * 0.18), Math.cos(ship.roll * 0.18), 0);
      _worldUp.applyAxisAngle(THREE.Object3D.DEFAULT_UP, ship.yaw);
      this.camera.up.copy(_worldUp);
      this.camera.position.copy(_localEye);
      this.camera.lookAt(_localLook);

      // Keep chase cam shadow state synced so switching back to Chase is smooth
      this.camPos.set(ship.x - fwdX * 13.8, ship.y + 5.4, ship.z - fwdZ * 13.8);
      this.camLook.set(ship.x + fwdX * 5.2, ship.y + 0.5, ship.z + fwdZ * 5.2);

      // Wide panoramic crane-cab FOV (80° -> 90° on Shift Turbo Boost!)
      const targetFov = 80 + Math.min(6.0, speed * 0.28) + ship.boostSpool * 4.5;
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5.0, safeDt);
        this.camera.updateProjectionMatrix();
      }
    } else if (isWrecked) {
      // Dramatic external crash camera pull-back orbiting the exploding ship & scattering pizza boxes!
      this.camera.up.set(0, 1, 0);
      const wo = world.wreckOrigin;
      const pullDist = 11.5 + Math.min(11.5, this.wreckElapsed * 5.8);
      const orbitA = ship.yaw + this.wreckElapsed * 0.55;
      _vecB.set(
        wo.x + Math.sin(orbitA) * pullDist,
        wo.y + 4.4 + Math.min(4.2, this.wreckElapsed * 1.9),
        wo.z + Math.cos(orbitA) * pullDist
      );
      _vecC.set(wo.x, wo.y + 0.4, wo.z);

      this.camPos.x = THREE.MathUtils.damp(this.camPos.x, _vecB.x, 3.8, safeDt);
      this.camPos.y = THREE.MathUtils.damp(this.camPos.y, _vecB.y, 3.8, safeDt);
      this.camPos.z = THREE.MathUtils.damp(this.camPos.z, _vecB.z, 3.8, safeDt);
      this.camLook.x = THREE.MathUtils.damp(this.camLook.x, _vecC.x, 6.0, safeDt);
      this.camLook.y = THREE.MathUtils.damp(this.camLook.y, _vecC.y, 6.0, safeDt);
      this.camLook.z = THREE.MathUtils.damp(this.camLook.z, _vecC.z, 6.0, safeDt);

      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);

      if (Math.abs(this.camera.fov - 62) > 0.05) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 62, 4.5, safeDt);
        this.camera.updateProjectionMatrix();
      }
    } else {
      this.camera.up.set(0, 1, 0);
      const chaseDist = world.phase === 'title' ? 11.8 : 13.8;
      const chaseHeight = world.phase === 'title' ? 4.5 : 5.4;

      if (world.phase === 'title') {
        const orbitA = world.elapsed * 0.24;
        _vecB.set(
          ship.x + Math.sin(orbitA) * chaseDist,
          ship.y + chaseHeight,
          ship.z + Math.cos(orbitA) * chaseDist
        );
        _vecC.set(ship.x + 1.2, ship.y + 0.8, ship.z);
      } else {
        _vecB.set(
          ship.x - fwdX * chaseDist - ship.vx * 0.14,
          ship.y + chaseHeight - ship.vy * 0.12,
          ship.z - fwdZ * chaseDist - ship.vz * 0.14
        );
        _vecC.set(
          ship.x + fwdX * 5.2 + ship.vx * 0.22,
          ship.y + 0.5 + ship.vy * 0.1,
          ship.z + fwdZ * 5.2 + ship.vz * 0.22
        );
      }

      const camLambda = 5.4;
      this.camPos.x = THREE.MathUtils.damp(this.camPos.x, _vecB.x, camLambda, safeDt);
      this.camPos.y = THREE.MathUtils.damp(this.camPos.y, _vecB.y, camLambda, safeDt);
      this.camPos.z = THREE.MathUtils.damp(this.camPos.z, _vecB.z, camLambda, safeDt);

      this.camLook.x = THREE.MathUtils.damp(this.camLook.x, _vecC.x, 7.2, safeDt);
      this.camLook.y = THREE.MathUtils.damp(this.camLook.y, _vecC.y, 7.2, safeDt);
      this.camLook.z = THREE.MathUtils.damp(this.camLook.z, _vecC.z, 7.2, safeDt);

      // Subtle tactile rumble shake while firing Shift Turbo Boost!
      const shake = ship.boostSpool * 0.055;
      this.camera.position.set(
        this.camPos.x + (shake > 0.002 ? (Math.random() - 0.5) * shake : 0),
        this.camPos.y + (shake > 0.002 ? (Math.random() - 0.5) * shake : 0),
        this.camPos.z
      );
      this.camera.lookAt(this.camLook);

      const targetFov = 56 + Math.min(9.5, speed * 0.48) + ship.boostSpool * 5.5;
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4.5, safeDt);
        this.camera.updateProjectionMatrix();
      }
    }

    if (this.composer && this.bloomPass) {
      const targetBloom = shift.nightMode ? 0.72 : 0.54;
      this.bloomPass.strength = THREE.MathUtils.damp(
        this.bloomPass.strength,
        targetBloom + ship.boostSpool * 0.14,
        4.0,
        safeDt
      );
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private computeEffectivePixelRatio(width: number, height: number): number {
    if (this.isSoftwareGl) return 1;
    // Cap total shaded pixels (~2.6 MP) so Ultrawide / 4K HiDPI displays stay smooth and crisp
    const MAX_RENDER_PIXELS = 2_600_000;
    const rawDpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const budgetDpr = Math.sqrt(MAX_RENDER_PIXELS / Math.max(1, width * height));
    return Math.max(0.85, Math.min(rawDpr, budgetDpr));
  }

  public resize(width: number, height: number): void {
    const w = Math.max(width, 1);
    const h = Math.max(height, 1);
    const effectiveDpr = this.computeEffectivePixelRatio(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(effectiveDpr);
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setPixelRatio(effectiveDpr);
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(
        Math.max(1, Math.floor(w * 0.5)),
        Math.max(1, Math.floor(h * 0.5))
      );
    }
  }

  public dispose(): void {
    this.mats.dispose();
    if (this.bloomPass) {
      this.bloomPass.dispose();
      this.bloomPass = null;
    }
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }
    for (const item of this.disposables) {
      item.dispose();
    }
    this.disposables = [];
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement) {
      this.renderer.domElement.parentElement.removeChild(this.renderer.domElement);
    }
  }
}
