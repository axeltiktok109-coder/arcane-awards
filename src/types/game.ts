export type MagicTier = 'elemental' | 'advanced' | 'legendary';

export type SpellCategory =
  | 'projectile'
  | 'beam'
  | 'explosion'
  | 'shield'
  | 'summon'
  | 'trap'
  | 'curse'
  | 'heal'
  | 'teleport'
  | 'transform'
  | 'environment'
  | 'aoe'
  | 'ultimate';

export type StatusEffectType = 'burn' | 'freeze' | 'shock' | 'poison' | 'void_mark' | 'holy_stun';

export interface MagicSchool {
  id: string;
  name: string;
  tier: MagicTier;
  color: string;
  secondaryColor: string;
  description: string;
  weakTo: string[];
  strongAgainst: string[];
  passiveBonus: string;
}

export interface SpellDef {
  id: string;
  name: string;
  schoolId: string;
  category: SpellCategory;
  manaCost: number;
  cooldown: number;
  baseDamage: number;
  range: number;
  radius: number;
  speed: number;
  statusEffect?: StatusEffectType;
  healAmount?: number;
  description: string;
  isFused?: boolean;
  fusedFrom?: [string, string];
}

export interface UltimateDef {
  id: string;
  name: string;
  title: string;
  schoolId: string;
  manaCost: number;
  cooldown: number;
  baseDamage: number;
  radius: number;
  duration: number;
  color: string;
  secondaryColor: string;
  description: string;
}

export type GenderType = 'masculino' | 'femenino';
export type OutfitStyle = 'tunica' | 'armadura' | 'cazador' | 'celestial' | 'abismal';
export type WeaponType = 'varita' | 'baculo' | 'espada' | 'grimorio' | 'reliquia';
export type WingStyle = 'ninguna' | 'angel' | 'demonio' | 'cristal' | 'fenix' | 'astral';
export type AuraStyle = 'ninguna' | 'arcana' | 'fuego' | 'rayo' | 'vacio' | 'celestial';

export interface CharacterAppearance {
  name: string;
  gender: GenderType;
  faceStyle: number; // 0..3
  eyeColor: string;
  eyebrowStyle: number; // 0..2
  hairStyle: number; // 0..5
  hairColor: string;
  skinTone: string;
  height: number; // 0.88 .. 1.14
  build: number; // 0.85 .. 1.18
  outfitStyle: OutfitStyle;
  primaryColor: string;
  secondaryColor: string;
  capeStyle: number; // 0 = none, 1 = short, 2 = royal long
  glovesColor: string;
  bootsColor: string;
  tattooStyle: number; // 0..3
  scarStyle: number; // 0..2
  arcaneMark: number; // 0..3
  wingStyle: WingStyle;
  auraStyle: AuraStyle;
  weaponType: WeaponType;
  weaponSchool: string;
  jawStyle?: number; // 0..2
  noseSize?: number; // 0.8..1.25
  lipTone?: string;
  customGlbUrl?: string;
}

export type ArcaneRank =
  | 'Aprendiz'
  | 'Novicio'
  | 'Adepto'
  | 'Mago'
  | 'Hechicero'
  | 'Maestro'
  | 'Archimago'
  | 'Mago Supremo'
  | 'Deidad Arcana';

export type FactionId = 'orden_solar' | 'circulo_astral' | 'pacto_abismal' | 'guardianes_bosque';

export interface ItemDef {
  id: string;
  name: string;
  type: 'weapon' | 'relic' | 'ring' | 'amulet' | 'potion' | 'material' | 'grimoire';
  rarity: 'comun' | 'raro' | 'epico' | 'legendario' | 'mitico';
  description: string;
  attackBonus: number;
  magicBonus: number;
  defenseBonus: number;
  healHp?: number;
  healMana?: number;
  color: string;
}

export interface InventoryEntry {
  itemId: string;
  quantity: number;
}

export interface PetDef {
  id: string;
  name: string;
  species: 'fenix' | 'lobo_astral' | 'orbe_arcano' | 'dragon_bebe';
  color: string;
  level: number;
  xp: number;
  bonusMagic: number;
  description: string;
}

