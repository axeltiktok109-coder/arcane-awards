import {
  DEFAULT_GRIMOIRE_COVER,
  parseDescriptionLocally,
} from '../engine/spellBlueprintValidator';
import {
  CharacterAppearance,
  EnemyArchetype,
  FactionId,
  ItemDef,
  MountDef,
  NPCDef,
  PetDef,
  PlayerSaveData,
  QuestDef,
} from '../types/game';

export interface BiomeZone {
  id: string;
  name: string;
  subtitle: string;
  centerX: number;
  centerZ: number;
  radius: number;
  spawnY?: number;
  ambientColor: string;
  fogColor: string;
  description: string;
}

export const WORLD_BIOMES: BiomeZone[] = [
  {
    id: 'academia_arcana',
    name: 'Academia Arcana de Aethelgard',
    subtitle: 'Sede del Saber Mágico',
    centerX: 0,
    centerZ: 0,
    radius: 62,
    ambientColor: '#a78bfa',
    fogColor: '#1a2342',
    description: 'Patio central, Gran Salón explorable, Biblioteca Antigua, Salas de Duelo y Dormitorios.',
  },
  {
    id: 'ciudad_hechiceros',
    name: 'Ciudad de Hechiceros',
    subtitle: 'Metrópoli de Éter',
    centerX: -95,
    centerZ: 35,
    radius: 52,
    ambientColor: '#38bdf8',
    fogColor: '#172540',
    description: 'Torres mercantiles, bazares de alquimia y faroles flotantes.',
  },
  {
    id: 'bosque_encantado',
    name: 'Bosque Encantado',
    subtitle: 'Arboleda de Espíritus',
    centerX: 95,
    centerZ: -35,
    radius: 65,
    ambientColor: '#34d399',
    fogColor: '#122c28',
    description: 'Árboles milenarios luminiscentes, bestias elementales y ruinas druídicas.',
  },
  {
    id: 'caldera_volcanica',
    name: 'Caldera Volcánica',
    subtitle: 'Forja del Dragón Ignis',
    centerX: 110,
    centerZ: 105,
    radius: 58,
    ambientColor: '#fb923c',
    fogColor: '#2d1410',
    description: 'Ríos de magma fundido, agujas de obsidiana y guarida del Dragón Ancestral.',
  },
  {
    id: 'templo_antiguo',
    name: 'Templo Antiguo y Grieta del Vacío',
    subtitle: 'Santuario Prohibido',
    centerX: -105,
    centerZ: -105,
    radius: 60,
    ambientColor: '#c084fc',
    fogColor: '#1a1030',
    description: 'Columnas rúnicas colosales donde aguarda el Behemot del Vacío.',
  },
  {
    id: 'islas_flotantes',
    name: 'Islas Flotantes Celestiales',
    subtitle: 'Cumbres del Éter',
    centerX: 0,
    centerZ: -135,
    radius: 58,
    spawnY: 22,
    ambientColor: '#fde047',
    fogColor: '#232b4f',
    description: 'Archipiélagos suspendidos sobre las nubes accesibles mediante vuelo o portales.',
  },
  {
    id: 'oceano_encantado',
    name: 'Océano Encantado',
    subtitle: 'Aguas de Cristal',
    centerX: 15,
    centerZ: 135,
    radius: 65,
    ambientColor: '#0ea5e9',
    fogColor: '#0e243d',
    description: 'Mar luminiscente con arrecifes arcanos y templos sumergidos.',
  },
  {
    id: 'santuario_hogar',
    name: 'Santuario Privado (Tu Parcela)',
    subtitle: 'Dominio de Construcción',
    centerX: -65,
    centerZ: 120,
    radius: 42,
    ambientColor: '#4ade80',
    fogColor: '#16292d',
    description: 'Terreno personal donde puedes construir torres, jardines, laboratorios y portales.',
  },
];

