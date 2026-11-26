import {
  AbsoluteSpellBlueprint,
  CharacterAppearance,
  ChatMessage,
  LeaderboardEntry,
  MultiplayerMode,
  MultiplayerRoom,
  PlayerSaveData,
  RemotePlayerState,
  RuneStroke,
  SharedGrimoireSpell,
} from '../types/game';

export interface MpCallbacks {
  onStatusChange: (connected: boolean, roomName: string, roomMode: MultiplayerMode) => void;
  onPlayersSync: (players: RemotePlayerState[], selfId: string | null) => void;
  onRemoteSpell: (
    schoolId: string,
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
  ) => void;
  onRemoteAbsoluteSpell?: (payload: {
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
  }) => void;
  onChatMessage: (msg: ChatMessage) => void;
  onCoopBossSync: (hp: number, maxHp: number) => void;
  onCombatDamage: (damage: number) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private token: string | null = null;
  public username: string | null = null;
  public isGuest = true;
  public selfId: string | null = null;
  public currentRoomId = 'aethelgard_1';
  public currentRoomName = 'Reino Público: Academia Aethelgard #1';
  public currentMode: MultiplayerMode = 'libre';
  private callbacks: MpCallbacks;
  private reconnectTimer: number | null = null;
  private destroyed = false;

  constructor(callbacks: MpCallbacks) {
    this.callbacks = callbacks;
  }

  public getToken(): string | null {
    return this.token;
  }

  public async register(username: string, password: string) {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Error al registrar');
    this.token = data.token;
    this.username = data.username;
    this.isGuest = false;
    return data as { token: string; username: string; saveData: PlayerSaveData | null };
  }

  public async login(username: string, password: string) {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Error al iniciar sesión');
    this.token = data.token;
    this.username = data.username;
    this.isGuest = false;
    return data as { token: string; username: string; saveData: PlayerSaveData | null };
  }

  public async ensureGuest(name: string) {
    if (this.token) return;
    try {
      const res = await fetch('/api/auth/guest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      if (res.ok) {
        const data = await res.json();
        this.token = data.token;
        this.username = data.username;
        this.isGuest = true;
      }
    } catch {
      // Offline fallback allowed gracefully
    }
  }

