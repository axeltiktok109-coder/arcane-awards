import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { audioEngine, GroundSurfaceType } from '../audio/AudioEngine';
import { LEGENDARY_ULTIMATES, SCHOOL_MAP, SPELL_MAP, ULTIMATE_MAP } from '../data/magicData';
import {
  ENEMY_ARCHETYPES,
  getBiomeAt,
  groundHeightAt,
  MOUNTS_CATALOG,
  PETS_CATALOG,
  WORLD_NPCS,
} from '../data/worldData';
import {
  AbsoluteSpellBlueprint,
  CameraPerspective,
  CharacterAppearance,
  DamageNumberEvent,
  DEFAULT_POST_FX,
  EnemyArchetype,
  GraphicsQuality,
  GrimoireCoverConfig,
  HousingStructure,
  PostFxSettings,
  RemotePlayerState,
  SeasonType,
  SpellDef,
  StatusEffectType,
  WeatherType,
  WorldHudSnapshot,
  WorldRealityState,
} from '../types/game';
import {
  applyCharacterAppearance,
  buildRiggedCharacter,
  buildWeaponMesh,
  RiggedCharacter,
  triggerCharacterAction,
  updateCharacterAnimation,
} from './characterBuilder';
import { WorldChunkStreamer } from './chunkStreamer';
import {
  buildCreatureRig,
  buildMountDragon,
  buildPetCompanion,
  CreatureRig,
  updateCreatureAnimation,
} from './creatureBuilder';
import {
  applyGrimoireCover,
  createGrimoireBook3D,
  GrimoireBook3D,
  triggerGrimoirePageTurn,
  triggerGrimoireReaction,
  updateGrimoireBook3D,
} from './grimoireBook3D';
import { MagicVfxSystem } from './magicVfxSystem';
import { PhysicsWorldManager } from './physicsWorld';
import {
  detectGraphicsCapabilities,
  GraphicsCapabilities,
  PostProcessingPipeline,
} from './postProcessingPipeline';
import {
  buildAbsoluteSpellVisual3D,
  buildForgedWeaponAttachment,
  buildForgedWingsAttachment,
  buildWorldStructureMesh,
  ProceduralSpell3DHandle,
} from './proceduralSpellBuilder';
import { createProceduralTextures, ProceduralTexturePack } from './proceduralTextures';
import { DEFAULT_GRIMOIRE_COVER } from './spellBlueprintValidator';
import {
  buildOpenWorld,
  rebuildHousingStructures,
  WorldDynamicRefs,
} from './worldBuilder';

// Pre-allocated math objects to ensure zero GC inside the 60fps loop
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _v2Aim = new THREE.Vector2();

interface ActiveProjectile {
  mesh: THREE.Group;
  light: THREE.PointLight | null;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  fromPlayer: boolean;
  damage: number;
  radius: number;
  life: number;
  schoolId: string;
  status?: StatusEffectType;
  homingTargetId?: string;
  bounceRemaining?: number;
  splitRemaining?: number;
  secondaryExplosion?: boolean;
  delayedExplosion?: boolean;
  spatialRift?: boolean;
  chainLightning?: boolean;
  primaryColor?: string;
  secondaryColor?: string;
}

interface ActiveAbsoluteZone {
  bp: AbsoluteSpellBlueprint;
  handle: ProceduralSpell3DHandle;
  pos: THREE.Vector3;
  life: number;
  maxLife: number;
  radius: number;
  absorbedCount: number;
  tickAccum: number;
}

interface ActiveSummon {
  mesh: THREE.Group;
  cloneRig?: RiggedCharacter;
  dragonRig?: {
    group: THREE.Group;
    leftWing: THREE.Group;
    rightWing: THREE.Group;
    tail: THREE.Group;
  };
  kind: 'orb' | 'dragon' | 'clone';
  x: number;
  y: number;
  z: number;
  life: number;
  attackCooldown: number;
  damage: number;
  color: string;
  secondaryColor?: string;
  chainLightning?: boolean;
  explodeOnEnd?: boolean;
}

interface ActiveVfx {
  mesh: THREE.Object3D;
  life: number;
  maxLife: number;
  growRate: number;
  spinRate: number;
  kind: 'ring' | 'black_sun' | 'dragon_god' | 'pillar' | 'beam' | 'rift';
  damagePerSec?: number;
  radius?: number;
  schoolId?: string;
}

interface ActiveParticleBurst {
  points: THREE.Points;
  velocities: Float32Array;
  life: number;
  maxLife: number;
}

interface ActiveEnemy {
  id: string;
  archetype: EnemyArchetype;
  rig: CreatureRig;
  x: number;
  y: number;
  z: number;
  homeX: number;
  homeZ: number;
  vx: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  phase: number;
  cooldown: number;
  windup: number;
  hitFlash: number;
  freezeTimer: number;
  burnTimer: number;
  poisonTimer: number;
  respawnTimer: number;
  dead: boolean;
}

interface ActiveNPC {
  id: string;
  name: string;
  rig: RiggedCharacter;
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  angle: number;
  patrolRadius: number;
}

interface RemotePlayerEntity {
  state: RemotePlayerState;
  rig: RiggedCharacter;
  targetPos: THREE.Vector3;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: WorldHudSnapshot) => void;
  onDamageNumber: (ev: DamageNumberEvent) => void;
  onPlayerGainReward: (xp: number, gold: number, isBoss: boolean, enemyId: string) => void;
  onPlayerDamaged: (amount: number) => void;
  onSpellCastNotify: (spell: SpellDef) => void;
  onAbsoluteSpellUsed?: (spellId: string) => void;
  onPlaceRealityStructure?: (st: {
    blueprintId: string;
    name: string;
    structureKind: 'castle' | 'tower' | 'portal' | 'island' | 'arena' | 'volcano';
    x: number;
    y: number;
    z: number;
    primaryColor: string;
    secondaryColor: string;
    size: number;
  }) => void;
  onInteract: (prompt: NonNullable<WorldHudSnapshot['nearbyPrompt']>) => void;
  onDiscoveredBiome: (biomeId: string, biomeName: string) => void;
  onSyncMultiplayerMove?: (
    x: number,
    y: number,
    z: number,
    yaw: number,
    animState: string,
    flying: boolean,
    mounted: boolean,
  ) => void;
  onSyncMultiplayerSpell?: (
    spellId: string,
    schoolId: string,
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
  ) => void;
  onSyncMultiplayerAbsoluteSpell?: (
    bp: AbsoluteSpellBlueprint,
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
  ) => void;
}