// Deterministic ground height used by terrain, player, NPCs, enemies, trees & props
export function groundHeightAt(x: number, z: number): number {
  const distOrigin = Math.hypot(x, z);
  // Keep Academy courtyard flat & majestic
  if (distOrigin < 44) {
    return 0;
  }
  const distHousing = Math.hypot(x + 65, z - 120);
  if (distHousing < 26) {
    return 1.2;
  }
  const distCity = Math.hypot(x + 95, z - 35);
  if (distCity < 32) {
    return 0.6;
  }
  const distTemple = Math.hypot(x + 105, z + 105);
  if (distTemple < 34) {
    return 1.5;
  }

  // Smooth rolling fantasy terrain
  let h =
    Math.sin(x * 0.028) * Math.cos(z * 0.028) * 3.4 +
    Math.sin(x * 0.07 + 1.2) * Math.sin(z * 0.06) * 1.1;

  // Volcanic Caldera ridge in SE
  const dVolcano = Math.hypot(x - 110, z - 105);
  if (dVolcano < 62) {
    const rim = Math.exp(-Math.pow((dVolcano - 38) / 14, 2)) * 9.5;
    const bowl = dVolcano < 26 ? -2.2 : 0;
    h += rim + bowl;
  }

  // Enchanted Ocean depression in South
  const dOcean = Math.hypot(x - 15, z - 148);
  if (dOcean < 58) {
    const dip = (1 - dOcean / 58) * 6.5;
    h -= dip;
  }

  // Smooth transition near Academy plateau
  if (distOrigin < 60) {
    const blend = (distOrigin - 44) / 16;
    h *= Math.max(0, Math.min(1, blend));
  }

  return h;
}

export function getBiomeAt(x: number, z: number, y: number): BiomeZone {
  if (y > 16 && Math.hypot(x, z + 135) < 62) {
    return WORLD_BIOMES.find((b) => b.id === 'islas_flotantes')!;
  }
  let closest = WORLD_BIOMES[0];
  let bestDist = Infinity;
  for (const b of WORLD_BIOMES) {
    if (b.id === 'islas_flotantes' && y < 12) continue;
    const d = Math.hypot(x - b.centerX, z - b.centerZ);
    if (d < b.radius && d < bestDist) {
      bestDist = d;
      closest = b;
    }
  }
  return closest;
}

// ======================== FACTIONS / ACADEMY HOUSES ========================
export const FACTIONS: Record<
  FactionId,
  { name: string; motto: string; color: string; bonus: string }
> = {
  orden_solar: {
    name: 'Orden del Sol Dorado',
    motto: 'La luz guía la llama eterna',
    color: '#fbbf24',
    bonus: '+12% daño elemental y celestial',
  },
  circulo_astral: {
    name: 'Círculo Astral de Estrellas',
    motto: 'Conocimiento más allá del tiempo',
    color: '#38bdf8',
    bonus: '+15% maná y reducción de enfriamientos',
  },
  pacto_abismal: {
    name: 'Pacto de Sombras y Vacío',
    motto: 'Dominar el abismo sin temerle',
    color: '#a855f7',
    bonus: '+12% robo de vida y poder dimensional',
  },
  guardianes_bosque: {
    name: 'Guardianes de la Raíz Viva',
    motto: 'Armonía entre espíritu y elemento',
    color: '#34d399',
    bonus: '+15% vida máxima y poder de mascotas',
  },
};