export interface MountDef {
  id: string;
  name: string;
  species: 'dragon_ignis' | 'dragon_celestial' | 'dragon_vacio' | 'grifo_arcano';
  primaryColor: string;
  accentColor: string;
  speedMultiplier: number;
  description: string;
}

export interface HousingStructure {
  id: string;
  type: 'torre' | 'casa' | 'laboratorio' | 'biblioteca' | 'jardin' | 'trofeo' | 'portal';
  name: string;
  x: number;
  z: number;
  rotation: number;
  color: string;
}

export interface QuestDef {
  id: string;
  title: string;
  giverNpcId: string;
  category: 'academia' | 'exploracion' | 'caza' | 'legendaria';
  description: string;
  objectiveType: 'kill' | 'cast' | 'explore' | 'craft' | 'duel';
  targetId: string;
  targetCount: number;
  rewardXp: number;
  rewardGold: number;
  rewardSchoolId?: string;
  rewardItemId?: string;
}

export interface QuestProgress {
  questId: string;
  current: number;
  completed: boolean;
  claimed: boolean;
}

export interface NPCDef {
  id: string;
  name: string;
  role: string;
  personality: string;
  faction: FactionId;
  x: number;
  z: number;
  patrolRadius: number;
  schoolId: string;
  dialogueGreeting: string;
  dialogueLesson: string;
  questId?: string;
  appearance: Partial<CharacterAppearance>;
}

export interface EnemyArchetype {
  id: string;
  name: string;
  kind: 'dragon' | 'golem' | 'demon' | 'spirit' | 'sorcerer' | 'celestial' | 'giant' | 'void_beast';
  isBoss: boolean;
  maxHp: number;
  attack: number;
  speed: number;
  scale: number;
  schoolId: string;
  weakness: string;
  resistance: string;
  xpReward: number;
  goldReward: number;
  primaryColor: string;
  accentColor: string;
}

export type WeatherType = 'despejado' | 'lluvia' | 'nieve' | 'tormenta' | 'niebla';
export type SeasonType = 'primavera' | 'verano' | 'otono' | 'invierno';
export type GraphicsQuality = 'bajo' | 'medio' | 'alto' | 'ultra';
export type CameraPerspective = 'third' | 'first';

export interface PostFxSettings {
  bloom: boolean;
  godRays: boolean;
  ssao: boolean;
  dof: boolean;
  motionBlur: boolean;
  chromaticAberration: boolean;
  hdr: boolean;
  cinematicsEnabled: boolean;
}

export const DEFAULT_POST_FX: PostFxSettings = {
  bloom: true,
  godRays: true,
  ssao: true,
  dof: false,
  motionBlur: true,
  chromaticAberration: false,
  hdr: true,
  cinematicsEnabled: true,
};

export interface PlayerStats {
  level: number;
  xp: number;
  xpToNext: number;
  rank: ArcaneRank;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  stamina: number;
  maxStamina: number;
  ultimateCharge: number; // 0..100
  gold: number;
  arcanePower: number;
  academyHouse: FactionId;
  skillPoints: number;
  unlockedSkills: string[];
  titles: string[];
  activeTitle: string;
  achievements: string[];
  kills: number;
  bossesSlain: number;
  pvpWins: number;
  spellsCast: number;
}

export type AbsoluteCategory =
  | 'ataque'
  | 'defensa'
  | 'invocacion'
  | 'transformacion'
  | 'control_realidad'
  | 'objeto'
  | 'estructura'
  | 'definitivo';

export type AbsoluteVisualForm =
  | 'black_hole'
  | 'galaxy'
  | 'cosmic_sword'
  | 'spatial_rift'
  | 'dragon_entity'
  | 'player_clone'
  | 'time_sphere'
  | 'star_rain'
  | 'volcano'
  | 'elemental_storm'
  | 'energy_sphere'
  | 'magic_circle'
  | 'wings'
  | 'shield_dome'
  | 'castle_tower'
  | 'floating_island'
  | 'portal'
  | 'beam';

export type AbsoluteMaterialFinish =
  | 'energy'
  | 'metal'
  | 'crystal'
  | 'shadow'
  | 'cosmic'
  | 'plasma';

export type AbsoluteRarity =
  | 'comun'
  | 'raro'
  | 'epico'
  | 'legendario'
  | 'mitico'
  | 'absoluto';

