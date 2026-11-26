import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import {
  parseDescriptionLocally,
  refineBlueprintLocally,
  sanitizeRuneStrokes,
  validateAndNormalizeBlueprint,
} from './src/engine/spellBlueprintValidator';
import type { AbsoluteSpellBlueprint, SharedGrimoireSpell } from './src/types/game';

const PORT = 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const RAW_GEMINI_KEY = process.env.GEMINI_API_KEY?.trim() || '';
const GEMINI_API_KEY =
  RAW_GEMINI_KEY && RAW_GEMINI_KEY !== 'MY_GEMINI_API_KEY' ? RAW_GEMINI_KEY : '';
const geminiClient = GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

function withTimeout<T>(promise: Promise<T>, ms = 30000): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error('Tiempo de espera agotado con Gemini IA (30s).')), ms),
    ),
  ]);
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.resolve(DATA_DIR, 'arcane_db.json');

interface StoredAccount {
  id: string;
  username: string;
  salt: string;
  passwordHash: string;
  createdAt: number;
  saveData: Record<string, unknown> | null;
  statsSummary: {
    characterName: string;
    rank: string;
    level: number;
    arcanePower: number;
    pvpWins: number;
    bossesSlain: number;
  };
}

interface DbSchema {
  accounts: Record<string, StoredAccount>;
  sharedGrimoire: SharedGrimoireSpell[];
}

function ensureDb(): DbSchema {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    const init: DbSchema = { accounts: {}, sharedGrimoire: [] };
    fs.writeFileSync(DB_PATH, JSON.stringify(init, null, 2), 'utf-8');
    return init;
  }
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<DbSchema>;
    return {
      accounts: parsed?.accounts || {},
      sharedGrimoire: Array.isArray(parsed?.sharedGrimoire) ? parsed.sharedGrimoire : [],
    };
  } catch {
    return { accounts: {}, sharedGrimoire: [] };
  }
}

let db = ensureDb();
function persistDb() {
  try {
    fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to persist DB:', err);
  }
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function signToken(payload: { userId: string; username: string; isGuest: boolean }): string {
  const data = Buffer.from(JSON.stringify({ ...payload, iat: Date.now() })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token: string): { userId: string; username: string; isGuest: boolean } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  const bufA = Buffer.from(sig);
  const bufB = Buffer.from(expected);
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) return null;
  try {
    return JSON.parse(Buffer.from(data, 'base64url').toString('utf-8'));
  } catch {
    return null;
  }
}

function extractBearer(req: express.Request): { userId: string; username: string; isGuest: boolean } | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  return verifyToken(auth.slice(7).trim());
}

// ======================== MULTIPLAYER SERVER STATE ========================
type RoomMode = 'libre' | '1v1' | '2v2' | '5v5' | 'coop_boss' | 'torneo';

interface ServerPlayer {
  id: string;
  name: string;
  roomId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  animState: string;
  hp: number;
  maxHp: number;
  rank: string;
  team: 'alpha' | 'beta' | 'coop';
  flying: boolean;
  mounted: boolean;
  appearance: Record<string, unknown>;
  lastSpellAt: number;
  ws: WebSocket;
}

interface ServerRoom {
  id: string;
  name: string;
  mode: RoomMode;
  hostName: string;
  maxPlayers: number;
  isPrivate: boolean;
  inviteCode?: string;
  status: 'esperando' | 'en_curso';
  coopBossHp: number;
  coopBossMaxHp: number;
  players: Map<string, ServerPlayer>;
}

const rooms = new Map<string, ServerRoom>();
rooms.set('aethelgard_1', {
  id: 'aethelgard_1',
  name: 'Reino Público: Academia Aethelgard #1',
  mode: 'libre',
  hostName: 'Sistema Arcano',
  maxPlayers: 20,
  isPrivate: false,
  status: 'en_curso',
  coopBossHp: 3000,
  coopBossMaxHp: 3000,
  players: new Map(),
});
rooms.set('arena_duel_1', {
  id: 'arena_duel_1',
  name: 'Coliseo de Duelos 1v1',
  mode: '1v1',
  hostName: 'Profesora Lyra',
  maxPlayers: 2,
  isPrivate: false,
  status: 'esperando',
  coopBossHp: 0,
  coopBossMaxHp: 0,
  players: new Map(),
});
rooms.set('raid_ignis', {
  id: 'raid_ignis',
  name: 'Asalto Cooperativo: Dragón Vaelgor',
  mode: 'coop_boss',
  hostName: 'Archimago Valerius',
  maxPlayers: 5,
  isPrivate: false,
  status: 'en_curso',
  coopBossHp: 4500,
  coopBossMaxHp: 4500,
  players: new Map(),
});

