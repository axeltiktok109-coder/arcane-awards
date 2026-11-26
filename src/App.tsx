import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { audioEngine } from './audio/AudioEngine';
import { AbsoluteGrimoireModal } from './components/AbsoluteGrimoireModal';
import { CharacterStudioModal } from './components/CharacterStudioModal';
import { GameHUD } from './components/GameHUD';
import { GrimoireAndLabModal } from './components/GrimoireAndLabModal';
import { MultiplayerModal } from './components/MultiplayerModal';
import {
  DialogueModal,
  PhotoModeOverlay,
  SettingsModal,
} from './components/OverlaysAndModals';
import { TitleScreen } from './components/TitleScreen';
import { WorldAndAcademyModal } from './components/WorldAndAcademyModal';
import { getRankForLevel, MAGIC_SCHOOLS } from './data/magicData';
import {
  ALCHEMY_RECIPES,
  createDefaultSaveData,
  groundHeightAt,
  ITEMS_CATALOG,
  PETS_CATALOG,
  WORLD_QUESTS,
} from './data/worldData';
import { GameEngine } from './engine/GameEngine';
import { evolveAbsoluteBlueprint } from './engine/spellBlueprintValidator';
import { MultiplayerClient } from './network/MultiplayerClient';
import {
  AbsoluteSpellBlueprint,
  CharacterAppearance,
  ChatMessage,
  DamageNumberEvent,
  DEFAULT_POST_FX,
  FactionId,
  GraphicsQuality,
  HousingStructure,
  MultiplayerMode,
  PlayerSaveData,
  PostFxSettings,
  RemotePlayerState,
  SeasonType,
  SpellDef,
  WeatherType,
  WorldHudSnapshot,
} from './types/game';

type ActiveModal =
  | null
  | 'character'
  | 'grimoire'
  | 'absolute_grimoire'
  | 'fusion'
  | 'inventory'
  | 'academy'
  | 'housing'
  | 'multiplayer'
  | 'settings'
  | 'photo';

const LOCAL_SAVE_KEY = 'arcane_wars_save_v1';