// ======================== NPCs ========================
export const WORLD_NPCS: NPCDef[] = [
  {
    id: 'npc_valerius',
    name: 'Archimago Valerius',
    role: 'Director de la Academia Arcana',
    personality: 'Sabio, solemne y exigente pero protector',
    faction: 'circulo_astral',
    x: 0,
    z: -16,
    patrolRadius: 3,
    schoolId: 'arcana',
    dialogueGreeting:
      'Bienvenido a Aethelgard, joven hechicero. Ninguna escuela mágica te está vedada aquí; el límite es tu propia disciplina.',
    dialogueLesson:
      'Lección Magistral: Combina dos escuelas en el Laboratorio de Fusiones (tecla L) para despertar hechizos inéditos.',
    questId: 'q_academia_1',
    appearance: {
      gender: 'masculino',
      outfitStyle: 'celestial',
      primaryColor: '#312e81',
      secondaryColor: '#fbbf24',
      hairColor: '#e2e8f0',
      hairStyle: 3,
      capeStyle: 2,
      weaponType: 'baculo',
      auraStyle: 'arcana',
    },
  },
  {
    id: 'npc_lyra',
    name: 'Profesora Lyra',
    role: 'Maestra de Fusión y Combate Aéreo',
    personality: 'Enérgica, brillante y entusiasta de los duelos',
    faction: 'orden_solar',
    x: 18,
    z: -6,
    patrolRadius: 5,
    schoolId: 'rayo',
    dialogueGreeting:
      '¿Listo para volar entre islas flotantes? Pulsa doble Espacio para alzar el vuelo y demuestra tu agilidad.',
    dialogueLesson:
      'Examen de Duelo: Usa Clic Derecho para levantar tu escudo arcano y contraatacar en el momento exacto.',
    questId: 'q_duelo_academia',
    appearance: {
      gender: 'femenino',
      outfitStyle: 'cazador',
      primaryColor: '#0284c7',
      secondaryColor: '#fde047',
      hairColor: '#f59e0b',
      hairStyle: 4,
      capeStyle: 1,
      weaponType: 'espada',
      wingStyle: 'astral',
    },
  },
  {
    id: 'npc_ignis',
    name: 'Maestro Ignis',
    role: 'Erudito de Magia Elemental',
    personality: 'Apasionado, impetuoso y maestro del fuego primordial',
    faction: 'orden_solar',
    x: -18,
    z: -6,
    patrolRadius: 4,
    schoolId: 'fuego',
    dialogueGreeting:
      'El Fuego y el Hielo no son enemigos: en manos de un Maestro, ambos responden a la misma voluntad.',
    dialogueLesson:
      'Consejo de Caldera: El Dragón Ancestral Ignis es vulnerable al Agua y al Hielo, ¡lleva hechizos de escarcha!',
    questId: 'q_dragon_ignis',
    appearance: {
      gender: 'masculino',
      outfitStyle: 'armadura',
      primaryColor: '#991b1b',
      secondaryColor: '#f97316',
      hairColor: '#7c2d12',
      hairStyle: 1,
      capeStyle: 2,
      weaponType: 'baculo',
      auraStyle: 'fuego',
    },
  },
  {
    id: 'npc_selene',
    name: 'Oráculo Selene',
    role: 'Guardiana de las Dimensiones y el Destino',
    personality: 'Enigmática, serena y visionaria',
    faction: 'pacto_abismal',
    x: -88,
    z: 30,
    patrolRadius: 4,
    schoolId: 'dimensional',
    dialogueGreeting:
      'Veo múltiples líneas temporales convergiendo en ti. Incluso las artes del Vacío y el Tiempo Absoluto esperan ser desbloqueadas.',
    dialogueLesson:
      'Secreto Cósmico: Alcanza la Maestría en escuelas Avanzadas para potenciar habilidades como CHRONOS BREAK.',
    questId: 'q_void_behemoth',
    appearance: {
      gender: 'femenino',
      outfitStyle: 'abismal',
      primaryColor: '#4c1d95',
      secondaryColor: '#c084fc',
      hairColor: '#c4b5fd',
      hairStyle: 5,
      capeStyle: 2,
      weaponType: 'reliquia',
      auraStyle: 'vacio',
    },
  },
  {
    id: 'npc_orin',
    name: 'Alquimista Orin',
    role: 'Maestro de Pociones, Mascotas y Monturas',
    personality: 'Alegre, excéntrico y coleccionista de reliquias',
    faction: 'guardianes_bosque',
    x: 14,
    z: 20,
    patrolRadius: 4,
    schoolId: 'naturaleza',
    dialogueGreeting:
      '¡Mis pociones de éter y dragones de compañía son los mejores de los Nueve Reinos! Pulsa M cuando quieras montar tu dragón.',
    dialogueLesson:
      'Alquimia Viva: Recolecta cristales derrotando gólems y destila Elixires Supremos en tu Inventario (tecla I).',
    questId: 'q_bosque_cristales',
    appearance: {
      gender: 'masculino',
      outfitStyle: 'tunica',
      primaryColor: '#166534',
      secondaryColor: '#eab308',
      hairColor: '#d97706',
      hairStyle: 2,
      capeStyle: 1,
      weaponType: 'grimorio',
    },
  },
];