const PROFANITY = ['idiota', 'estupido', 'tonto', 'maldito'];
function moderateText(raw: string): string {
  let clean = raw.slice(0, 180).trim();
  for (const w of PROFANITY) {
    clean = clean.replace(new RegExp(`\\b${w}\\b`, 'gi'), '***');
  }
  return clean;
}

function serializePlayer(p: ServerPlayer) {
  return {
    id: p.id,
    name: p.name,
    x: p.x,
    y: p.y,
    z: p.z,
    yaw: p.yaw,
    animState: p.animState,
    hp: p.hp,
    maxHp: p.maxHp,
    rank: p.rank,
    team: p.team,
    flying: p.flying,
    mounted: p.mounted,
    appearance: p.appearance,
  };
}

function broadcastRoom(room: ServerRoom, msg: unknown, excludeId?: string) {
  const payload = JSON.stringify(msg);
  for (const p of room.players.values()) {
    if (p.id !== excludeId && p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(payload);
    }
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Health
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  // Register
  app.post('/api/auth/register', (req, res) => {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    if (username.length < 3 || username.length > 20 || !/^[a-zA-Z0-9_]+$/.test(username)) {
      res.status(400).json({ error: 'Usuario inválido (3-20 caracteres alfanuméricos o _).' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
      return;
    }
    const key = username.toLowerCase();
    if (db.accounts[key]) {
      res.status(409).json({ error: 'El nombre de hechicero ya existe.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const id = `usr_${crypto.randomBytes(8).toString('hex')}`;
    db.accounts[key] = {
      id,
      username,
      salt,
      passwordHash: hashPassword(password, salt),
      createdAt: Date.now(),
      saveData: null,
      statsSummary: {
        characterName: username,
        rank: 'Aprendiz',
        level: 1,
        arcanePower: 120,
        pvpWins: 0,
        bossesSlain: 0,
      },
    };
    persistDb();
    const token = signToken({ userId: id, username, isGuest: false });
    res.json({ token, username, userId: id, saveData: null });
  });

  // Login
  app.post('/api/auth/login', (req, res) => {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    const acc = db.accounts[username.toLowerCase()];
    if (!acc) {
      res.status(401).json({ error: 'Credenciales incorrectas.' });
      return;
    }
    const computed = hashPassword(password, acc.salt);
    const a = Buffer.from(computed);
    const b = Buffer.from(acc.passwordHash);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(401).json({ error: 'Credenciales incorrectas.' });
      return;
    }
    const token = signToken({ userId: acc.id, username: acc.username, isGuest: false });
    res.json({ token, username: acc.username, userId: acc.id, saveData: acc.saveData });
  });

  // Guest session
  app.post('/api/auth/guest', (req, res) => {
    const rawName = String(req.body?.name || 'MagoErrante').replace(/[^a-zA-Z0-9_ ]/g, '').trim();
    const username = (rawName || 'MagoErrante').slice(0, 18);
    const userId = `gst_${crypto.randomBytes(6).toString('hex')}`;
    const token = signToken({ userId, username, isGuest: true });
    res.json({ token, username, userId, isGuest: true });
  });

  // Cloud Save Load/Save
  app.get('/api/save', (req, res) => {
    const user = extractBearer(req);
    if (!user || user.isGuest) {
      res.status(401).json({ error: 'Inicia sesión con cuenta para sincronizar guardado en servidor.' });
      return;
    }
    const acc = db.accounts[user.username.toLowerCase()];
    res.json({ saveData: acc?.saveData || null });
  });

  app.post('/api/save', (req, res) => {
    const user = extractBearer(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión no válida.' });
      return;
    }
    if (user.isGuest) {
      res.json({ ok: true, guestLocalOnly: true });
      return;
    }
    const acc = db.accounts[user.username.toLowerCase()];
    if (!acc) {
      res.status(404).json({ error: 'Cuenta no encontrada.' });
      return;
    }
    const save = req.body?.saveData;
    if (!save || typeof save !== 'object') {
      res.status(400).json({ error: 'Datos de guardado inválidos.' });
      return;
    }
    acc.saveData = save;
    const st = save.stats || {};
    const appData = save.appearance || {};
    acc.statsSummary = {
      characterName: String(appData.name || acc.username).slice(0, 24),
      rank: String(st.rank || 'Aprendiz'),
      level: Math.max(1, Math.min(999, Number(st.level) || 1)),
      arcanePower: Math.max(0, Number(st.arcanePower) || 120),
      pvpWins: Math.max(0, Number(st.pvpWins) || 0),
      bossesSlain: Math.max(0, Number(st.bossesSlain) || 0),
    };
    persistDb();
    res.json({ ok: true });
  });

  // Leaderboard
  app.get('/api/leaderboard', (_req, res) => {
    const list = Object.values(db.accounts)
      .map((a) => ({ username: a.username, ...a.statsSummary }))
      .sort((a, b) => b.arcanePower - a.arcanePower)
      .slice(0, 25);
    res.json({ leaderboard: list });
  });

  // Rooms List & Create
  app.get('/api/rooms', (_req, res) => {
    const list = Array.from(rooms.values()).map((r) => ({
      id: r.id,
      name: r.name,
      mode: r.mode,
      hostName: r.hostName,
      playersCount: r.players.size,
      maxPlayers: r.maxPlayers,
      isPrivate: r.isPrivate,
      status: r.status,
    }));
    res.json({ rooms: list });
  });

  app.post('/api/rooms', (req, res) => {
    const user = extractBearer(req);
    const hostName = user?.username || String(req.body?.hostName || 'Hechicero').slice(0, 20);
    const mode = (['libre', '1v1', '2v2', '5v5', 'coop_boss', 'torneo'].includes(req.body?.mode)
      ? req.body.mode
      : 'libre') as RoomMode;
    const name = String(req.body?.name || `Sala de ${hostName}`).slice(0, 38).trim();
    const isPrivate = Boolean(req.body?.isPrivate);
    const maxPlayers =
      mode === '1v1' ? 2 : mode === '2v2' ? 4 : mode === '5v5' ? 10 : mode === 'coop_boss' ? 5 : 16;
    const id = `room_${crypto.randomBytes(4).toString('hex')}`;
    const room: ServerRoom = {
      id,
      name,
      mode,
      hostName,
      maxPlayers,
      isPrivate,
      inviteCode: isPrivate ? crypto.randomBytes(3).toString('hex').toUpperCase() : undefined,
      status: 'esperando',
      coopBossHp: mode === 'coop_boss' ? 4500 : 0,
      coopBossMaxHp: mode === 'coop_boss' ? 4500 : 0,
      players: new Map(),
    };
    rooms.set(id, room);
    res.json({
      room: {
        id: room.id,
        name: room.name,
        mode: room.mode,
        hostName: room.hostName,
        playersCount: 0,
        maxPlayers: room.maxPlayers,
        isPrivate: room.isPrivate,
        inviteCode: room.inviteCode,
        status: room.status,
      },
    });
  });

  // ======================== GRIMORIO DE CREACIÓN ABSOLUTA (IA + COMPARTIDOS) ========================
  const SPELL_RESPONSE_SCHEMA = {
    type: Type.OBJECT,
    properties: {
      name: { type: Type.STRING },
      schoolId: { type: Type.STRING },
      elements: { type: Type.ARRAY, items: { type: Type.STRING } },
      category: {
        type: Type.STRING,
        enum: [
          'ataque',
          'defensa',
          'invocacion',
          'transformacion',
          'control_realidad',
          'objeto',
          'estructura',
          'definitivo',
        ],
      },
      visualForm: {
        type: Type.STRING,
        enum: [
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
        ],
      },
      secondaryForms: { type: Type.ARRAY, items: { type: Type.STRING } },
      materialFinish: {
        type: Type.STRING,
        enum: ['energy', 'metal', 'crystal', 'shadow', 'cosmic', 'plasma'],
      },
      animationStyle: {
        type: Type.STRING,
        enum: ['orbit', 'pulse', 'vortex', 'slash', 'soar', 'erupt', 'radiate'],
      },
      soundProfile: {
        type: Type.STRING,
        enum: ['arcano', 'fuego', 'rayo', 'vacio', 'celestial', 'cosmico', 'impacto'],
      },
      primaryColor: { type: Type.STRING },
      secondaryColor: { type: Type.STRING },
      accentColor: { type: Type.STRING },
      size: { type: Type.NUMBER },
      range: { type: Type.NUMBER },
      duration: { type: Type.NUMBER },
      speed: { type: Type.NUMBER },
      intensity: { type: Type.NUMBER },
      particleDensity: { type: Type.NUMBER },
      damage: { type: Type.NUMBER },
      healAmount: { type: Type.NUMBER },
      statusEffects: { type: Type.ARRAY, items: { type: Type.STRING } },
      targetMode: { type: Type.STRING, enum: ['enemigos', 'propio', 'area', 'mundo', 'aliados'] },
      powerLevel: { type: Type.NUMBER },
      isForbidden: { type: Type.BOOLEAN },
      description: { type: Type.STRING },
      limitationsNote: { type: Type.STRING },
      behaviors: {
        type: Type.OBJECT,
        properties: {
          homing: { type: Type.BOOLEAN },
          bounce: { type: Type.BOOLEAN },
          splitOnHit: { type: Type.BOOLEAN },
          splitCount: { type: Type.NUMBER },
          orbitRings: { type: Type.BOOLEAN },
          absorbProjectiles: { type: Type.BOOLEAN },
          growOnHit: { type: Type.BOOLEAN },
          delayedExplosion: { type: Type.BOOLEAN },
          secondaryExplosion: { type: Type.BOOLEAN },
          timeFreeze: { type: Type.BOOLEAN },
          gravityPull: { type: Type.BOOLEAN },
          spatialRift: { type: Type.BOOLEAN },
          transformOnEnd: { type: Type.STRING, enum: ['none', 'galaxy', 'supernova', 'portal'] },
          chainLightning: { type: Type.BOOLEAN },
          multiCastCount: { type: Type.NUMBER },
          summonCount: { type: Type.NUMBER },
          summonKind: { type: Type.STRING, enum: ['none', 'dragon', 'clone', 'golem', 'guardian'] },
          flightSpeedMultiplier: { type: Type.NUMBER },
        },
      },
      realityEffect: {
        type: Type.OBJECT,
        properties: {
          kind: {
            type: Type.STRING,
            enum: [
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
            ],
          },
          persistent: { type: Type.BOOLEAN },
          radius: { type: Type.NUMBER },
          duration: { type: Type.NUMBER },
          gravityScale: { type: Type.NUMBER },
          skyColor: { type: Type.STRING },
          weatherOverride: {
            type: Type.STRING,
            enum: ['despejado', 'lluvia', 'nieve', 'tormenta', 'niebla'],
          },
        },
      },
      forgedArtifact: {
        type: Type.OBJECT,
        properties: {
          kind: {
            type: Type.STRING,
            enum: ['none', 'weapon', 'wings', 'shield', 'armor', 'mount', 'structure'],
          },
          structureKind: {
            type: Type.STRING,
            enum: ['castle', 'tower', 'portal', 'island', 'arena', 'volcano'],
          },
          attackBonus: { type: Type.NUMBER },
          defenseBonus: { type: Type.NUMBER },
          speedBonus: { type: Type.NUMBER },
          equippable: { type: Type.BOOLEAN },
        },
      },
    },
    required: [
      'name',
      'elements',
      'category',
      'visualForm',
      'primaryColor',
      'secondaryColor',
      'accentColor',
      'damage',
      'description',
      'behaviors',
    ],
  };

  app.post('/api/grimoire/interpret', async (req, res) => {
    const prompt = String(req.body?.prompt || '').trim();
    if (prompt.length < 3 || prompt.length > 500) {
      res.status(400).json({ error: 'Describe tu hechizo o creación (entre 3 y 500 caracteres).' });
      return;
    }
    const creativeMode = Boolean(req.body?.creativeMode);
    const authorName = String(req.body?.authorName || 'Archimago').slice(0, 24);
    const runeStrokes = sanitizeRuneStrokes(req.body?.runeStrokes);

    const localFallback = parseDescriptionLocally(prompt, {
      creativeMode,
      authorName,
      runeStrokes,
    });

    if (!geminiClient) {
      res.json({
        blueprint: localFallback,
        source: 'semantic_parser',
        warning:
          'GEMINI_API_KEY no está configurada en el entorno del servidor; se interpretó usando el motor semántico arcano local.',
      });
      return;
    }

    try {
      const systemPrompt =
        'Eres el Espíritu del Grimorio de Creación Absoluta en el videojuego RPG 3D Arcane Wars. ' +
        'Convierte cualquier idea del jugador en un plano estructurado JSON en español válido para el motor 3D Three.js. ' +
        'Colores siempre en formato hexadecimal #RRGGBB. Si el jugador pide algo más allá de mallas personalizadas únicas (como animaciones cinematográficas únicas o cientos de criaturas), usa nuestras formas procedurales compuestas e indica en limitationsNote qué aproximación 3D se aplicó con honestidad. ' +
        `Modo creativo activo: ${creativeMode ? 'SÍ' : 'NO'}. Dibujo de runas adjunto: ${runeStrokes.length} trazos.`;

      let response;
      try {
        response = await withTimeout(
          geminiClient.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: `${systemPrompt}\n\nDescripción del jugador: "${prompt}"`,
            config: {
              responseMimeType: 'application/json',
              responseSchema: SPELL_RESPONSE_SCHEMA,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          }),
        );
      } catch (firstErr) {
        const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
        if (msg.includes('thinking') || msg.includes('INVALID_ARGUMENT') || msg.includes('400')) {
          response = await withTimeout(
            geminiClient.models.generateContent({
              model: 'gemini-4-hydrogen',
              contents: `${systemPrompt}\n\nDescripción del jugador: "${prompt}"`,
              config: {
                responseMimeType: 'application/json',
                responseSchema: SPELL_RESPONSE_SCHEMA,
              },
            }),
          );
        } else {
          throw firstErr;
        }
      }

      const parsed = JSON.parse(response.text || '{}') as Record<string, unknown>;
      const blueprint = validateAndNormalizeBlueprint(
        {
          ...parsed,
          prompt,
          runeStrokes,
        },
        { creativeMode, authorName, promptFallback: prompt },
      );

      res.json({ blueprint, source: 'gemini' });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      console.error('[Grimoire AI Interpret Error]', errMsg);
      res.status(502).json({
        error: 'El oráculo de Gemini IA devolvió un error temporal.',
        errorDetail: errMsg.slice(0, 200),
        fallbackBlueprint: localFallback,
        source: 'gemini_error',
      });
    }
  });

  app.post('/api/grimoire/refine', async (req, res) => {
    const instruction = String(req.body?.instruction || '').trim();
    const currentRaw = req.body?.blueprint as AbsoluteSpellBlueprint | undefined;
    const creativeMode = Boolean(req.body?.creativeMode);
    if (!instruction || !currentRaw) {
      res.status(400).json({ error: 'Se requiere un hechizo actual y una instrucción de mejora.' });
      return;
    }

    const baseValidated = validateAndNormalizeBlueprint(
      currentRaw as unknown as Record<string, unknown>,
      { creativeMode },
    );
    const localRefined = refineBlueprintLocally(baseValidated, instruction, creativeMode);

    if (!geminiClient) {
      res.json({
        blueprint: localRefined.updated,
        summary: localRefined.summary,
        source: 'semantic_parser',
      });
      return;
    }

    try {
      const refineContents =
        `Eres el Asistente del Grimorio de Creación Absoluta. Modifica el siguiente hechizo JSON siguiendo la instrucción del jugador en español.\n` +
        `Instrucción: "${instruction}"\n` +
        `Hechizo actual: ${JSON.stringify({
          name: baseValidated.name,
          elements: baseValidated.elements,
          category: baseValidated.category,
          visualForm: baseValidated.visualForm,
          primaryColor: baseValidated.primaryColor,
          secondaryColor: baseValidated.secondaryColor,
          accentColor: baseValidated.accentColor,
          damage: baseValidated.damage,
          size: baseValidated.size,
          duration: baseValidated.duration,
          behaviors: baseValidated.behaviors,
          realityEffect: baseValidated.realityEffect,
          forgedArtifact: baseValidated.forgedArtifact,
          description: baseValidated.description,
        })}`;

      let response;
      try {
        response = await withTimeout(
          geminiClient.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: refineContents,
            config: {
              responseMimeType: 'application/json',
              responseSchema: SPELL_RESPONSE_SCHEMA,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          }),
        );
      } catch (firstErr) {
        const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
        if (msg.includes('thinking') || msg.includes('INVALID_ARGUMENT') || msg.includes('400')) {
          response = await withTimeout(
            geminiClient.models.generateContent({
              model: 'gemini-4-hydrogen',
              contents: refineContents,
              config: {
                responseMimeType: 'application/json',
                responseSchema: SPELL_RESPONSE_SCHEMA,
              },
            }),
          );
        } else {
          throw firstErr;
        }
      }
      const parsed = JSON.parse(response.text || '{}') as Record<string, unknown>;
      const updated = validateAndNormalizeBlueprint(
        {
          ...baseValidated,
          ...parsed,
          id: baseValidated.id,
          runeStrokes: baseValidated.runeStrokes,
          versions: [
            ...baseValidated.versions,
            {
              version: baseValidated.versions.length + 1,
              savedAt: Date.now(),
              label: `Asistente IA v${baseValidated.versions.length + 1}`,
              powerLevel: Number(parsed.powerLevel) || baseValidated.powerLevel,
              damage: Number(parsed.damage) || baseValidated.damage,
              radius: Math.round((Number(parsed.size) || baseValidated.size) * 3.2),
              primaryColor: String(parsed.primaryColor || baseValidated.primaryColor),
              secondaryColor: String(parsed.secondaryColor || baseValidated.secondaryColor),
              note: instruction.slice(0, 90),
            },
          ],
        },
        { creativeMode },
      );

      res.json({
        blueprint: updated,
        summary: `Asistente IA: "${instruction}" aplicado a ${updated.name}.`,
        source: 'gemini',
      });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      console.error('[Grimoire AI Refine Error]', errMsg);
      res.status(502).json({
        error: 'Error al consultar al Asistente Gemini IA.',
        errorDetail: errMsg.slice(0, 200),
        fallbackBlueprint: localRefined.updated,
        fallbackSummary: localRefined.summary,
        source: 'gemini_error',
      });
    }
  });

  app.get('/api/grimoire/shared', (_req, res) => {
    res.json({ shared: db.sharedGrimoire.slice(0, 60) });
  });

  app.post('/api/grimoire/share', (req, res) => {
    const rawBp = req.body?.blueprint as Record<string, unknown> | undefined;
    if (!rawBp) {
      res.status(400).json({ error: 'Plano de hechizo requerido.' });
      return;
    }
    const user = extractBearer(req);
    const author = String(user?.username || req.body?.author || 'Hechicero').slice(0, 24);
    // Always enforce balanced non-creative bounds on community shared archive
    const validated = validateAndNormalizeBlueprint(rawBp, {
      creativeMode: false,
      authorName: author,
    });
    const entry: SharedGrimoireSpell = {
      shareId: `shr_${crypto.randomBytes(5).toString('hex')}`,
      author,
      sharedAt: Date.now(),
      likes: 1,
      blueprint: validated,
    };
    db.sharedGrimoire.unshift(entry);
    if (db.sharedGrimoire.length > 80) db.sharedGrimoire = db.sharedGrimoire.slice(0, 80);
    persistDb();
    res.json({ sharedEntry: entry });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    let currentPlayer: ServerPlayer | null = null;

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'room:join') {
        const roomId = String(msg.roomId || 'aethelgard_1');
        const room = rooms.get(roomId);
        if (!room) {
          ws.send(JSON.stringify({ type: 'error', message: 'Sala no encontrada.' }));
          return;
        }
        if (room.players.size >= room.maxPlayers) {
          ws.send(JSON.stringify({ type: 'error', message: 'La sala está llena.' }));
          return;
        }
        // Leave old room if any
        if (currentPlayer) {
          const oldRoom = rooms.get(currentPlayer.roomId);
          if (oldRoom) {
            oldRoom.players.delete(currentPlayer.id);
            broadcastRoom(oldRoom, { type: 'player:left', playerId: currentPlayer.id });
          }
        }

        const tokenUser = msg.token ? verifyToken(String(msg.token)) : null;
        const playerId = tokenUser?.userId || `p_${crypto.randomBytes(5).toString('hex')}`;
        const name = String(msg.name || tokenUser?.username || 'Hechicero').slice(0, 20);
        const teamIdx = room.players.size;
        const team: ServerPlayer['team'] =
          room.mode === 'coop_boss' || room.mode === 'libre'
            ? 'coop'
            : teamIdx % 2 === 0
              ? 'alpha'
              : 'beta';

        currentPlayer = {
          id: playerId,
          name,
          roomId: room.id,
          x: Number(msg.x) || 0,
          y: Number(msg.y) || 0,
          z: Number(msg.z) || 12,
          yaw: 0,
          animState: 'idle',
          hp: Number(msg.maxHp) || 300,
          maxHp: Number(msg.maxHp) || 300,
          rank: String(msg.rank || 'Aprendiz'),
          team,
          flying: false,
          mounted: false,
          appearance: (msg.appearance as Record<string, unknown>) || {},
          lastSpellAt: 0,
          ws,
        };
        room.players.set(playerId, currentPlayer);
        if (room.mode !== 'libre' && room.players.size >= 2) {
          room.status = 'en_curso';
        }

        ws.send(
          JSON.stringify({
            type: 'room:init',
            selfId: playerId,
            roomId: room.id,
            roomName: room.name,
            mode: room.mode,
            team,
            coopBossHp: room.coopBossHp,
            coopBossMaxHp: room.coopBossMaxHp,
            players: Array.from(room.players.values()).map(serializePlayer),
          }),
        );

        broadcastRoom(
          room,
          { type: 'player:joined', player: serializePlayer(currentPlayer) },
          playerId,
        );
        broadcastRoom(room, {
          type: 'chat:message',
          id: `sys_${Date.now()}`,
          sender: 'Oráculo del Servidor',
          text: `${name} ha entrado en ${room.name}.`,
          timestamp: Date.now(),
          system: true,
        });
      } else if (type === 'player:move' && currentPlayer) {
        const room = rooms.get(currentPlayer.roomId);
        if (!room) return;
        currentPlayer.x = THREEClamp(Number(msg.x) || 0, -240, 240);
        currentPlayer.y = THREEClamp(Number(msg.y) || 0, -20, 120);
        currentPlayer.z = THREEClamp(Number(msg.z) || 0, -240, 260);
        currentPlayer.yaw = Number(msg.yaw) || 0;
        currentPlayer.animState = String(msg.animState || 'idle');
        currentPlayer.flying = Boolean(msg.flying);
        currentPlayer.mounted = Boolean(msg.mounted);

        broadcastRoom(
          room,
          {
            type: 'player:moved',
            player: serializePlayer(currentPlayer),
          },
          currentPlayer.id,
        );
      } else if (type === 'spell:cast' && currentPlayer) {
        const room = rooms.get(currentPlayer.roomId);
        if (!room) return;
        const now = Date.now();
        if (now - currentPlayer.lastSpellAt < 180) return; // Authoritative rate limit
        currentPlayer.lastSpellAt = now;

        const schoolId = String(msg.schoolId || 'arcana');
        const spellId = String(msg.spellId || 'arcana_1');
        const ox = Number(msg.ox) || currentPlayer.x;
        const oy = Number(msg.oy) || currentPlayer.y + 1.3;
        const oz = Number(msg.oz) || currentPlayer.z;
        const dx = Number(msg.dx) || 0;
        const dy = Number(msg.dy) || 0;
        const dz = Number(msg.dz) || -1;

        broadcastRoom(
          room,
          {
            type: 'spell:casted',
            casterId: currentPlayer.id,
            spellId,
            schoolId,
            ox,
            oy,
            oz,
            dx,
            dy,
            dz,
          },
          currentPlayer.id,
        );

        // Authoritative PvP proximity hit validation for PvP modes
        if (['1v1', '2v2', '5v5', 'torneo'].includes(room.mode)) {
          for (const target of room.players.values()) {
            if (target.id === currentPlayer.id || target.team === currentPlayer.team) continue;
            const dist = Math.hypot(target.x - (ox + dx * 6), target.z - (oz + dz * 6));
            if (dist < 4.5) {
              const serverDmg = 28; // Server-validated base spell hit
              target.hp = Math.max(0, target.hp - serverDmg);
              broadcastRoom(room, {
                type: 'combat:damage',
                targetId: target.id,
                attackerId: currentPlayer.id,
                damage: serverDmg,
                hp: target.hp,
              });
              if (target.hp <= 0) {
                target.hp = target.maxHp;
                broadcastRoom(room, {
                  type: 'chat:message',
                  id: `k_${Date.now()}`,
                  sender: 'Árbitro de Arena',
                  text: `¡${currentPlayer.name} ha vencido a ${target.name} en duelo!`,
                  timestamp: Date.now(),
                  system: true,
                });
              }
            }
          }
        }
      } else if (type === 'boss:damage' && currentPlayer) {
        const room = rooms.get(currentPlayer.roomId);
        if (!room || room.mode !== 'coop_boss') return;
        const clamped = THREEClamp(Number(msg.damage) || 0, 0, 320);
        room.coopBossHp = Math.max(0, room.coopBossHp - clamped);
        if (room.coopBossHp === 0) {
          room.coopBossHp = room.coopBossMaxHp;
          broadcastRoom(room, {
            type: 'chat:message',
            id: `boss_${Date.now()}`,
            sender: 'Crónica Mundial',
            text: `¡${currentPlayer.name} y su escuadrón han derrotado al Jefe Cooperativo!`,
            timestamp: Date.now(),
            system: true,
          });
        }
        broadcastRoom(room, {
          type: 'boss:sync',
          coopBossHp: room.coopBossHp,
          coopBossMaxHp: room.coopBossMaxHp,
        });
      } else if (type === 'grimoire:cast_absolute' && currentPlayer) {
        const room = rooms.get(currentPlayer.roomId);
        if (!room) return;
        const now = Date.now();
        if (now - currentPlayer.lastSpellAt < 180) return;
        currentPlayer.lastSpellAt = now;

        const isCompetitive = ['1v1', '2v2', '5v5', 'torneo'].includes(room.mode);
        // Strip creative excesses in competitive rooms
        const safeForm = String(msg.visualForm || 'energy_sphere');
        const safeColor = String(msg.primaryColor || '#38bdf8');
        const safeSecondary = String(msg.secondaryColor || '#a855f7');
        const safeName = moderateText(String(msg.spellName || 'Hechizo Absoluto'));

        broadcastRoom(
          room,
          {
            type: 'grimoire:casted_absolute',
            casterId: currentPlayer.id,
            spellName: safeName,
            visualForm: safeForm,
            primaryColor: safeColor,
            secondaryColor: safeSecondary,
            ox: Number(msg.ox) || currentPlayer.x,
            oy: Number(msg.oy) || currentPlayer.y + 1.3,
            oz: Number(msg.oz) || currentPlayer.z,
            dx: Number(msg.dx) || 0,
            dy: Number(msg.dy) || 0,
            dz: Number(msg.dz) || -1,
            size: isCompetitive ? THREEClamp(Number(msg.size) || 1.6, 0.5, 2.5) : THREEClamp(Number(msg.size) || 2, 0.5, 6),
          },
          currentPlayer.id,
        );
      } else if (type === 'grimoire:share' && currentPlayer) {
        const room = rooms.get(currentPlayer.roomId);
        if (!room) return;
        const spellName = moderateText(String(msg.spellName || 'Nuevo Hechizo'));
        broadcastRoom(room, {
          type: 'chat:message',
          id: `grm_${Date.now()}`,
          sender: 'Grimorio Compartido',
          text: `${currentPlayer.name} ha publicado "${spellName}" en el Grimorio Compartido.`,
          timestamp: Date.now(),
          system: true,
        });
      } else if (type === 'chat:send' && currentPlayer) {
        const room = rooms.get(currentPlayer.roomId);
        if (!room) return;
        const clean = moderateText(String(msg.text || ''));
        if (!clean) return;
        broadcastRoom(room, {
          type: 'chat:message',
          id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          sender: currentPlayer.name,
          rank: currentPlayer.rank,
          text: clean,
          timestamp: Date.now(),
        });
      }
    });

    ws.on('close', () => {
      if (currentPlayer) {
        const room = rooms.get(currentPlayer.roomId);
        if (room) {
          room.players.delete(currentPlayer.id);
          broadcastRoom(room, { type: 'player:left', playerId: currentPlayer.id });
        }
      }
    });
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Arcane Wars server listening on http://0.0.0.0:${PORT}`);
  });
}

function THREEClamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

startServer().catch((e) => {
  console.error('Server failed to start:', e);
  process.exit(1);
});