function loadInitialSave(): PlayerSaveData {
  try {
    const raw = localStorage.getItem(LOCAL_SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PlayerSaveData;
      if (parsed && parsed.appearance && parsed.stats) {
        return { ...createDefaultSaveData(), ...parsed };
      }
    }
  } catch {
    // ignore corrupt local cache
  }
  return createDefaultSaveData();
}

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const mpRef = useRef<MultiplayerClient | null>(null);

  const [save, setSave] = useState<PlayerSaveData>(() => loadInitialSave());
  const saveRef = useRef(save);
  saveRef.current = save;

  const [screen, setScreen] = useState<'title' | 'playing'>('title');
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [dialogueNpcId, setDialogueNpcId] = useState<string | null>(null);
  const [zenMode, setZenMode] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.45);
  const [toast, setToast] = useState<string | null>(null);
  const [defeatedOverlay, setDefeatedOverlay] = useState(false);

  // Environment & graphics
  const [quality, setQuality] = useState<GraphicsQuality>('alto');
  const [postFx, setPostFx] = useState<PostFxSettings>(() => ({ ...DEFAULT_POST_FX }));
  const [weather, setWeather] = useState<WeatherType>('despejado');
  const [season, setSeason] = useState<SeasonType>('primavera');
  const [timeOfDay, setTimeOfDay] = useState(14.5);
  const [autoCycleTime, setAutoCycleTime] = useState(true);

  // Live HUD & Multiplayer state
  const [hud, setHud] = useState<WorldHudSnapshot>({
    hp: save.stats.hp,
    maxHp: save.stats.maxHp,
    mana: save.stats.mana,
    maxMana: save.stats.maxMana,
    stamina: save.stats.stamina,
    maxStamina: save.stats.maxStamina,
    ultimateCharge: save.stats.ultimateCharge,
    playerX: 0,
    playerY: 0,
    playerZ: 12,
    playerYaw: 0,
    flying: false,
    mounted: false,
    shielding: false,
    perspective: 'third',
    biomeName: 'Academia Arcana de Aethelgard',
    timeOfDay: 14.5,
    weather: 'despejado',
    season: 'primavera',
    fps: 60,
    cooldowns: {},
    lockedTarget: null,
    nearbyPrompt: null,
    activeBoss: null,
    minimapEntities: [],
  });
  const [damageNumbers, setDamageNumbers] = useState<DamageNumberEvent[]>([]);

  const [mpConnected, setMpConnected] = useState(false);
  const [mpRoomName, setMpRoomName] = useState('Reino Público: Academia Aethelgard #1');
  const [mpRoomId, setMpRoomId] = useState('aethelgard_1');
  const [mpRoomMode, setMpRoomMode] = useState<MultiplayerMode>('libre');
  const [remotePlayers, setRemotePlayers] = useState<RemotePlayerState[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const isCompetitiveRoom = ['1v1', '2v2', '5v5', 'torneo'].includes(mpRoomMode);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3400);
  }, []);

  // Derived RPG stats from equipment, skills, pets & masteries
  const derivedBonuses = useMemo(() => {
    let bonusMaxHp = 0;
    let bonusMaxMana = 0;
    let magicFlat = 0;
    let magicMult = 1.0;
    let cdMult = 1.0;

    const eqIds = Object.values(save.equippedItems).filter(Boolean);
    eqIds.forEach((id) => {
      const it = ITEMS_CATALOG[id];
      if (it) magicFlat += it.magicBonus;
    });
    if (save.activePetId) {
      const pet = PETS_CATALOG.find((p) => p.id === save.activePetId);
      if (pet) magicFlat += pet.bonusMagic;
    }
    if (save.stats.unlockedSkills.includes('sk_power_1')) magicMult += 0.15;
    if (save.stats.unlockedSkills.includes('sk_mana_1')) bonusMaxMana += 60;
    if (save.stats.unlockedSkills.includes('sk_cd_1')) cdMult *= 0.82;
    if (save.stats.unlockedSkills.includes('sk_vital_1')) bonusMaxHp += 120;

    const totalMastery = Object.values(save.learnedSchools).reduce((a, b) => a + b, 0);
    const maxHp = 260 + save.stats.level * 28 + bonusMaxHp;
    const maxMana = 190 + save.stats.level * 18 + bonusMaxMana;
    const arcanePower = Math.round(95 + save.stats.level * 22 + magicFlat * 2 + totalMastery * 8);

    return {
      maxHp,
      maxMana,
      arcanePower,
      magicPowerBonus: (magicMult + magicFlat * 0.012 + totalMastery * 0.015),
      cooldownMult: cdMult,
    };
  }, [save.equippedItems, save.activePetId, save.stats.unlockedSkills, save.stats.level, save.learnedSchools]);

  // Persist save locally + cloud (strip transient blob: customGlbUrl)
  const persistSave = useCallback((nextSave: PlayerSaveData) => {
    const cleanSave: PlayerSaveData =
      nextSave.appearance.customGlbUrl?.startsWith('blob:')
        ? {
            ...nextSave,
            appearance: { ...nextSave.appearance, customGlbUrl: undefined },
          }
        : nextSave;
    try {
      localStorage.setItem(LOCAL_SAVE_KEY, JSON.stringify(cleanSave));
    } catch {
      // ignore storage quota errors
    }
    mpRef.current?.saveProgress(cleanSave);
  }, []);

  // Grant XP, Gold & Quest updates
  const handleGainReward = useCallback(
    (xpGain: number, goldGain: number, isBoss: boolean, enemyId: string) => {
      setSave((prev) => {
        let xp = prev.stats.xp + xpGain;
        let level = prev.stats.level;
        let xpToNext = prev.stats.xpToNext;
        let skillPoints = prev.stats.skillPoints;
        let leveledUp = false;

        while (xp >= xpToNext) {
          xp -= xpToNext;
          level += 1;
          xpToNext = Math.round(xpToNext * 1.28);
          skillPoints += 1;
          leveledUp = true;
        }
        const rank = getRankForLevel(level);
        if (leveledUp) {
          audioEngine.playLevelUp();
          showToast(`¡Subiste a Nivel ${level} (${rank})! +1 Punto de Habilidad`);
        }

        const quests = prev.quests.map((qp) => {
          const def = WORLD_QUESTS.find((q) => q.id === qp.questId);
          if (!def || qp.completed || def.objectiveType !== 'kill') return qp;
          if (def.targetId !== 'any' && def.targetId !== enemyId) return qp;
          const nextCur = qp.current + 1;
          const done = nextCur >= def.targetCount;
          if (done) showToast(`Misión lista para reclamar: ${def.title}`);
          return { ...qp, current: nextCur, completed: done };
        });

        // Boss drops dragon scale or crystal
        const nextInv = [...prev.inventory];
        const addLoot = (itemId: string, qty: number) => {
          const ex = nextInv.find((i) => i.itemId === itemId);
          if (ex) ex.quantity += qty;
          else nextInv.push({ itemId, quantity: qty });
        };
        if (isBoss) addLoot('escama_dragon', 1);
        else if (Math.random() < 0.65) addLoot('cristal_eter', 1);

        const next: PlayerSaveData = {
          ...prev,
          stats: {
            ...prev.stats,
            level,
            xp,
            xpToNext,
            rank,
            skillPoints,
            gold: prev.stats.gold + goldGain,
            kills: prev.stats.kills + 1,
            bossesSlain: prev.stats.bossesSlain + (isBoss ? 1 : 0),
          },
          inventory: nextInv,
          quests,
        };
        persistSave(next);
        return next;
      });
    },
    [persistSave, showToast],
  );

  // Initialize Three.js Engine + Authoritative WebSocket Client once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const mp = new MultiplayerClient({
      onStatusChange: (connected, roomName, roomMode) => {
        setMpConnected(connected);
        setMpRoomName(roomName);
        setMpRoomMode(roomMode);
      },
      onPlayersSync: (players, selfId) => {
        setRemotePlayers(players);
        engineRef.current?.syncRemotePlayers(players, selfId);
      },
      onRemoteSpell: (schoolId, ox, oy, oz, dx, dy, dz) => {
        engineRef.current?.spawnRemoteSpellVisual(schoolId, ox, oy, oz, dx, dy, dz);
      },
      onRemoteAbsoluteSpell: (payload) => {
        engineRef.current?.spawnRemoteAbsoluteSpellVisual(payload);
      },
      onChatMessage: (msg) => {
        setChatMessages((prev) => [...prev.slice(-60), msg]);
      },
      onCoopBossSync: () => {},
      onCombatDamage: (dmg) => {
        showToast(`¡Recibiste ${dmg} de daño en duelo PvP!`);
      },
    });
    mpRef.current = mp;

    const engine = new GameEngine(container, saveRef.current.appearance, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onDamageNumber: (ev) => {
        setDamageNumbers((prev) => [...prev.slice(-14), ev]);
        window.setTimeout(() => {
          setDamageNumbers((prev) => prev.filter((item) => item.id !== ev.id));
        }, 720);
      },
      onPlayerGainReward: handleGainReward,
      onPlayerDamaged: () => {
        // Check defeat from next HUD update or engine
      },
      onSpellCastNotify: () => {
        setSave((prev) => {
          const quests = prev.quests.map((qp) => {
            const def = WORLD_QUESTS.find((q) => q.id === qp.questId);
            if (!def || qp.completed || def.objectiveType !== 'cast') return qp;
            const nextCur = qp.current + 1;
            const done = nextCur >= def.targetCount;
            if (done) showToast(`Misión completada: ${def.title}`);
            return { ...qp, current: nextCur, completed: done };
          });
          return {
            ...prev,
            stats: { ...prev.stats, spellsCast: prev.stats.spellsCast + 1 },
            quests,
          };
        });
      },
      onInteract: (prompt) => {
        if (prompt.type === 'npc') {
          setDialogueNpcId(prompt.id);
          engineRef.current?.setMode('paused');
        } else if (prompt.type === 'chest') {
          showToast('¡Cofre abierto! +150 Oro y +2 Cristales de Éter');
          setSave((prev) => {
            const nextInv = [...prev.inventory];
            const ex = nextInv.find((i) => i.itemId === 'cristal_eter');
            if (ex) ex.quantity += 2;
            else nextInv.push({ itemId: 'cristal_eter', quantity: 2 });
            const next = {
              ...prev,
              stats: { ...prev.stats, gold: prev.stats.gold + 150 },
              inventory: nextInv,
            };
            persistSave(next);
            return next;
          });
        }
      },
      onDiscoveredBiome: (biomeId, biomeName) => {
        setSave((prev) => {
          if (prev.discoveredBiomes.includes(biomeId)) return prev;
          showToast(`Nuevo Reino Descubierto: ${biomeName} (+50 XP)`);
          return {
            ...prev,
            discoveredBiomes: [...prev.discoveredBiomes, biomeId],
          };
        });
      },
      onAbsoluteSpellUsed: (spellId) => {
        setSave((prev) => {
          const existing = prev.absoluteSpells || [];
          let evolvedTitle: string | null = null;
          const nextAbs = existing.map((sp) => {
            if (sp.id !== spellId) return sp;
            const nextXp = sp.xp + 25;
            const threshold = sp.evolutionLevel * 80;
            if (nextXp >= threshold) {
              const ev = evolveAbsoluteBlueprint({ ...sp, xp: nextXp - threshold }, Boolean(prev.creativeMode));
              evolvedTitle = `${ev.name} (Evolución Nv.${ev.evolutionLevel})`;
              return ev;
            }
            return { ...sp, xp: nextXp };
          });
          if (evolvedTitle) showToast(`¡Tu conjuro evolucionó: ${evolvedTitle}!`);
          const next = {
            ...prev,
            absoluteSpells: nextAbs,
            stats: { ...prev.stats, spellsCast: prev.stats.spellsCast + 1 },
          };
          persistSave(next);
          return next;
        });
      },
      onPlaceRealityStructure: (st) => {
        setSave((prev) => {
          const list = prev.worldRealityStructures || [];
          const next = {
            ...prev,
            worldRealityStructures: [
              ...list,
              {
                id: `rst_${Date.now()}`,
                ...st,
              },
            ],
          };
          persistSave(next);
          return next;
        });
        showToast(`Estructura invocada en el mundo: ${st.name}`);
      },
      onSyncMultiplayerMove: (x, y, z, yaw, animState, flying, mounted) => {
        mpRef.current?.sendMove(x, y, z, yaw, animState, flying, mounted);
      },
      onSyncMultiplayerSpell: (spellId, schoolId, ox, oy, oz, dx, dy, dz) => {
        mpRef.current?.sendSpellCast(spellId, schoolId, ox, oy, oz, dx, dy, dz);
      },
      onSyncMultiplayerAbsoluteSpell: (bp, ox, oy, oz, dx, dy, dz) => {
        mpRef.current?.sendAbsoluteSpellCast(bp, ox, oy, oz, dx, dy, dz);
      },
    });
    engineRef.current = engine;

    // Connect guest session and join public realm
    mp.ensureGuest(saveRef.current.appearance.name).then(() => {
      mp.connectAndJoin(
        'aethelgard_1',
        saveRef.current.appearance,
        saveRef.current.stats.rank,
        saveRef.current.stats.maxHp,
      );
    });

    return () => {
      engine.dispose();
      mp.dispose();
    };
  }, [handleGainReward, persistSave, showToast]);

  // Sync derived stats, spells, housing, pet, mount into GameEngine whenever save changes
  useEffect(() => {
    setSave((prev) => {
      if (
        prev.stats.maxHp === derivedBonuses.maxHp &&
        prev.stats.maxMana === derivedBonuses.maxMana &&
        prev.stats.arcanePower === derivedBonuses.arcanePower
      ) {
        return prev;
      }
      return {
        ...prev,
        stats: {
          ...prev.stats,
          maxHp: derivedBonuses.maxHp,
          hp: Math.min(prev.stats.hp, derivedBonuses.maxHp),
          maxMana: derivedBonuses.maxMana,
          mana: Math.min(prev.stats.mana, derivedBonuses.maxMana),
          arcanePower: derivedBonuses.arcanePower,
        },
      };
    });

    engineRef.current?.syncPlayerData({
      hp: hud.hp || derivedBonuses.maxHp,
      maxHp: derivedBonuses.maxHp,
      mana: hud.mana || derivedBonuses.maxMana,
      maxMana: derivedBonuses.maxMana,
      stamina: hud.stamina || 100,
      maxStamina: 100,
      ultimateCharge: hud.ultimateCharge,
      magicPowerBonus: derivedBonuses.magicPowerBonus,
      cooldownMult: derivedBonuses.cooldownMult,
      equippedSpellIds: save.equippedSpellIds,
      fusedSpells: save.fusedSpells,
      equippedUltimateId: save.equippedUltimateId,
      activePetId: save.activePetId,
      activeMountId: save.activeMountId,
      housingStructures: save.housingStructures,
      absoluteSpells: save.absoluteSpells,
      grimoireCover: save.grimoireCover,
      creativeMode: save.creativeMode,
      isCompetitiveRoom,
      equippedWingsSpellId: save.equippedWingsSpellId,
      equippedWeaponSpellId: save.equippedWeaponSpellId,
      equippedShieldSpellId: save.equippedShieldSpellId,
      worldRealityStructures: save.worldRealityStructures,
    });
  }, [
    derivedBonuses,
    save.equippedSpellIds,
    save.fusedSpells,
    save.equippedUltimateId,
    save.activePetId,
    save.activeMountId,
    save.housingStructures,
    save.absoluteSpells,
    save.grimoireCover,
    save.creativeMode,
    isCompetitiveRoom,
    save.equippedWingsSpellId,
    save.equippedWeaponSpellId,
    save.equippedShieldSpellId,
    save.worldRealityStructures,
  ]);

  // Check player defeat
  useEffect(() => {
    if (screen === 'playing' && hud.hp <= 0 && !defeatedOverlay) {
      setDefeatedOverlay(true);
      engineRef.current?.setMode('paused');
    }
  }, [hud.hp, screen, defeatedOverlay]);

  // Pause engine when modal open
  useEffect(() => {
    if (!engineRef.current) return;
    if (screen === 'title') {
      engineRef.current.setMode(activeModal === 'character' || activeModal === 'multiplayer' ? 'paused' : 'title');
    } else if (activeModal === 'photo') {
      engineRef.current.setMode('photomode');
    } else if (activeModal || dialogueNpcId || defeatedOverlay) {
      engineRef.current.setMode('paused');
    } else {
      engineRef.current.setMode('playing');
    }
  }, [screen, activeModal, dialogueNpcId, defeatedOverlay]);

  // Global hotkeys for panels & Esc
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        document.activeElement &&
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)
      ) {
        return;
      }
      if (screen !== 'playing') return;
      if (e.code === 'Escape') {
        if (dialogueNpcId) setDialogueNpcId(null);
        else if (activeModal) setActiveModal(null);
        else setActiveModal('settings');
      } else if (!activeModal && !dialogueNpcId) {
        if (e.code === 'KeyN') setActiveModal('absolute_grimoire');
        else if (e.code === 'KeyK') engineRef.current?.toggleGrimoireInvocation();
        else if (e.code === 'KeyG') setActiveModal('grimoire');
        else if (e.code === 'KeyL') setActiveModal('fusion');
        else if (e.code === 'KeyC') setActiveModal('character');
        else if (e.code === 'KeyI') setActiveModal('inventory');
        else if (e.code === 'KeyQ') setActiveModal('academy');
        else if (e.code === 'KeyB') setActiveModal('housing');
        else if (e.code === 'KeyU') setActiveModal('multiplayer');
        else if (e.code === 'KeyP') setActiveModal('photo');
        else if (e.code === 'KeyH') setZenMode((z) => !z);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, activeModal, dialogueNpcId]);

  // ======================== HANDLERS ========================
  const handleStartGame = useCallback(() => {
    audioEngine.playUiClick(740);
    audioEngine.startAmbientPad();
    setScreen('playing');
    setActiveModal(null);
  }, []);

  const handleAppearanceChange = useCallback(
    (nextApp: CharacterAppearance) => {
      engineRef.current?.updateAppearance(nextApp);
      setSave((prev) => {
        const next = { ...prev, appearance: nextApp };
        persistSave(next);
        return next;
      });
    },
    [persistSave],
  );

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    audioEngine.setMuted(next);
  };

  const handleRespawn = () => {
    setDefeatedOverlay(false);
    engineRef.current?.syncPlayerData({
      hp: derivedBonuses.maxHp,
      maxHp: derivedBonuses.maxHp,
      mana: derivedBonuses.maxMana,
      maxMana: derivedBonuses.maxMana,
      stamina: 100,
      maxStamina: 100,
      ultimateCharge: hud.ultimateCharge,
      magicPowerBonus: derivedBonuses.magicPowerBonus,
      cooldownMult: derivedBonuses.cooldownMult,
      equippedSpellIds: save.equippedSpellIds,
      fusedSpells: save.fusedSpells,
      equippedUltimateId: save.equippedUltimateId,
      activePetId: save.activePetId,
      activeMountId: save.activeMountId,
      housingStructures: save.housingStructures,
      absoluteSpells: save.absoluteSpells,
      grimoireCover: save.grimoireCover,
      creativeMode: save.creativeMode,
      isCompetitiveRoom,
      equippedWingsSpellId: save.equippedWingsSpellId,
      equippedWeaponSpellId: save.equippedWeaponSpellId,
      equippedShieldSpellId: save.equippedShieldSpellId,
      worldRealityStructures: save.worldRealityStructures,
    });
    engineRef.current?.teleportTo(0, 0.5, 12);
    engineRef.current?.setMode('playing');
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#060810]">
      {/* Dedicated Isolated 3D WebGL Canvas Container */}
      <div
        ref={mountRef}
        className={`fixed inset-0 z-0 ${
          screen === 'playing' && !activeModal && !dialogueNpcId
            ? hud.shiftLock
              ? 'cursor-none'
              : 'cursor-crosshair'
            : ''
        }`}
      />

      {/* Toast Notification Banner */}
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-lg bg-[#0b1228]/95 border border-amber-400/70 text-amber-200 text-xs font-semibold shadow-2xl pointer-events-none">
          {toast}
        </div>
      )}

      {/* Title Screen */}
      {screen === 'title' && !activeModal && (
        <TitleScreen
          characterName={save.appearance.name}
          rank={save.stats.rank}
          level={save.stats.level}
          muted={muted}
          onToggleMute={handleToggleMute}
          onStartGame={handleStartGame}
          onOpenCharacterStudio={() => setActiveModal('character')}
          onOpenMultiplayer={() => setActiveModal('multiplayer')}
        />
      )}

      {/* Playing HUD */}
      {screen === 'playing' && activeModal !== 'photo' && (
        <GameHUD
          hud={hud}
          stats={save.stats}
          equippedSpellIds={save.equippedSpellIds}
          fusedSpells={save.fusedSpells}
          absoluteSpells={save.absoluteSpells}
          creativeMode={Boolean(save.creativeMode) && !isCompetitiveRoom}
          equippedUltimateId={save.equippedUltimateId}
          damageNumbers={damageNumbers}
          mpConnected={mpConnected}
          mpRoomName={mpRoomName}
          muted={muted}
          zenMode={zenMode}
          onToggleZenMode={() => setZenMode((z) => !z)}
          onToggleMute={handleToggleMute}
          onCastSlot={(idx) => engineRef.current?.castSpellSlot(idx)}
          onCastUltimate={() => engineRef.current?.castUltimate()}
          onTogglePerspective={() => engineRef.current?.togglePerspective()}
          onToggleShiftLock={() => engineRef.current?.toggleShiftLock()}
          onToggleMount={() => engineRef.current?.toggleMount()}
          onToggleGrimoireBook={() => engineRef.current?.toggleGrimoireInvocation()}
          onInteract={() => engineRef.current?.triggerInteract()}
          onOpenPanel={(p) => {
            audioEngine.playUiClick();
            setActiveModal(p);
          }}
        />
      )}

      {/* Photo Mode Overlay */}
      {activeModal === 'photo' && (
        <PhotoModeOverlay
          onCapture={() => {
            const url = engineRef.current?.takeScreenshot();
            if (url) {
              const a = document.createElement('a');
              a.href = url;
              a.download = `arcane-wars-${Date.now()}.png`;
              a.click();
              showToast('Captura guardada en PNG.');
            }
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* 3D Character Studio */}
      {activeModal === 'character' && (
        <CharacterStudioModal
          appearance={save.appearance}
          onChange={handleAppearanceChange}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* Grimorio de Creación Absoluta */}
      {activeModal === 'absolute_grimoire' && mpRef.current && (
        <AbsoluteGrimoireModal
          save={save}
          mpClient={mpRef.current}
          isCompetitiveRoom={isCompetitiveRoom}
          onUpdateSave={(updater) => {
            setSave((prev) => {
              const next = updater(prev);
              persistSave(next);
              return next;
            });
          }}
          onCastInWorld={(bp: AbsoluteSpellBlueprint) => {
            setActiveModal(null);
            window.setTimeout(() => {
              engineRef.current?.castAbsoluteSpell(bp);
            }, 60);
          }}
          onPlaceStructureInWorld={(bp: AbsoluteSpellBlueprint) => {
            const tx = hud.playerX + Math.sin(hud.playerYaw) * 10;
            const tz = hud.playerZ + Math.cos(hud.playerYaw) * 10;
            const ty = groundHeightAt(tx, tz);
            const sk = bp.forgedArtifact.structureKind || 'castle';
            setSave((prev) => {
              const next = {
                ...prev,
                worldRealityStructures: [
                  ...(prev.worldRealityStructures || []),
                  {
                    id: `rst_${Date.now()}`,
                    blueprintId: bp.id,
                    name: bp.name,
                    structureKind: sk,
                    x: tx,
                    y: ty,
                    z: tz,
                    primaryColor: bp.primaryColor,
                    secondaryColor: bp.secondaryColor,
                    size: bp.size,
                  },
                ],
              };
              persistSave(next);
              return next;
            });
            setActiveModal(null);
            showToast(`"${bp.name}" construido frente a ti en el mundo.`);
          }}
          onClearReality={() => {
            engineRef.current?.clearRealityEffects();
            setSave((prev) => {
              const next = { ...prev, worldRealityStructures: [] };
              persistSave(next);
              return next;
            });
            showToast('Realidad restaurada y estructuras invocadas limpiadas.');
          }}
          onShowToast={showToast}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* Grimoire, 47 Schools & Spell Fusion Lab */}
      {(activeModal === 'grimoire' || activeModal === 'fusion') && (
        <GrimoireAndLabModal
          initialTab={activeModal === 'fusion' ? 'fusion' : 'grimoire'}
          save={save}
          onUnlockSchool={(schoolId) => {
            const cost = 80;
            if (save.stats.gold < cost) {
              showToast('Necesitas 80 de Oro para aprender esta escuela.');
              return;
            }
            setSave((prev) => {
              const next: PlayerSaveData = {
                ...prev,
                stats: { ...prev.stats, gold: prev.stats.gold - cost },
                learnedSchools: { ...prev.learnedSchools, [schoolId]: 1 },
              };
              persistSave(next);
              return next;
            });
            audioEngine.playLevelUp();
          }}
          onUpgradeSchool={(schoolId) => {
            const cur = save.learnedSchools[schoolId] || 1;
            const cost = cur * 70;
            if (cur >= 10 || save.stats.gold < cost) return;
            setSave((prev) => {
              const next: PlayerSaveData = {
                ...prev,
                stats: { ...prev.stats, gold: prev.stats.gold - cost },
                learnedSchools: { ...prev.learnedSchools, [schoolId]: cur + 1 },
              };
              persistSave(next);
              return next;
            });
            audioEngine.playUiClick(820);
          }}
          onEquipSpell={(slotIdx, spellId) => {
            setSave((prev) => {
              const slots = [...prev.equippedSpellIds];
              slots[slotIdx] = spellId;
              const next = { ...prev, equippedSpellIds: slots };
              persistSave(next);
              return next;
            });
          }}
          onEquipUltimate={(ultId) => {
            setSave((prev) => {
              const next = { ...prev, equippedUltimateId: ultId };
              persistSave(next);
              return next;
            });
          }}
          onSaveFusedSpell={(sp: SpellDef) => {
            setSave((prev) => {
              const next = { ...prev, fusedSpells: [sp, ...prev.fusedSpells] };
              persistSave(next);
              return next;
            });
            audioEngine.playLevelUp();
          }}
          onUnlockSkill={(skillId) => {
            if (save.stats.skillPoints < 1) return;
            setSave((prev) => {
              const next: PlayerSaveData = {
                ...prev,
                stats: {
                  ...prev.stats,
                  skillPoints: prev.stats.skillPoints - 1,
                  unlockedSkills: [...prev.stats.unlockedSkills, skillId],
                },
              };
              persistSave(next);
              return next;
            });
            audioEngine.playLevelUp();
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* World, Inventory, Alchemy, Academy, Pets/Mounts & Housing */}
      {(activeModal === 'inventory' || activeModal === 'academy' || activeModal === 'housing') && (
        <WorldAndAcademyModal
          initialTab={activeModal}
          save={save}
          playerX={hud.playerX}
          playerZ={hud.playerZ}
          onUseItem={(itemId) => {
            const item = ITEMS_CATALOG[itemId];
            if (!item) return;
            setSave((prev) => {
              const nextInv = prev.inventory
                .map((e) => (e.itemId === itemId ? { ...e, quantity: e.quantity - 1 } : e))
                .filter((e) => e.quantity > 0);
              const next = { ...prev, inventory: nextInv };
              persistSave(next);
              return next;
            });
            engineRef.current?.syncPlayerData({
              hp: Math.min(derivedBonuses.maxHp, hud.hp + (item.healHp || 0)),
              maxHp: derivedBonuses.maxHp,
              mana: Math.min(derivedBonuses.maxMana, hud.mana + (item.healMana || 0)),
              maxMana: derivedBonuses.maxMana,
              stamina: hud.stamina,
              maxStamina: 100,
              ultimateCharge: hud.ultimateCharge,
              magicPowerBonus: derivedBonuses.magicPowerBonus,
              cooldownMult: derivedBonuses.cooldownMult,
              equippedSpellIds: save.equippedSpellIds,
              fusedSpells: save.fusedSpells,
              equippedUltimateId: save.equippedUltimateId,
              activePetId: save.activePetId,
              activeMountId: save.activeMountId,
              housingStructures: save.housingStructures,
              absoluteSpells: save.absoluteSpells,
              grimoireCover: save.grimoireCover,
              creativeMode: save.creativeMode,
              isCompetitiveRoom,
              equippedWingsSpellId: save.equippedWingsSpellId,
              equippedWeaponSpellId: save.equippedWeaponSpellId,
              equippedShieldSpellId: save.equippedShieldSpellId,
              worldRealityStructures: save.worldRealityStructures,
            });
            audioEngine.playSpellCast('luz');
          }}
          onEquipItem={(itemId) => {
            const item = ITEMS_CATALOG[itemId];
            if (!item) return;
            const slot =
              item.type === 'weapon' || item.type === 'grimoire'
                ? 'weapon'
                : item.type === 'relic'
                  ? 'relic'
                  : item.type === 'ring'
                    ? 'ring'
                    : 'amulet';
            setSave((prev) => {
              const next = {
                ...prev,
                equippedItems: { ...prev.equippedItems, [slot]: itemId },
              };
              persistSave(next);
              return next;
            });
          }}
          onCraftRecipe={(recipeId) => {
            const rec = ALCHEMY_RECIPES.find((r) => r.id === recipeId);
            if (!rec || save.stats.gold < rec.costGold) return;
            setSave((prev) => {
              const invMap = new Map(prev.inventory.map((i) => [i.itemId, i.quantity]));
              for (const ing of rec.ingredients) {
                if ((invMap.get(ing.itemId) || 0) < ing.qty) return prev;
              }
              for (const ing of rec.ingredients) {
                invMap.set(ing.itemId, (invMap.get(ing.itemId) || 0) - ing.qty);
              }
              invMap.set(rec.resultItemId, (invMap.get(rec.resultItemId) || 0) + 1);
              const nextInv = Array.from(invMap.entries())
                .filter(([, q]) => q > 0)
                .map(([itemId, quantity]) => ({ itemId, quantity }));
              const next: PlayerSaveData = {
                ...prev,
                stats: { ...prev.stats, gold: prev.stats.gold - rec.costGold },
                inventory: nextInv,
              };
              persistSave(next);
              return next;
            });
            audioEngine.playLevelUp();
          }}
          onTeleport={(x, y, z) => {
            engineRef.current?.teleportTo(x, y, z);
          }}
          onClaimQuest={(questId) => {
            const q = WORLD_QUESTS.find((w) => w.id === questId);
            if (!q) return;
            handleGainReward(q.rewardXp, q.rewardGold, false, 'quest');
            setSave((prev) => {
              const learned = { ...prev.learnedSchools };
              if (q.rewardSchoolId && !learned[q.rewardSchoolId]) {
                learned[q.rewardSchoolId] = 1;
                const scName = MAGIC_SCHOOLS.find((s) => s.id === q.rewardSchoolId)?.name;
                if (scName) showToast(`¡Escuela desbloqueada por misión: ${scName}!`);
              }
              const nextInv = [...prev.inventory];
              if (q.rewardItemId) {
                const ex = nextInv.find((i) => i.itemId === q.rewardItemId);
                if (ex) ex.quantity += 1;
                else nextInv.push({ itemId: q.rewardItemId, quantity: 1 });
              }
              const next: PlayerSaveData = {
                ...prev,
                learnedSchools: learned,
                inventory: nextInv,
                quests: prev.quests.map((qp) =>
                  qp.questId === questId ? { ...qp, claimed: true } : qp,
                ),
              };
              persistSave(next);
              return next;
            });
          }}
          onJoinFaction={(faction: FactionId) => {
            setSave((prev) => {
              const next: PlayerSaveData = {
                ...prev,
                stats: { ...prev.stats, academyHouse: faction },
              };
              persistSave(next);
              return next;
            });
          }}
          onSelectPet={(petId) => {
            const owned = save.unlockedPets.includes(petId);
            if (!owned && save.stats.gold < 150) {
              showToast('Necesitas 150 Oro para adoptar esta mascota.');
              return;
            }
            setSave((prev) => {
              const next: PlayerSaveData = {
                ...prev,
                stats: { ...prev.stats, gold: owned ? prev.stats.gold : prev.stats.gold - 150 },
                unlockedPets: owned ? prev.unlockedPets : [...prev.unlockedPets, petId],
                activePetId: petId,
              };
              persistSave(next);
              return next;
            });
          }}
          onSelectMount={(mountId) => {
            const owned = save.unlockedMounts.includes(mountId);
            if (!owned && save.stats.gold < 250) {
              showToast('Necesitas 250 Oro para domar este dragón.');
              return;
            }
            setSave((prev) => {
              const next: PlayerSaveData = {
                ...prev,
                stats: { ...prev.stats, gold: owned ? prev.stats.gold : prev.stats.gold - 250 },
                unlockedMounts: owned ? prev.unlockedMounts : [...prev.unlockedMounts, mountId],
                activeMountId: mountId,
              };
              persistSave(next);
              return next;
            });
          }}
          onPlaceHousing={(type, name, color) => {
            const st: HousingStructure = {
              id: `hs_${Date.now()}`,
              type,
              name,
              x: hud.playerX + Math.sin(hud.playerYaw) * 8,
              z: hud.playerZ + Math.cos(hud.playerYaw) * 8,
              rotation: hud.playerYaw,
              color,
            };
            setSave((prev) => {
              const next = { ...prev, housingStructures: [...prev.housingStructures, st] };
              persistSave(next);
              return next;
            });
          }}
          onRemoveHousing={(id) => {
            setSave((prev) => {
              const next = {
                ...prev,
                housingStructures: prev.housingStructures.filter((s) => s.id !== id),
              };
              persistSave(next);
              return next;
            });
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* Multiplayer Modal */}
      {activeModal === 'multiplayer' && mpRef.current && (
        <MultiplayerModal
          mpClient={mpRef.current}
          mpConnected={mpConnected}
          currentRoomId={mpRoomId}
          currentRoomName={mpRoomName}
          remotePlayers={remotePlayers}
          chatMessages={chatMessages}
          onJoinRoom={(roomId) => {
            setMpRoomId(roomId);
            mpRef.current?.connectAndJoin(
              roomId,
              save.appearance,
              save.stats.rank,
              derivedBonuses.maxHp,
            );
          }}
          onAuthSuccess={(_user, loadedSave) => {
            if (loadedSave && typeof loadedSave === 'object') {
              const merged = { ...createDefaultSaveData(), ...(loadedSave as PlayerSaveData) };
              setSave(merged);
              engineRef.current?.updateAppearance(merged.appearance);
            } else {
              mpRef.current?.saveProgress(save);
            }
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* NPC Dialogue Modal */}
      {dialogueNpcId && (
        <DialogueModal
          npcId={dialogueNpcId}
          onTrainSchool={(schoolId) => {
            handleGainReward(35, 15, false, 'training');
            setSave((prev) => {
              if (prev.learnedSchools[schoolId]) return prev;
              return {
                ...prev,
                learnedSchools: { ...prev.learnedSchools, [schoolId]: 1 },
              };
            });
          }}
          onClose={() => setDialogueNpcId(null)}
        />
      )}

      {/* Settings & Pause Modal */}
      {activeModal === 'settings' && (
        <SettingsModal
          quality={quality}
          postFx={postFx}
          graphicsBackend={hud.graphicsBackend || 'WebGL2 Hardware'}
          weather={weather}
          season={season}
          timeOfDay={timeOfDay}
          autoCycleTime={autoCycleTime}
          volume={volume}
          onChangeQuality={(q) => {
            setQuality(q);
            engineRef.current?.setGraphicsQuality(q);
          }}
          onChangePostFx={(fx) => {
            setPostFx(fx);
            engineRef.current?.setPostFxSettings(fx);
          }}
          onChangeWeather={(w) => {
            setWeather(w);
            engineRef.current?.setEnvironmentSettings({ weather: w });
          }}
          onChangeSeason={(s) => {
            setSeason(s);
            engineRef.current?.setEnvironmentSettings({ season: s });
          }}
          onChangeTime={(t, auto) => {
            setTimeOfDay(t);
            setAutoCycleTime(auto);
            engineRef.current?.setEnvironmentSettings({ timeOfDay: t, autoCycleTime: auto });
          }}
          onChangeVolume={(v) => {
            setVolume(v);
            audioEngine.setVolume(v);
          }}
          onSaveGame={() => {
            persistSave(save);
            showToast('Partida guardada correctamente.');
          }}
          onReturnToTitle={() => {
            setActiveModal(null);
            setScreen('title');
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* Defeat / Respawn Modal */}
      {defeatedOverlay && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="max-w-md w-full p-6 rounded-xl bg-[#120912] border border-rose-500/60 text-center space-y-4">
            <h2 className="font-display font-bold text-2xl text-rose-300">Has Caído en Combate</h2>
            <p className="text-xs text-slate-300">
              Las energías de la Academia Arcana restaurarán tu esencia en el Santuario Central de Aethelgard.
            </p>
            <button
              onClick={handleRespawn}
              className="w-full py-3 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-display font-bold text-sm uppercase tracking-wider cursor-pointer"
            >
              Renacer en Aethelgard
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