// ======================== ENEMIES & BOSSES ========================
export const ENEMY_ARCHETYPES: Record<string, EnemyArchetype> = {
  crystal_golem: {
    id: 'crystal_golem',
    name: 'Gólem de Cristal Arcano',
    kind: 'golem',
    isBoss: false,
    maxHp: 220,
    attack: 18,
    speed: 4.5,
    scale: 1.25,
    schoolId: 'cristal',
    weakness: 'sonido',
    resistance: 'rayo',
    xpReward: 75,
    goldReward: 40,
    primaryColor: '#475569',
    accentColor: '#ec4899',
  },
  dark_sorcerer: {
    id: 'dark_sorcerer',
    name: 'Hechicero del Pacto Oscuro',
    kind: 'sorcerer',
    isBoss: false,
    maxHp: 170,
    attack: 22,
    speed: 6.2,
    scale: 1.0,
    schoolId: 'oscuridad',
    weakness: 'luz',
    resistance: 'oscuridad',
    xpReward: 85,
    goldReward: 50,
    primaryColor: '#3b0764',
    accentColor: '#a855f7',
  },
  elemental_spirit: {
    id: 'elemental_spirit',
    name: 'Espíritu Silvestre',
    kind: 'spirit',
    isBoss: false,
    maxHp: 145,
    attack: 15,
    speed: 7.4,
    scale: 1.05,
    schoolId: 'naturaleza',
    weakness: 'fuego',
    resistance: 'agua',
    xpReward: 65,
    goldReward: 32,
    primaryColor: '#059669',
    accentColor: '#6ee7b7',
  },
  abyssal_demon: {
    id: 'abyssal_demon',
    name: 'Demonio de Ceniza',
    kind: 'demon',
    isBoss: false,
    maxHp: 260,
    attack: 26,
    speed: 6.5,
    scale: 1.35,
    schoolId: 'infernal',
    weakness: 'celestial',
    resistance: 'fuego',
    xpReward: 110,
    goldReward: 65,
    primaryColor: '#450a0a',
    accentColor: '#ef4444',
  },
  celestial_guardian: {
    id: 'celestial_guardian',
    name: 'Centinela Celestial',
    kind: 'celestial',
    isBoss: false,
    maxHp: 280,
    attack: 24,
    speed: 6.8,
    scale: 1.3,
    schoolId: 'celestial',
    weakness: 'vacio',
    resistance: 'luz',
    xpReward: 130,
    goldReward: 80,
    primaryColor: '#fef3c7',
    accentColor: '#facc15',
  },
  rival_mage: {
    id: 'rival_mage',
    name: 'Mago Duelista de Élite',
    kind: 'sorcerer',
    isBoss: false,
    maxHp: 210,
    attack: 20,
    speed: 7.0,
    scale: 1.02,
    schoolId: 'rayo',
    weakness: 'tierra',
    resistance: 'aire',
    xpReward: 95,
    goldReward: 60,
    primaryColor: '#1e3a8a',
    accentColor: '#38bdf8',
  },
  boss_ignis_dragon: {
    id: 'boss_ignis_dragon',
    name: 'Vaelgor, Dragón Primordial Ignis',
    kind: 'dragon',
    isBoss: true,
    maxHp: 1850,
    attack: 44,
    speed: 7.5,
    scale: 2.8,
    schoolId: 'lava',
    weakness: 'hielo',
    resistance: 'fuego',
    xpReward: 650,
    goldReward: 400,
    primaryColor: '#7c2d12',
    accentColor: '#fb923c',
  },
  boss_void_behemoth: {
    id: 'boss_void_behemoth',
    name: 'Xylaroth, Behemot del Vacío',
    kind: 'void_beast',
    isBoss: true,
    maxHp: 2400,
    attack: 52,
    speed: 6.8,
    scale: 3.1,
    schoolId: 'vacio',
    weakness: 'celestial',
    resistance: 'oscuridad',
    xpReward: 900,
    goldReward: 600,
    primaryColor: '#1e1b4b',
    accentColor: '#d946ef',
  },
};

