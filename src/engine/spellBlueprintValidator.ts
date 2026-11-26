import {
  AbsoluteCategory,
  AbsoluteMaterialFinish,
  AbsoluteRarity,
  AbsoluteSpellBlueprint,
  AbsoluteVisualForm,
  GrimoireCoverConfig,
  RuneStroke,
  SpellBehaviorSpec,
  SpellForgedArtifact,
  SpellRealityEffect,
  StatusEffectType,
} from '../types/game';

export const DEFAULT_GRIMOIRE_COVER: GrimoireCoverConfig = {
  style: 'arcano',
  primaryColor: '#1e1b4b',
  trimColor: '#d4af37',
  runeColor: '#38bdf8',
  emblem: 'estrella',
  title: 'Grimorio de Creación Absoluta',
};

const VALID_CATEGORIES = new Set<AbsoluteCategory>([
  'ataque',
  'defensa',
  'invocacion',
  'transformacion',
  'control_realidad',
  'objeto',
  'estructura',
  'definitivo',
]);

const VALID_FORMS = new Set<AbsoluteVisualForm>([
  'black_hole',
  'galaxy',
  'cosmic_sword',
  'spatial_rift',
  'dragon_entity',
  'player_clone',
  'time_sphere',
  'star_rain',
  'volcano',
  'elemental_storm',
  'energy_sphere',
  'magic_circle',
  'wings',
  'shield_dome',
  'castle_tower',
  'floating_island',
  'portal',
  'beam',
]);

const VALID_FINISHES = new Set<AbsoluteMaterialFinish>([
  'energy',
  'metal',
  'crystal',
  'shadow',
  'cosmic',
  'plasma',
]);

const VALID_SOUNDS = new Set<AbsoluteSpellBlueprint['soundProfile']>([
  'arcano',
  'fuego',
  'rayo',
  'vacio',
  'celestial',
  'cosmico',
  'impacto',
]);

const VALID_ANIMS = new Set<AbsoluteSpellBlueprint['animationStyle']>([
  'orbit',
  'pulse',
  'vortex',
  'slash',
  'soar',
  'erupt',
  'radiate',
]);

const VALID_STATUS = new Set<StatusEffectType>([
  'burn',
  'freeze',
  'shock',
  'poison',
  'void_mark',
  'holy_stun',
]);