export type GrimoireCoverStyle =
  | 'arcano'
  | 'abismal'
  | 'celestial'
  | 'draconico'
  | 'cosmico';

export type GrimoirePageTab =
  | 'todos'
  | 'favoritos'
  | 'legendarios'
  | 'prohibidos'
  | 'invocaciones'
  | 'transformaciones'
  | 'combinados'
  | 'definitivos'
  | 'objetos_estructuras'
  | 'compartidos';

export interface RuneStroke {
  color: string;
  width: number;
  points: Array<{ x: number; y: number }>; // normalized 0..1
}

export interface GrimoireCoverConfig {
  style: GrimoireCoverStyle;
  primaryColor: string;
  trimColor: string;
  runeColor: string;
  emblem: 'estrella' | 'dragon' | 'eclipse' | 'corona' | 'vacio';
  title: string;
}

export interface SpellBehaviorSpec {
  homing: boolean;
  bounce: boolean;
  splitOnHit: boolean;
  splitCount: number;
  orbitRings: boolean;
  absorbProjectiles: boolean;
  growOnHit: boolean;
  delayedExplosion: boolean;
  secondaryExplosion: boolean;
  timeFreeze: boolean;
  gravityPull: boolean;
  spatialRift: boolean;
  transformOnEnd: 'none' | 'galaxy' | 'supernova' | 'portal';
  chainLightning: boolean;
  multiCastCount: number;
  summonCount: number;
  summonKind: 'none' | 'dragon' | 'clone' | 'golem' | 'guardian';
  flightSpeedMultiplier: number;
}

export interface SpellRealityEffect {
  kind:
    | 'none'
    | 'volcano_lava'
    | 'frozen_zone'
    | 'eclipse'
    | 'custom_storm'
    | 'gravity_alter'
    | 'sky_override'
    | 'portal_spawn'
    | 'barrier_wall'
    | 'god_dimension';
  persistent: boolean;
  radius: number;
  duration: number;
  gravityScale: number; // 0.15..2.5
  skyColor: string;
  weatherOverride?: WeatherType;
}

export interface SpellForgedArtifact {
  kind: 'none' | 'weapon' | 'wings' | 'shield' | 'armor' | 'mount' | 'structure';
  structureKind?: 'castle' | 'tower' | 'portal' | 'island' | 'arena' | 'volcano';
  attackBonus: number;
  defenseBonus: number;
  speedBonus: number;
  equippable: boolean;
}

export interface SpellEvolutionVersion {
  version: number;
  savedAt: number;
  label: string;
  powerLevel: number;
  damage: number;
  radius: number;
  primaryColor: string;
  secondaryColor: string;
  note: string;
}

export interface AbsoluteSpellBlueprint {
  id: string;
  name: string;
  prompt: string;
  schoolId: string;
  elements: string[];
  category: AbsoluteCategory;
  visualForm: AbsoluteVisualForm;
  secondaryForms: AbsoluteVisualForm[];
  materialFinish: AbsoluteMaterialFinish;
  animationStyle: 'orbit' | 'pulse' | 'vortex' | 'slash' | 'soar' | 'erupt' | 'radiate';
  soundProfile: 'arcano' | 'fuego' | 'rayo' | 'vacio' | 'celestial' | 'cosmico' | 'impacto';
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  size: number; // 0.4..6.0
  range: number; // 4..80
  duration: number; // 0.5..30
  speed: number; // 4..65
  intensity: number; // 0.5..3.0
  particleDensity: number; // 10..220
  damage: number; // 0..1200 (clamped higher in creative)
  healAmount: number;
  manaCost: number;
  cooldown: number;
  statusEffects: StatusEffectType[];
  targetMode: 'enemigos' | 'propio' | 'area' | 'mundo' | 'aliados';
  rarity: AbsoluteRarity;
  powerLevel: number; // 1..100
  evolutionLevel: number;
  xp: number;
  isFavorite: boolean;
  isForbidden: boolean;
  isCombined: boolean;
  combinedFromNames: string[];
  description: string;
  limitationsNote?: string;
  behaviors: SpellBehaviorSpec;
  realityEffect: SpellRealityEffect;
  forgedArtifact: SpellForgedArtifact;
  runeStrokes: RuneStroke[];
  versions: SpellEvolutionVersion[];
  createdBy: string;
  createdAt: number;
}