// ======================== QUESTS ========================
export const WORLD_QUESTS: QuestDef[] = [
  {
    id: 'q_academia_1',
    title: 'Prueba de Iniciación Arcana',
    giverNpcId: 'npc_valerius',
    category: 'academia',
    description: 'Lanza 8 hechizos de cualquier escuela para demostrar tu control del éter.',
    objectiveType: 'cast',
    targetId: 'any',
    targetCount: 8,
    rewardXp: 180,
    rewardGold: 120,
    rewardSchoolId: 'arcana',
  },
  {
    id: 'q_duelo_academia',
    title: 'Examen Práctico de Combate',
    giverNpcId: 'npc_lyra',
    category: 'academia',
    description: 'Derrota a 3 enemigos (Gólems, Hechiceros o Duelistas) en los alrededores de la Academia.',
    objectiveType: 'kill',
    targetId: 'any',
    targetCount: 3,
    rewardXp: 280,
    rewardGold: 200,
    rewardSchoolId: 'temporal',
  },
  {
    id: 'q_bosque_cristales',
    title: 'Eco del Bosque Encantado',
    giverNpcId: 'npc_orin',
    category: 'exploracion',
    description: 'Explora el Bosque Encantado al este y derrota 2 Espíritus o Gólems.',
    objectiveType: 'kill',
    targetId: 'any',
    targetCount: 2,
    rewardXp: 260,
    rewardGold: 180,
    rewardItemId: 'elixir_supremo',
  },
  {
    id: 'q_dragon_ignis',
    title: 'La Ira de la Caldera',
    giverNpcId: 'npc_ignis',
    category: 'caza',
    description: 'Viaja a la Caldera Volcánica al sureste y derrota al Jefe Dragón Vaelgor.',
    objectiveType: 'kill',
    targetId: 'boss_ignis_dragon',
    targetCount: 1,
    rewardXp: 850,
    rewardGold: 600,
    rewardSchoolId: 'primordial',
  },
  {
    id: 'q_void_behemoth',
    title: 'Sellar la Grieta Dimensional',
    giverNpcId: 'npc_selene',
    category: 'legendaria',
    description: 'Derrota a Xylaroth, Behemot del Vacío, en el Templo Antiguo del noroeste.',
    objectiveType: 'kill',
    targetId: 'boss_void_behemoth',
    targetCount: 1,
    rewardXp: 1200,
    rewardGold: 950,
    rewardSchoolId: 'tiempo_absoluto',
  },
];