export function sanitizeHexColor(input: unknown, fallback = '#38bdf8'): string {
  if (typeof input !== 'string') return fallback;
  const trimmed = input.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeText(v: unknown, maxLen: number, fallback: string): string {
  if (typeof v !== 'string') return fallback;
  const clean = v.replace(/[<>]/g, '').trim();
  return clean ? clean.slice(0, maxLen) : fallback;
}

export function sanitizeRuneStrokes(raw: unknown): RuneStroke[] {
  if (!Array.isArray(raw)) return [];
  const out: RuneStroke[] = [];
  for (const st of raw.slice(0, 48)) {
    if (!st || typeof st !== 'object') continue;
    const obj = st as Record<string, unknown>;
    const ptsRaw = Array.isArray(obj.points) ? obj.points : [];
    const points: Array<{ x: number; y: number }> = [];
    for (const p of ptsRaw.slice(0, 140)) {
      if (!p || typeof p !== 'object') continue;
      const po = p as Record<string, unknown>;
      points.push({
        x: clampNum(po.x, 0, 1, 0.5),
        y: clampNum(po.y, 0, 1, 0.5),
      });
    }
    if (points.length >= 2) {
      out.push({
        color: sanitizeHexColor(obj.color, '#38bdf8'),
        width: clampNum(obj.width, 1, 14, 3),
        points,
      });
    }
  }
  return out;
}

export function computeRarityFromPower(power: number, isForbidden: boolean): AbsoluteRarity {
  if (power >= 92 || isForbidden) return 'absoluto';
  if (power >= 78) return 'mitico';
  if (power >= 60) return 'legendario';
  if (power >= 42) return 'epico';
  if (power >= 24) return 'raro';
  return 'comun';
}

export function validateAndNormalizeBlueprint(
  raw: Partial<AbsoluteSpellBlueprint> & Record<string, unknown>,
  options: { creativeMode?: boolean; authorName?: string; promptFallback?: string } = {},
): AbsoluteSpellBlueprint {
  const creative = Boolean(options.creativeMode);
  const author = sanitizeText(options.authorName, 24, 'Archimago');
  const prompt = sanitizeText(raw.prompt, 450, options.promptFallback || 'Hechizo arcano libre');

  const category: AbsoluteCategory = VALID_CATEGORIES.has(raw.category as AbsoluteCategory)
    ? (raw.category as AbsoluteCategory)
    : 'ataque';

  const visualForm: AbsoluteVisualForm = VALID_FORMS.has(raw.visualForm as AbsoluteVisualForm)
    ? (raw.visualForm as AbsoluteVisualForm)
    : 'energy_sphere';

  const secondaryForms = Array.isArray(raw.secondaryForms)
    ? raw.secondaryForms
        .filter((f): f is AbsoluteVisualForm => VALID_FORMS.has(f as AbsoluteVisualForm))
        .slice(0, 4)
    : [];

  const materialFinish: AbsoluteMaterialFinish = VALID_FINISHES.has(
    raw.materialFinish as AbsoluteMaterialFinish,
  )
    ? (raw.materialFinish as AbsoluteMaterialFinish)
    : 'energy';

  const animationStyle = VALID_ANIMS.has(raw.animationStyle as AbsoluteSpellBlueprint['animationStyle'])
    ? (raw.animationStyle as AbsoluteSpellBlueprint['animationStyle'])
    : 'pulse';

  const soundProfile = VALID_SOUNDS.has(raw.soundProfile as AbsoluteSpellBlueprint['soundProfile'])
    ? (raw.soundProfile as AbsoluteSpellBlueprint['soundProfile'])
    : 'arcano';

  const primaryColor = sanitizeHexColor(raw.primaryColor, '#38bdf8');
  const secondaryColor = sanitizeHexColor(raw.secondaryColor, '#a855f7');
  const accentColor = sanitizeHexColor(raw.accentColor, '#fbbf24');

  const powerLevel = Math.round(clampNum(raw.powerLevel, 5, 100, 62));
  const size = Number(clampNum(raw.size, 0.5, creative ? 8.0 : 5.2, 1.8).toFixed(2));
  const range = Math.round(clampNum(raw.range, 5, creative ? 90 : 55, 22));
  const duration = Number(clampNum(raw.duration, 0.5, creative ? 45 : 22, 6).toFixed(1));
  const speed = Math.round(clampNum(raw.speed, 4, creative ? 85 : 54, 24));
  const intensity = Number(clampNum(raw.intensity, 0.4, 3.0, 1.4).toFixed(2));
  const particleDensity = Math.round(clampNum(raw.particleDensity, 12, creative ? 240 : 160, 65));

  const maxDmg = creative ? 1800 : 420;
  const damage = Math.round(clampNum(raw.damage, 0, maxDmg, category === 'defensa' ? 0 : 95));
  const healAmount = Math.round(clampNum(raw.healAmount, 0, creative ? 900 : 260, 0));

  const rawBeh = (raw.behaviors || {}) as Partial<SpellBehaviorSpec>;
  const behaviors: SpellBehaviorSpec = {
    homing: Boolean(rawBeh.homing),
    bounce: Boolean(rawBeh.bounce),
    splitOnHit: Boolean(rawBeh.splitOnHit),
    splitCount: Math.round(clampNum(rawBeh.splitCount, 0, creative ? 8 : 4, rawBeh.splitOnHit ? 3 : 0)),
    orbitRings: Boolean(rawBeh.orbitRings),
    absorbProjectiles: Boolean(rawBeh.absorbProjectiles),
    growOnHit: Boolean(rawBeh.growOnHit),
    delayedExplosion: Boolean(rawBeh.delayedExplosion),
    secondaryExplosion: Boolean(rawBeh.secondaryExplosion),
    timeFreeze: Boolean(rawBeh.timeFreeze),
    gravityPull: Boolean(rawBeh.gravityPull),
    spatialRift: Boolean(rawBeh.spatialRift),
    transformOnEnd:
      rawBeh.transformOnEnd === 'galaxy' ||
      rawBeh.transformOnEnd === 'supernova' ||
      rawBeh.transformOnEnd === 'portal'
        ? rawBeh.transformOnEnd
        : 'none',
    chainLightning: Boolean(rawBeh.chainLightning),
    multiCastCount: Math.round(
      clampNum(rawBeh.multiCastCount, 1, creative ? 14 : 6, 1),
    ),
    summonCount: Math.round(
      clampNum(rawBeh.summonCount, 0, creative ? 10 : 3, visualForm === 'dragon_entity' || visualForm === 'player_clone' ? 1 : 0),
    ),
    summonKind:
      rawBeh.summonKind === 'dragon' ||
      rawBeh.summonKind === 'clone' ||
      rawBeh.summonKind === 'golem' ||
      rawBeh.summonKind === 'guardian'
        ? rawBeh.summonKind
        : visualForm === 'dragon_entity'
          ? 'dragon'
          : visualForm === 'player_clone'
            ? 'clone'
            : 'none',
    flightSpeedMultiplier: Number(
      clampNum(rawBeh.flightSpeedMultiplier, 1.0, creative ? 3.5 : 2.5, visualForm === 'wings' ? 2.3 : 1.0).toFixed(2),
    ),
  };

  const rawReal = (raw.realityEffect || {}) as Partial<SpellRealityEffect>;
  const realityKindSet = new Set<SpellRealityEffect['kind']>([
    'none',
    'volcano_lava',
    'frozen_zone',
    'eclipse',
    'custom_storm',
    'gravity_alter',
    'sky_override',
    'portal_spawn',
    'barrier_wall',
    'god_dimension',
  ]);
  const realityEffect: SpellRealityEffect = {
    kind: realityKindSet.has(rawReal.kind as SpellRealityEffect['kind'])
      ? (rawReal.kind as SpellRealityEffect['kind'])
      : 'none',
    persistent: Boolean(rawReal.persistent),
    radius: Math.round(clampNum(rawReal.radius, 4, creative ? 75 : 38, 16)),
    duration: Math.round(clampNum(rawReal.duration, 4, creative ? 90 : 30, 14)),
    gravityScale: Number(clampNum(rawReal.gravityScale, 0.2, 2.4, 1.0).toFixed(2)),
    skyColor: sanitizeHexColor(rawReal.skyColor, primaryColor),
    weatherOverride:
      rawReal.weatherOverride &&
      ['despejado', 'lluvia', 'nieve', 'tormenta', 'niebla'].includes(rawReal.weatherOverride)
        ? rawReal.weatherOverride
        : undefined,
  };

  const rawArt = (raw.forgedArtifact || {}) as Partial<SpellForgedArtifact>;
  const artKindSet = new Set<SpellForgedArtifact['kind']>([
    'none',
    'weapon',
    'wings',
    'shield',
    'armor',
    'mount',
    'structure',
  ]);
  const structKindSet = new Set<NonNullable<SpellForgedArtifact['structureKind']>>([
    'castle',
    'tower',
    'portal',
    'island',
    'arena',
    'volcano',
  ]);
  const forgedArtifact: SpellForgedArtifact = {
    kind: artKindSet.has(rawArt.kind as SpellForgedArtifact['kind'])
      ? (rawArt.kind as SpellForgedArtifact['kind'])
      : 'none',
    structureKind:
      rawArt.structureKind && structKindSet.has(rawArt.structureKind)
        ? rawArt.structureKind
        : undefined,
    attackBonus: Math.round(clampNum(rawArt.attackBonus, 0, creative ? 240 : 85, 0)),
    defenseBonus: Math.round(clampNum(rawArt.defenseBonus, 0, creative ? 200 : 70, 0)),
    speedBonus: Number(clampNum(rawArt.speedBonus, 0, creative ? 2.5 : 1.5, 0).toFixed(2)),
    equippable: Boolean(rawArt.equippable),
  };

  const elements = Array.isArray(raw.elements)
    ? raw.elements
        .filter((e): e is string => typeof e === 'string' && e.trim().length > 0)
        .map((e) => sanitizeText(e, 24, 'Arcano'))
        .slice(0, 6)
    : ['Arcano'];
  if (elements.length === 0) elements.push('Arcano');

  const statusEffects = Array.isArray(raw.statusEffects)
    ? raw.statusEffects.filter((s): s is StatusEffectType => VALID_STATUS.has(s as StatusEffectType)).slice(0, 4)
    : [];

  const isForbidden = Boolean(
    raw.isForbidden ||
      behaviors.timeFreeze ||
      visualForm === 'black_hole' ||
      realityEffect.kind === 'god_dimension' ||
      realityEffect.kind === 'eclipse',
  );

  // Balanced mana cost & cooldown unless creative mode overrides at cast time
  const calculatedMana = Math.round(
    clampNum(
      raw.manaCost,
      8,
      210,
      18 + damage * 0.14 + behaviors.multiCastCount * 6 + behaviors.summonCount * 16 + (behaviors.timeFreeze ? 35 : 0),
    ),
  );
  const calculatedCd = Number(
    clampNum(
      raw.cooldown,
      0.4,
      26,
      1.2 + (damage / 110) * 1.4 + behaviors.summonCount * 2.2 + (realityEffect.kind !== 'none' ? 3.5 : 0),
    ).toFixed(1),
  );

  const rarity = computeRarityFromPower(powerLevel, isForbidden);

  // Honest capability/approximation note when requests push past bespoke rigged meshes
  const notes: string[] = [];
  if (typeof raw.limitationsNote === 'string' && raw.limitationsNote.trim()) {
    notes.push(sanitizeText(raw.limitationsNote, 240, ''));
  }
  if (!creative && (Number(raw.damage) > 420 || Number(rawBeh.summonCount) > 3)) {
    notes.push(
      'Modo equilibrado activo: daño e invocaciones simultáneas ajustados por balance (activa Modo Creativo para romper límites fuera de PvP competitivo).',
    );
  }
  if (visualForm === 'castle_tower' || visualForm === 'floating_island' || visualForm === 'dragon_entity') {
    notes.push(
      'Geometría 3D generada proceduralmente con piezas compuestas, materiales PBR y partículas dinámicas en tiempo real.',
    );
  }

  const now = Date.now();
  const id = sanitizeText(raw.id, 48, `abs_${now}_${Math.random().toString(36).slice(2, 6)}`);
  const name = sanitizeText(raw.name, 46, 'Conjuro de Creación Absoluta');
  const description = sanitizeText(
    raw.description,
    320,
    `${name}: manifestación ${elements.join(' + ')} materializada desde el Grimorio Absoluto.`,
  );

  const versions = Array.isArray(raw.versions) && raw.versions.length > 0
    ? raw.versions.slice(0, 12)
    : [
        {
          version: 1,
          savedAt: now,
          label: 'Edición Original',
          powerLevel,
          damage,
          radius: Math.round(size * 3.2),
          primaryColor,
          secondaryColor,
          note: 'Manifestación inicial',
        },
      ];

  return {
    id,
    name,
    prompt,
    schoolId: sanitizeText(raw.schoolId, 28, 'arcana'),
    elements,
    category,
    visualForm,
    secondaryForms,
    materialFinish,
    animationStyle,
    soundProfile,
    primaryColor,
    secondaryColor,
    accentColor,
    size,
    range,
    duration,
    speed,
    intensity,
    particleDensity,
    damage,
    healAmount,
    manaCost: calculatedMana,
    cooldown: calculatedCd,
    statusEffects,
    targetMode:
      raw.targetMode === 'propio' ||
      raw.targetMode === 'area' ||
      raw.targetMode === 'mundo' ||
      raw.targetMode === 'aliados'
        ? raw.targetMode
        : 'enemigos',
    rarity,
    powerLevel,
    evolutionLevel: Math.max(1, Math.round(clampNum(raw.evolutionLevel, 1, 20, 1))),
    xp: Math.max(0, Math.round(clampNum(raw.xp, 0, 999999, 0))),
    isFavorite: Boolean(raw.isFavorite),
    isForbidden,
    isCombined: Boolean(raw.isCombined),
    combinedFromNames: Array.isArray(raw.combinedFromNames)
      ? raw.combinedFromNames.map((n) => sanitizeText(n, 36, '')).filter(Boolean).slice(0, 10)
      : [],
    description,
    limitationsNote: notes.length > 0 ? notes.join(' ') : undefined,
    behaviors,
    realityEffect,
    forgedArtifact,
    runeStrokes: sanitizeRuneStrokes(raw.runeStrokes),
    versions,
    createdBy: sanitizeText(raw.createdBy, 24, author),
    createdAt: Number(raw.createdAt) || now,
  };
}

/**
 * Deterministic rich Spanish/English semantic parser.
 * Converts ANY free-form spell/creature/artifact/structure/reality prompt into a playable 3D blueprint
 * even when offline or without GEMINI_API_KEY.
 */
export function parseDescriptionLocally(
  prompt: string,
  options: { creativeMode?: boolean; authorName?: string; runeStrokes?: RuneStroke[] } = {},
): AbsoluteSpellBlueprint {
  const text = prompt.toLowerCase();
  const has = (...words: string[]) => words.some((w) => text.includes(w));

  const elements: string[] = [];
  let primaryColor = '#38bdf8';
  let secondaryColor = '#a855f7';
  let accentColor = '#fbbf24';
  let schoolId = 'arcana';
  let soundProfile: AbsoluteSpellBlueprint['soundProfile'] = 'arcano';
  const statusEffects: StatusEffectType[] = [];

  if (has('fuego negro', 'llamas negras', 'black fire')) {
    elements.push('Fuego Negro');
    primaryColor = '#181024';
    secondaryColor = '#dc2626';
    accentColor = '#c084fc';
    schoolId = 'infernal';
    soundProfile = 'fuego';
    statusEffects.push('burn', 'void_mark');
  } else if (has('fuego', 'llama', 'lava', 'volc', 'infierno', 'sol', 'fire', 'magma')) {
    elements.push('Fuego');
    primaryColor = '#f97316';
    secondaryColor = '#ef4444';
    accentColor = '#fde047';
    schoolId = has('lava', 'volc') ? 'lava' : 'fuego';
    soundProfile = 'fuego';
    statusEffects.push('burn');
  }
  if (has('hielo', 'congel', 'escarcha', 'glaciar', 'nieve', 'ice', 'frost')) {
    elements.push('Hielo');
    if (elements.length === 1) {
      primaryColor = '#38bdf8';
      secondaryColor = '#e0f2fe';
      schoolId = 'hielo';
    }
    statusEffects.push('freeze');
  }
  if (has('rayo', 'eléctric', 'electric', 'relámpago', 'relampago', 'trueno', 'tormenta', 'lightning')) {
    elements.push('Rayo');
    if (elements.length === 1) {
      primaryColor = '#facc15';
      secondaryColor = '#38bdf8';
      schoolId = 'rayo';
    }
    accentColor = '#fef08a';
    soundProfile = 'rayo';
    statusEffects.push('shock');
  }
  if (has('oscuridad', 'sombra', 'abismo', 'vacío', 'vacio', 'dark', 'shadow', 'void')) {
    elements.push('Oscuridad');
    if (elements.length === 1) {
      primaryColor = '#4c1d95';
      secondaryColor = '#090414';
      accentColor = '#e879f9';
      schoolId = 'vacio';
      soundProfile = 'vacio';
    }
    statusEffects.push('void_mark');
  }
  if (has('luz', 'celestial', 'sagr', 'dios', 'ángel', 'angel', 'light', 'divin')) {
    elements.push('Luz');
    if (elements.length === 1) {
      primaryColor = '#fef08a';
      secondaryColor = '#f59e0b';
      accentColor = '#ffffff';
      schoolId = 'celestial';
      soundProfile = 'celestial';
    }
    statusEffects.push('holy_stun');
  }
  if (has('cósmic', 'cosmic', 'galax', 'estrell', 'universo', 'espacial', 'dimensi', 'agujero negro', 'star', 'black hole')) {
    elements.push('Cosmos');
    if (!has('fuego negro')) {
      primaryColor = has('agujero negro') ? '#090414' : '#6366f1';
      secondaryColor = '#ec4899';
      accentColor = '#38bdf8';
    }
    schoolId = 'energia_cosmica';
    soundProfile = 'cosmico';
  }
  if (has('tiempo', 'cronos', 'deten', 'congelados', 'time')) {
    elements.push('Tiempo');
    primaryColor = '#22d3ee';
    secondaryColor = '#fbbf24';
    schoolId = 'tiempo';
  }
  if (has('gravedad', 'gravit', 'absorba', 'gravity')) {
    elements.push('Gravedad');
    if (elements.length === 1) {
      primaryColor = '#7e22ce';
      secondaryColor = '#38bdf8';
      schoolId = 'gravitatoria';
    }
  }
  if (has('azul', 'blue') && !has('fuego negro')) {
    primaryColor = '#2563eb';
  }
  if (has('dorad', 'oro', 'gold')) {
    accentColor = '#fbbf24';
    secondaryColor = '#f59e0b';
  }

  let category: AbsoluteCategory = 'ataque';
  let visualForm: AbsoluteVisualForm = 'energy_sphere';
  const secondaryForms: AbsoluteVisualForm[] = [];
  let materialFinish: AbsoluteMaterialFinish = 'energy';
  let animationStyle: AbsoluteSpellBlueprint['animationStyle'] = 'pulse';
  let targetMode: AbsoluteSpellBlueprint['targetMode'] = 'enemigos';
  let damage = 140;
  let healAmount = 0;
  let size = 2.0;
  let range = 26;
  let duration = 7;
  let speed = 24;
  let powerLevel = 76;
  let name = 'Conjuro de Creación Absoluta';

  const behaviors: Partial<SpellBehaviorSpec> = {
    homing: has('perseg', 'persiga', 'rastrear', 'homing', 'busque'),
    bounce: has('rebot', 'bounce'),
    splitOnHit: has('divid', 'multipliq', 'fragment', 'split'),
    orbitRings: has('anillo', 'órbit', 'orbit', 'corona', 'aro'),
    absorbProjectiles: has('absorba', 'absorbe', 'trague', 'devore'),
    growOnHit: has('crezc', 'aument', 'más grande', 'mas grande', 'grow'),
    delayedExplosion: has('retard', 'después explot', 'cuenta atrás'),
    secondaryExplosion: has('segunda explos', 'explotar cuando', 'explote al desaparecer', 'al final explot'),
    timeFreeze: has('detenga el tiempo', 'parar el tiempo', 'congelados', 'detener el tiempo', 'time stop'),
    gravityPull: has('absorba', 'atraiga', 'agujero negro', 'singularidad', 'gravedad'),
    spatialRift: has('grieta', 'corte dimensi', 'rasg', 'rift', 'espacial'),
    transformOnEnd: has('convierta en una galaxia', 'en galaxia', 'galaxia')
      ? 'galaxy'
      : has('supernova')
        ? 'supernova'
        : has('portal')
          ? 'portal'
          : 'none',
    chainLightning: has('rayos', 'cadena', 'relámpago', 'electricidad'),
    multiCastCount: has('lluvia', 'múltiples', 'varios', 'tormenta', 'diez') ? (has('diez') ? 10 : 6) : 1,
    summonCount: has('diez') ? 10 : has('tres') ? 3 : has('dos') ? 2 : 0,
    summonKind: 'none',
    flightSpeedMultiplier: 1.0,
  };

  const realityEffect: Partial<SpellRealityEffect> = {
    kind: 'none',
    persistent: has('permanente', 'para siempre', 'estructura', 'mundo'),
    radius: 18,
    duration: 16,
    gravityScale: 1.0,
    skyColor: primaryColor,
  };

  const forgedArtifact: Partial<SpellForgedArtifact> = {
    kind: 'none',
    attackBonus: 0,
    defenseBonus: 0,
    speedBonus: 0,
    equippable: false,
  };

  // Pattern Matching per major archetype
  if (has('agujero negro', 'singularidad', 'black hole')) {
    name = behaviors.transformOnEnd === 'galaxy' ? 'Singularidad Galáctica Eterna' : 'Horizonte de Eventos Abismal';
    category = 'definitivo';
    visualForm = 'black_hole';
    if (behaviors.transformOnEnd === 'galaxy') secondaryForms.push('galaxy');
    materialFinish = 'cosmic';
    animationStyle = 'vortex';
    behaviors.gravityPull = true;
    behaviors.absorbProjectiles = true;
    behaviors.growOnHit = true;
    behaviors.orbitRings = true;
    damage = 280;
    size = 2.8;
    duration = 9;
    powerLevel = 95;
  } else if (has('alas', 'wings')) {
    name = has('dragón', 'dragon') ? 'Alas del Dragón de Luz Extrema' : 'Alas Celestiales de Éter';
    category = 'transformacion';
    visualForm = 'wings';
    materialFinish = 'energy';
    animationStyle = 'soar';
    targetMode = 'propio';
    damage = 65;
    size = 2.2;
    duration = 18;
    behaviors.flightSpeedMultiplier = has('extrema', 'hiper', 'ultrav') ? 2.6 : 2.1;
    forgedArtifact.kind = 'wings';
    forgedArtifact.speedBonus = 1.4;
    forgedArtifact.equippable = true;
    powerLevel = 88;
  } else if (has('copia de mí', 'copia de mi', 'clon', 'doble', 'espejo', 'clone')) {
    name = 'Reflejo Astral del Archimago';
    category = 'invocacion';
    visualForm = 'player_clone';
    materialFinish = 'cosmic';
    animationStyle = 'orbit';
    targetMode = 'aliados';
    behaviors.summonKind = 'clone';
    behaviors.summonCount = Math.max(1, behaviors.summonCount || 1);
    damage = 120;
    duration = 18;
    powerLevel = 89;
  } else if (has('dragón', 'dragon', 'wyrm')) {
    name = has('fuego negro') ? 'Dragón Apocalíptico de Fuego Negro' : 'Dragón Invocado de Tormenta Arcana';
    category = 'invocacion';
    visualForm = 'dragon_entity';
    materialFinish = has('fuego negro') ? 'shadow' : 'plasma';
    animationStyle = 'soar';
    behaviors.summonKind = 'dragon';
    behaviors.summonCount = Math.max(1, behaviors.summonCount || 1);
    behaviors.homing = true;
    behaviors.chainLightning = has('rayo', 'lightning', 'eléctric');
    behaviors.secondaryExplosion = has('explot', 'desaparez');
    damage = 210;
    size = 2.6;
    duration = 14;
    powerLevel = 91;
  } else if (has('espada', 'hoja', 'filo', 'katana', 'blade', 'sword')) {
    name = has('dimensi', 'grieta') ? 'Espada Cósmica Cortadimensiones' : 'Filo Forjado de Energía Pura';
    category = has('forjar', 'equipar', 'arma') ? 'objeto' : 'ataque';
    visualForm = 'cosmic_sword';
    if (behaviors.spatialRift) secondaryForms.push('spatial_rift');
    materialFinish = has('cósmic', 'cosmic') ? 'cosmic' : 'metal';
    animationStyle = 'slash';
    behaviors.spatialRift = true;
    damage = 225;
    size = 2.4;
    range = 24;
    forgedArtifact.kind = 'weapon';
    forgedArtifact.attackBonus = 58;
    forgedArtifact.equippable = true;
    powerLevel = 87;
  } else if (has('detenga el tiempo', 'parar el tiempo', 'tiempo', 'esfera') && behaviors.timeFreeze) {
    name = 'Esfera de Éxtasis Crono-Temporal';
    category = 'control_realidad';
    visualForm = 'time_sphere';
    materialFinish = 'crystal';
    animationStyle = 'radiate';
    targetMode = 'area';
    behaviors.timeFreeze = true;
    behaviors.orbitRings = true;
    damage = 95;
    size = 3.2;
    duration = 8;
    powerLevel = 94;
  } else if (has('volcán', 'volcan', 'lava', 'erupci')) {
    name = 'Cataclismo de Volcanes y Magma';
    category = 'control_realidad';
    visualForm = 'volcano';
    materialFinish = 'plasma';
    animationStyle = 'erupt';
    targetMode = 'mundo';
    damage = 230;
    size = 3.6;
    duration = 16;
    realityEffect.kind = 'volcano_lava';
    realityEffect.radius = 24;
    forgedArtifact.kind = 'structure';
    forgedArtifact.structureKind = 'volcano';
    powerLevel = 90;
  } else if (has('lluvia de estrellas', 'meteor', 'estrellas')) {
    name = 'Lluvia Estelar Buscadora';
    category = 'definitivo';
    visualForm = 'star_rain';
    materialFinish = 'cosmic';
    animationStyle = 'soar';
    behaviors.homing = true;
    behaviors.multiCastCount = 7;
    damage = 195;
    size = 2.2;
    speed = 34;
    powerLevel = 88;
  } else if (has('dimensión', 'dimension', 'dios', 'cambiar el universo')) {
    name = 'Dominio Divino del Universo Propio';
    category = 'control_realidad';
    visualForm = 'galaxy';
    secondaryForms.push('magic_circle', 'spatial_rift');
    materialFinish = 'cosmic';
    animationStyle = 'radiate';
    targetMode = 'mundo';
    realityEffect.kind = 'god_dimension';
    realityEffect.radius = 40;
    realityEffect.gravityScale = 0.55;
    realityEffect.skyColor = '#312e81';
    realityEffect.weatherOverride = 'despejado';
    damage = 260;
    size = 4.2;
    duration = 20;
    powerLevel = 98;
  } else if (has('tormenta', 'tempestad', 'caos')) {
    name = 'Tormenta Caótica Multielemental';
    category = 'definitivo';
    visualForm = 'elemental_storm';
    materialFinish = 'plasma';
    animationStyle = 'vortex';
    behaviors.chainLightning = true;
    behaviors.gravityPull = has('gravedad');
    behaviors.multiCastCount = 5;
    realityEffect.kind = 'custom_storm';
    realityEffect.weatherOverride = 'tormenta';
    damage = 240;
    size = 3.5;
    duration = 12;
    powerLevel = 92;
  } else if (has('castillo', 'torre', 'fortaleza', 'isla', 'arena', 'portal')) {
    const isPortal = has('portal');
    const isIsland = has('isla');
    const isTower = has('torre');
    name = isPortal
      ? 'Portal Dimensional Personalizado'
      : isIsland
        ? 'Isla Flotante de Éter'
        : isTower
          ? 'Torre Arcana Invocada'
          : 'Bastión del Archimago';
    category = 'estructura';
    visualForm = isPortal ? 'portal' : isIsland ? 'floating_island' : 'castle_tower';
    materialFinish = 'metal';
    animationStyle = 'radiate';
    targetMode = 'mundo';
    damage = 40;
    size = 3.4;
    duration = 25;
    forgedArtifact.kind = 'structure';
    forgedArtifact.structureKind = isPortal ? 'portal' : isIsland ? 'island' : isTower ? 'tower' : 'castle';
    realityEffect.kind = isPortal ? 'portal_spawn' : 'none';
    realityEffect.persistent = true;
    powerLevel = 82;
  } else if (has('escudo', 'barrera', 'defens', 'armadura', 'shield')) {
    name = 'Égida de Runas Inquebrantable';
    category = has('armadura') ? 'objeto' : 'defensa';
    visualForm = 'shield_dome';
    materialFinish = 'crystal';
    animationStyle = 'orbit';
    targetMode = 'propio';
    behaviors.absorbProjectiles = true;
    behaviors.orbitRings = true;
    damage = 45;
    healAmount = 80;
    forgedArtifact.kind = has('armadura') ? 'armor' : 'shield';
    forgedArtifact.defenseBonus = 55;
    forgedArtifact.equippable = true;
    powerLevel = 79;
  } else if (has('esfera', 'orbe', 'bola') || behaviors.orbitRings) {
    name = behaviors.absorbProjectiles
      ? 'Orbe Devorador de Anillos Dorados'
      : 'Esfera de Energía Arcana';
    category = 'ataque';
    visualForm = 'energy_sphere';
    materialFinish = 'energy';
    animationStyle = 'orbit';
    damage = 175;
    size = 2.1;
    powerLevel = 82;
  } else if (has('eclipse', 'noche', 'luna')) {
    name = 'Eclipse Eterno de la Realidad';
    category = 'control_realidad';
    visualForm = 'black_hole';
    materialFinish = 'shadow';
    realityEffect.kind = 'eclipse';
    realityEffect.skyColor = '#090414';
    damage = 190;
    powerLevel = 89;
  } else if (has('rayo', 'láser', 'laser', 'haz', 'beam')) {
    name = 'Haz Aniquilador del Infinito';
    category = 'ataque';
    visualForm = 'beam';
    materialFinish = 'plasma';
    animationStyle = 'radiate';
    damage = 205;
    range = 42;
    powerLevel = 80;
  } else {
    // Intelligent custom naming from prompt keywords
    const words = prompt
      .replace(/[^a-zA-ZÀ-ÿ0-9 ]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 3)
      .slice(0, 4);
    if (words.length > 0) {
      name = words.map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
    }
  }

  return validateAndNormalizeBlueprint(
    {
      name,
      prompt,
      schoolId,
      elements: elements.length > 0 ? elements : ['Arcano'],
      category,
      visualForm,
      secondaryForms,
      materialFinish,
      animationStyle,
      soundProfile,
      primaryColor,
      secondaryColor,
      accentColor,
      size,
      range,
      duration,
      speed,
      intensity: 1.5,
      particleDensity: 85,
      damage,
      healAmount,
      statusEffects,
      targetMode,
      powerLevel,
      description: `${name}: ${prompt.slice(0, 180)}`,
      behaviors: behaviors as SpellBehaviorSpec,
      realityEffect: realityEffect as SpellRealityEffect,
      forgedArtifact: forgedArtifact as SpellForgedArtifact,
      runeStrokes: options.runeStrokes || [],
    },
    options,
  );
}

/**
 * Grimoire Assistant local mutation engine: modifies a blueprint based on natural-language instructions.
 */
export function refineBlueprintLocally(
  bp: AbsoluteSpellBlueprint,
  instruction: string,
  creativeMode = false,
): { updated: AbsoluteSpellBlueprint; summary: string } {
  const txt = instruction.toLowerCase();
  const next: AbsoluteSpellBlueprint = JSON.parse(JSON.stringify(bp));
  const changes: string[] = [];

  if (txt.includes('más poderoso') || txt.includes('mas poderoso') || txt.includes('potencia') || txt.includes('daño') || txt.includes('fuerte')) {
    next.damage = Math.round(next.damage * 1.45 + 45);
    next.powerLevel = Math.min(100, next.powerLevel + 14);
    next.size = Number((next.size * 1.2).toFixed(2));
    next.intensity = Math.min(3.0, Number((next.intensity + 0.35).toFixed(2)));
    next.particleDensity = Math.min(200, next.particleDensity + 30);
    changes.push('+45% daño, mayor tamaño e intensidad');
  }
  if (txt.includes('oscur') || txt.includes('abism') || txt.includes('sombra') || txt.includes('negro')) {
    next.primaryColor = '#1e0b36';
    next.secondaryColor = '#7e22ce';
    next.accentColor = '#f43f5e';
    next.materialFinish = 'shadow';
    next.isForbidden = true;
    if (!next.elements.includes('Oscuridad')) next.elements.push('Oscuridad');
    changes.push('estética abismal oscura y esencia prohibida');
  }
  if (txt.includes('dorad') || txt.includes('luz') || txt.includes('celestial') || txt.includes('sagrad')) {
    next.primaryColor = '#fef08a';
    next.secondaryColor = '#f59e0b';
    next.accentColor = '#ffffff';
    next.materialFinish = 'metal';
    changes.push('acabado celestial dorado');
  }
  if (txt.includes('segunda explos') || txt.includes('explot')) {
    next.behaviors.secondaryExplosion = true;
    next.behaviors.delayedExplosion = true;
    changes.push('añadida segunda explosión encadenada');
  }
  if (txt.includes('persiga') || txt.includes('perseg') || txt.includes('rast')) {
    next.behaviors.homing = true;
    changes.push('rastreo automático de enemigos');
  }
  if (txt.includes('tiempo') || txt.includes('congel')) {
    next.behaviors.timeFreeze = true;
    if (!next.elements.includes('Tiempo')) next.elements.push('Tiempo');
    changes.push('fusión con congelación temporal');
  }
  if (txt.includes('defensiv') || txt.includes('escudo') || txt.includes('prote')) {
    next.category = 'defensa';
    next.behaviors.absorbProjectiles = true;
    next.behaviors.orbitRings = true;
    next.healAmount = Math.max(80, next.healAmount + 60);
    next.forgedArtifact.equippable = true;
    next.forgedArtifact.kind = 'shield';
    next.forgedArtifact.defenseBonus = Math.max(45, next.forgedArtifact.defenseBonus + 25);
    changes.push('convertido en versión defensiva absorbente con curación');
  }
  if (txt.includes('definitiv') || txt.includes('suprem') || txt.includes('apocalip')) {
    next.category = 'definitivo';
    next.powerLevel = 100;
    next.damage = Math.max(next.damage, 380);
    next.behaviors.orbitRings = true;
    next.behaviors.secondaryExplosion = true;
    next.behaviors.multiCastCount = Math.max(3, next.behaviors.multiCastCount);
    next.name = `${next.name} — Edición Definitiva`;
    changes.push('ascendido a versión definitiva multi-impacto');
  }
  const numMatch = txt.match(/(\d+)/);
  if (txt.includes('diez') || txt.includes('10') || (numMatch && txt.includes('invoc'))) {
    const targetCount = txt.includes('diez') ? 10 : Number(numMatch?.[1] || 5);
    next.behaviors.summonCount = targetCount;
    if (next.behaviors.summonKind === 'none') next.behaviors.summonKind = 'dragon';
    changes.push(`invocación multiplicada a ${targetCount} entidades`);
  }
  if (changes.length === 0) {
    next.powerLevel = Math.min(100, next.powerLevel + 8);
    next.damage = Math.round(next.damage * 1.15);
    next.description = `${next.description} [Refinado: ${instruction.slice(0, 80)}]`;
    changes.push(`refinamiento arcano aplicado ("${instruction.slice(0, 48)}")`);
  }

  next.versions = [
    ...next.versions,
    {
      version: next.versions.length + 1,
      savedAt: Date.now(),
      label: `Refinamiento v${next.versions.length + 1}`,
      powerLevel: next.powerLevel,
      damage: next.damage,
      radius: Math.round(next.size * 3.2),
      primaryColor: next.primaryColor,
      secondaryColor: next.secondaryColor,
      note: changes.join(', '),
    },
  ];

  const validated = validateAndNormalizeBlueprint(
    next as unknown as Partial<AbsoluteSpellBlueprint> & Record<string, unknown>,
    { creativeMode },
  );
  return {
    updated: validated,
    summary: `Asistente del Grimorio: ${changes.join(' · ')}.`,
  };
}

/**
 * Unlimited N-spell Fusion Combiner: fuses 2..N blueprints cleanly into a composite spell.
 */
export function fuseAbsoluteBlueprints(
  items: AbsoluteSpellBlueprint[],
  customName?: string,
  creativeMode = false,
): AbsoluteSpellBlueprint {
  if (items.length === 0) {
    return parseDescriptionLocally('Fusión arcana primordial', { creativeMode });
  }
  const lead = items[0];
  const mergedElements = Array.from(new Set(items.flatMap((i) => i.elements))).slice(0, 6);
  const mergedStatuses = Array.from(new Set(items.flatMap((i) => i.statusEffects))).slice(0, 4);
  const mergedSecondaryForms = Array.from(
    new Set(items.slice(1).map((i) => i.visualForm).concat(items.flatMap((i) => i.secondaryForms))),
  )
    .filter((f) => f !== lead.visualForm)
    .slice(0, 4);

  const avgDamage = Math.round(
    items.reduce((acc, i) => acc + i.damage, 0) * (1 + Math.min(0.45, (items.length - 1) * 0.14)),
  );
  const maxPower = Math.min(100, Math.max(...items.map((i) => i.powerLevel)) + items.length * 4);
  const fusedName =
    customName && customName.trim()
      ? customName.trim()
      : `${lead.name.split(' ')[0]} · ${items.slice(1).map((i) => i.name.split(' ')[0]).join(' + ')}`;

  const behaviors: SpellBehaviorSpec = {
    homing: items.some((i) => i.behaviors.homing),
    bounce: items.some((i) => i.behaviors.bounce),
    splitOnHit: items.some((i) => i.behaviors.splitOnHit),
    splitCount: Math.max(...items.map((i) => i.behaviors.splitCount)),
    orbitRings: items.some((i) => i.behaviors.orbitRings),
    absorbProjectiles: items.some((i) => i.behaviors.absorbProjectiles),
    growOnHit: items.some((i) => i.behaviors.growOnHit),
    delayedExplosion: items.some((i) => i.behaviors.delayedExplosion),
    secondaryExplosion: items.some((i) => i.behaviors.secondaryExplosion),
    timeFreeze: items.some((i) => i.behaviors.timeFreeze),
    gravityPull: items.some((i) => i.behaviors.gravityPull),
    spatialRift: items.some((i) => i.behaviors.spatialRift),
    transformOnEnd: items.find((i) => i.behaviors.transformOnEnd !== 'none')?.behaviors.transformOnEnd || 'none',
    chainLightning: items.some((i) => i.behaviors.chainLightning),
    multiCastCount: Math.max(...items.map((i) => i.behaviors.multiCastCount)),
    summonCount: Math.max(...items.map((i) => i.behaviors.summonCount)),
    summonKind: items.find((i) => i.behaviors.summonKind !== 'none')?.behaviors.summonKind || 'none',
    flightSpeedMultiplier: Math.max(...items.map((i) => i.behaviors.flightSpeedMultiplier)),
  };

  const realitySrc = items.find((i) => i.realityEffect.kind !== 'none')?.realityEffect || lead.realityEffect;
  const artifactSrc = items.find((i) => i.forgedArtifact.kind !== 'none')?.forgedArtifact || lead.forgedArtifact;

  return validateAndNormalizeBlueprint(
    {
      name: fusedName,
      prompt: `Fusión de: ${items.map((i) => i.name).join(' + ')}`,
      schoolId: lead.schoolId,
      elements: mergedElements,
      category: items.some((i) => i.category === 'definitivo') ? 'definitivo' : lead.category,
      visualForm: lead.visualForm,
      secondaryForms: mergedSecondaryForms,
      materialFinish: lead.materialFinish,
      animationStyle: lead.animationStyle,
      soundProfile: lead.soundProfile,
      primaryColor: lead.primaryColor,
      secondaryColor: items[1]?.primaryColor || lead.secondaryColor,
      accentColor: items[items.length - 1]?.accentColor || lead.accentColor,
      size: Math.max(...items.map((i) => i.size)) * 1.15,
      range: Math.max(...items.map((i) => i.range)),
      duration: Math.max(...items.map((i) => i.duration)),
      speed: Math.max(...items.map((i) => i.speed)),
      intensity: Math.min(3.0, lead.intensity + 0.3),
      particleDensity: Math.min(200, Math.round(items.reduce((a, b) => a + b.particleDensity, 0) / items.length + 30)),
      damage: avgDamage,
      healAmount: Math.max(...items.map((i) => i.healAmount)),
      statusEffects: mergedStatuses,
      targetMode: lead.targetMode,
      powerLevel: maxPower,
      isCombined: true,
      combinedFromNames: items.map((i) => i.name),
      isForbidden: items.some((i) => i.isForbidden),
      description: `Fusión ilimitada de ${items.map((i) => i.name).join(' + ')} combinando ${mergedElements.join(', ')}.`,
      behaviors,
      realityEffect: realitySrc,
      forgedArtifact: artifactSrc,
      runeStrokes: items.flatMap((i) => i.runeStrokes).slice(0, 32),
    },
    { creativeMode },
  );
}

export function evolveAbsoluteBlueprint(
  bp: AbsoluteSpellBlueprint,
  creativeMode = false,
): AbsoluteSpellBlueprint {
  const nextLv = bp.evolutionLevel + 1;
  const evolved = validateAndNormalizeBlueprint(
    {
      ...bp,
      evolutionLevel: nextLv,
      powerLevel: Math.min(100, bp.powerLevel + 8),
      damage: Math.round(bp.damage * 1.18 + 18),
      size: Number((bp.size * 1.08).toFixed(2)),
      intensity: Math.min(3.0, Number((bp.intensity + 0.15).toFixed(2))),
      particleDensity: Math.min(220, bp.particleDensity + 18),
      behaviors: {
        ...bp.behaviors,
        orbitRings: true,
        secondaryExplosion: nextLv >= 3 ? true : bp.behaviors.secondaryExplosion,
      },
      versions: [
        ...bp.versions,
        {
          version: bp.versions.length + 1,
          savedAt: Date.now(),
          label: `Evolución Rango ${nextLv}`,
          powerLevel: Math.min(100, bp.powerLevel + 8),
          damage: Math.round(bp.damage * 1.18 + 18),
          radius: Math.round(bp.size * 1.08 * 3.2),
          primaryColor: bp.primaryColor,
          secondaryColor: bp.secondaryColor,
          note: `Evolución mágica nivel ${nextLv} con anillos orbitales reforzados`,
        },
      ],
    },
    { creativeMode },
  );
  return evolved;
}
