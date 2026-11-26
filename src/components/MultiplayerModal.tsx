import React, { useEffect, useState } from 'react';
import { Crown, Lock, MessageSquare, Plus, RefreshCw, Send, Users, X } from 'lucide-react';
import { MultiplayerClient } from '../network/MultiplayerClient';
import {
  ChatMessage,
  LeaderboardEntry,
  MultiplayerMode,
  MultiplayerRoom,
  RemotePlayerState,
} from '../types/game';

interface MultiplayerModalProps {
  mpClient: MultiplayerClient;
  mpConnected: boolean;
  currentRoomId: string;
  currentRoomName: string;
  remotePlayers: RemotePlayerState[];
  chatMessages: ChatMessage[];
  onJoinRoom: (roomId: string) => void;
  onAuthSuccess: (username: string, loadedSave: unknown | null) => void;
  onClose: () => void;
}

export const MultiplayerModal: React.FC<MultiplayerModalProps> = ({
  mpClient,
  mpConnected,
  currentRoomId,
  currentRoomName,
  remotePlayers,
  chatMessages,
  onJoinRoom,
  onAuthSuccess,
  onClose,
}) => {
  const [tab, setTab] = useState<'rooms' | 'chat' | 'account' | 'leaderboard'>('rooms');
  const [rooms, setRooms] = useState<MultiplayerRoom[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomMode, setNewRoomMode] = useState<MultiplayerMode>('1v1');
  const [isPrivate, setIsPrivate] = useState(false);
  const [createdInvite, setCreatedInvite] = useState('');
  const [chatText, setChatText] = useState('');

  // Auth form
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authMsg, setAuthMsg] = useState('');

  const refreshRooms = async () => {
    const list = await mpClient.fetchRooms();
    setRooms(list);
  };

  const refreshBoard = async () => {
    const list = await mpClient.fetchLeaderboard();
    setLeaderboard(list);
  };

  useEffect(() => {
    refreshRooms();
    refreshBoard();
  }, []);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await mpClient.createRoom(newRoomName || 'Sala Arcana', newRoomMode, isPrivate);
      if (created.inviteCode) setCreatedInvite(created.inviteCode);
      await refreshRooms();
      onJoinRoom(created.id);
      setNewRoomName('');
    } catch (err) {
      setAuthMsg((err as Error).message);
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthMsg('');
    try {
      const res =
        authMode === 'register'
          ? await mpClient.register(username, password)
          : await mpClient.login(username, password);
      onAuthSuccess(res.username, res.saveData);
      setAuthMsg(`Conectado como ${res.username}. Progreso sincronizado con el servidor.`);
    } catch (err) {
      setAuthMsg((err as Error).message);
    }
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    mpClient.sendChat(chatText);
    setChatText('');
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-5xl h-[86vh] rounded-xl bg-[#0a0f1f] border border-purple-500/45 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#0d1428]">
          <div className="flex items-center gap-3">
            <Users className="w-5 h-5 text-purple-400" />
            <div>
              <h2 className="font-display font-bold text-lg text-purple-200 tracking-wide">
                Multijugador Online · Servidor Autoritativo
              </h2>
              <div className="text-[11px] text-slate-400">
                Estado: <span className={mpConnected ? 'text-emerald-400' : 'text-amber-400'}>
                  {mpConnected ? `Conectado en ${currentRoomName}` : 'Reconectando...'}
                </span> · Jugadores en sala: {remotePlayers.length}
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-800 bg-[#0b1124] text-xs font-semibold">
          {[
            { id: 'rooms', label: 'Salas, Duelos y Jefes Co-op', icon: Users },
            { id: 'chat', label: 'Chat Moderado y Jugadores', icon: MessageSquare },
            { id: 'account', label: 'Cuenta y Guardado Cloud', icon: Lock },
            { id: 'leaderboard', label: 'Clasificación Global', icon: Crown },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id as typeof tab)}
                className={`px-4 py-3 flex items-center gap-1.5 border-b-2 cursor-pointer ${
                  tab === t.id
                    ? 'border-purple-400 text-purple-300 bg-[#111936]'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto arcane-scroll p-5">
          {tab === 'rooms' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
              {/* Create Room */}
              <form
                onSubmit={handleCreateRoom}
                className="md:col-span-5 p-4 rounded-xl bg-[#0d1428] border border-slate-800 space-y-3 h-fit"
              >
                <h3 className="font-display font-bold text-sm text-amber-300 flex items-center gap-1.5">
                  <Plus className="w-4 h-4" /> Crear Nueva Sala
                </h3>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Nombre de la Sala</label>
                  <input
                    value={newRoomName}
                    onChange={(e) => setNewRoomName(e.target.value)}
                    placeholder="Duelo de Archimagos"
                    className="w-full px-3 py-2 rounded bg-slate-900 border border-slate-700 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Modo de Juego</label>
                  <select
                    value={newRoomMode}
                    onChange={(e) => setNewRoomMode(e.target.value as MultiplayerMode)}
                    className="w-full px-3 py-2 rounded bg-slate-900 border border-slate-700 text-xs text-white"
                  >
                    <option value="libre">Mundo Libre Compartido</option>
                    <option value="1v1">Duelo 1 contra 1</option>
                    <option value="2v2">Batalla 2 contra 2</option>
                    <option value="5v5">Guerra 5 contra 5</option>
                    <option value="coop_boss">Cooperativo contra Jefes</option>
                    <option value="torneo">Torneo de la Academia</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPrivate}
                    onChange={(e) => setIsPrivate(e.target.checked)}
                    className="accent-purple-400"
                  />
                  Partida Privada (con código de invitación)
                </label>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-gradient-to-r from-purple-500 to-indigo-500 text-white font-bold text-xs cursor-pointer"
                >
                  Crear y Unirse
                </button>
                {createdInvite && (
                  <div className="p-2 rounded bg-emerald-950/60 border border-emerald-500/40 text-xs text-emerald-200 font-mono-num">
                    Código de invitación: {createdInvite}
                  </div>
                )}
              </form>

              {/* Rooms List */}
              <div className="md:col-span-7 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-sm text-sky-300">Salas Activas</h3>
                  <button
                    onClick={refreshRooms}
                    className="flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" /> Actualizar
                  </button>
                </div>
                {rooms.map((r) => {
                  const isCurrent = r.id === currentRoomId;
                  return (
                    <div
                      key={r.id}
                      className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                        isCurrent ? 'bg-[#141d3d] border-purple-400' : 'bg-[#0d1428] border-slate-800'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-white">{r.name}</span>
                          <span className="px-2 py-0.5 rounded bg-slate-800 text-[10px] uppercase text-amber-300">
                            {r.mode}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Anfitrión: {r.hostName} · Jugadores: {r.playersCount}/{r.maxPlayers} · {r.status}
                        </div>
                      </div>
                      <button
                        disabled={isCurrent}
                        onClick={() => onJoinRoom(r.id)}
                        className={`px-3.5 py-1.5 rounded text-xs font-bold cursor-pointer disabled:opacity-50 ${
                          isCurrent ? 'bg-emerald-500/20 text-emerald-300' : 'bg-purple-500 hover:bg-purple-400 text-white'
                        }`}
                      >
                        {isCurrent ? 'Conectado' : 'Unirse'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'chat' && (
            <div className="h-full grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-4 p-3.5 rounded-xl bg-[#0d1428] border border-slate-800 space-y-2">
                <div className="text-xs font-bold text-sky-300 uppercase tracking-wider">
                  Hechiceros en la Sala ({remotePlayers.length})
                </div>
                {remotePlayers.map((p) => (
                  <div key={p.id} className="p-2 rounded bg-slate-900/90 border border-slate-800 flex justify-between text-xs">
                    <span className="text-slate-100 font-medium">{p.name}</span>
                    <span className="text-amber-300">{p.rank}</span>
                  </div>
                ))}
              </div>

              <div className="md:col-span-8 flex flex-col rounded-xl bg-[#0d1428] border border-slate-800 overflow-hidden h-[56vh]">
                <div className="flex-1 overflow-y-auto arcane-scroll p-3 space-y-2 text-xs">
                  {chatMessages.length === 0 ? (
                    <div className="text-slate-500 text-center py-8">
                      El canal está silencioso. Saluda a otros hechiceros de la sala.
                    </div>
                  ) : (
                    chatMessages.map((m) => (
                      <div key={m.id} className={m.system ? 'text-amber-300/90 italic' : 'text-slate-200'}>
                        <span className="font-bold text-sky-300">{m.sender}</span>
                        {m.rank && <span className="text-[10px] text-purple-300 ml-1">[{m.rank}]</span>}
                        <span className="text-slate-400">: </span>
                        <span>{m.text}</span>
                      </div>
                    ))
                  )}
                </div>
                <form onSubmit={handleSendChat} className="p-2.5 border-t border-slate-800 flex gap-2">
                  <input
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    placeholder="Escribe un mensaje (chat moderado)..."
                    className="flex-1 px-3 py-2 rounded bg-slate-900 border border-slate-700 text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" /> Enviar
                  </button>
                </form>
              </div>
            </div>
          )}

          {tab === 'account' && (
            <div className="max-w-md mx-auto p-5 rounded-xl bg-[#0d1428] border border-slate-800 space-y-4">
              <div className="flex gap-2">
                <button
                  onClick={() => setAuthMode('login')}
                  className={`flex-1 py-2 rounded text-xs font-bold cursor-pointer ${
                    authMode === 'login' ? 'bg-sky-500 text-slate-950' : 'bg-slate-900 text-slate-300'
                  }`}
                >
                  Iniciar Sesión
                </button>
                <button
                  onClick={() => setAuthMode('register')}
                  className={`flex-1 py-2 rounded text-xs font-bold cursor-pointer ${
                    authMode === 'register' ? 'bg-sky-500 text-slate-950' : 'bg-slate-900 text-slate-300'
                  }`}
                >
                  Crear Cuenta
                </button>
              </div>
              <form onSubmit={handleAuth} className="space-y-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Nombre de Usuario</label>
                  <input
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Archimago99"
                    className="w-full px-3 py-2 rounded bg-slate-900 border border-slate-700 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Contraseña</label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full px-3 py-2 rounded bg-slate-900 border border-slate-700 text-xs text-white"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer"
                >
                  {authMode === 'login' ? 'Entrar y Cargar Guardado' : 'Registrar Cuenta'}
                </button>
              </form>
              {authMsg && <div className="text-xs text-sky-300">{authMsg}</div>}
              <div className="text-[11px] text-slate-400">
                Cuenta actual: <span className="text-amber-300">{mpClient.isGuest ? 'Invitado Local' : mpClient.username}</span>
              </div>
            </div>
          )}

          {tab === 'leaderboard' && (
            <div className="space-y-2">
              <div className="flex justify-between items-center mb-3">
                <h3 className="font-display font-bold text-sm text-amber-300">Salón de la Fama de Aethelgard</h3>
                <button
                  onClick={refreshBoard}
                  className="px-3 py-1 rounded bg-slate-800 text-xs text-slate-200 cursor-pointer"
                >
                  Actualizar
                </button>
              </div>
              {leaderboard.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-xl">
                  Crea una cuenta en la pestaña Cuenta y guarda tu progreso para aparecer en la clasificación global.
                </div>
              ) : (
                leaderboard.map((row, i) => (
                  <div
                    key={row.username}
                    className="p-3 rounded-lg bg-[#0d1428] border border-slate-800 flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono-num font-bold text-amber-400 w-6">#{i + 1}</span>
                      <div>
                        <div className="font-semibold text-white">{row.characterName}</div>
                        <div className="text-[10px] text-slate-400">@{row.username} · {row.rank}</div>
                      </div>
                    </div>
                    <div className="flex gap-4 font-mono-num text-sky-300">
                      <span>Nv.{row.level}</span>
                      <span>Poder {row.arcanePower}</span>
                      <span>PvP {row.pvpWins}</span>
                      <span>Jefes {row.bossesSlain}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