// ======================== ITEMS & ALCHEMY ========================
export const ITEMS_CATALOG: Record<string, ItemDef> = {
  baculo_aprendiz: {
    id: 'baculo_aprendiz',
    name: 'Báculo del Alba Arcana',
    type: 'weapon',
    rarity: 'raro',
    description: 'Canalizador equilibrado de la Academia de Aethelgard.',
    attackBonus: 12,
    magicBonus: 18,
    defenseBonus: 4,
    color: '#38bdf8',
  },
  espada_astral: {
    id: 'espada_astral',
    name: 'Hoja Estelar de Valerius',
    type: 'weapon',
    rarity: 'epico',
    description: 'Espada mágica forjada con meteorito astral.',
    attackBonus: 26,
    magicBonus: 28,
    defenseBonus: 8,
    color: '#a78bfa',
  },
  grimorio_infinito: {
    id: 'grimorio_infinito',
    name: 'Grimorio del Infinito',
    type: 'grimoire',
    rarity: 'mitico',
    description: 'Códice viviente que multiplica el poder de las habilidades definitivas.',
    attackBonus: 20,
    magicBonus: 55,
    defenseBonus: 15,
    color: '#f472b6',
  },
  reliquia_solar: {
    id: 'reliquia_solar',
    name: 'Reliquia del Sol Dorado',
    type: 'relic',
    rarity: 'legendario',
    description: 'Orbe sagrado que potencia la regeneración de maná y escudos.',
    attackBonus: 5,
    magicBonus: 32,
    defenseBonus: 22,
    color: '#fbbf24',
  },
  anillo_cronos: {
    id: 'anillo_cronos',
    name: 'Anillo de Cronos',
    type: 'ring',
    rarity: 'epico',
    description: 'Acelera el flujo temporal del portador.',
    attackBonus: 8,
    magicBonus: 24,
    defenseBonus: 10,
    color: '#22d3ee',
  },
  amuleto_dragon: {
    id: 'amuleto_dragon',
    name: 'Corazón de Dragón Ignis',
    type: 'amulet',
    rarity: 'legendario',
    description: 'Talismán ardiente arrebatado a un dragón ancestral.',
    attackBonus: 18,
    magicBonus: 36,
    defenseBonus: 18,
    color: '#fb923c',
  },
  pocion_vida: {
    id: 'pocion_vida',
    name: 'Poción Carmesí de Vida',
    type: 'potion',
    rarity: 'comun',
    description: 'Restaura 140 puntos de salud al instante.',
    attackBonus: 0,
    magicBonus: 0,
    defenseBonus: 0,
    healHp: 140,
    color: '#ef4444',
  },
  pocion_mana: {
    id: 'pocion_mana',
    name: 'Elixir Azul de Éter',
    type: 'potion',
    rarity: 'comun',
    description: 'Restaura 120 puntos de maná al instante.',
    attackBonus: 0,
    magicBonus: 0,
    defenseBonus: 0,
    healMana: 120,
    color: '#3b82f6',
  },
  elixir_supremo: {
    id: 'elixir_supremo',
    name: 'Elixir Supremo de Alquimia',
    type: 'potion',
    rarity: 'epico',
    description: 'Restaura 260 de Vida y 220 de Maná simultáneamente.',
    attackBonus: 0,
    magicBonus: 0,
    defenseBonus: 0,
    healHp: 260,
    healMana: 220,
    color: '#c084fc',
  },
  cristal_eter: {
    id: 'cristal_eter',
    name: 'Cristal de Éter Puro',
    type: 'material',
    rarity: 'raro',
    description: 'Esencia cristalina usada en alquimia y fabricación de artefactos.',
    attackBonus: 0,
    magicBonus: 0,
    defenseBonus: 0,
    color: '#ec4899',
  },
  escama_dragon: {
    id: 'escama_dragon',
    name: 'Escama de Dragón Primordial',
    type: 'material',
    rarity: 'legendario',
    description: 'Material mítico para forjar artefactos legendarios.',
    attackBonus: 0,
    magicBonus: 0,
    defenseBonus: 0,
    color: '#f97316',
  },
};

export interface AlchemyRecipe {
  id: string;
  resultItemId: string;
  costGold: number;
  ingredients: { itemId: string; qty: number }[];
}

export const ALCHEMY_RECIPES: AlchemyRecipe[] = [
  {
    id: 'rec_pocion_vida',
    resultItemId: 'pocion_vida',
    costGold: 25,
    ingredients: [{ itemId: 'cristal_eter', qty: 1 }],
  },
  {
    id: 'rec_elixir_supremo',
    resultItemId: 'elixir_supremo',
    costGold: 75,
    ingredients: [{ itemId: 'cristal_eter', qty: 2 }],
  },
  {
    id: 'rec_espada_astral',
    resultItemId: 'espada_astral',
    costGold: 220,
    ingredients: [{ itemId: 'cristal_eter', qty: 4 }],
  },
  {
    id: 'rec_amuleto_dragon',
    resultItemId: 'amuleto_dragon',
    costGold: 350,
    ingredients: [
      { itemId: 'cristal_eter', qty: 3 },
      { itemId: 'escama_dragon', qty: 1 },
    ],
  },
  {
    id: 'rec_grimorio_infinito',
    resultItemId: 'grimorio_infinito',
    costGold: 550,
    ingredients: [
      { itemId: 'cristal_eter', qty: 5 },
      { itemId: 'escama_dragon', qty: 2 },
    ],
  },
];

// ======================== SKILL TREE ========================
export interface SkillTreeNode {
  id: string;
  name: string;
  branch: 'ofensiva' | 'arcana' | 'movilidad' | 'defensa';
  description: string;
  cost: number;
  effectLabel: string;
}