  public async saveProgress(saveData: PlayerSaveData): Promise<boolean> {
    if (!this.token || this.isGuest) return false;
    try {
      const res = await fetch('/api/save', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.token}`,
        },
        body: JSON.stringify({ saveData }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  public async fetchRooms(): Promise<MultiplayerRoom[]> {
    const res = await fetch('/api/rooms');
    if (!res.ok) return [];
    const data = await res.json();
    return data.rooms || [];
  }

  public async createRoom(name: string, mode: MultiplayerMode, isPrivate: boolean) {
    const res = await fetch('/api/rooms', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
      },
      body: JSON.stringify({ name, mode, isPrivate, hostName: this.username || 'Hechicero' }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'No se pudo crear la sala');
    return data.room as MultiplayerRoom & { inviteCode?: string };
  }

  public async fetchLeaderboard(): Promise<LeaderboardEntry[]> {
    const res = await fetch('/api/leaderboard');
    if (!res.ok) return [];
    const data = await res.json();
    return data.leaderboard || [];
  }

  public connectAndJoin(
    roomId: string,
    appearance: CharacterAppearance,
    rank: string,
    maxHp: number,
  ) {
    this.currentRoomId = roomId;
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    this.ws = ws;
    const remoteMap = new Map<string, RemotePlayerState>();

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          type: 'room:join',
          roomId,
          token: this.token,
          name: appearance.name || this.username || 'Hechicero',
          rank,
          maxHp,
          appearance,
        }),
      );
    };

    ws.onmessage = (ev) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      const t = String(msg.type || '');
      if (t === 'room:init') {
        this.selfId = String(msg.selfId || '');
        this.currentRoomId = String(msg.roomId || roomId);
        this.currentRoomName = String(msg.roomName || roomId);
        this.currentMode = (msg.mode as MultiplayerMode) || 'libre';
        remoteMap.clear();
        const list = (msg.players as RemotePlayerState[]) || [];
        list.forEach((p) => remoteMap.set(p.id, p));
        this.callbacks.onStatusChange(true, this.currentRoomName, this.currentMode);
        this.callbacks.onPlayersSync(Array.from(remoteMap.values()), this.selfId);
        if (Number(msg.coopBossMaxHp) > 0) {
          this.callbacks.onCoopBossSync(Number(msg.coopBossHp), Number(msg.coopBossMaxHp));
        }
      } else if (t === 'player:joined') {
        const p = msg.player as RemotePlayerState;
        if (p && !remoteMap.has(p.id)) {
          remoteMap.set(p.id, p);
          this.callbacks.onPlayersSync(Array.from(remoteMap.values()), this.selfId);
        }
      } else if (t === 'player:moved') {
        const p = msg.player as RemotePlayerState;
        if (p) {
          remoteMap.set(p.id, p);
          this.callbacks.onPlayersSync(Array.from(remoteMap.values()), this.selfId);
        }
      } else if (t === 'player:left') {
        const pid = String(msg.playerId || '');
        if (remoteMap.delete(pid)) {
          this.callbacks.onPlayersSync(Array.from(remoteMap.values()), this.selfId);
        }
      } else if (t === 'spell:casted') {
        this.callbacks.onRemoteSpell(
          String(msg.schoolId || 'arcana'),
          Number(msg.ox) || 0,
          Number(msg.oy) || 1.2,
          Number(msg.oz) || 0,
          Number(msg.dx) || 0,
          Number(msg.dy) || 0,
          Number(msg.dz) || -1,
        );
      } else if (t === 'grimoire:casted_absolute') {
        this.callbacks.onRemoteAbsoluteSpell?.({
          spellName: String(msg.spellName || 'Conjuro'),
          visualForm: String(msg.visualForm || 'energy_sphere'),
          primaryColor: String(msg.primaryColor || '#38bdf8'),
          secondaryColor: String(msg.secondaryColor || '#a855f7'),
          ox: Number(msg.ox) || 0,
          oy: Number(msg.oy) || 1.2,
          oz: Number(msg.oz) || 0,
          dx: Number(msg.dx) || 0,
          dy: Number(msg.dy) || 0,
          dz: Number(msg.dz) || -1,
          size: Number(msg.size) || 2,
        });
      } else if (t === 'chat:message') {
        this.callbacks.onChatMessage({
          id: String(msg.id || Date.now()),
          sender: String(msg.sender || 'Sistema'),
          rank: msg.rank ? String(msg.rank) : undefined,
          text: String(msg.text || ''),
          timestamp: Number(msg.timestamp) || Date.now(),
          system: Boolean(msg.system),
        });
      } else if (t === 'boss:sync') {
        this.callbacks.onCoopBossSync(Number(msg.coopBossHp) || 0, Number(msg.coopBossMaxHp) || 1);
      } else if (t === 'combat:damage') {
        if (String(msg.targetId) === this.selfId) {
          this.callbacks.onCombatDamage(Number(msg.damage) || 0);
        }
      }
    };

    ws.onclose = () => {
      this.callbacks.onStatusChange(false, this.currentRoomName, this.currentMode);
      if (!this.destroyed) {
        if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = window.setTimeout(() => {
          if (!this.destroyed) {
            this.connectAndJoin(this.currentRoomId, appearance, rank, maxHp);
          }
        }, 4000);
      }
    };
  }

  public sendMove(
    x: number,
    y: number,
    z: number,
    yaw: number,
    animState: string,
    flying: boolean,
    mounted: boolean,
  ) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({ type: 'player:move', x, y, z, yaw, animState, flying, mounted }),
      );
    }
  }

  public sendSpellCast(
    spellId: string,
    schoolId: string,
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
  ) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({ type: 'spell:cast', spellId, schoolId, ox, oy, oz, dx, dy, dz }),
      );
    }
  }

  public sendChat(text: string) {
    if (this.ws?.readyState === WebSocket.OPEN && text.trim()) {
      this.ws.send(JSON.stringify({ type: 'chat:send', text }));
    }
  }

  public sendAbsoluteSpellCast(
    bp: AbsoluteSpellBlueprint,
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
  ) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'grimoire:cast_absolute',
          spellName: bp.name,
          visualForm: bp.visualForm,
          primaryColor: bp.primaryColor,
          secondaryColor: bp.secondaryColor,
          size: bp.size,
          ox,
          oy,
          oz,
          dx,
          dy,
          dz,
        }),
      );
    }
  }

  public async interpretGrimoireSpell(
    prompt: string,
    creativeMode: boolean,
    authorName: string,
    runeStrokes: RuneStroke[],
  ): Promise<{
    blueprint: AbsoluteSpellBlueprint;
    source: 'gemini' | 'semantic_parser' | 'gemini_error';
    warning?: string;
    error?: string;
  }> {
    const res = await fetch('/api/grimoire/interpret', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, creativeMode, authorName, runeStrokes }),
    });
    const data = await res.json();
    if (!res.ok) {
      if (data.fallbackBlueprint) {
        return {
          blueprint: data.fallbackBlueprint,
          source: 'gemini_error',
          error: data.error || 'Error de Gemini IA',
        };
      }
      throw new Error(data.error || 'No se pudo interpretar el hechizo.');
    }
    return data;
  }

  public async refineGrimoireSpell(
    blueprint: AbsoluteSpellBlueprint,
    instruction: string,
    creativeMode: boolean,
  ): Promise<{
    blueprint: AbsoluteSpellBlueprint;
    summary: string;
    source: 'gemini' | 'semantic_parser' | 'gemini_error';
    error?: string;
  }> {
    const res = await fetch('/api/grimoire/refine', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ blueprint, instruction, creativeMode }),
    });
    const data = await res.json();
    if (!res.ok) {
      if (data.fallbackBlueprint) {
        return {
          blueprint: data.fallbackBlueprint,
          summary: data.fallbackSummary || 'Ajuste aplicado localmente.',
          source: 'gemini_error',
          error: data.error || 'Error de Gemini IA',
        };
      }
      throw new Error(data.error || 'No se pudo refinar el hechizo.');
    }
    return data;
  }

  public async fetchSharedGrimoire(): Promise<SharedGrimoireSpell[]> {
    const res = await fetch('/api/grimoire/shared');
    if (!res.ok) return [];
    const data = await res.json();
    return data.shared || [];
  }

  public async shareGrimoireSpell(blueprint: AbsoluteSpellBlueprint): Promise<SharedGrimoireSpell> {
    const res = await fetch('/api/grimoire/share', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
      },
      body: JSON.stringify({ blueprint, author: this.username || blueprint.createdBy }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'No se pudo compartir el hechizo.');
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'grimoire:share', spellName: blueprint.name }));
    }
    return data.sharedEntry as SharedGrimoireSpell;
  }

  public dispose() {
    this.destroyed = true;
    if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
    this.ws?.close();
  }
}