export class GameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private gpuCaps: GraphicsCapabilities;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private postFxPipeline: PostProcessingPipeline;
  private postFxSettings: PostFxSettings = { ...DEFAULT_POST_FX };
  private textures: ProceduralTexturePack;
  private worldRefs: WorldDynamicRefs;
  private physicsWorld: PhysicsWorldManager;
  private chunkStreamer: WorldChunkStreamer;
  private magicVfx: MagicVfxSystem;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private magicFlashLight: THREE.PointLight;

  private playerRig: RiggedCharacter;
  private fpViewModel: THREE.Group;
  private fpCastRecoil = 0;
  private shieldBubble: THREE.Mesh;
  private mountRig: {
    group: THREE.Group;
    leftWing: THREE.Group;
    rightWing: THREE.Group;
    tail: THREE.Group;
  } | null = null;
  private petMesh: THREE.Group | null = null;
  private petPos = new THREE.Vector3(2, 2, 2);

  // Weather particle system
  private weatherPoints: THREE.Points;
  private weatherCount = 700;
  private weatherPositions: Float32Array;

  private timer = new THREE.Timer();
  private frameId = 0;
  private disposed = false;

  // Game Mode & State
  private mode: 'title' | 'playing' | 'paused' | 'photomode' = 'title';
  private graphicsQuality: GraphicsQuality = 'alto';
  private perspective: CameraPerspective = 'third';
  private weather: WeatherType = 'despejado';
  private season: SeasonType = 'primavera';
  private timeOfDay = 14.5; // 2:30 PM golden afternoon
  private autoCycleTime = true;

  // Player Physics & Stats
  private playerPos = new THREE.Vector3(0, 0, 12);
  private playerVel = new THREE.Vector3(0, 0, 0);
  private playerYaw = Math.PI;
  private prevPlayerYaw = Math.PI;
  private camYaw = Math.PI;
  private camPitch = 0.32;
  private camDist = 9.5;
  private isGrounded = true;
  private isFlying = false;
  private isMounted = false;
  private isShielding = false;
  private dodgeTimer = 0;
  private dodgeCooldown = 0;
  private lastSpaceTime = 0;
  private hitstopTimer = 0;
  private cameraShake = 0;
  private impactChromaPulse = 0;
  private spellTintColor = '#38bdf8';
  private spellTintAmt = 0;
  private chronosSlowTimer = 0;
  private cinematicTimer = 0;
  private cinematicTarget = new THREE.Vector3();
  private stepAudioTimer = 0;
  private windSpeed = 0.35;
  private dayFactor = 1.0;

  // Live synced RPG stats from React store
  private hp = 300;
  private maxHp = 300;
  private mana = 220;
  private maxMana = 220;
  private stamina = 100;
  private maxStamina = 100;
  private ultimateCharge = 55;
  private magicPowerBonus = 1.0;
  private cooldownMult = 1.0;
  private equippedSpells: SpellDef[] = [];
  private absoluteSpellMap = new Map<string, AbsoluteSpellBlueprint>();
  private creativeMode = false;
  private isCompetitiveRoom = false;
  private forgedFlightSpeedMult = 1.0;
  private forgedWeaponBonus = 0;
  private forgedDefenseBonus = 0;
  private equippedWingsSpellId: string | null = null;
  private equippedWeaponSpellId: string | null = null;
  private forgedWingsNode: THREE.Group | null = null;
  private forgedWeaponNode: THREE.Group | null = null;

  // Floating 3D Grimoire Book & Reality Engine
  private worldGrimoireBook: GrimoireBook3D;
  private grimoireInvoked = false;
  private grimoireCastFlashTimer = 0;
  private realityStructuresGroup = new THREE.Group();
  private activeRealityStates: WorldRealityState[] = [];
  private activeAbsoluteZones: ActiveAbsoluteZone[] = [];
  private activeGravityScale = 1.0;

  private equippedUltimateId = 'apocalypse';
  private cooldowns: Record<string, number> = {};
  private activeMountId = 'mount_ignis';

  // Entities
  private enemies: ActiveEnemy[] = [];
  private npcs: ActiveNPC[] = [];
  private projectiles: ActiveProjectile[] = [];
  private vfxList: ActiveVfx[] = [];
  private particleBursts: ActiveParticleBurst[] = [];
  private summons: ActiveSummon[] = [];
  private remotePlayers = new Map<string, RemotePlayerEntity>();

  // Input & Aiming (Mouse Aim + Shift Lock)
  private keys = new Set<string>();
  private draggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private hasLastPointer = false;
  private shiftLock = false;
  private camShoulderOffset = 0;
  private mouseNdc = new THREE.Vector2(0, 0);
  private mouseScreenPct = { x: 50, y: 50 };
  private hasMouseMoved = false;
  private hoveredEnemyId: string | null = null;
  private raycaster = new THREE.Raycaster();
  private lockedTargetId: string | null = null;
  private hudEmitAccum = 0;
  private mpSyncAccum = 0;
  private fpsSamples: number[] = [];
  private currentFps = 60;
  private dmgSeq = 1;
  private lastBiomeId = 'academia_arcana';

  constructor(
    container: HTMLElement,
    initialAppearance: CharacterAppearance,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.gpuCaps = detectGraphicsCapabilities();
    this.isSoftwareGl = this.gpuCaps.isSoftwareGl;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.timer.connect(document);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#182442', 0.0042);

    // Mandatory studio environment reflection on all devices
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.15, 620);
    this.scene.add(this.camera);

    // Advanced PostProcessing Composer (Bloom + Volumetric God Rays + SSAO + Optional DOF/Motion Blur/Chroma)
    this.postFxPipeline = new PostProcessingPipeline(
      this.renderer,
      this.scene,
      this.camera,
      w,
      h,
      this.isSoftwareGl,
    );

    // 3-Point Warm/Cool Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 1.85);
    this.sunLight.position.set(45, 70, 35);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 160;
    const d = 44;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight, this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x6366f1, 0.55);
    this.rimLight.position.set(-40, 25, -40);
    this.scene.add(this.rimLight);

    this.magicFlashLight = new THREE.PointLight(0x38bdf8, 0, 28, 1.8);
    this.scene.add(this.magicFlashLight);

    // Procedural PBR Textures, World, Rapier Physics, Chunk Streamer & School-Specific Magic VFX
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.worldRefs = buildOpenWorld(this.scene, this.textures);
    this.physicsWorld = new PhysicsWorldManager(this.scene, this.textures);
    this.chunkStreamer = new WorldChunkStreamer(this.scene, this.textures);
    this.magicVfx = new MagicVfxSystem(this.scene, this.textures);

    // Player Character Rig (Sculpted Humanoid + IK + Cloth Wind + GLB Support)
    this.playerRig = buildRiggedCharacter(
      initialAppearance,
      this.textures.contactShadow,
      this.textures,
    );
    this.playerPos.set(0, groundHeightAt(0, 12), 12);
    this.playerRig.root.position.copy(this.playerPos);
    this.scene.add(this.playerRig.root);

    // 1st-Person Hands + Weapon Viewmodel attached to Camera
    this.fpViewModel = new THREE.Group();
    this.fpViewModel.visible = false;
    this.camera.add(this.fpViewModel);
    this.rebuildFirstPersonViewModel(initialAppearance);

    // Shield Bubble attached to Player
    this.shieldBubble = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.45, 1),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        wireframe: true,
        transparent: true,
        opacity: 0.48,
      }),
    );
    this.shieldBubble.position.y = 1.1;
    this.shieldBubble.visible = false;
    this.playerRig.root.add(this.shieldBubble);

    // Weather Particle System
    this.weatherPositions = new Float32Array(this.weatherCount * 3);
    for (let i = 0; i < this.weatherCount; i++) {
      this.weatherPositions[i * 3] = (Math.random() - 0.5) * 90;
      this.weatherPositions[i * 3 + 1] = Math.random() * 35;
      this.weatherPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute('position', new THREE.BufferAttribute(this.weatherPositions, 3));
    const wMat = new THREE.PointsMaterial({
      size: 0.28,
      map: this.textures.sparkSprite,
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.weatherPoints = new THREE.Points(wGeo, wMat);
    this.scene.add(this.weatherPoints);

    // Spawn NPCs & Enemies/Bosses
    this.spawnWorldNPCs();
    this.spawnWorldEnemies();
    this.setMountModel(this.activeMountId);

    // Floating 3D Grimoire Book & World Reality Structures
    this.worldGrimoireBook = createGrimoireBook3D(DEFAULT_GRIMOIRE_COVER, 65);
    this.worldGrimoireBook.root.visible = false;
    this.worldGrimoireBook.root.scale.setScalar(0.55);
    this.scene.add(this.worldGrimoireBook.root);
    this.scene.add(this.realityStructuresGroup);

    // Pre-warm shaders on GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.tick();
  }

  private spawnWorldNPCs() {
    WORLD_NPCS.forEach((npcDef) => {
      const rig = buildRiggedCharacter(
        {
          ...this.playerRig.appearance,
          ...npcDef.appearance,
          name: npcDef.name,
        },
        this.textures.contactShadow,
      );
      const ny = groundHeightAt(npcDef.x, npcDef.z);
      rig.root.position.set(npcDef.x, ny, npcDef.z);
      this.scene.add(rig.root);
      this.npcs.push({
        id: npcDef.id,
        name: npcDef.name,
        rig,
        homeX: npcDef.x,
        homeZ: npcDef.z,
        x: npcDef.x,
        z: npcDef.z,
        angle: Math.random() * Math.PI * 2,
        patrolRadius: npcDef.patrolRadius,
      });
    });
  }

  private spawnWorldEnemies() {
    const spawns: Array<{ archId: string; x: number; z: number }> = [
      // Academy outskirts & training field
      { archId: 'crystal_golem', x: 34, z: 24 },
      { archId: 'rival_mage', x: -34, z: -22 },
      { archId: 'dark_sorcerer', x: 38, z: -28 },
      // Enchanted Forest
      { archId: 'elemental_spirit', x: 75, z: -22 },
      { archId: 'elemental_spirit', x: 102, z: -48 },
      { archId: 'crystal_golem', x: 90, z: -15 },
      // Sorcerer City outskirts
      { archId: 'rival_mage', x: -82, z: 54 },
      { archId: 'dark_sorcerer', x: -115, z: 20 },
      // Volcanic Caldera + BOSS Ignis Dragon
      { archId: 'abyssal_demon', x: 88, z: 96 },
      { archId: 'abyssal_demon', x: 128, z: 86 },
      { archId: 'boss_ignis_dragon', x: 112, z: 108 },
      // Ancient Temple + BOSS Void Behemoth
      { archId: 'dark_sorcerer', x: -90, z: -90 },
      { archId: 'boss_void_behemoth', x: -108, z: -108 },
      // Floating Sky Islands
      { archId: 'celestial_guardian', x: 4, z: -138 },
    ];

    spawns.forEach((sp, idx) => {
      const arch = ENEMY_ARCHETYPES[sp.archId];
      if (!arch) return;
      const rig = buildCreatureRig(arch, this.textures.contactShadow);
      const y = sp.archId === 'celestial_guardian' ? 22 : groundHeightAt(sp.x, sp.z);
      rig.root.position.set(sp.x, y, sp.z);
      this.scene.add(rig.root);
      this.enemies.push({
        id: `${sp.archId}_${idx}`,
        archetype: arch,
        rig,
        x: sp.x,
        y,
        z: sp.z,
        homeX: sp.x,
        homeZ: sp.z,
        vx: 0,
        vz: 0,
        yaw: 0,
        hp: arch.maxHp,
        maxHp: arch.maxHp,
        phase: 1,
        cooldown: 1.5 + Math.random(),
        windup: 0,
        hitFlash: 0,
        freezeTimer: 0,
        burnTimer: 0,
        poisonTimer: 0,
        respawnTimer: 0,
        dead: false,
      });
    });
  }

  // ======================== PUBLIC CONTROLS & SYNC ========================
  public setMode(mode: 'title' | 'playing' | 'paused' | 'photomode') {
    this.mode = mode;
    this.draggingLook = false;
    this.hasLastPointer = false;
    if (mode !== 'playing' && document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
  }

  public toggleShiftLock(force?: boolean): boolean {
    this.shiftLock = force !== undefined ? force : !this.shiftLock;
    this.hasLastPointer = false;
    if (this.shiftLock) {
      this.mouseNdc.set(0, 0);
      this.mouseScreenPct = { x: 50, y: 50 };
      if (this.mode === 'playing') {
        this.requestSafePointerLock();
      }
      audioEngine.playUiClick(760);
    } else {
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
      audioEngine.playUiClick(460);
    }
    return this.shiftLock;
  }

  private requestSafePointerLock() {
    const dom = this.renderer.domElement;
    if (!dom?.requestPointerLock) return;
    try {
      const maybePromise = dom.requestPointerLock() as unknown as Promise<void> | undefined;
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {});
      }
    } catch {
      // Ignore pointer lock rejection when blocked by browser/iframe sandbox
    }
  }

  public setPerspective(p: CameraPerspective) {
    this.perspective = p;
    this.playerRig.root.visible = p === 'third';
    this.fpViewModel.visible = p === 'first';
    if (p === 'first') {
      this.mouseNdc.set(0, 0);
      this.mouseScreenPct = { x: 50, y: 50 };
    }
  }

  public togglePerspective(): CameraPerspective {
    const next: CameraPerspective = this.perspective === 'third' ? 'first' : 'third';
    this.setPerspective(next);
    return next;
  }

  public setGraphicsQuality(q: GraphicsQuality) {
    this.graphicsQuality = q;
    this.chunkStreamer.setQuality(q);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && q !== 'bajo';
    this.sunLight.castShadow = !this.isSoftwareGl && q !== 'bajo';
  }

  public setPostFxSettings(fx: PostFxSettings) {
    this.postFxSettings = { ...fx };
  }

  public getGraphicsBackendLabel(): string {
    return this.gpuCaps.label;
  }

  public setEnvironmentSettings(opts: {
    weather?: WeatherType;
    season?: SeasonType;
    timeOfDay?: number;
    autoCycleTime?: boolean;
  }) {
    if (opts.weather !== undefined) this.weather = opts.weather;
    if (opts.season !== undefined) this.season = opts.season;
    if (opts.timeOfDay !== undefined) this.timeOfDay = opts.timeOfDay;
    if (opts.autoCycleTime !== undefined) this.autoCycleTime = opts.autoCycleTime;
  }

  public updateAppearance(app: CharacterAppearance) {
    applyCharacterAppearance(this.playerRig, app);
    this.rebuildFirstPersonViewModel(app);
  }

  private rebuildFirstPersonViewModel(app: CharacterAppearance) {
    while (this.fpViewModel.children.length > 0) {
      const ch = this.fpViewModel.children[0];
      this.fpViewModel.remove(ch);
      ch.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          const m = o as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
          else m.material?.dispose();
        }
      });
    }
    const gloveMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(app.glovesColor),
      roughness: 0.45,
      metalness: 0.25,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(app.skinTone),
      roughness: 0.55,
    });
    // Left spellcasting hand
    const leftHand = new THREE.Group();
    leftHand.position.set(-0.32, -0.26, -0.45);
    const lArm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.048, 0.34, 8), gloveMat);
    lArm.rotation.x = Math.PI / 2.2;
    const lPalm = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), skinMat);
    lPalm.position.set(0, 0.02, -0.17);
    leftHand.add(lArm, lPalm);

    // Right held weapon hand
    const rightHand = new THREE.Group();
    rightHand.position.set(0.32, -0.26, -0.45);
    const rArm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.048, 0.34, 8), gloveMat);
    rArm.rotation.x = Math.PI / 2.2;
    const schoolColor = SCHOOL_MAP[app.weaponSchool]?.color || '#38bdf8';
    const weapon = buildWeaponMesh(app.weaponType, schoolColor);
    weapon.scale.setScalar(0.55);
    weapon.position.set(0, 0.02, -0.16);
    weapon.rotation.x = -0.35;
    rightHand.add(rArm, weapon);
    this.fpViewModel.add(leftHand, rightHand);
  }

  public syncPlayerData(data: {
    hp: number;
    maxHp: number;
    mana: number;
    maxMana: number;
    stamina: number;
    maxStamina: number;
    ultimateCharge: number;
    magicPowerBonus: number;
    cooldownMult: number;
    equippedSpellIds: string[];
    fusedSpells: SpellDef[];
    equippedUltimateId: string;
    activePetId: string | null;
    activeMountId: string;
    housingStructures: HousingStructure[];
    absoluteSpells?: AbsoluteSpellBlueprint[];
    grimoireCover?: GrimoireCoverConfig;
    creativeMode?: boolean;
    isCompetitiveRoom?: boolean;
    equippedWingsSpellId?: string | null;
    equippedWeaponSpellId?: string | null;
    equippedShieldSpellId?: string | null;
    worldRealityStructures?: Array<{
      id: string;
      blueprintId: string;
      name: string;
      structureKind: 'castle' | 'tower' | 'portal' | 'island' | 'arena' | 'volcano';
      x: number;
      y: number;
      z: number;
      primaryColor: string;
      secondaryColor: string;
      size: number;
    }>;
  }) {
    this.hp = data.hp;
    this.maxHp = data.maxHp;
    this.mana = data.mana;
    this.maxMana = data.maxMana;
    this.stamina = data.stamina;
    this.maxStamina = data.maxStamina;
    this.ultimateCharge = data.ultimateCharge;
    this.magicPowerBonus = data.magicPowerBonus;
    this.cooldownMult = data.cooldownMult;
    this.equippedUltimateId = data.equippedUltimateId;
    this.creativeMode = Boolean(data.creativeMode);
    this.isCompetitiveRoom = Boolean(data.isCompetitiveRoom);

    this.absoluteSpellMap.clear();
    (data.absoluteSpells || []).forEach((ab) => this.absoluteSpellMap.set(ab.id, ab));

    if (data.grimoireCover) {
      applyGrimoireCover(
        this.worldGrimoireBook,
        data.grimoireCover,
        Math.round(data.magicPowerBonus * 55),
      );
    }

    // Equippable Forged Wings override
    if (data.equippedWingsSpellId !== this.equippedWingsSpellId) {
      this.equippedWingsSpellId = data.equippedWingsSpellId || null;
      if (this.forgedWingsNode) {
        this.playerRig.wings.remove(this.forgedWingsNode);
        this.forgedWingsNode = null;
      }
      const wingsBp = this.equippedWingsSpellId
        ? this.absoluteSpellMap.get(this.equippedWingsSpellId)
        : null;
      if (wingsBp) {
        this.forgedWingsNode = buildForgedWingsAttachment(wingsBp);
        this.playerRig.wings.add(this.forgedWingsNode);
        this.forgedFlightSpeedMult = Math.max(1.2, wingsBp.behaviors.flightSpeedMultiplier || 2.3);
      } else {
        this.forgedFlightSpeedMult = 1.0;
      }
    }

    // Equippable Forged Weapon override
    if (data.equippedWeaponSpellId !== this.equippedWeaponSpellId) {
      this.equippedWeaponSpellId = data.equippedWeaponSpellId || null;
      if (this.forgedWeaponNode) {
        this.playerRig.weaponGroup.remove(this.forgedWeaponNode);
        this.forgedWeaponNode = null;
      }
      const wepBp = this.equippedWeaponSpellId
        ? this.absoluteSpellMap.get(this.equippedWeaponSpellId)
        : null;
      if (wepBp) {
        this.forgedWeaponNode = buildForgedWeaponAttachment(wepBp);
        this.playerRig.weaponGroup.add(this.forgedWeaponNode);
        this.forgedWeaponBonus = wepBp.forgedArtifact.attackBonus || 45;
      } else {
        this.forgedWeaponBonus = 0;
      }
    }

    // Equippable Forged Shield passive
    const shieldBp = data.equippedShieldSpellId
      ? this.absoluteSpellMap.get(data.equippedShieldSpellId)
      : null;
    this.forgedDefenseBonus = shieldBp ? shieldBp.forgedArtifact.defenseBonus || 40 : 0;

    // World persistent summoned structures
    if (data.worldRealityStructures) {
      while (this.realityStructuresGroup.children.length > 0) {
        this.realityStructuresGroup.remove(this.realityStructuresGroup.children[0]);
      }
      for (const st of data.worldRealityStructures) {
        const mesh = buildWorldStructureMesh(
          st.structureKind,
          st.primaryColor,
          st.secondaryColor,
          st.size,
        );
        mesh.position.set(st.x, st.y, st.z);
        this.realityStructuresGroup.add(mesh);
      }
    }

    const fusedMap = Object.fromEntries(data.fusedSpells.map((f) => [f.id, f]));
    this.equippedSpells = data.equippedSpellIds
      .map((id) => {
        const abs = this.absoluteSpellMap.get(id);
        if (abs) {
          return {
            id: abs.id,
            name: abs.name,
            schoolId: abs.schoolId,
            category: 'projectile',
            manaCost: abs.manaCost,
            cooldown: abs.cooldown,
            baseDamage: abs.damage,
            range: abs.range,
            radius: Math.max(2, abs.size * 2.2),
            speed: abs.speed,
            description: abs.description,
          } as SpellDef;
        }
        return fusedMap[id] || SPELL_MAP[id];
      })
      .filter(Boolean);

    if (data.activeMountId !== this.activeMountId) {
      this.activeMountId = data.activeMountId;
      this.setMountModel(data.activeMountId);
    }
    this.setPetModel(data.activePetId);
    rebuildHousingStructures(this.worldRefs.housingGroup, data.housingStructures);
  }

  private setMountModel(mountId: string) {
    if (this.mountRig) {
      this.playerRig.root.remove(this.mountRig.group);
      this.mountRig = null;
    }
    const def = MOUNTS_CATALOG.find((m) => m.id === mountId) || MOUNTS_CATALOG[0];
    const built = buildMountDragon(def);
    built.group.position.set(0, -1.1, 0);
    built.group.visible = this.isMounted;
    this.playerRig.root.add(built.group);
    this.mountRig = built;
  }

  private setPetModel(petId: string | null) {
    if (this.petMesh) {
      this.scene.remove(this.petMesh);
      this.petMesh = null;
    }
    if (!petId) return;
    const def = PETS_CATALOG.find((p) => p.id === petId);
    if (!def) return;
    this.petMesh = buildPetCompanion(def);
    this.petMesh.position.copy(this.playerPos).add(new THREE.Vector3(1.5, 1.5, 1.5));
    this.scene.add(this.petMesh);
  }

  public teleportTo(x: number, y: number | undefined, z: number) {
    const destY = y !== undefined ? y : groundHeightAt(x, z) + 0.2;
    this.playerPos.set(x, destY, z);
    this.playerVel.set(0, 0, 0);
    this.spawnParticleBurst(this.playerPos, '#38bdf8', 26);
    audioEngine.playSpellCast('dimensional');
  }

  public toggleMount() {
    this.isMounted = !this.isMounted;
    if (this.mountRig) {
      this.mountRig.group.visible = this.isMounted;
    }
    if (this.isMounted) {
      this.isFlying = true;
      this.playerVel.y = 6;
      audioEngine.playSpellCast('fuego');
    } else {
      audioEngine.playUiClick(360);
    }
  }

  public takeScreenshot(): string {
    this.postFxPipeline.render(this.renderer, this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  // ======================== SPELL CASTING & COMBAT ========================
  public castSpellSlot(slotIndex: number) {
    if (this.mode !== 'playing') return;
    const spell = this.equippedSpells[slotIndex];
    if (!spell) return;

    const abs = this.absoluteSpellMap.get(spell.id);
    if (abs) {
      this.castAbsoluteSpell(abs);
      return;
    }

    const freeMode = this.creativeMode && !this.isCompetitiveRoom;
    if (!freeMode && (this.cooldowns[spell.id] || 0) > 0) return;
    if (!freeMode && this.mana < spell.manaCost) {
      this.emitDamageNumber(this.playerPos, 0, false, false, '#60a5fa', 'Sin Maná');
      return;
    }

    if (!freeMode) {
      this.mana = Math.max(0, this.mana - spell.manaCost);
      this.cooldowns[spell.id] = spell.cooldown * this.cooldownMult;
    }
    this.ultimateCharge = Math.min(100, this.ultimateCharge + 10);
    this.callbacks.onSpellCastNotify(spell);

    const school = SCHOOL_MAP[spell.schoolId];
    const color = school?.color || '#8b5cf6';
    if (this.grimoireInvoked) {
      triggerGrimoireReaction(this.worldGrimoireBook, color);
    }
    audioEngine.playSpellCast(spell.schoolId, this.playerPos);
    triggerCharacterAction(
      this.playerRig,
      spell.category === 'summon' ? 'summon' : this.isFlying ? 'airCombat' : 'cast',
      0.42,
    );
    this.fpCastRecoil = 1.0;
    this.spellTintColor = color;
    this.spellTintAmt = 0.22;

    // Direction toward locked target, mouse cursor raycast, or Shift Lock crosshair
    const aimDir = this.getAimDirection();
    this.faceAimDirection(aimDir);
    const origin = this.playerPos.clone().add(new THREE.Vector3(0, 1.35, 0));

    // Flash light
    this.magicFlashLight.color.set(color);
    this.magicFlashLight.position.copy(origin);
    this.magicFlashLight.intensity = 7;

    const finalDmg = Math.round(spell.baseDamage * this.magicPowerBonus);

    if (spell.category === 'heal') {
      const heal = Math.round((spell.healAmount || 60) * this.magicPowerBonus);
      this.hp = Math.min(this.maxHp, this.hp + heal);
      this.magicVfx.spawnSchoolImpact(this.playerPos, spell.schoolId, color, 4.5);
      this.spawnParticleBurst(this.playerPos, color, 28);
      this.emitDamageNumber(this.playerPos, heal, false, true, '#4ade80');
    } else if (spell.category === 'shield') {
      this.isShielding = true;
      this.shieldBubble.visible = true;
      (this.shieldBubble.material as THREE.MeshBasicMaterial).color.set(color);
      setTimeout(() => {
        this.isShielding = false;
        this.shieldBubble.visible = false;
      }, 4000);
      this.magicVfx.spawnSchoolImpact(this.playerPos, spell.schoolId, color, 3.2);
    } else if (spell.category === 'teleport') {
      this.spawnParticleBurst(this.playerPos, color, 24);
      const blinkDist = 14;
      const nx = this.playerPos.x + aimDir.x * blinkDist;
      const nz = this.playerPos.z + aimDir.z * blinkDist;
      const ny = Math.max(groundHeightAt(nx, nz), this.playerPos.y);
      this.playerPos.set(nx, ny, nz);
      this.magicVfx.spawnSchoolImpact(this.playerPos, spell.schoolId, color, 5.5);
      this.applyAreaDamage(this.playerPos, 6, finalDmg * 0.7, spell.schoolId, spell.statusEffect);
    } else if (spell.category === 'summon') {
      this.spawnSummonAlly(color, finalDmg * 0.75);
      this.magicVfx.spawnSchoolImpact(this.playerPos, spell.schoolId, color, 4.2);
    } else if (spell.category === 'beam') {
      this.spawnBeamVfx(origin, aimDir, spell.range, color);
      const hitCenter = origin.clone().addScaledVector(aimDir, spell.range * 0.5);
      this.magicVfx.spawnSchoolImpact(hitCenter, spell.schoolId, color, 3.8);
      this.applyLineDamage(origin, aimDir, spell.range, 3.0, finalDmg, spell.schoolId, spell.statusEffect);
      this.spawnParticleBurst(hitCenter, color, 20);
      this.cameraShake = Math.max(this.cameraShake, 0.25);
    } else if (spell.category === 'explosion' || spell.category === 'aoe' || spell.category === 'trap') {
      const targetPos = this.getTargetPoint(aimDir, Math.min(spell.range, 22));
      this.magicVfx.spawnSchoolImpact(targetPos, spell.schoolId, color, spell.radius);
      this.spawnParticleBurst(targetPos, color, 36);
      this.applyAreaDamage(targetPos, spell.radius, finalDmg, spell.schoolId, spell.statusEffect);
      this.cameraShake = Math.max(this.cameraShake, 0.38);
    } else {
      // Projectile
      this.spawnProjectile(
        origin.addScaledVector(aimDir, 1.0),
        aimDir,
        spell.speed,
        finalDmg,
        spell.radius,
        color,
        spell.schoolId,
        true,
        spell.statusEffect,
        this.lockedTargetId || undefined,
      );
    }

    this.callbacks.onSyncMultiplayerSpell?.(
      spell.id,
      spell.schoolId,
      origin.x,
      origin.y,
      origin.z,
      aimDir.x,
      aimDir.y,
      aimDir.z,
    );
  }

  public castMeleeCombo() {
    if (this.mode !== 'playing') return;
    if ((this.cooldowns['_melee'] || 0) > 0) return;
    this.cooldowns['_melee'] = 0.45;
    triggerCharacterAction(this.playerRig, 'melee', 0.38);
    this.fpCastRecoil = 0.9;
    audioEngine.playImpact(false, this.playerPos);
    const dir = this.getAimDirection();
    this.faceAimDirection(dir);
    const strikeCenter = this.playerPos.clone().addScaledVector(dir, 2.2);
    const school = this.playerRig.appearance.weaponSchool || 'arcana';
    const color = SCHOOL_MAP[school]?.color || '#38bdf8';
    this.magicVfx.spawnSchoolImpact(strikeCenter, school, color, 2.8);
    this.applyAreaDamage(strikeCenter, 3.8, Math.round(32 * this.magicPowerBonus), school);
  }

  public castUltimate() {
    if (this.mode !== 'playing') return;
    const ult = ULTIMATE_MAP[this.equippedUltimateId] || LEGENDARY_ULTIMATES[0];
    if (this.ultimateCharge < 100 || this.mana < ult.manaCost) return;

    this.ultimateCharge = 0;
    this.mana -= ult.manaCost;
    audioEngine.playUltimate(ult.id, this.playerPos);
    triggerCharacterAction(this.playerRig, 'summon', 0.9);

    const aimDir = this.getAimDirection();
    this.faceAimDirection(aimDir);
    const center = this.getTargetPoint(aimDir, 14);
    const ultDmg = Math.round(ult.baseDamage * this.magicPowerBonus);

    this.magicFlashLight.color.set(ult.color);
    this.magicFlashLight.position.copy(center).setY(center.y + 5);
    this.magicFlashLight.intensity = 16;
    this.cameraShake = 0.95;
    this.impactChromaPulse = 1.1;
    this.hitstopTimer = 0.06;
    this.spellTintColor = ult.color;
    this.spellTintAmt = 0.32;
    this.magicVfx.spawnSchoolImpact(center, ult.schoolId, ult.color, ult.radius * 0.75);
    if (this.postFxSettings.cinematicsEnabled) {
      this.cinematicTimer = 1.45;
      this.cinematicTarget.copy(center);
    }

    // Cinematic 3D Ultimate Visuals tailored per Ultimate!
    if (ult.id === 'chronos_break') {
      this.chronosSlowTimer = 5.0;
      this.enemies.forEach((e) => {
        if (!e.dead && Math.hypot(e.x - center.x, e.z - center.z) <= ult.radius) {
          e.freezeTimer = 5.0;
        }
      });
      this.spawnRingVfx(center, ult.color, ult.radius, 1.4);
    } else if (ult.id === 'divine_judgment') {
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(3.8, 3.8, 60, 20, 1, true),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(ult.color),
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
        }),
      );
      pillar.position.set(center.x, center.y + 30, center.z);
      this.scene.add(pillar);
      this.vfxList.push({
        mesh: pillar,
        life: 2.2,
        maxLife: 2.2,
        growRate: 0.4,
        spinRate: 4,
        kind: 'pillar',
      });
    } else if (ult.id === 'black_sun' || ult.id === 'void_collapse') {
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(3.2, 24, 24),
        new THREE.MeshBasicMaterial({ color: ult.id === 'black_sun' ? 0x090414 : 0x3b0764 }),
      );
      const corona = new THREE.Mesh(
        new THREE.TorusGeometry(4.8, 0.25, 10, 36),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(ult.secondaryColor) }),
      );
      sphere.add(corona);
      sphere.position.set(center.x, center.y + 6, center.z);
      this.scene.add(sphere);
      this.vfxList.push({
        mesh: sphere,
        life: 4.0,
        maxLife: 4.0,
        growRate: 0.2,
        spinRate: 3.5,
        kind: 'black_sun',
        damagePerSec: ultDmg * 0.35,
        radius: ult.radius,
        schoolId: ult.schoolId,
      });
    } else if (ult.id === 'dragon_god') {
      const dragon = buildMountDragon(MOUNTS_CATALOG[1]);
      dragon.group.scale.setScalar(3.4);
      dragon.group.position.set(center.x, center.y + 6, center.z - 18);
      this.scene.add(dragon.group);
      this.vfxList.push({
        mesh: dragon.group,
        life: 3.2,
        maxLife: 3.2,
        growRate: 0,
        spinRate: 0,
        kind: 'dragon_god',
      });
    } else {
      // Apocalypse, Infinity Storm, Reality Fracture, Cosmic Annihilation, Eternal Nova
      for (let i = 0; i < 4; i++) {
        this.spawnRingVfx(center, i % 2 === 0 ? ult.color : ult.secondaryColor, ult.radius * (0.4 + i * 0.25), 1.4 + i * 0.25);
      }
      if (ult.id === 'eternal_nova') {
        this.hp = Math.min(this.maxHp, this.hp + 180);
        this.emitDamageNumber(this.playerPos, 180, false, true, '#fde047');
      }
    }

    this.spawnParticleBurst(center, ult.color, 90);
    this.spawnParticleBurst(center, ult.secondaryColor, 60);
    this.applyAreaDamage(center, ult.radius, ultDmg, ult.schoolId, 'burn');
  }

  public spawnRemoteSpellVisual(
    schoolId: string,
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
  ) {
    const color = SCHOOL_MAP[schoolId]?.color || '#38bdf8';
    this.spawnProjectile(
      new THREE.Vector3(ox, oy, oz),
      new THREE.Vector3(dx, dy, dz),
      36,
      0,
      1.5,
      color,
      schoolId,
      false,
    );
  }

  public toggleGrimoireInvocation(): boolean {
    this.grimoireInvoked = !this.grimoireInvoked;
    this.worldGrimoireBook.targetOpen = this.grimoireInvoked ? 1 : 0;
    if (this.grimoireInvoked) {
      this.worldGrimoireBook.root.visible = true;
      triggerGrimoirePageTurn(this.worldGrimoireBook);
      triggerGrimoireReaction(this.worldGrimoireBook, this.worldGrimoireBook.coverConfig.runeColor);
      audioEngine.playUiClick(740);
    } else {
      audioEngine.playUiClick(360);
    }
    return this.grimoireInvoked;
  }

  public clearRealityEffects() {
    this.activeRealityStates = [];
    this.activeGravityScale = 1.0;
    for (let i = this.activeAbsoluteZones.length - 1; i >= 0; i--) {
      this.scene.remove(this.activeAbsoluteZones[i].handle.group);
      this.activeAbsoluteZones[i].handle.dispose();
    }
    this.activeAbsoluteZones = [];
    this.weather = 'despejado';
    audioEngine.playUiClick(520);
  }

  public castAbsoluteSpell(bp: AbsoluteSpellBlueprint) {
    if (this.mode !== 'playing') return;
    const freeMode = this.creativeMode && !this.isCompetitiveRoom;
    if (!freeMode && (this.cooldowns[bp.id] || 0) > 0) return;
    if (!freeMode && this.mana < bp.manaCost) {
      this.emitDamageNumber(this.playerPos, 0, false, false, '#60a5fa', 'Sin Maná');
      return;
    }

    if (!freeMode) {
      this.mana = Math.max(0, this.mana - bp.manaCost);
      this.cooldowns[bp.id] = bp.cooldown * this.cooldownMult;
    }
    this.ultimateCharge = Math.min(100, this.ultimateCharge + 14);
    this.callbacks.onAbsoluteSpellUsed?.(bp.id);

    // Briefly summon & react the 3D floating Grimoire on cast
    this.grimoireCastFlashTimer = 2.6;
    this.worldGrimoireBook.root.visible = true;
    this.worldGrimoireBook.targetOpen = 1;
    triggerGrimoirePageTurn(this.worldGrimoireBook, bp.name, bp.elements.join(' · '));
    triggerGrimoireReaction(this.worldGrimoireBook, bp.primaryColor);

    const soundMap: Record<AbsoluteSpellBlueprint['soundProfile'], string> = {
      arcano: 'arcana',
      fuego: 'fuego',
      rayo: 'rayo',
      vacio: 'vacio',
      celestial: 'celestial',
      cosmico: 'dimensional',
      impacto: 'fuego',
    };
    audioEngine.playSpellCast(soundMap[bp.soundProfile] || bp.schoolId, this.playerPos);
    triggerCharacterAction(
      this.playerRig,
      bp.category === 'invocacion' ? 'summon' : this.isFlying ? 'airCombat' : 'cast',
      0.5,
    );
    this.fpCastRecoil = 1.1;
    this.spellTintColor = bp.primaryColor;
    this.spellTintAmt = 0.28;

    const aimDir = this.getAimDirection();
    this.faceAimDirection(aimDir);
    const origin = this.playerPos.clone().add(new THREE.Vector3(0, 1.45, 0));
    const targetPoint = this.getTargetPoint(aimDir, Math.min(bp.range, 24));
    const scaledDmg = Math.round((bp.damage + this.forgedWeaponBonus) * this.magicPowerBonus);
    const primaryStatus = bp.statusEffects[0];

    this.magicFlashLight.color.set(bp.primaryColor);
    this.magicFlashLight.position.copy(origin);
    this.magicFlashLight.intensity = 10;

    // 1. Forged Wings / Flight transformation
    if (bp.visualForm === 'wings' || bp.category === 'transformacion') {
      this.isFlying = true;
      this.playerVel.y = 8;
      this.forgedFlightSpeedMult = Math.max(this.forgedFlightSpeedMult, bp.behaviors.flightSpeedMultiplier || 2.3);
      this.spawnParticleBurst(this.playerPos, bp.primaryColor, 36);
      this.spawnRingVfx(this.playerPos, bp.secondaryColor, 6, 1.0);
    }

    // 2. Healing / Shielding
    if (bp.healAmount > 0) {
      const heal = Math.round(bp.healAmount * this.magicPowerBonus);
      this.hp = Math.min(this.maxHp, this.hp + heal);
      this.emitDamageNumber(this.playerPos, heal, false, true, '#4ade80');
    }
    if (bp.category === 'defensa' || bp.visualForm === 'shield_dome') {
      this.isShielding = true;
      this.shieldBubble.visible = true;
      (this.shieldBubble.material as THREE.MeshBasicMaterial).color.set(bp.primaryColor);
      window.setTimeout(() => {
        this.isShielding = false;
        this.shieldBubble.visible = false;
      }, Math.min(9000, bp.duration * 1000));
    }

    // 3. Summon Dragons / Clones / Entities
    if (
      bp.behaviors.summonCount > 0 ||
      bp.visualForm === 'dragon_entity' ||
      bp.visualForm === 'player_clone'
    ) {
      const count = Math.max(1, Math.min(this.creativeMode ? 10 : 4, bp.behaviors.summonCount || 1));
      const kind: ActiveSummon['kind'] =
        bp.behaviors.summonKind === 'clone' || bp.visualForm === 'player_clone'
          ? 'clone'
          : bp.behaviors.summonKind === 'dragon' || bp.visualForm === 'dragon_entity'
            ? 'dragon'
            : 'orb';

      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2;
        const sx = this.playerPos.x + Math.cos(ang) * (2.6 + (i % 3) * 1.4);
        const sz = this.playerPos.z + Math.sin(ang) * (2.6 + (i % 3) * 1.4);
        const sy = groundHeightAt(sx, sz) + (kind === 'dragon' ? 4.5 : 0.2);

        if (kind === 'dragon') {
          const dRig = buildMountDragon({
            id: `abs_drg_${i}`,
            name: bp.name,
            species: 'dragon_ignis',
            primaryColor: bp.primaryColor,
            accentColor: bp.secondaryColor,
            speedMultiplier: 1.4,
            description: '',
          });
          dRig.group.scale.setScalar(THREE.MathUtils.clamp(bp.size * 0.55, 0.9, 2.4));
          dRig.group.position.set(sx, sy, sz);
          this.scene.add(dRig.group);
          this.summons.push({
            mesh: dRig.group,
            dragonRig: dRig,
            kind: 'dragon',
            x: sx,
            y: sy,
            z: sz,
            life: bp.duration,
            attackCooldown: 0.4 + i * 0.15,
            damage: Math.max(25, Math.round(scaledDmg * 0.55)),
            color: bp.primaryColor,
            secondaryColor: bp.secondaryColor,
            chainLightning: bp.behaviors.chainLightning,
            explodeOnEnd: bp.behaviors.secondaryExplosion,
          });
        } else if (kind === 'clone') {
          const cRig = buildRiggedCharacter(
            {
              ...this.playerRig.appearance,
              primaryColor: bp.primaryColor,
              secondaryColor: bp.secondaryColor,
            },
            this.textures.contactShadow,
          );
          cRig.root.position.set(sx, sy, sz);
          this.scene.add(cRig.root);
          this.summons.push({
            mesh: cRig.root,
            cloneRig: cRig,
            kind: 'clone',
            x: sx,
            y: sy,
            z: sz,
            life: bp.duration,
            attackCooldown: 0.5 + i * 0.15,
            damage: Math.max(22, Math.round(scaledDmg * 0.65)),
            color: bp.primaryColor,
            secondaryColor: bp.secondaryColor,
            chainLightning: bp.behaviors.chainLightning,
            explodeOnEnd: bp.behaviors.secondaryExplosion,
          });
        } else {
          this.spawnSummonAlly(bp.primaryColor, Math.max(20, scaledDmg * 0.6));
        }
      }
      this.spawnParticleBurst(this.playerPos, bp.secondaryColor, 40);
    }

    // 4. Persistent World Structure creation
    if (bp.forgedArtifact.kind === 'structure' && bp.forgedArtifact.structureKind) {
      const sk = bp.forgedArtifact.structureKind;
      this.callbacks.onPlaceRealityStructure?.({
        blueprintId: bp.id,
        name: bp.name,
        structureKind: sk,
        x: targetPoint.x,
        y: groundHeightAt(targetPoint.x, targetPoint.z),
        z: targetPoint.z,
        primaryColor: bp.primaryColor,
        secondaryColor: bp.secondaryColor,
        size: bp.size,
      });
      this.spawnParticleBurst(targetPoint, bp.primaryColor, 50);
    }

    // 5. World Reality Manipulation (Volcano, Time Freeze, Eclipse, Gravity, Storm, God Dimension)
    if (bp.realityEffect.kind !== 'none' || bp.behaviors.timeFreeze) {
      const rKind = bp.realityEffect.kind !== 'none' ? bp.realityEffect.kind : 'god_dimension';
      if (bp.behaviors.timeFreeze) {
        this.chronosSlowTimer = Math.max(this.chronosSlowTimer, Math.min(10, bp.duration));
        this.enemies.forEach((en) => {
          if (!en.dead && Math.hypot(en.x - targetPoint.x, en.z - targetPoint.z) <= bp.realityEffect.radius + 6) {
            en.freezeTimer = Math.max(en.freezeTimer, Math.min(9, bp.duration));
          }
        });
      }
      this.activeRealityStates.push({
        id: `real_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: bp.name,
        kind: rKind,
        x: targetPoint.x,
        y: targetPoint.y,
        z: targetPoint.z,
        radius: bp.realityEffect.radius || 22,
        primaryColor: bp.primaryColor,
        secondaryColor: bp.secondaryColor,
        skyColor: bp.realityEffect.skyColor || bp.primaryColor,
        gravityScale: bp.realityEffect.gravityScale || 1.0,
        weatherOverride: bp.realityEffect.weatherOverride,
        persistent: bp.realityEffect.persistent,
        remaining: bp.realityEffect.duration || bp.duration,
      });
      if (bp.realityEffect.weatherOverride) {
        this.weather = bp.realityEffect.weatherOverride;
      }
    }

    // 6. Zone / Black Hole / Time Sphere / Volcano / Storm / Sword Rift / Projectiles
    if (
      bp.visualForm === 'black_hole' ||
      bp.visualForm === 'time_sphere' ||
      bp.visualForm === 'volcano' ||
      bp.visualForm === 'elemental_storm' ||
      bp.visualForm === 'magic_circle' ||
      bp.behaviors.gravityPull ||
      bp.behaviors.timeFreeze
    ) {
      const handle = buildAbsoluteSpellVisual3D(bp);
      handle.group.position.set(targetPoint.x, targetPoint.y + 1.8, targetPoint.z);
      this.scene.add(handle.group);
      this.activeAbsoluteZones.push({
        bp,
        handle,
        pos: new THREE.Vector3(targetPoint.x, targetPoint.y + 1.8, targetPoint.z),
        life: bp.duration,
        maxLife: bp.duration,
        radius: Math.max(6, bp.size * 3.8),
        absorbedCount: 0,
        tickAccum: 0,
      });
      this.applyAreaDamage(targetPoint, Math.max(5, bp.size * 3.0), scaledDmg * 0.45, bp.schoolId, primaryStatus);
      this.cameraShake = Math.max(this.cameraShake, 0.55);
    } else if (bp.visualForm === 'beam') {
      this.spawnBeamVfx(origin, aimDir, bp.range, bp.primaryColor);
      this.applyLineDamage(origin, aimDir, bp.range, Math.max(2.6, bp.size * 1.4), scaledDmg, bp.schoolId, primaryStatus);
      this.spawnParticleBurst(targetPoint, bp.secondaryColor, 34);
    } else if (bp.visualForm === 'cosmic_sword' || bp.behaviors.spatialRift) {
      // Cosmic sword slash & dimensional spatial rift
      const riftHandle = buildAbsoluteSpellVisual3D(bp);
      riftHandle.group.position.copy(targetPoint).add(new THREE.Vector3(0, 1.5, 0));
      riftHandle.group.lookAt(this.playerPos.x, targetPoint.y + 1.5, this.playerPos.z);
      this.scene.add(riftHandle.group);
      this.activeAbsoluteZones.push({
        bp,
        handle: riftHandle,
        pos: riftHandle.group.position.clone(),
        life: Math.min(6, bp.duration),
        maxLife: Math.min(6, bp.duration),
        radius: Math.max(5, bp.size * 2.5),
        absorbedCount: 0,
        tickAccum: 0,
      });
      this.applyAreaDamage(targetPoint, Math.max(5.5, bp.size * 2.6), scaledDmg, bp.schoolId, primaryStatus);
      this.spawnRingVfx(targetPoint, bp.accentColor, bp.size * 3.5, 0.85);
      this.cameraShake = Math.max(this.cameraShake, 0.48);
    } else if (bp.visualForm !== 'wings' && bp.category !== 'invocacion' && bp.category !== 'estructura') {
      // Single or Multi-cast Projectiles (Star Rain, Bouncing Orbs, Splitting Bolts, etc.)
      const count = bp.visualForm === 'star_rain' ? Math.max(4, bp.behaviors.multiCastCount) : bp.behaviors.multiCastCount;
      for (let i = 0; i < count; i++) {
        const spawnOrigin =
          bp.visualForm === 'star_rain'
            ? new THREE.Vector3(
                targetPoint.x + (Math.random() - 0.5) * 14,
                targetPoint.y + 18 + i * 2.2,
                targetPoint.z + (Math.random() - 0.5) * 14,
              )
            : origin.clone().addScaledVector(aimDir, 1.1);

        const dir =
          bp.visualForm === 'star_rain'
            ? new THREE.Vector3(
                targetPoint.x - spawnOrigin.x,
                targetPoint.y - spawnOrigin.y,
                targetPoint.z - spawnOrigin.z,
              ).normalize()
            : aimDir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), (i - (count - 1) / 2) * 0.14);

        const projVisual = buildAbsoluteSpellVisual3D(bp);
        projVisual.group.scale.multiplyScalar(0.45);
        projVisual.group.position.copy(spawnOrigin);
        this.scene.add(projVisual.group);

        let light: THREE.PointLight | null = null;
        if (!this.isSoftwareGl && this.projectiles.length < 10) {
          light = new THREE.PointLight(new THREE.Color(bp.primaryColor), 3.6, 15, 2);
          projVisual.group.add(light);
        }

        const homingId = bp.behaviors.homing
          ? this.lockedTargetId ||
            this.enemies.find((e) => !e.dead && Math.hypot(e.x - this.playerPos.x, e.z - this.playerPos.z) < 42)?.id
          : undefined;

        this.projectiles.push({
          mesh: projVisual.group,
          light,
          pos: spawnOrigin,
          vel: dir.multiplyScalar(bp.speed),
          fromPlayer: true,
          damage: Math.round(scaledDmg / Math.max(1, count * 0.6)),
          radius: Math.max(1.5, bp.size * 1.1),
          life: 3.4,
          schoolId: bp.schoolId,
          status: primaryStatus,
          homingTargetId: homingId,
          bounceRemaining: bp.behaviors.bounce ? 3 : 0,
          splitRemaining: bp.behaviors.splitOnHit ? Math.max(2, bp.behaviors.splitCount || 3) : 0,
          secondaryExplosion: bp.behaviors.secondaryExplosion,
          delayedExplosion: bp.behaviors.delayedExplosion,
          spatialRift: bp.behaviors.spatialRift,
          chainLightning: bp.behaviors.chainLightning,
          primaryColor: bp.primaryColor,
          secondaryColor: bp.secondaryColor,
        });
      }
    }

    this.callbacks.onSyncMultiplayerAbsoluteSpell?.(
      bp,
      origin.x,
      origin.y,
      origin.z,
      aimDir.x,
      aimDir.y,
      aimDir.z,
    );
  }

  public spawnRemoteAbsoluteSpellVisual(payload: {
    spellName: string;
    visualForm: string;
    primaryColor: string;
    secondaryColor: string;
    ox: number;
    oy: number;
    oz: number;
    dx: number;
    dy: number;
    dz: number;
    size: number;
  }) {
    const pos = new THREE.Vector3(payload.ox, payload.oy, payload.oz);
    this.spawnProjectile(
      pos,
      new THREE.Vector3(payload.dx, payload.dy, payload.dz),
      32,
      0,
      Math.max(1.5, payload.size),
      payload.primaryColor,
      'energia_cosmica',
      false,
    );
    this.spawnParticleBurst(pos, payload.secondaryColor, 20);
  }

  public syncRemotePlayers(players: RemotePlayerState[], selfId: string | null) {
    const seen = new Set<string>();
    players.forEach((rp) => {
      if (rp.id === selfId) return;
      seen.add(rp.id);
      let existing = this.remotePlayers.get(rp.id);
      if (!existing) {
        const rig = buildRiggedCharacter(rp.appearance, this.textures.contactShadow);
        rig.root.position.set(rp.x, rp.y, rp.z);
        this.scene.add(rig.root);
        existing = { state: rp, rig, targetPos: new THREE.Vector3(rp.x, rp.y, rp.z) };
        this.remotePlayers.set(rp.id, existing);
      } else {
        existing.state = rp;
        existing.targetPos.set(rp.x, rp.y, rp.z);
      }
    });

    for (const [id, ent] of this.remotePlayers.entries()) {
      if (!seen.has(id)) {
        this.scene.remove(ent.rig.root);
        ent.rig.dispose();
        this.remotePlayers.delete(id);
      }
    }
  }

  // ======================== INTERNAL COMBAT & VFX HELPERS ========================
  private faceAimDirection(dir: THREE.Vector3) {
    if (this.perspective === 'third' && !this.shiftLock && Math.hypot(dir.x, dir.z) > 0.05) {
      this.playerYaw = Math.atan2(dir.x, dir.z);
    }
  }

  private computeAimWorldPoint(maxRange = 55): { point: THREE.Vector3; enemyId: string | null } {
    if (this.lockedTargetId) {
      const en = this.enemies.find((e) => e.id === this.lockedTargetId && !e.dead);
      if (en) {
        return {
          point: new THREE.Vector3(en.x, en.y + 1.15 * en.archetype.scale, en.z),
          enemyId: en.id,
        };
      }
    }

    const useCenter =
      this.shiftLock ||
      this.perspective === 'first' ||
      document.pointerLockElement === this.renderer.domElement ||
      !this.hasMouseMoved;

    const ndcX = useCenter ? 0 : this.mouseNdc.x;
    const ndcY = useCenter ? 0 : this.mouseNdc.y;

    this.raycaster.setFromCamera(_v2Aim.set(ndcX, ndcY), this.camera);
    const ro = this.raycaster.ray.origin;
    const rd = this.raycaster.ray.direction;

    const toPlayerX = this.playerPos.x - ro.x;
    const toPlayerY = this.playerPos.y + 1.2 - ro.y;
    const toPlayerZ = this.playerPos.z - ro.z;
    const playerAlongRay = toPlayerX * rd.x + toPlayerY * rd.y + toPlayerZ * rd.z;
    const minT = this.perspective === 'first' ? 1.0 : Math.max(1.5, playerAlongRay + 0.8);
    const maxT = minT + maxRange;

    // 1. Check direct ray-sphere hit on alive enemies
    let bestEnemy: ActiveEnemy | null = null;
    let bestEnemyT = Infinity;
    for (const en of this.enemies) {
      if (en.dead) continue;
      const cy = en.y + 1.1 * en.archetype.scale;
      const ocX = ro.x - en.x;
      const ocY = ro.y - cy;
      const ocZ = ro.z - en.z;
      const r = Math.max(1.25, 1.3 * en.archetype.scale);
      const b = ocX * rd.x + ocY * rd.y + ocZ * rd.z;
      const c = ocX * ocX + ocY * ocY + ocZ * ocZ - r * r;
      const disc = b * b - c;
      if (disc < 0) continue;
      const sqrtD = Math.sqrt(disc);
      let t = -b - sqrtD;
      if (t < minT) t = -b + sqrtD;
      if (t >= minT && t <= maxT && t < bestEnemyT) {
        bestEnemyT = t;
        bestEnemy = en;
      }
    }
    if (bestEnemy) {
      return {
        point: new THREE.Vector3(
          ro.x + rd.x * bestEnemyT,
          ro.y + rd.y * bestEnemyT,
          ro.z + rd.z * bestEnemyT,
        ),
        enemyId: bestEnemy.id,
      };
    }

    // 2. Raymarch terrain intersection for exact ground cursor placement
    let prevT = minT;
    const stepSize = 1.4;
    for (let t = minT; t <= maxT; t += stepSize) {
      const px = ro.x + rd.x * t;
      const py = ro.y + rd.y * t;
      const pz = ro.z + rd.z * t;
      if (py <= groundHeightAt(px, pz)) {
        let lo = prevT;
        let hi = t;
        for (let k = 0; k < 4; k++) {
          const mid = (lo + hi) * 0.5;
          const mx = ro.x + rd.x * mid;
          const my = ro.y + rd.y * mid;
          const mz = ro.z + rd.z * mid;
          if (my <= groundHeightAt(mx, mz)) hi = mid;
          else lo = mid;
        }
        const finalT = (lo + hi) * 0.5;
        const fx = ro.x + rd.x * finalT;
        const fz = ro.z + rd.z * finalT;
        return {
          point: new THREE.Vector3(fx, groundHeightAt(fx, fz), fz),
          enemyId: null,
        };
      }
      prevT = t;
    }

    // 3. Sky/air aim point along ray
    return {
      point: new THREE.Vector3(
        ro.x + rd.x * maxT,
        ro.y + rd.y * maxT,
        ro.z + rd.z * maxT,
      ),
      enemyId: null,
    };
  }

  private getAimDirection(): THREE.Vector3 {
    const originY = this.playerPos.y + 1.4;
    const { point } = this.computeAimWorldPoint(55);
    const dir = new THREE.Vector3(
      point.x - this.playerPos.x,
      point.y - originY,
      point.z - this.playerPos.z,
    );
    if (dir.lengthSq() < 0.0001) {
      return new THREE.Vector3(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw)).normalize();
    }
    return dir.normalize();
  }

  private getTargetPoint(dir: THREE.Vector3, maxDist: number): THREE.Vector3 {
    const { point } = this.computeAimWorldPoint(Math.max(maxDist, 18));
    const origin = new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.4, this.playerPos.z);
    if (origin.distanceTo(point) <= maxDist) return point;
    const clamped = origin.addScaledVector(dir, maxDist);
    clamped.y = Math.max(groundHeightAt(clamped.x, clamped.z), clamped.y);
    return clamped;
  }

  private spawnProjectile(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    speed: number,
    damage: number,
    radius: number,
    colorHex: string,
    schoolId: string,
    fromPlayer: boolean,
    status?: StatusEffectType,
    homingTargetId?: string,
  ) {
    const g = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 10, 10),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(colorHex) }),
    );
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.48, 0.05, 6, 16),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 }),
    );
    g.add(core, halo);
    g.position.copy(origin);
    this.scene.add(g);

    let light: THREE.PointLight | null = null;
    if (!this.isSoftwareGl && this.projectiles.length < 10) {
      light = new THREE.PointLight(new THREE.Color(colorHex), 3.2, 14, 2);
      g.add(light);
    }

    this.projectiles.push({
      mesh: g,
      light,
      pos: origin.clone(),
      vel: dir.clone().normalize().multiplyScalar(speed),
      fromPlayer,
      damage,
      radius,
      life: 2.6,
      schoolId,
      status,
      homingTargetId,
    });
  }

  private spawnRingVfx(pos: THREE.Vector3, colorHex: string, targetScale: number, duration: number) {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.4, 1.0, 28),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(colorHex),
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, pos.y + 0.15, pos.z);
    this.scene.add(mesh);
    this.vfxList.push({
      mesh,
      life: duration,
      maxLife: duration,
      growRate: targetScale / duration,
      spinRate: 2.5,
      kind: 'ring',
    });
  }

  private spawnBeamVfx(origin: THREE.Vector3, dir: THREE.Vector3, length: number, colorHex: string) {
    const geo = new THREE.CylinderGeometry(0.28, 0.28, length, 10);
    geo.translate(0, length / 2, 0);
    geo.rotateX(Math.PI / 2);
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(colorHex),
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
      }),
    );
    mesh.position.copy(origin);
    mesh.lookAt(origin.clone().add(dir));
    this.scene.add(mesh);
    this.vfxList.push({
      mesh,
      life: 0.35,
      maxLife: 0.35,
      growRate: 0,
      spinRate: 0,
      kind: 'beam',
    });
  }

  private spawnParticleBurst(pos: THREE.Vector3, colorHex: string, count: number) {
    const c = this.graphicsQuality === 'bajo' ? Math.ceil(count * 0.4) : count;
    const positions = new Float32Array(c * 3);
    const velocities = new Float32Array(c * 3);
    for (let i = 0; i < c; i++) {
      positions[i * 3] = pos.x;
      positions[i * 3 + 1] = pos.y + 0.6;
      positions[i * 3 + 2] = pos.z;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI;
      const spd = 3 + Math.random() * 10;
      velocities[i * 3] = Math.sin(phi) * Math.cos(theta) * spd;
      velocities[i * 3 + 1] = Math.abs(Math.cos(phi)) * spd + 2;
      velocities[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * spd;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.65,
      map: this.textures.sparkSprite,
      color: new THREE.Color(colorHex),
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const points = new THREE.Points(geo, mat);
    this.scene.add(points);
    this.particleBursts.push({ points, velocities, life: 0.75, maxLife: 0.75 });
  }

  private spawnSummonAlly(colorHex: string, damage: number) {
    const g = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.65, 1),
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(colorHex),
        emissive: new THREE.Color(colorHex),
        emissiveIntensity: 1.2,
      }),
    );
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.06, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    ring.rotation.x = Math.PI / 2;
    g.add(core, ring);
    const sx = this.playerPos.x + 2.2;
    const sz = this.playerPos.z + 2.2;
    const sy = groundHeightAt(sx, sz) + 1.4;
    g.position.set(sx, sy, sz);
    this.scene.add(g);
    this.summons.push({
      mesh: g,
      kind: 'orb',
      x: sx,
      y: sy,
      z: sz,
      life: 16,
      attackCooldown: 0.8,
      damage,
      color: colorHex,
    });
  }

  private applyLineDamage(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    length: number,
    width: number,
    baseDamage: number,
    schoolId: string,
    status?: StatusEffectType,
  ) {
    this.enemies.forEach((en) => {
      if (en.dead) return;
      _v1.set(en.x - origin.x, en.y + 1.2 - origin.y, en.z - origin.z);
      const proj = _v1.dot(dir);
      if (proj < 0 || proj > length) return;
      _v2.copy(origin).addScaledVector(dir, proj);
      const perp = _v2.distanceTo(_v3.set(en.x, en.y + 1.2, en.z));
      if (perp <= width + en.archetype.scale) {
        this.damageEnemy(en, baseDamage, schoolId, status);
      }
    });
  }

  private applyAreaDamage(
    center: THREE.Vector3,
    radius: number,
    baseDamage: number,
    schoolId: string,
    status?: StatusEffectType,
  ) {
    this.enemies.forEach((en) => {
      if (en.dead) return;
      const dist = Math.hypot(en.x - center.x, en.z - center.z);
      if (dist <= radius + en.archetype.scale * 0.8) {
        this.damageEnemy(en, baseDamage, schoolId, status);
      }
    });

    // Destructible Crystals
    this.worldRefs.destructibles.forEach((cr) => {
      if (cr.hp <= 0) return;
      const d = Math.hypot(cr.x - center.x, cr.z - center.z);
      if (d <= radius + 1.5) {
        cr.hp -= baseDamage;
        if (cr.hp <= 0) {
          cr.mesh.visible = false;
          cr.respawnTimer = 25;
          this.mana = Math.min(this.maxMana, this.mana + 45);
          this.spawnParticleBurst(new THREE.Vector3(cr.x, cr.y, cr.z), '#ec4899', 26);
          this.callbacks.onPlayerGainReward(30, 25, false, cr.id);
        }
      }
    });

    // Apply real Rapier impulse & destruction to nearby physics props
    this.physicsWorld.applyExplosionImpulse(
      center,
      radius,
      Math.max(18, radius * 4.5),
      baseDamage * 0.6,
    );
  }

  private damageEnemy(
    en: ActiveEnemy,
    rawDmg: number,
    schoolId: string,
    status?: StatusEffectType,
  ) {
    if (en.dead || rawDmg <= 0) return;
    let mult = 1.0;
    let label: string | undefined;
    if (en.archetype.weakness === schoolId) {
      mult = 1.45;
      label = '¡Debilidad!';
    } else if (en.archetype.resistance === schoolId) {
      mult = 0.68;
    }

    const isCrit = Math.random() < 0.22;
    if (isCrit) mult *= 1.5;

    const dmg = Math.max(1, Math.round(rawDmg * mult));
    en.hp -= dmg;
    en.hitFlash = 0.14;
    audioEngine.playImpact(isCrit);

    if (isCrit) {
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.035);
    }

    if (status === 'burn') en.burnTimer = 4.0;
    if (status === 'freeze') en.freezeTimer = 3.0;
    if (status === 'poison') en.poisonTimer = 4.5;

    const col = SCHOOL_MAP[schoolId]?.color || '#fbbf24';
    this.emitDamageNumber(
      new THREE.Vector3(en.x, en.y + 2.2 * en.archetype.scale, en.z),
      dmg,
      isCrit,
      false,
      col,
      label,
    );

    // Boss Phase 2 transition at 50% HP
    if (en.archetype.isBoss && en.phase === 1 && en.hp <= en.maxHp * 0.5 && en.hp > 0) {
      en.phase = 2;
      en.rig.phase2 = true;
      en.rig.root.scale.setScalar(en.archetype.scale * 1.15);
      const bossPos = new THREE.Vector3(en.x, en.y, en.z);
      this.spawnRingVfx(bossPos, '#ef4444', 14, 1.2);
      this.magicVfx.spawnSchoolImpact(bossPos, en.archetype.schoolId, '#ef4444', 10);
      this.impactChromaPulse = 1.0;
      this.cameraShake = 0.85;
      if (this.postFxSettings.cinematicsEnabled) {
        this.cinematicTimer = 1.35;
        this.cinematicTarget.set(en.x, en.y + 2.0, en.z);
      }
      this.emitDamageNumber(
        new THREE.Vector3(en.x, en.y + 4.5, en.z),
        0,
        true,
        false,
        '#ef4444',
        '¡FASE 2 DESPERTAR!',
      );
    }

    if (en.hp <= 0) {
      en.hp = 0;
      en.dead = true;
      en.respawnTimer = en.archetype.isBoss ? 45 : 20;
      en.rig.root.visible = false;
      if (this.lockedTargetId === en.id) this.lockedTargetId = null;
      this.spawnParticleBurst(
        new THREE.Vector3(en.x, en.y + 1, en.z),
        en.archetype.accentColor,
        en.archetype.isBoss ? 70 : 32,
      );
      this.ultimateCharge = Math.min(100, this.ultimateCharge + (en.archetype.isBoss ? 50 : 18));
      this.callbacks.onPlayerGainReward(
        en.archetype.xpReward,
        en.archetype.goldReward,
        en.archetype.isBoss,
        en.archetype.id,
      );
    }
  }

  private emitDamageNumber(
    worldPos: THREE.Vector3,
    value: number,
    isCrit: boolean,
    isHeal: boolean,
    color: string,
    label?: string,
  ) {
    _projVec.copy(worldPos).project(this.camera);
    if (_projVec.z > 1) return;
    const x = (_projVec.x * 0.5 + 0.5) * 100;
    const y = (-_projVec.y * 0.5 + 0.5) * 100;
    this.callbacks.onDamageNumber({
      id: this.dmgSeq++,
      x,
      y,
      value,
      isCrit,
      isHeal,
      color,
      label,
    });
  }

  // ======================== MAIN SIMULATION TICK ========================
  private tick = () => {
    if (this.disposed) return;

    this.timer.update();
    const rawDt = this.timer.getDelta();
    const dt = Math.min(rawDt, 0.05);

    if (rawDt > 0) {
      this.fpsSamples.push(1 / rawDt);
      if (this.fpsSamples.length > 20) this.fpsSamples.shift();
      this.currentFps = Math.round(
        this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length,
      );
    }

    const elapsed = this.timer.getElapsed();
    this.updateAtmosphere(dt, elapsed);
    this.impactChromaPulse = Math.max(0, this.impactChromaPulse - dt * 3.2);
    this.spellTintAmt = Math.max(0, this.spellTintAmt - dt * 0.65);

    if (this.mode === 'title') {
      // Atmospheric Title Screen Camera Pan over Academy & Hero
      const orbitA = elapsed * 0.16;
      this.camera.position.set(
        Math.sin(orbitA) * 34,
        14 + Math.sin(elapsed * 0.35) * 2.5,
        Math.cos(orbitA) * 34,
      );
      this.camera.lookAt(0, 4, 0);
      audioEngine.setMusicContext('title');
      updateCharacterAnimation(this.playerRig, dt, 0, true, false, false, {
        windStrength: this.windSpeed,
      });
    } else if (this.mode === 'playing') {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      } else {
        this.stepGameplay(dt, elapsed);
      }
    }

    // Animate world rotating runes, water, waterfalls, foliage, & ambient wildlife
    for (const obj of this.worldRefs.rotatingObjects) {
      obj.rotation.y += dt * 0.65;
    }
    this.worldRefs.waterUniforms.uTime.value = elapsed;
    this.worldRefs.waterfallUniforms.uTime.value = elapsed;
    this.worldRefs.portalUniforms.uTime.value = elapsed;
    for (const sh of this.worldRefs.foliageShaders) {
      sh.uniforms.uTime.value = elapsed;
    }

    // Ambient butterflies fluttering near forest glades
    for (const bf of this.worldRefs.butterflies) {
      const ph = bf.phase + elapsed * 3.2;
      bf.group.position.set(
        bf.baseX + Math.sin(ph * 0.45) * 2.8,
        bf.baseY + Math.sin(ph * 1.1) * 0.55,
        bf.baseZ + Math.cos(ph * 0.4) * 2.8,
      );
      bf.group.rotation.y = Math.atan2(Math.cos(ph * 0.45), -Math.sin(ph * 0.4));
      const wingFlap = Math.sin(elapsed * 22 + bf.phase) * 0.7;
      if (bf.group.children[0]) bf.group.children[0].rotation.z = wingFlap;
      if (bf.group.children[1]) bf.group.children[1].rotation.z = -wingFlap;
    }

    // Soaring sky birds
    for (const b of this.worldRefs.birds) {
      b.angle += b.speed * dt;
      b.group.position.set(
        Math.cos(b.angle) * b.radius,
        b.height + Math.sin(elapsed * 1.4 + b.angle) * 1.4,
        Math.sin(b.angle) * b.radius,
      );
      b.group.rotation.y = -b.angle;
      const flap = Math.sin(elapsed * 8 + b.angle * 3) * 0.42;
      if (b.group.children[1]) b.group.children[1].rotation.z = flap;
      if (b.group.children[2]) b.group.children[2].rotation.z = -flap;
    }

    // Wind-driven ambient leaves / pollen / dust
    if (this.worldRefs.ambientLeaves) {
      const leafPos = this.worldRefs.ambientLeaves.geometry.attributes.position as THREE.BufferAttribute;
      const leafVel = this.worldRefs.ambientLeafVelocities;
      for (let i = 0; i < leafPos.count; i++) {
        let lx = leafPos.getX(i) + (leafVel[i * 3] + this.windSpeed * 1.4) * dt;
        let ly = leafPos.getY(i) + leafVel[i * 3 + 1] * dt;
        let lz = leafPos.getZ(i) + leafVel[i * 3 + 2] * dt;
        if (ly < 0.2) {
          ly = 14 + Math.random() * 14;
          lx = this.playerPos.x + (Math.random() - 0.5) * 110;
          lz = this.playerPos.z + (Math.random() - 0.5) * 110;
        }
        leafPos.setXYZ(i, lx, ly, lz);
      }
      leafPos.needsUpdate = true;
    }

    this.magicVfx.step(dt, elapsed);

    if (this.magicFlashLight.intensity > 0) {
      this.magicFlashLight.intensity = Math.max(0, this.magicFlashLight.intensity - dt * 16);
    }

    const playerHorizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    this.postFxPipeline.updateFrame(
      this.camera,
      this.worldRefs.skyUniforms.uSunDir.value,
      this.dayFactor,
      this.postFxSettings,
      this.graphicsQuality,
      playerHorizSpeed,
      this.impactChromaPulse,
      this.spellTintColor,
      this.spellTintAmt,
    );

    // Render through Composer (Bloom, God Rays, AO, DOF, Motion Blur, Chromatic, HDR)
    this.postFxPipeline.render(this.renderer, this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush();
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateAtmosphere(dt: number, elapsed: number) {
    if (this.autoCycleTime && this.mode === 'playing') {
      this.timeOfDay = (this.timeOfDay + dt * 0.08) % 24;
    }

    const hourRad = ((this.timeOfDay - 6) / 24) * Math.PI * 2;
    const sunY = Math.sin(hourRad);
    const sunX = Math.cos(hourRad);
    this.worldRefs.skyUniforms.uSunDir.value.set(sunX, sunY, 0.35).normalize();
    this.worldRefs.skyUniforms.uTime.value = elapsed;

    const dayFactor = THREE.MathUtils.clamp((sunY + 0.15) * 1.4, 0, 1);
    this.dayFactor = dayFactor;
    this.windSpeed =
      this.weather === 'tormenta'
        ? 1.25
        : this.weather === 'lluvia'
          ? 0.8
          : this.weather === 'nieve'
            ? 0.65
            : 0.35;
    this.worldRefs.waterUniforms.uRain.value =
      this.weather === 'lluvia' || this.weather === 'tormenta' ? 1.0 : 0.0;

    const topNight = new THREE.Color('#060919');
    const topDay = new THREE.Color(
      this.season === 'otono' ? '#1e3a5f' : this.season === 'invierno' ? '#1e293b' : '#1d4ed8',
    );
    const horNight = new THREE.Color('#131b36');
    const horDay = new THREE.Color(
      this.weather === 'tormenta'
        ? '#334155'
        : this.season === 'otono'
          ? '#9a3412'
          : '#60a5fa',
    );
    const duskCol = new THREE.Color('#c2410c');
    const duskBlend = Math.exp(-Math.pow(sunY * 4.5, 2)) * 0.55;

    this.worldRefs.skyUniforms.uTopColor.value.copy(topNight).lerp(topDay, dayFactor);
    this.worldRefs.skyUniforms.uHorizonColor.value
      .copy(horNight)
      .lerp(horDay, dayFactor)
      .lerp(duskCol, duskBlend);

    // Sync scene fog & reality sky overrides
    let dominantReality: WorldRealityState | null = null;
    let combinedGravity = 1.0;
    for (let i = this.activeRealityStates.length - 1; i >= 0; i--) {
      const rs = this.activeRealityStates[i];
      if (!rs.persistent) {
        rs.remaining -= dt;
        if (rs.remaining <= 0) {
          this.activeRealityStates.splice(i, 1);
          continue;
        }
      }
      dominantReality = rs;
      if (rs.gravityScale !== 1.0) combinedGravity = rs.gravityScale;
    }
    this.activeGravityScale = combinedGravity;

    if (dominantReality) {
      if (dominantReality.kind === 'eclipse') {
        this.worldRefs.skyUniforms.uTopColor.value.set('#05020c');
        this.worldRefs.skyUniforms.uHorizonColor.value.lerp(new THREE.Color(dominantReality.secondaryColor), 0.75);
        this.sunLight.intensity = 0.25;
      } else if (
        dominantReality.kind === 'sky_override' ||
        dominantReality.kind === 'god_dimension' ||
        dominantReality.kind === 'volcano_lava'
      ) {
        this.worldRefs.skyUniforms.uTopColor.value.lerp(new THREE.Color(dominantReality.skyColor), 0.7);
        this.worldRefs.skyUniforms.uHorizonColor.value.lerp(new THREE.Color(dominantReality.secondaryColor), 0.55);
      }
    }

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.worldRefs.skyUniforms.uHorizonColor.value);
      this.scene.fog.density =
        this.weather === 'niebla' ? 0.014 : this.weather === 'tormenta' ? 0.0085 : 0.0038;
    }

    if (!dominantReality || dominantReality.kind !== 'eclipse') {
      this.sunLight.intensity = 0.45 + dayFactor * 1.55;
    }
    this.sunLight.position.set(
      this.playerPos.x + sunX * 48,
      this.playerPos.y + Math.max(12, sunY * 55),
      this.playerPos.z + 24,
    );
    this.sunLight.target.position.copy(this.playerPos);
    this.hemiLight.intensity = 0.35 + dayFactor * 0.48;

    // Weather particles
    const showWeather = this.weather !== 'despejado' && this.weather !== 'niebla';
    this.weatherPoints.visible = showWeather;
    if (showWeather) {
      const wMat = this.weatherPoints.material as THREE.PointsMaterial;
      wMat.color.set(this.weather === 'nieve' ? '#f8fafc' : '#93c5fd');
      wMat.size = this.weather === 'nieve' ? 0.42 : 0.25;
      const fallSpeed = this.weather === 'nieve' ? 4.5 : 22;
      const posArr = this.weatherPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < this.weatherCount; i++) {
        let wy = posArr.getY(i) - fallSpeed * dt;
        let wx = posArr.getX(i) + (this.weather === 'tormenta' ? 4 * dt : 0);
        if (wy < 0) {
          wy = 30;
          wx = this.playerPos.x + (Math.random() - 0.5) * 80;
          posArr.setZ(i, this.playerPos.z + (Math.random() - 0.5) * 80);
        }
        posArr.setXY(i, wx, wy);
      }
      posArr.needsUpdate = true;
    }
  }

  private stepGameplay(dt: number, elapsed: number) {
    // Step real Rapier physics & dynamic chunk streaming
    this.physicsWorld.step(dt);
    this.chunkStreamer.update(this.playerPos.x, this.playerPos.z, elapsed);

    // Cooldowns & Regen
    for (const k of Object.keys(this.cooldowns)) {
      if (this.cooldowns[k] > 0) this.cooldowns[k] = Math.max(0, this.cooldowns[k] - dt);
    }
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
    this.chronosSlowTimer = Math.max(0, this.chronosSlowTimer - dt);
    if (this.cinematicTimer > 0) this.cinematicTimer = Math.max(0, this.cinematicTimer - dt);

    this.mana = Math.min(this.maxMana, this.mana + 11 * dt);
    this.stamina = Math.min(this.maxStamina, this.stamina + (this.isFlying ? 4 : 18) * dt);

    // Player Movement
    let forward = 0;
    let strafe = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafe += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafe -= 1;

    const sprinting =
      !this.isFlying &&
      (this.keys.has('ControlLeft') || this.keys.has('ControlRight') || this.keys.has('KeyX')) &&
      this.stamina > 2;
    if (sprinting && (forward !== 0 || strafe !== 0)) {
      this.stamina = Math.max(0, this.stamina - 16 * dt);
    }

    const hoverBrake = this.isFlying && (this.keys.has('ControlLeft') || this.keys.has('ControlRight'));
    const mountBoost = this.isMounted ? 1.85 : 1.0;
    const baseSpeed = this.isFlying
      ? (hoverBrake ? 6 : 19) * this.forgedFlightSpeedMult
      : sprinting
        ? 13.5
        : 8.5;
    const moveSpeed = (this.dodgeTimer > 0 ? 22 : baseSpeed) * mountBoost;

    this.prevPlayerYaw = this.playerYaw;
    _v1.set(0, 0, 0);
    if (forward !== 0 || strafe !== 0) {
      const sinY = Math.sin(this.camYaw);
      const cosY = Math.cos(this.camYaw);
      _v1.x = -sinY * forward + cosY * strafe;
      _v1.z = -cosY * forward - sinY * strafe;
      _v1.normalize();
      const targetYaw =
        this.shiftLock || this.perspective === 'first'
          ? this.camYaw + Math.PI
          : Math.atan2(_v1.x, _v1.z);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * Math.min(1, dt * (this.shiftLock ? 18 : 12));
    } else if (this.shiftLock || this.perspective === 'first') {
      // Face camera crosshair heading continuously in Shift Lock or 1st-person
      let diff = this.camYaw + Math.PI - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * Math.min(1, dt * 16);
    }

    const turningRate = dt > 0.001 ? (this.playerYaw - this.prevPlayerYaw) / dt : 0;
    this.playerVel.x = _v1.x * moveSpeed;
    this.playerVel.z = _v1.z * moveSpeed;

    this.playerPos.x += this.playerVel.x * dt;
    this.playerPos.z += this.playerVel.z * dt;
    this.playerPos.x = THREE.MathUtils.clamp(this.playerPos.x, -235, 235);
    this.playerPos.z = THREE.MathUtils.clamp(this.playerPos.z, -235, 258);

    // Ground height check (terrain + ice platforms over water + floating islands + Great Hall interior)
    let floorY = groundHeightAt(this.playerPos.x, this.playerPos.z);
    if (this.magicVfx.hasIcePatchAt(this.playerPos.x, this.playerPos.z)) {
      floorY = Math.max(floorY, -0.88);
    }
    for (const isl of this.worldRefs.floatingIslandPlatforms) {
      if (Math.hypot(this.playerPos.x - isl.x, this.playerPos.z - isl.z) <= isl.radius && this.playerPos.y >= isl.y - 2.5) {
        floorY = Math.max(floorY, isl.y);
      }
    }
    if (Math.abs(this.playerPos.x) < 14 && this.playerPos.z > 225 && this.playerPos.z < 255 && this.playerPos.y > 40) {
      floorY = 45;
    }

    const wasGrounded = this.isGrounded;
    if (this.isFlying) {
      let vy = 0;
      if (this.keys.has('Space')) vy += 13;
      if (this.keys.has('KeyC')) vy -= 13;
      this.playerPos.y += vy * dt;
      this.playerVel.y = vy;
      if (this.playerPos.y <= floorY + 0.05 && vy <= 0 && !this.isMounted) {
        this.playerPos.y = floorY;
        this.isFlying = false;
        this.isGrounded = true;
      }
      // Subtle wind/magic trail during fast flight
      if (Math.hypot(this.playerVel.x, this.playerVel.z) > 10 && Math.random() < dt * 12) {
        const col = SCHOOL_MAP[this.playerRig.appearance.weaponSchool]?.color || '#38bdf8';
        this.spawnParticleBurst(this.playerPos, col, 3);
      }
    } else {
      this.playerVel.y -= 26 * this.activeGravityScale * dt;
      this.playerPos.y += this.playerVel.y * dt;
      if (this.playerPos.y <= floorY) {
        if (!wasGrounded && this.playerVel.y < -9) {
          triggerCharacterAction(this.playerRig, 'land', 0.22);
          audioEngine.playFootstep('stone', this.playerPos);
        }
        this.playerPos.y = floorY;
        this.playerVel.y = 0;
        this.isGrounded = true;
      } else {
        this.isGrounded = false;
      }
    }

    this.playerRig.root.position.copy(this.playerPos);
    this.playerRig.root.rotation.y = this.playerYaw;
    // Subtle banking tilt in flight
    const bankTarget = this.isFlying ? THREE.MathUtils.clamp(-turningRate * 0.08, -0.35, 0.35) : 0;
    this.playerRig.root.rotation.z = THREE.MathUtils.damp(this.playerRig.root.rotation.z, bankTarget, 8, dt);

    // Two-Bone IK ground slope delta sampling for natural stance on hills
    const leftFootH = groundHeightAt(
      this.playerPos.x + Math.cos(this.playerYaw) * 0.22,
      this.playerPos.z - Math.sin(this.playerYaw) * 0.22,
    );
    const rightFootH = groundHeightAt(
      this.playerPos.x - Math.cos(this.playerYaw) * 0.22,
      this.playerPos.z + Math.sin(this.playerYaw) * 0.22,
    );

    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    updateCharacterAnimation(
      this.playerRig,
      dt,
      horizSpeed,
      this.isGrounded,
      this.isFlying,
      this.isMounted,
      {
        windStrength: this.windSpeed,
        slopeLeftDelta: leftFootH - floorY,
        slopeRightDelta: rightFootH - floorY,
        isBlocking: this.isShielding,
        verticalVel: this.playerVel.y,
        turningRate,
      },
    );

    // Surface-aware footsteps audio
    const currentBiome = getBiomeAt(this.playerPos.x, this.playerPos.z, this.playerPos.y);
    if (this.isGrounded && !this.isFlying && !this.isMounted && horizSpeed > 1.2) {
      this.stepAudioTimer -= dt;
      if (this.stepAudioTimer <= 0) {
        this.stepAudioTimer = sprinting ? 0.27 : 0.4;
        let surface: GroundSurfaceType = 'grass';
        if (this.playerPos.y < -0.6 && !this.magicVfx.hasIcePatchAt(this.playerPos.x, this.playerPos.z)) {
          surface = 'water';
        } else if (currentBiome.id === 'academia_arcana' || currentBiome.id === 'ciudad_hechiceros') {
          surface = 'stone';
        } else if (this.season === 'invierno' || currentBiome.id === 'montanas_elementales') {
          surface = 'snow';
        }
        audioEngine.playFootstep(surface, this.playerPos);
      }
    }

    if (this.mountRig && this.isMounted) {
      const flap = Math.sin(elapsed * 7) * 0.45;
      this.mountRig.leftWing.rotation.z = flap;
      this.mountRig.rightWing.rotation.z = -flap;
      this.mountRig.tail.rotation.y = Math.sin(elapsed * 4) * 0.25;
    }

    if (this.isShielding) {
      this.shieldBubble.rotation.y += dt * 1.8;
    }

    // Pet companion follow
    if (this.petMesh) {
      const desired = _v2.set(
        this.playerPos.x + Math.cos(this.playerYaw) * 1.6,
        this.playerPos.y + 1.85 + Math.sin(elapsed * 3.5) * 0.2,
        this.playerPos.z - Math.sin(this.playerYaw) * 1.6,
      );
      this.petPos.lerp(desired, Math.min(1, dt * 5));
      this.petMesh.position.copy(this.petPos);
      this.petMesh.rotation.y += dt * 1.5;
    }

    // Biome discovery check
    if (currentBiome.id !== this.lastBiomeId) {
      this.lastBiomeId = currentBiome.id;
      this.callbacks.onDiscoveredBiome(currentBiome.id, currentBiome.name);
    }

    // Update NPCs
    this.npcs.forEach((npc) => {
      npc.angle += dt * 0.38;
      const nx = npc.homeX + Math.cos(npc.angle) * npc.patrolRadius;
      const nz = npc.homeZ + Math.sin(npc.angle) * npc.patrolRadius;
      const dx = nx - npc.x;
      const dz = nz - npc.z;
      npc.x = nx;
      npc.z = nz;
      const ny = groundHeightAt(nx, nz);
      npc.rig.root.position.set(nx, ny, nz);
      npc.rig.root.rotation.y = Math.atan2(dx, dz);
      updateCharacterAnimation(npc.rig, dt, 2.2, true, false, false, {
        windStrength: this.windSpeed,
      });
    });

    // Update Floating 3D Grimoire Book
    if (this.grimoireCastFlashTimer > 0) {
      this.grimoireCastFlashTimer = Math.max(0, this.grimoireCastFlashTimer - dt);
    }
    const bookVisible = this.grimoireInvoked || this.grimoireCastFlashTimer > 0;
    this.worldGrimoireBook.root.visible = bookVisible;
    if (bookVisible) {
      const fx = Math.sin(this.playerYaw) * 1.45 + Math.cos(this.playerYaw) * 0.75;
      const fz = Math.cos(this.playerYaw) * 1.45 - Math.sin(this.playerYaw) * 0.75;
      _v2.set(this.playerPos.x + fx, this.playerPos.y + 1.55, this.playerPos.z + fz);
      this.worldGrimoireBook.root.position.lerp(_v2, Math.min(1, dt * 10));
      this.worldGrimoireBook.root.lookAt(
        this.playerPos.x,
        this.playerPos.y + 1.65,
        this.playerPos.z,
      );
      updateGrimoireBook3D(this.worldGrimoireBook, dt, elapsed);
    }

    // Update Summoned Allies (Orbs, Invoked Dragons, Archmage Clones)
    for (let i = this.summons.length - 1; i >= 0; i--) {
      const s = this.summons[i];
      s.life -= dt;
      s.attackCooldown -= dt;

      const nearest = this.enemies.find(
        (e) => !e.dead && Math.hypot(e.x - s.x, e.z - s.z) < 34,
      );

      if (s.kind === 'dragon') {
        const tx = nearest ? nearest.x : this.playerPos.x + Math.cos(elapsed * 0.8 + i) * 5;
        const tz = nearest ? nearest.z : this.playerPos.z + Math.sin(elapsed * 0.8 + i) * 5;
        const ty = nearest ? nearest.y + 4.5 : this.playerPos.y + 4.8;
        const dx = tx - s.x;
        const dz = tz - s.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 4.2) {
          s.x += (dx / dist) * 13 * dt;
          s.z += (dz / dist) * 13 * dt;
        }
        s.y = THREE.MathUtils.damp(s.y, ty + Math.sin(elapsed * 3 + i) * 0.5, 4, dt);
        s.mesh.position.set(s.x, s.y, s.z);
        s.mesh.rotation.y = Math.atan2(dx, dz);
        if (s.dragonRig) {
          const flap = Math.sin(elapsed * 8 + i) * 0.55;
          s.dragonRig.leftWing.rotation.z = flap;
          s.dragonRig.rightWing.rotation.z = -flap;
          s.dragonRig.tail.rotation.y = Math.sin(elapsed * 5) * 0.3;
        }
      } else if (s.kind === 'clone') {
        const tx = nearest ? nearest.x : this.playerPos.x + Math.cos(i * 2.1) * 3.2;
        const tz = nearest ? nearest.z : this.playerPos.z + Math.sin(i * 2.1) * 3.2;
        const dx = tx - s.x;
        const dz = tz - s.z;
        const dist = Math.hypot(dx, dz);
        let spd = 0;
        if (dist > 6.5) {
          spd = 8.5;
          s.x += (dx / dist) * spd * dt;
          s.z += (dz / dist) * spd * dt;
        }
        s.y = groundHeightAt(s.x, s.z);
        s.mesh.position.set(s.x, s.y, s.z);
        s.mesh.rotation.y = Math.atan2(dx, dz);
        if (s.cloneRig) {
          updateCharacterAnimation(s.cloneRig, dt, spd, true, false, false, {
            windStrength: this.windSpeed,
          });
        }
      } else {
        s.mesh.rotation.y += dt * 3;
        s.mesh.position.y = s.y + Math.sin(elapsed * 4 + i) * 0.25;
      }

      if (s.attackCooldown <= 0 && nearest) {
        s.attackCooldown = s.kind === 'dragon' ? 1.15 : 1.35;
        if (s.cloneRig) triggerCharacterAction(s.cloneRig, 'cast', 0.38);
        const orig = new THREE.Vector3(s.x, s.y + (s.kind === 'clone' ? 1.4 : 0), s.z);
        const dir = new THREE.Vector3(
          nearest.x - orig.x,
          nearest.y + 1.1 - orig.y,
          nearest.z - orig.z,
        ).normalize();
        if (s.chainLightning) {
          this.spawnBeamVfx(orig, dir, Math.min(26, orig.distanceTo(new THREE.Vector3(nearest.x, nearest.y + 1, nearest.z))), s.secondaryColor || s.color);
          this.damageEnemy(nearest, s.damage, 'rayo', 'shock');
        } else {
          this.spawnProjectile(
            orig,
            dir,
            28,
            s.damage,
            1.4,
            s.color,
            'invocacion',
            true,
            undefined,
            nearest.id,
          );
        }
      }

      if (s.life <= 0) {
        if (s.explodeOnEnd) {
          const endPos = new THREE.Vector3(s.x, s.y, s.z);
          this.spawnParticleBurst(endPos, s.color, 44);
          this.spawnRingVfx(endPos, s.secondaryColor || s.color, 9, 1.0);
          this.applyAreaDamage(endPos, 8.5, s.damage * 1.4, 'fuego', 'burn');
          audioEngine.playImpact(true,endPos);
        }
        this.scene.remove(s.mesh);
        s.cloneRig?.dispose();
        this.summons.splice(i, 1);
      }
    }

    // Update Enemies & Boss AI
    const enemyTimeScale = this.chronosSlowTimer > 0 ? 0.15 : 1.0;
    this.stepEnemies(dt * enemyTimeScale, dt);

    // Update Active Absolute Spells & Zones (Black Holes, Time Spheres, Volcanoes, Rifts)
    this.stepAbsoluteZones(dt, elapsed);

    // Update Projectiles
    this.stepProjectiles(dt);

    // Update VFX & Particles
    this.stepVfx(dt);

    // Destructibles respawn
    this.worldRefs.destructibles.forEach((cr) => {
      if (cr.hp <= 0) {
        cr.respawnTimer -= dt;
        if (cr.respawnTimer <= 0) {
          cr.hp = cr.maxHp;
          cr.mesh.visible = true;
        }
      }
    });

    // Remote multiplayer players interpolation
    for (const ent of this.remotePlayers.values()) {
      ent.rig.root.position.lerp(ent.targetPos, Math.min(1, dt * 10));
      ent.rig.root.rotation.y = ent.state.yaw;
      updateCharacterAnimation(
        ent.rig,
        dt,
        ent.rig.root.position.distanceTo(ent.targetPos) * 8,
        !ent.state.flying,
        ent.state.flying,
        ent.state.mounted,
        { windStrength: this.windSpeed },
      );
    }

    // Camera Follow (1st or 3rd Person + Raycast Anti-Clip + Optional Cinematics)
    this.updateCamera(dt, elapsed);

    // Update Spatial 3D Audio Listener & Adaptive Combat/Biome Soundtrack
    const aim = this.getAimDirection();
    audioEngine.updateListener(this.camera.position, aim);
    const nearbyBoss = this.enemies.some(
      (e) => !e.dead && e.archetype.isBoss && Math.hypot(e.x - this.playerPos.x, e.z - this.playerPos.z) < 46,
    );
    const nearbyEnemy = this.enemies.some(
      (e) => !e.dead && Math.hypot(e.x - this.playerPos.x, e.z - this.playerPos.z) < 22,
    );
    if (nearbyBoss) audioEngine.setMusicContext('boss');
    else if (nearbyEnemy) audioEngine.setMusicContext('combat');
    else if (this.playerPos.y > 18 || this.playerPos.z < -115) audioEngine.setMusicContext('cosmic');
    else audioEngine.setMusicContext('exploration');

    // Multiplayer movement sync (12 Hz)
    this.mpSyncAccum += dt;
    if (this.mpSyncAccum >= 0.085) {
      this.mpSyncAccum = 0;
      this.callbacks.onSyncMultiplayerMove?.(
        this.playerPos.x,
        this.playerPos.y,
        this.playerPos.z,
        this.playerYaw,
        this.playerRig.currentAction,
        this.isFlying,
        this.isMounted,
      );
    }

    // Emit HUD snapshot (~18 Hz)
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.055) {
      this.hudEmitAccum = 0;
      this.emitHudSnapshot(currentBiome.name);
    }
  }

  private stepEnemies(aiDt: number, realDt: number) {
    for (const en of this.enemies) {
      if (en.dead) {
        en.respawnTimer -= realDt;
        if (en.respawnTimer <= 0) {
          en.dead = false;
          en.hp = en.maxHp;
          en.phase = 1;
          en.rig.phase2 = false;
          en.rig.root.scale.setScalar(en.archetype.scale);
          en.x = en.homeX;
          en.z = en.homeZ;
          en.y = en.archetype.id === 'celestial_guardian' ? 22 : groundHeightAt(en.x, en.z);
          en.rig.root.position.set(en.x, en.y, en.z);
          en.rig.root.visible = true;
        }
        continue;
      }

      en.hitFlash = Math.max(0, en.hitFlash - realDt);
      if (en.burnTimer > 0) {
        en.burnTimer -= realDt;
        if (Math.random() < realDt * 2.5) this.damageEnemy(en, 8, 'fuego');
      }
      if (en.poisonTimer > 0) {
        en.poisonTimer -= realDt;
        if (Math.random() < realDt * 2.2) this.damageEnemy(en, 7, 'veneno');
      }
      if (en.freezeTimer > 0) {
        en.freezeTimer -= realDt;
        updateCreatureAnimation(en.rig, realDt * 0.15, 0, en.hitFlash, 0);
        continue;
      }

      const distToPlayer = Math.hypot(this.playerPos.x - en.x, this.playerPos.z - en.z);
      const aggroRange = en.archetype.isBoss ? 36 : 24;
      let moveSpd = 0;

      if (distToPlayer < aggroRange) {
        const toPlayerYaw = Math.atan2(this.playerPos.x - en.x, this.playerPos.z - en.z);
        en.yaw = toPlayerYaw;

        if (en.windup > 0) {
          en.windup -= aiDt;
          if (en.windup <= 0) {
            // Execute telegraphed attack!
            const origin = new THREE.Vector3(en.x, en.y + 1.5 * en.archetype.scale, en.z);
            const aim = new THREE.Vector3(
              this.playerPos.x - origin.x,
              this.playerPos.y + 1.1 - origin.y,
              this.playerPos.z - origin.z,
            ).normalize();
            const count = en.phase === 2 ? 3 : 1;
            for (let c = 0; c < count; c++) {
              const spreadDir = aim.clone();
              if (count > 1) {
                spreadDir.applyAxisAngle(new THREE.Vector3(0, 1, 0), (c - 1) * 0.22);
              }
              this.spawnProjectile(
                origin,
                spreadDir,
                en.phase === 2 ? 25 : 20,
                en.archetype.attack * (en.phase === 2 ? 1.25 : 1),
                1.4,
                en.archetype.accentColor,
                en.archetype.schoolId,
                false,
              );
            }
            en.cooldown = en.phase === 2 ? 1.5 : 2.3;
          }
        } else {
          en.cooldown -= aiDt;
          const hpRatio = en.hp / en.maxHp;
          if (!en.archetype.isBoss && hpRatio < 0.28 && distToPlayer < 9) {
            // Low-HP tactical retreat & defensive kite
            moveSpd = en.archetype.speed * 0.85;
            en.x -= Math.sin(en.yaw) * moveSpd * aiDt;
            en.z -= Math.cos(en.yaw) * moveSpd * aiDt;
          } else if (distToPlayer > 7.5) {
            moveSpd = en.archetype.speed * (en.phase === 2 ? 1.28 : 1.0);
            en.x += Math.sin(en.yaw) * moveSpd * aiDt;
            en.z += Math.cos(en.yaw) * moveSpd * aiDt;
          } else if (distToPlayer < 4.8) {
            // Tactical dodge/strafe around player
            const strafeDir = en.cooldown > 0.8 ? 1 : -1;
            moveSpd = 4.2;
            en.x += Math.cos(en.yaw) * strafeDir * moveSpd * aiDt;
            en.z -= Math.sin(en.yaw) * strafeDir * moveSpd * aiDt;
          }
          if (en.cooldown <= 0) {
            en.windup = en.archetype.isBoss ? 0.65 : 0.55; // Visible telegraph
            if (en.archetype.isBoss && en.phase === 2 && distToPlayer < 8) {
              this.magicVfx.spawnSchoolImpact(
                new THREE.Vector3(en.x, en.y, en.z),
                en.archetype.schoolId,
                en.archetype.accentColor,
                6.5,
              );
            }
          }
        }
      } else {
        // Gentle patrol around home
        const dHome = Math.hypot(en.homeX - en.x, en.homeZ - en.z);
        if (dHome > 4) {
          en.yaw = Math.atan2(en.homeX - en.x, en.homeZ - en.z);
          moveSpd = en.archetype.speed * 0.45;
          en.x += Math.sin(en.yaw) * moveSpd * aiDt;
          en.z += Math.cos(en.yaw) * moveSpd * aiDt;
        }
      }

      en.y = en.archetype.id === 'celestial_guardian' ? 22 : groundHeightAt(en.x, en.z);
      en.rig.root.position.set(en.x, en.y, en.z);
      en.rig.root.rotation.y = en.yaw;
      updateCreatureAnimation(en.rig, aiDt, moveSpd, en.hitFlash, en.windup);
    }
  }

  private stepAbsoluteZones(dt: number, elapsed: number) {
    for (let i = this.activeAbsoluteZones.length - 1; i >= 0; i--) {
      const z = this.activeAbsoluteZones[i];
      z.life -= dt;
      z.tickAccum += dt;
      z.handle.update(dt, elapsed);

      // Black Hole / Gravity Pull: pulls physics props, enemies & intercepts incoming projectiles
      if (z.bp.behaviors.gravityPull || z.bp.visualForm === 'black_hole') {
        this.physicsWorld.applyRadialPull(z.pos, z.radius * 1.6, 4.2);
        this.enemies.forEach((en) => {
          if (en.dead) return;
          const dx = z.pos.x - en.x;
          const dz = z.pos.z - en.z;
          const d = Math.hypot(dx, dz);
          if (d < z.radius * 1.4 && d > 1.2) {
            const pull = (1 - d / (z.radius * 1.4)) * 9.5 * dt;
            en.x += (dx / d) * pull;
            en.z += (dz / d) * pull;
          }
        });
      }

      // Absorb incoming enemy projectiles if enabled
      if (z.bp.behaviors.absorbProjectiles) {
        for (let pIdx = this.projectiles.length - 1; pIdx >= 0; pIdx--) {
          const p = this.projectiles[pIdx];
          if (!p.fromPlayer && p.pos.distanceTo(z.pos) <= z.radius * 0.9) {
            this.scene.remove(p.mesh);
            this.projectiles.splice(pIdx, 1);
            z.absorbedCount += 1;
            if (z.bp.behaviors.growOnHit) {
              const scaleBoost = Math.min(2.6, 1 + z.absorbedCount * 0.15);
              z.handle.group.scale.setScalar(
                THREE.MathUtils.clamp(z.bp.size * 0.55 * scaleBoost, 0.5, 4.5),
              );
            }
          }
        }
      }

      // Periodic AoE pulse damage inside zone
      if (z.tickAccum >= 0.7) {
        z.tickAccum = 0;
        const pulseDmg = Math.round(z.bp.damage * 0.22 * this.magicPowerBonus);
        if (pulseDmg > 0) {
          this.applyAreaDamage(
            z.pos,
            z.radius,
            pulseDmg,
            z.bp.schoolId,
            z.bp.statusEffects[0],
          );
        }
        if (z.bp.behaviors.timeFreeze) {
          this.enemies.forEach((en) => {
            if (!en.dead && Math.hypot(en.x - z.pos.x, en.z - z.pos.z) <= z.radius) {
              en.freezeTimer = Math.max(en.freezeTimer, 1.5);
            }
          });
        }
      }

      if (z.life <= 0) {
        // Transform on End (Black Hole -> Galaxy / Supernova / Portal)
        if (z.bp.behaviors.transformOnEnd === 'galaxy') {
          const galaxyBp: AbsoluteSpellBlueprint = {
            ...z.bp,
            visualForm: 'galaxy',
            secondaryForms: [],
            animationStyle: 'vortex',
            behaviors: { ...z.bp.behaviors, gravityPull: false, transformOnEnd: 'none' },
          };
          const galHandle = buildAbsoluteSpellVisual3D(galaxyBp);
          galHandle.group.position.copy(z.pos);
          galHandle.group.scale.setScalar(Math.min(3.5, z.bp.size * 0.8));
          this.scene.add(galHandle.group);
          this.vfxList.push({
            mesh: galHandle.group,
            life: 4.5,
            maxLife: 4.5,
            growRate: 0.1,
            spinRate: 1.5,
            kind: 'black_sun',
          });
          this.spawnParticleBurst(z.pos, z.bp.accentColor, 65);
          this.applyAreaDamage(z.pos, z.radius * 1.2, z.bp.damage * 0.85 * this.magicPowerBonus, z.bp.schoolId);
        } else if (z.bp.behaviors.transformOnEnd === 'supernova' || z.bp.behaviors.secondaryExplosion) {
          this.spawnRingVfx(z.pos, z.bp.accentColor, z.radius * 1.4, 1.1);
          this.spawnParticleBurst(z.pos, z.bp.primaryColor, 70);
          this.applyAreaDamage(z.pos, z.radius * 1.25, z.bp.damage * this.magicPowerBonus, z.bp.schoolId);
          audioEngine.playImpact(true,z.pos);
        }
        this.scene.remove(z.handle.group);
        z.handle.dispose();
        this.activeAbsoluteZones.splice(i, 1);
      }
    }
  }

  private stepProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;

      if (p.homingTargetId) {
        const target = this.enemies.find((e) => e.id === p.homingTargetId && !e.dead);
        if (target) {
          _v1.set(target.x - p.pos.x, target.y + 1.2 - p.pos.y, target.z - p.pos.z).normalize();
          const speed = p.vel.length();
          p.vel.lerp(_v1.multiplyScalar(speed), Math.min(1, dt * 6));
        }
      }

      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);
      p.mesh.rotation.x += dt * 7;
      p.mesh.rotation.y += dt * 9;

      let hit = false;
      if (p.fromPlayer) {
        for (const en of this.enemies) {
          if (en.dead) continue;
          const d = Math.hypot(en.x - p.pos.x, en.z - p.pos.z);
          const dy = Math.abs(en.y + 1.2 * en.archetype.scale - p.pos.y);
          if (d <= p.radius + en.archetype.scale * 0.9 && dy <= 2.4 * en.archetype.scale) {
            this.damageEnemy(en, p.damage, p.schoolId, p.status);
            const col = p.primaryColor || SCHOOL_MAP[p.schoolId]?.color || '#fbbf24';
            this.spawnParticleBurst(p.pos, col, 18);
            this.magicVfx.spawnSchoolImpact(p.pos, p.schoolId, col, Math.max(2.0, p.radius * 1.4));
            this.physicsWorld.applyExplosionImpulse(p.pos, p.radius + 1.5, 16, p.damage * 0.4);

            if (p.chainLightning) {
              const other = this.enemies.find((o) => !o.dead && o.id !== en.id && Math.hypot(o.x - en.x, o.z - en.z) < 12);
              if (other) {
                this.damageEnemy(other, Math.round(p.damage * 0.65), 'rayo', 'shock');
                this.spawnBeamVfx(
                  new THREE.Vector3(en.x, en.y + 1.2, en.z),
                  new THREE.Vector3(other.x - en.x, other.y - en.y, other.z - en.z).normalize(),
                  Math.hypot(other.x - en.x, other.z - en.z),
                  p.secondaryColor || col,
                );
              }
            }
            if (p.splitRemaining && p.splitRemaining > 0) {
              const sc = p.splitRemaining;
              p.splitRemaining = 0;
              for (let s = 0; s < sc; s++) {
                const a = (s / sc) * Math.PI * 2;
                this.spawnProjectile(
                  p.pos.clone(),
                  new THREE.Vector3(Math.cos(a), 0.15, Math.sin(a)),
                  22,
                  Math.round(p.damage * 0.45),
                  1.1,
                  col,
                  p.schoolId,
                  true,
                  p.status,
                );
              }
            }
            hit = true;
            break;
          }
        }
        if (!hit) {
          for (const cr of this.worldRefs.destructibles) {
            if (cr.hp <= 0) continue;
            if (p.pos.distanceTo(_v1.set(cr.x, cr.y, cr.z)) <= p.radius + 1.2) {
              this.applyAreaDamage(p.pos, 2.5, p.damage, p.schoolId);
              hit = true;
              break;
            }
          }
        }
      } else {
        // Enemy projectile hitting player
        const dPlayer = Math.hypot(this.playerPos.x - p.pos.x, this.playerPos.z - p.pos.z);
        const dyPlayer = Math.abs(this.playerPos.y + 1.1 - p.pos.y);
        if (dPlayer < 1.35 && dyPlayer < 1.6 && this.dodgeTimer <= 0) {
          if (this.isShielding) {
            audioEngine.playParry();
            p.fromPlayer = true;
            p.vel.negate().multiplyScalar(1.4);
            p.damage *= 1.5;
            p.life = 2.0;
            this.emitDamageNumber(this.playerPos, 0, true, false, '#38bdf8', '¡CONTRAATAQUE!');
            continue;
          } else {
            const mitigated = Math.max(1, Math.round(p.damage * (1 - Math.min(0.45, this.forgedDefenseBonus * 0.004))));
            this.hp = Math.max(0, this.hp - mitigated);
            this.callbacks.onPlayerDamaged(mitigated);
            this.cameraShake = Math.max(this.cameraShake, 0.3);
            this.impactChromaPulse = Math.max(this.impactChromaPulse, 0.45);
            audioEngine.playImpact(false, this.playerPos);
            triggerCharacterAction(this.playerRig, 'hit', 0.25);
            this.emitDamageNumber(this.playerPos, mitigated, false, false, '#ef4444');
            hit = true;
          }
        }
      }

      const groundAtProj = groundHeightAt(p.pos.x, p.pos.z);
      if (!hit && p.pos.y < groundAtProj - 0.1 && p.bounceRemaining && p.bounceRemaining > 0) {
        p.bounceRemaining -= 1;
        p.pos.y = groundAtProj + 0.25;
        p.vel.y = Math.abs(p.vel.y) * 0.85 + 6;
        this.spawnRingVfx(p.pos, p.primaryColor || '#38bdf8', 2.4, 0.4);
        continue;
      }

      if (hit || p.life <= 0 || p.pos.y < groundAtProj - 0.35) {
        if (p.fromPlayer && (p.secondaryExplosion || p.delayedExplosion)) {
          const col = p.secondaryColor || p.primaryColor || '#fbbf24';
          this.spawnRingVfx(p.pos, col, p.radius * 3.0, 0.75);
          this.spawnParticleBurst(p.pos, col, 36);
          this.applyAreaDamage(p.pos, Math.max(4.5, p.radius * 2.5), p.damage * 0.8, p.schoolId, p.status);
          audioEngine.playImpact(true,p.pos);
        } else if (!hit && p.pos.y < groundAtProj - 0.35 && p.fromPlayer) {
          const col = p.primaryColor || SCHOOL_MAP[p.schoolId]?.color || '#fbbf24';
          this.magicVfx.spawnSchoolImpact(p.pos, p.schoolId, col, Math.max(1.8, p.radius * 1.25));
          this.physicsWorld.applyExplosionImpulse(p.pos, p.radius + 1.5, 14, p.damage * 0.35);
        }
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private stepVfx(dt: number) {
    for (let i = this.vfxList.length - 1; i >= 0; i--) {
      const v = this.vfxList[i];
      v.life -= dt;
      if (v.kind === 'ring') {
        const s = 1 + (v.maxLife - v.life) * v.growRate;
        v.mesh.scale.set(s, s, 1);
        v.mesh.rotation.z += dt * v.spinRate;
        const m = (v.mesh as THREE.Mesh).material as THREE.MeshBasicMaterial;
        m.opacity = Math.max(0, (v.life / v.maxLife) * 0.9);
      } else if (v.kind === 'black_sun') {
        v.mesh.rotation.y += dt * v.spinRate;
        v.mesh.rotation.x += dt * 1.4;
        if (v.damagePerSec && v.radius && Math.random() < dt * 3) {
          this.applyAreaDamage(v.mesh.position, v.radius, v.damagePerSec * 0.35, v.schoolId || 'vacio');
        }
      } else if (v.kind === 'dragon_god') {
        v.mesh.position.z += dt * 14;
        v.mesh.position.y += Math.sin(v.life * 6) * dt * 2;
      } else if (v.kind === 'pillar') {
        v.mesh.rotation.y += dt * v.spinRate;
        const m = (v.mesh as THREE.Mesh).material as THREE.MeshBasicMaterial;
        m.opacity = Math.max(0, v.life / v.maxLife);
      }
      if (v.life <= 0) {
        this.scene.remove(v.mesh);
        this.vfxList.splice(i, 1);
      }
    }

    for (let i = this.particleBursts.length - 1; i >= 0; i--) {
      const pb = this.particleBursts[i];
      pb.life -= dt;
      const posAttr = pb.points.geometry.attributes.position as THREE.BufferAttribute;
      for (let j = 0; j < posAttr.count; j++) {
        posAttr.setXYZ(
          j,
          posAttr.getX(j) + pb.velocities[j * 3] * dt,
          posAttr.getY(j) + pb.velocities[j * 3 + 1] * dt,
          posAttr.getZ(j) + pb.velocities[j * 3 + 2] * dt,
        );
        pb.velocities[j * 3 + 1] -= 12 * dt;
      }
      posAttr.needsUpdate = true;
      (pb.points.material as THREE.PointsMaterial).opacity = Math.max(0, pb.life / pb.maxLife);
      if (pb.life <= 0) {
        this.scene.remove(pb.points);
        pb.points.geometry.dispose();
        (pb.points.material as THREE.Material).dispose();
        this.particleBursts.splice(i, 1);
      }
    }
  }

  private updateCamera(dt: number, elapsed: number) {
    this.cameraShake = Math.max(0, this.cameraShake - dt * 2.2);
    this.fpCastRecoil = Math.max(0, this.fpCastRecoil - dt * 4.5);
    const sx = (Math.random() - 0.5) * this.cameraShake * 0.7;
    const sy = (Math.random() - 0.5) * this.cameraShake * 0.7;

    // Optional Skippable Cinematic Camera Sweep on Ultimate / Boss Awakening
    if (this.cinematicTimer > 0 && this.postFxSettings.cinematicsEnabled) {
      const orbit = elapsed * 1.4;
      _v2.set(
        this.cinematicTarget.x + Math.cos(orbit) * 14,
        this.cinematicTarget.y + 6.5,
        this.cinematicTarget.z + Math.sin(orbit) * 14,
      );
      this.camera.position.lerp(_v2, Math.min(1, dt * 6));
      this.camera.lookAt(this.cinematicTarget);
      return;
    }

    const horizSpd = Math.hypot(this.playerVel.x, this.playerVel.z);
    const targetFov = this.isFlying ? 66 : horizSpd > 11 ? 63 : 58;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    }

    if (this.perspective === 'first') {
      const eyeY = this.playerPos.y + 1.65;
      this.camera.position.set(this.playerPos.x + sx, eyeY + sy, this.playerPos.z);
      const lookTarget = _v1.set(
        this.playerPos.x - Math.sin(this.camYaw) * Math.cos(this.camPitch) * 10,
        eyeY - Math.sin(this.camPitch) * 10,
        this.playerPos.z - Math.cos(this.camYaw) * Math.cos(this.camPitch) * 10,
      );
      this.camera.lookAt(lookTarget);

      // Animate first-person hands & held weapon bobbing + cast recoil
      const walkBob = this.isGrounded && horizSpd > 0.5 ? Math.sin(elapsed * 10) * 0.025 : Math.sin(elapsed * 2) * 0.008;
      this.fpViewModel.position.set(0, walkBob - this.fpCastRecoil * 0.05, -this.fpCastRecoil * 0.14);
      this.fpViewModel.rotation.x = this.fpCastRecoil * 0.35;
    } else {
      const dist = this.isMounted ? this.camDist * 1.45 : this.camDist;
      const targetShoulder = this.shiftLock ? (this.isMounted ? 1.45 : 0.95) : 0;
      this.camShoulderOffset = THREE.MathUtils.damp(this.camShoulderOffset, targetShoulder, 12, dt);
      const rightX = Math.cos(this.camYaw) * this.camShoulderOffset;
      const rightZ = -Math.sin(this.camYaw) * this.camShoulderOffset;
      const pivot = _v1.set(
        this.playerPos.x + rightX,
        this.playerPos.y + (this.isMounted ? 2.1 : 1.55),
        this.playerPos.z + rightZ,
      );
      const rayDir = _v3
        .set(
          Math.sin(this.camYaw) * Math.cos(this.camPitch),
          Math.sin(this.camPitch),
          Math.cos(this.camYaw) * Math.cos(this.camPitch),
        )
        .normalize();
      const safeDist = this.physicsWorld.raycastCamera(pivot, rayDir, dist);
      const desiredX = pivot.x + rayDir.x * safeDist;
      const desiredY = pivot.y + rayDir.y * safeDist;
      const desiredZ = pivot.z + rayDir.z * safeDist;

      const minGround = groundHeightAt(desiredX, desiredZ) + 0.9;
      _v2.set(desiredX + sx, Math.max(minGround, desiredY) + sy, desiredZ);
      this.camera.position.lerp(_v2, Math.min(1, dt * 14));
      this.camera.lookAt(pivot);
    }
  }

  private emitHudSnapshot(biomeName: string) {
    // Find nearest prompt (NPC, Chest, Portal, Interior Door)
    let nearbyPrompt: WorldHudSnapshot['nearbyPrompt'] = null;
    let bestDist = 4.6;

    for (const npc of this.npcs) {
      const d = Math.hypot(npc.x - this.playerPos.x, npc.z - this.playerPos.z);
      if (d < bestDist) {
        bestDist = d;
        nearbyPrompt = { type: 'npc', id: npc.id, label: `Hablar con ${npc.name}` };
      }
    }
    for (const ch of this.worldRefs.chests) {
      if (ch.opened) continue;
      const d = Math.hypot(ch.x - this.playerPos.x, ch.z - this.playerPos.z);
      if (d < bestDist) {
        bestDist = d;
        nearbyPrompt = { type: 'chest', id: ch.id, label: 'Abrir Cofre del Tesoro' };
      }
    }
    for (const p of this.worldRefs.portals) {
      const d = Math.hypot(p.x - this.playerPos.x, p.z - this.playerPos.z);
      const dy = Math.abs(p.y - this.playerPos.y);
      if (d < 4.2 && dy < 4.5) {
        nearbyPrompt = { type: 'portal', id: p.id, label: p.label };
      }
    }
    for (const iz of this.worldRefs.interiorZones) {
      const d = Math.hypot(iz.doorX - this.playerPos.x, iz.doorZ - this.playerPos.z);
      if (d < 4.5) {
        nearbyPrompt = { type: 'interior', id: iz.id, label: iz.label };
      }
    }

    // Active Boss within 45m
    const boss = this.enemies.find(
      (e) =>
        !e.dead &&
        e.archetype.isBoss &&
        Math.hypot(e.x - this.playerPos.x, e.z - this.playerPos.z) < 46,
    );
    const locked = this.lockedTargetId
      ? this.enemies.find((e) => e.id === this.lockedTargetId && !e.dead)
      : null;

    const minimapEntities: WorldHudSnapshot['minimapEntities'] = [];
    this.enemies.forEach((e) => {
      if (!e.dead) {
        minimapEntities.push({
          x: e.x,
          z: e.z,
          kind: e.archetype.isBoss ? 'boss' : 'enemy',
          color: e.archetype.isBoss ? '#ef4444' : '#f97316',
        });
      }
    });
    this.npcs.forEach((n) =>
      minimapEntities.push({ x: n.x, z: n.z, kind: 'npc', color: '#38bdf8' }),
    );
    this.worldRefs.portals.forEach((p) =>
      minimapEntities.push({ x: p.x, z: p.z, kind: 'portal', color: '#a855f7' }),
    );
    for (const rp of this.remotePlayers.values()) {
      minimapEntities.push({
        x: rp.state.x,
        z: rp.state.z,
        kind: 'player',
        color: '#22c55e',
      });
    }

    const aimProbe = this.mode === 'playing' ? this.computeAimWorldPoint(55) : null;
    this.hoveredEnemyId = aimProbe?.enemyId ?? null;
    const isCenterLocked =
      this.shiftLock ||
      this.perspective === 'first' ||
      document.pointerLockElement === this.renderer.domElement;

    this.callbacks.onHudUpdate({
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      mana: Math.round(this.mana),
      maxMana: this.maxMana,
      stamina: Math.round(this.stamina),
      maxStamina: this.maxStamina,
      ultimateCharge: Math.round(this.ultimateCharge),
      playerX: this.playerPos.x,
      playerY: this.playerPos.y,
      playerZ: this.playerPos.z,
      playerYaw: this.playerYaw,
      flying: this.isFlying,
      mounted: this.isMounted,
      shielding: this.isShielding,
      perspective: this.perspective,
      biomeName,
      timeOfDay: this.timeOfDay,
      weather: this.weather,
      season: this.season,
      fps: this.currentFps,
      cooldowns: { ...this.cooldowns },
      lockedTarget: locked
        ? {
            id: locked.id,
            name: locked.archetype.name,
            hp: Math.round(locked.hp),
            maxHp: locked.maxHp,
            isBoss: locked.archetype.isBoss,
            schoolId: locked.archetype.schoolId,
            phase: locked.phase,
          }
        : null,
      nearbyPrompt,
      activeBoss: boss
        ? {
            name: boss.archetype.name,
            hp: Math.round(boss.hp),
            maxHp: boss.maxHp,
            phase: boss.phase,
            schoolId: boss.archetype.schoolId,
          }
        : null,
      minimapEntities,
      graphicsBackend: this.gpuCaps.label,
      musicMode: audioEngine.getMusicContext(),
      physicsBodiesCount: this.physicsWorld.getActiveBodyCount(),
      cinematicActive: this.cinematicTimer > 0,
      shiftLock: this.shiftLock,
      pointerLocked: document.pointerLockElement === this.renderer.domElement,
      aimScreenX: isCenterLocked || !this.hasMouseMoved ? 50 : this.mouseScreenPct.x,
      aimScreenY: isCenterLocked || !this.hasMouseMoved ? 50 : this.mouseScreenPct.y,
      hoveredTarget: Boolean(this.hoveredEnemyId || this.lockedTargetId),
    });
  }

  public triggerInteract() {
    let bestDist = 4.6;
    for (const npc of this.npcs) {
      if (Math.hypot(npc.x - this.playerPos.x, npc.z - this.playerPos.z) < bestDist) {
        this.callbacks.onInteract({ type: 'npc', id: npc.id, label: npc.name });
        return;
      }
    }
    for (const ch of this.worldRefs.chests) {
      if (!ch.opened && Math.hypot(ch.x - this.playerPos.x, ch.z - this.playerPos.z) < bestDist) {
        ch.opened = true;
        ch.lid.rotation.x = -0.9;
        ch.lid.position.y = 1.05;
        this.spawnParticleBurst(new THREE.Vector3(ch.x, ch.y + 0.8, ch.z), '#fbbf24', 32);
        audioEngine.playLevelUp();
        this.callbacks.onInteract({ type: 'chest', id: ch.id, label: ch.id });
        return;
      }
    }
    for (const p of this.worldRefs.portals) {
      if (
        Math.hypot(p.x - this.playerPos.x, p.z - this.playerPos.z) < 4.2 &&
        Math.abs(p.y - this.playerPos.y) < 4.5
      ) {
        this.teleportTo(p.destX, p.destY, p.destZ);
        return;
      }
    }
    for (const iz of this.worldRefs.interiorZones) {
      if (Math.hypot(iz.doorX - this.playerPos.x, iz.doorZ - this.playerPos.z) < 4.5) {
        this.teleportTo(iz.destX, iz.destY, iz.destZ);
        return;
      }
    }
  }

  public toggleLockOn() {
    if (this.lockedTargetId) {
      this.lockedTargetId = null;
      return;
    }
    let best: ActiveEnemy | null = null;
    let bestDist = 38;
    for (const en of this.enemies) {
      if (en.dead) continue;
      const d = Math.hypot(en.x - this.playerPos.x, en.z - this.playerPos.z);
      if (d < bestDist) {
        bestDist = d;
        best = en;
      }
    }
    if (best) this.lockedTargetId = best.id;
  }

  // ======================== INPUT & RESIZE HANDLERS ========================
  private onKeyDown = (e: KeyboardEvent) => {
    if (
      document.activeElement &&
      ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)
    ) {
      return;
    }
    this.keys.add(e.code);
    if (this.mode !== 'playing') return;

    if (this.cinematicTimer > 0 && (e.code === 'Space' || e.code === 'Escape')) {
      this.cinematicTimer = 0;
      return;
    }

    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      if (!e.repeat) {
        this.toggleShiftLock();
      }
    } else if (e.code === 'Space') {
      const now = performance.now();
      if (now - this.lastSpaceTime < 280) {
        this.isFlying = !this.isFlying;
        if (this.isFlying) this.playerVel.y = 4;
      } else if (this.isGrounded && !this.isFlying) {
        this.playerVel.y = 11.5;
        this.isGrounded = false;
      }
      this.lastSpaceTime = now;
    } else if (e.code === 'KeyQ' || e.code === 'AltLeft') {
      if (this.dodgeCooldown <= 0 && this.stamina >= 18) {
        this.stamina -= 18;
        this.dodgeTimer = 0.25;
        this.dodgeCooldown = 1.0;
        triggerCharacterAction(this.playerRig, 'dodge', 0.28);
      }
    } else if (e.code === 'Digit1') this.castSpellSlot(0);
    else if (e.code === 'Digit2') this.castSpellSlot(1);
    else if (e.code === 'Digit3') this.castSpellSlot(2);
    else if (e.code === 'Digit4') this.castSpellSlot(3);
    else if (e.code === 'Digit5') this.castSpellSlot(4);
    else if (e.code === 'Digit6') this.castSpellSlot(5);
    else if (e.code === 'KeyR') this.castUltimate();
    else if (e.code === 'KeyF') this.triggerInteract();
    else if (e.code === 'KeyV') this.togglePerspective();
    else if (e.code === 'KeyM') this.toggleMount();
    else if (e.code === 'Tab') {
      e.preventDefault();
      this.toggleLockOn();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onBlur = () => {
    this.keys.clear();
    this.draggingLook = false;
    this.hasLastPointer = false;
    this.isShielding = false;
    this.shieldBubble.visible = false;
  };

  private updateMouseCoords(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const pctX = THREE.MathUtils.clamp(((e.clientX - rect.left) / rect.width) * 100, 0, 100);
    const pctY = THREE.MathUtils.clamp(((e.clientY - rect.top) / rect.height) * 100, 0, 100);
    this.mouseScreenPct = { x: pctX, y: pctY };
    this.mouseNdc.set((pctX / 100) * 2 - 1, -(pctY / 100) * 2 + 1);
    this.hasMouseMoved = true;
  }

  private onPointerDown = (e: PointerEvent) => {
    if (this.mode !== 'playing' && this.mode !== 'photomode') return;
    this.updateMouseCoords(e);
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.hasLastPointer = true;

    if (
      this.mode === 'playing' &&
      this.shiftLock &&
      document.pointerLockElement !== this.renderer.domElement
    ) {
      this.requestSafePointerLock();
    }

    if (e.button === 2) {
      if (this.mode === 'playing') {
        this.isShielding = true;
        this.shieldBubble.visible = true;
      }
      this.draggingLook = true;
    } else if (e.button === 1) {
      e.preventDefault();
      this.draggingLook = true;
    } else if (e.button === 0) {
      // Left click aims and fires at the mouse cursor (or center reticle in Shift Lock) without yanking the camera
      if (this.mode === 'photomode') {
        this.draggingLook = true;
      } else if (this.mode === 'playing') {
        const closeEnemy = this.enemies.some(
          (en) => !en.dead && Math.hypot(en.x - this.playerPos.x, en.z - this.playerPos.z) < 4.0,
        );
        if (closeEnemy) this.castMeleeCombo();
        else this.castSpellSlot(0);
      }
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.mode !== 'playing' && this.mode !== 'photomode') return;
    if (document.pointerLockElement === this.renderer.domElement) {
      this.mouseNdc.set(0, 0);
      this.mouseScreenPct = { x: 50, y: 50 };
      this.camYaw -= e.movementX * 0.0032;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + e.movementY * 0.0028, -0.45, 1.15);
    } else if (this.shiftLock && this.mode === 'playing') {
      // Seamless fallback mouse-look when Shift Lock is active without native pointer lock
      this.mouseNdc.set(0, 0);
      this.mouseScreenPct = { x: 50, y: 50 };
      if (this.hasLastPointer) {
        const dx = THREE.MathUtils.clamp(e.clientX - this.lastPointerX, -90, 90);
        const dy = THREE.MathUtils.clamp(e.clientY - this.lastPointerY, -90, 90);
        this.camYaw -= dx * 0.0052;
        this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.0042, -0.45, 1.15);
      }
    } else {
      this.updateMouseCoords(e);
      if (this.draggingLook && this.hasLastPointer) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.camYaw -= dx * 0.0055;
        this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.0045, -0.45, 1.15);
      }
    }
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.hasLastPointer = true;
  };

  private onPointerUp = (e: PointerEvent) => {
    this.draggingLook = false;
    if (e.button === 2) {
      this.isShielding = false;
      this.shieldBubble.visible = false;
    }
  };

  private onPointerLockChange = () => {
    this.hasLastPointer = false;
  };

  private onWheel = (e: WheelEvent) => {
    this.camDist = THREE.MathUtils.clamp(this.camDist + e.deltaY * 0.008, 4.5, 22);
  };

  private onContextMenu = (e: MouseEvent) => e.preventDefault();

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.postFxPipeline.resize(w, h);
  };

  private bindEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('resize', this.onResize);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: true });
    dom.addEventListener('contextmenu', this.onContextMenu);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('contextmenu', this.onContextMenu);

    this.playerRig.dispose();
    this.worldGrimoireBook.dispose();
    this.activeAbsoluteZones.forEach((z) => z.handle.dispose());
    this.summons.forEach((s) => s.cloneRig?.dispose());
    this.enemies.forEach((e) => e.rig.dispose());
    this.npcs.forEach((n) => n.rig.dispose());
    this.remotePlayers.forEach((r) => r.rig.dispose());
    this.physicsWorld.dispose();
    this.chunkStreamer.dispose();
    this.magicVfx.dispose();
    this.textures.dispose();
    this.postFxPipeline.dispose();
    this.timer.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