export const SKILL_TREE_NODES: SkillTreeNode[] = [
  {
    id: 'sk_power_1',
    name: 'Maestría Elemental I',
    branch: 'ofensiva',
    description: 'Aumenta el daño mágico base de todos los hechizos un 15%.',
    cost: 1,
    effectLabel: '+15% Daño Mágico',
  },
  {
    id: 'sk_crit_1',
    name: 'Ojo del Destino',
    branch: 'ofensiva',
    description: 'Incrementa la probabilidad de impacto crítico en un 14%.',
    cost: 1,
    effectLabel: '+14% Crítico',
  },
  {
    id: 'sk_mana_1',
    name: 'Fuente de Éter',
    branch: 'arcana',
    description: 'Aumenta el maná máximo en +60 y su regeneración en +25%.',
    cost: 1,
    effectLabel: '+60 Maná Máximo',
  },
  {
    id: 'sk_cd_1',
    name: 'Flujo Cronológico',
    branch: 'arcana',
    description: 'Reduce los tiempos de reutilización un 18%.',
    cost: 1,
    effectLabel: '-18% Enfriamiento',
  },
  {
    id: 'sk_flight_1',
    name: 'Alas de Éter',
    branch: 'movilidad',
    description: 'Aumenta la velocidad de vuelo mágico y esquiva un 25%.',
    cost: 1,
    effectLabel: '+25% Vel. Vuelo',
  },
  {
    id: 'sk_vital_1',
    name: 'Bastión del Archimago',
    branch: 'defensa',
    description: 'Otorga +120 de Vida máxima y mejora el contraataque de escudo.',
    cost: 1,
    effectLabel: '+120 Vida Máxima',
  },
];

// ======================== PETS & MOUNTS ========================
export const PETS_CATALOG: PetDef[] = [
  {
    id: 'pet_orbe',
    name: 'Lumina, Orbe Arcano',
    species: 'orbe_arcano',
    color: '#38bdf8',
    level: 1,
    xp: 0,
    bonusMagic: 10,
    description: 'Orbe consciente que dispara rayos arcanos de apoyo.',
  },
  {
    id: 'pet_fenix',
    name: 'Ignis Jr., Fénix Solar',
    species: 'fenix',
    color: '#fb923c',
    level: 1,
    xp: 0,
    bonusMagic: 18,
    description: 'Ave inmortal de brasas que quema a enemigos cercanos.',
  },
  {
    id: 'pet_lobo',
    name: 'Fenrir Astral',
    species: 'lobo_astral',
    color: '#a855f7',
    level: 1,
    xp: 0,
    bonusMagic: 16,
    description: 'Espíritu lupino estelar que caza enemigos debilitados.',
  },
  {
    id: 'pet_dragon_bebe',
    name: 'Draco Celestial',
    species: 'dragon_bebe',
    color: '#fde047',
    level: 1,
    xp: 0,
    bonusMagic: 24,
    description: 'Cría de dragón celestial que potencia todas las escuelas legendarias.',
  },
];

export const MOUNTS_CATALOG: MountDef[] = [
  {
    id: 'mount_ignis',
    name: 'Dragón Escarlata Ignis',
    species: 'dragon_ignis',
    primaryColor: '#b91c1c',
    accentColor: '#fb923c',
    speedMultiplier: 1.85,
    description: 'Dragón alado de combate capaz de cruzar los cielos a gran velocidad.',
  },
  {
    id: 'mount_celestial',
    name: 'Dragón Astral Dorado',
    species: 'dragon_celestial',
    primaryColor: '#eab308',
    accentColor: '#e0f2fe',
    speedMultiplier: 2.05,
    description: 'Dragón sagrado de alas luminosas que irradia aura estelar.',
  },
  {
    id: 'mount_vacio',
    name: 'Wyrm del Vacío Abismal',
    species: 'dragon_vacio',
    primaryColor: '#312e81',
    accentColor: '#d946ef',
    speedMultiplier: 2.15,
    description: 'Criatura dimensional de escamas sombrías y vuelo silencioso.',
  },
];

export const DEFAULT_APPEARANCE: CharacterAppearance = {
  name: 'Aurelius',
  gender: 'masculino',
  faceStyle: 0,
  eyeColor: '#38bdf8',
  eyebrowStyle: 0,
  hairStyle: 1,
  hairColor: '#1e293b',
  skinTone: '#f1c29b',
  height: 1.0,
  build: 1.0,
  outfitStyle: 'tunica',
  primaryColor: '#1e3a8a',
  secondaryColor: '#fbbf24',
  capeStyle: 2,
  glovesColor: '#334155',
  bootsColor: '#1e293b',
  tattooStyle: 1,
  scarStyle: 0,
  arcaneMark: 1,
  wingStyle: 'ninguna',
  auraStyle: 'arcana',
  weaponType: 'baculo',
  weaponSchool: 'arcana',
};