export interface SharedGrimoireSpell {
  shareId: string;
  author: string;
  sharedAt: number;
  likes: number;
  blueprint: AbsoluteSpellBlueprint;
}

export interface WorldRealityState {
  id: string;
  name: string;
  kind: SpellRealityEffect['kind'];
  x: number;
  y: number;
  z: number;
  radius: number;
  primaryColor: string;
  secondaryColor: string;
  skyColor: string;
  gravityScale: number;
  weatherOverride?: WeatherType;
  persistent: boolean;
  remaining: number;
}

export interface PlayerSaveData {
  appearance: CharacterAppearance;
  stats: PlayerStats;
  learnedSchools: Record<string, number>; // schoolId -> mastery level (1..10)
  equippedSpellIds: string[]; // 6 slots
  equippedUltimateId: string;
  fusedSpells: SpellDef[];
  inventory: InventoryEntry[];
  equippedItems: {
    weapon: string;
    relic: string;
    ring: string;
    amulet: string;
  };
  unlockedPets: string[];
  activePetId: string | null;
  unlockedMounts: string[];
  activeMountId: string;
  housingStructures: HousingStructure[];
  quests: QuestProgress[];
  discoveredBiomes: string[];
  reputation: Record<FactionId, number>;
  // Grimorio de Creación Absoluta
  absoluteSpells?: AbsoluteSpellBlueprint[];
  grimoireCover?: GrimoireCoverConfig;
  creativeMode?: boolean;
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
}

export type MultiplayerMode = 'libre' | '1v1' | '2v2' | '5v5' | 'coop_boss' | 'torneo';

export interface MultiplayerRoom {
  id: string;
  name: string;
  mode: MultiplayerMode;
  hostName: string;
  playersCount: number;
  maxPlayers: number;
  isPrivate: boolean;
  status: 'esperando' | 'en_curso';
}

export interface RemotePlayerState {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  animState: string;
  hp: number;
  maxHp: number;
  rank: ArcaneRank;
  team: 'alpha' | 'beta' | 'coop';
  flying: boolean;
  mounted: boolean;
  appearance: CharacterAppearance;
}

export interface ChatMessage {
  id: string;
  sender: string;
  rank?: string;
  text: string;
  timestamp: number;
  system?: boolean;
}

export interface LeaderboardEntry {
  username: string;
  characterName: string;
  rank: ArcaneRank;
  level: number;
  arcanePower: number;
  pvpWins: number;
  bossesSlain: number;
}

export interface DamageNumberEvent {
  id: number;
  x: number; // screen %
  y: number; // screen %
  value: number;
  isCrit: boolean;
  isHeal: boolean;
  color: string;
  label?: string;
}

export interface WorldHudSnapshot {
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  stamina: number;
  maxStamina: number;
  ultimateCharge: number;
  playerX: number;
  playerY: number;
  playerZ: number;
  playerYaw: number;
  flying: boolean;
  mounted: boolean;
  shielding: boolean;
  perspective: CameraPerspective;
  biomeName: string;
  timeOfDay: number; // 0..24
  weather: WeatherType;
  season: SeasonType;
  fps: number;
  cooldowns: Record<string, number>;
  lockedTarget: {
    id: string;
    name: string;
    hp: number;
    maxHp: number;
    isBoss: boolean;
    schoolId: string;
    phase: number;
  } | null;
  nearbyPrompt: {
    type: 'npc' | 'chest' | 'portal' | 'interior' | 'arena';
    id: string;
    label: string;
  } | null;
  activeBoss: {
    name: string;
    hp: number;
    maxHp: number;
    phase: number;
    schoolId: string;
  } | null;
  minimapEntities: Array<{
    x: number;
    z: number;
    kind: 'enemy' | 'boss' | 'npc' | 'player' | 'portal' | 'chest';
    color: string;
  }>;
  graphicsBackend?: string;
  musicMode?: string;
  physicsBodiesCount?: number;
  cinematicActive?: boolean;
  shiftLock?: boolean;
  pointerLocked?: boolean;
  aimScreenX?: number;
  aimScreenY?: number;
  hoveredTarget?: boolean;
}