export function createDefaultSaveData(): PlayerSaveData {
  const starterBlackHole = parseDescriptionLocally(
    'Quiero crear un agujero negro que absorba enemigos, edificios y proyectiles, y después se convierta en una galaxia',
    { authorName: 'Aurelius' },
  );
  starterBlackHole.id = 'abs_starter_singularity';
  starterBlackHole.isFavorite = true;

  const starterWings = parseDescriptionLocally(
    'Quiero crear alas de dragón de luz que me permitan volar a velocidad extrema',
    { authorName: 'Aurelius' },
  );
  starterWings.id = 'abs_starter_lightwings';

  return {
    appearance: { ...DEFAULT_APPEARANCE },
    stats: {
      level: 1,
      xp: 0,
      xpToNext: 200,
      rank: 'Aprendiz',
      hp: 300,
      maxHp: 300,
      mana: 220,
      maxMana: 220,
      stamina: 100,
      maxStamina: 100,
      ultimateCharge: 55,
      gold: 350,
      arcanePower: 120,
      academyHouse: 'circulo_astral',
      skillPoints: 2,
      unlockedSkills: [],
      titles: ['Iniciado de Aethelgard'],
      activeTitle: 'Iniciado de Aethelgard',
      achievements: ['Primer Paso Arcano'],
      kills: 0,
      bossesSlain: 0,
      pvpWins: 0,
      spellsCast: 0,
    },
    learnedSchools: {
      fuego: 1,
      agua: 1,
      hielo: 1,
      rayo: 1,
      aire: 1,
      tierra: 1,
      naturaleza: 1,
      luz: 1,
      oscuridad: 1,
      arcana: 2,
      dimensional: 1,
      vacio: 1,
    },
    equippedSpellIds: ['fuego_1', 'rayo_1', 'hielo_3', 'luz_2', 'arcana_3', 'vacio_1'],
    equippedUltimateId: 'apocalypse',
    fusedSpells: [],
    inventory: [
      { itemId: 'baculo_aprendiz', quantity: 1 },
      { itemId: 'reliquia_solar', quantity: 1 },
      { itemId: 'pocion_vida', quantity: 4 },
      { itemId: 'pocion_mana', quantity: 4 },
      { itemId: 'cristal_eter', quantity: 3 },
    ],
    equippedItems: {
      weapon: 'baculo_aprendiz',
      relic: 'reliquia_solar',
      ring: '',
      amulet: '',
    },
    unlockedPets: ['pet_orbe', 'pet_fenix'],
    activePetId: 'pet_orbe',
    unlockedMounts: ['mount_ignis', 'mount_celestial'],
    activeMountId: 'mount_ignis',
    housingStructures: [
      {
        id: 'hs_init_1',
        type: 'torre',
        name: 'Torre del Santuario',
        x: -65,
        z: 112,
        rotation: 0,
        color: '#3b82f6',
      },
      {
        id: 'hs_init_2',
        type: 'jardin',
        name: 'Jardín de Loto Arcano',
        x: -57,
        z: 123,
        rotation: 0.4,
        color: '#22c55e',
      },
    ],
    quests: WORLD_QUESTS.map((q) => ({
      questId: q.id,
      current: 0,
      completed: false,
      claimed: false,
    })),
    discoveredBiomes: ['academia_arcana'],
    reputation: {
      orden_solar: 20,
      circulo_astral: 35,
      pacto_abismal: 10,
      guardianes_bosque: 15,
    },
    absoluteSpells: [starterBlackHole, starterWings],
    grimoireCover: { ...DEFAULT_GRIMOIRE_COVER },
    creativeMode: false,
    equippedWingsSpellId: null,
    equippedWeaponSpellId: null,
    equippedShieldSpellId: null,
    worldRealityStructures: [],
  };
}
