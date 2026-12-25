import { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { getItemDef, getSurvivorDef, loadBestRecords, SURVIVORS } from '../game/data';
import { GameEngine } from '../game/engine';
import { GameSnapshot, ItemId, SurvivorId } from '../game/types';

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function GameApp() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [snap, setSnap] = useState<GameSnapshot | null>(null);
  const [records, setRecords] = useState(() => loadBestRecords());

  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new GameEngine(mountRef.current, (next) => {
      setSnap(next);
      if (next.mode === 'gameover') {
        setRecords(loadBestRecords());
      }
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleSelectSurvivor = (id: SurvivorId) => {
    engineRef.current?.setSurvivor(id);
  };

  const handlePlay = () => {
    engineRef.current?.startNewRun();
  };

  const activeSurvivor = getSurvivorDef(snap?.survivorId || 'monkey');
  const itemEntries = snap
    ? (Object.entries(snap.items) as Array<[ItemId, number]>).filter(([, c]) => c > 0)
    : [];

  return (
    <div className="relative w-screen h-screen overflow-hidden select-none bg-[#172554] text-slate-100">
      {/* Dedicated isolated WebGL canvas container */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Subtle damage vignette flash */}
      {snap && snap.hitFlash > 0.01 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10"
          style={{
            background: `radial-gradient(circle, transparent 52%, rgba(239, 68, 68, ${Math.min(0.55, snap.hitFlash)}) 100%)`,
          }}
        />
      )}

      {/* CHARACTER SELECT OVERLAY (keeps center 3D stage unobstructed) */}
      {snap?.mode === 'select' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-4 md:p-6">
          {/* Top bar */}
          <div className="flex items-start justify-between gap-4">
            <div className="pointer-events-auto">
              <h1
                className="text-4xl md:text-5xl font-bold tracking-tight text-yellow-300 bonk-text-shadow"
                style={{ fontFamily: 'var(--font-retro)' }}
              >
                DRIFTFALL
              </h1>
              <p className="mt-1 inline-block px-2 py-0.5 bg-[#0f172a]/90 bonk-box-light text-[11px] font-mono text-white">
                LOW-POLY BONK ARENA · DRAG TO SPIN
              </p>
            </div>

            <div className="pointer-events-auto flex items-center gap-2.5">
              {records.totalRuns > 0 && (
                <div
                  className="hidden sm:flex items-center gap-3 px-3.5 py-2 bg-[#0f172a]/92 bonk-box-light text-[11px] tabular-nums text-yellow-300"
                  style={{ fontFamily: 'var(--font-retro)' }}
                >
                  <span>STG {records.bestStage}</span>
                  <span aria-hidden="true" className="text-slate-500">·</span>
                  <span>{records.bestKills} KO</span>
                </div>
              )}
              <button
                type="button"
                onClick={() => engineRef.current?.toggleMute()}
                aria-label={snap.muted ? 'Unmute audio' : 'Mute audio'}
                className="p-2.5 bg-[#0f172a] hover:bg-slate-800 bonk-box-light text-yellow-300 cursor-pointer transition-colors"
              >
                {snap.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Unified bottom character select dock */}
          <div className="pointer-events-auto mx-auto w-full max-w-5xl space-y-2.5">
            {/* Active character summary strip */}
            <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 bg-[#0f172a]/95 bonk-box-light">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span
                    className="w-3.5 h-3.5 shrink-0 border-2 border-black"
                    style={{ backgroundColor: activeSurvivor.accentColor }}
                  />
                  <h2
                    className="text-xl md:text-2xl font-bold text-white tracking-tight"
                    style={{ fontFamily: 'var(--font-retro)' }}
                  >
                    {activeSurvivor.name}
                  </h2>
                  <span className="px-2 py-0.5 bg-slate-800 border border-white/25 text-[10px] font-mono uppercase text-yellow-300">
                    {activeSurvivor.isBillboard2D ? '2D FRONT-ONLY IN 3D' : activeSurvivor.role}
                  </span>
                </div>
                <p className="text-xs md:text-sm text-slate-200 truncate max-w-2xl">
                  {activeSurvivor.tagline}
                </p>
                <div className="pt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono tabular-nums text-sky-300">
                  <span>HP {activeSurvivor.maxHp}</span>
                  <span>SPD {activeSurvivor.speed.toFixed(1)}</span>
                  <span>DMG {activeSurvivor.damage}</span>
                  <span>ARM {activeSurvivor.armor}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handlePlay}
                className="inline-flex items-center gap-2 px-8 py-3.5 bg-yellow-400 hover:bg-yellow-300 active:translate-y-0.5 text-slate-950 font-bold text-base tracking-wide bonk-box cursor-pointer shrink-0 whitespace-nowrap"
                style={{ fontFamily: 'var(--font-retro)' }}
              >
                <Play className="w-4 h-4 fill-current" />
                <span>PLAY</span>
              </button>
            </div>

            {/* Roster grid (8 playable survivors) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
              {SURVIVORS.map((s) => {
                const selected = s.id === activeSurvivor.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleSelectSurvivor(s.id)}
                    className={`px-2.5 py-2 text-left transition-transform cursor-pointer ${
                      selected
                        ? 'bg-yellow-400 text-slate-950 bonk-box -translate-y-0.5'
                        : 'bg-[#0f172a]/92 hover:bg-slate-800 text-white bonk-box-light'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="w-2.5 h-2.5 border border-black shrink-0"
                        style={{ backgroundColor: s.accentColor }}
                      />
                      <span
                        className={`text-[9px] font-mono font-bold whitespace-nowrap ${
                          selected ? 'text-slate-900' : 'text-sky-300'
                        }`}
                      >
                        {s.badgeText || '3D'}
                      </span>
                    </div>
                    <div
                      className="mt-1.5 text-[11px] font-bold truncate"
                      style={{ fontFamily: 'var(--font-retro)' }}
                    >
                      {s.name}
                    </div>
                    <div
                      className={`text-[10px] truncate ${
                        selected ? 'text-slate-800' : 'text-slate-400'
                      }`}
                    >
                      {s.role}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* GAMEPLAY HUD (visible during playing, levelup, and paused) */}
      {snap && (snap.mode === 'playing' || snap.mode === 'levelup' || snap.mode === 'paused') && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-3.5 md:p-4">
          {/* Top-edge iconic Megabonk XP bar */}
          <div className="w-full space-y-2">
            <div className="mx-auto w-full max-w-2xl bg-[#090d16] bonk-box-light p-1 flex items-center gap-2">
              <div
                className="px-2 py-0.5 bg-yellow-400 text-slate-950 text-[11px] font-bold shrink-0 tabular-nums"
                style={{ fontFamily: 'var(--font-retro)' }}
              >
                LV {snap.level}
              </div>
              <div className="relative flex-1 h-3.5 bg-slate-800 border border-black overflow-hidden">
                <div
                  className="h-full bg-cyan-400 transition-[width] duration-150"
                  style={{ width: `${Math.min(100, (snap.xp / snap.xpToNext) * 100)}%` }}
                />
              </div>
              <span className="pr-1 font-mono text-[10px] tabular-nums text-cyan-200 shrink-0">
                {snap.xp}/{snap.xpToNext} XP
              </span>
            </div>

            {/* Top row stats */}
            <div className="flex items-start justify-between gap-4">
              {/* Top-left: Gold + Kills + Stacked Items */}
              <div className="space-y-2 max-w-[34vw]">
                <div
                  className="inline-flex items-center gap-3 px-3 py-1.5 bg-[#0f172a]/92 bonk-box-light text-xs tabular-nums"
                  style={{ fontFamily: 'var(--font-retro)' }}
                >
                  <span className="text-yellow-300">${snap.gold}</span>
                  <span aria-hidden="true" className="text-slate-500">·</span>
                  <span className="text-white">{snap.kills} KO</span>
                </div>

                {itemEntries.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {itemEntries.map(([id, count]) => {
                      const def = getItemDef(id);
                      return (
                        <div
                          key={id}
                          title={`${def.name}: ${def.shortEffect}`}
                          className="relative w-9 h-9 bg-[#0f172a] bonk-box-light flex items-center justify-center text-xs font-bold"
                          style={{ borderColor: def.color, fontFamily: 'var(--font-retro)' }}
                        >
                          <span style={{ color: def.color }}>{def.icon}</span>
                          <span className="absolute -bottom-1.5 -right-1.5 px-1 bg-yellow-400 text-slate-950 text-[9px] font-mono font-bold tabular-nums border border-black">
                            {count}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Top-center: Boss bar & Teleporter charge */}
              <div className="flex flex-col items-center gap-2 w-full max-w-md">
                {snap.teleporter.bossAlive && (
                  <div className="w-full px-3.5 py-2 bg-[#0f172a]/95 bonk-box-light space-y-1">
                    <div
                      className="flex items-center justify-between text-xs font-bold"
                      style={{ fontFamily: 'var(--font-retro)' }}
                    >
                      <span className="text-red-400">{snap.teleporter.bossName}</span>
                      <span className="font-mono tabular-nums text-white">
                        {snap.teleporter.bossHp}/{snap.teleporter.bossMaxHp}
                      </span>
                    </div>
                    <div className="h-3 bg-slate-800 border-2 border-black overflow-hidden">
                      <div
                        className="h-full bg-red-500 transition-[width] duration-100"
                        style={{
                          width: `${
                            snap.teleporter.bossMaxHp > 0
                              ? Math.max(0, (snap.teleporter.bossHp / snap.teleporter.bossMaxHp) * 100)
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                {snap.teleporter.state !== 'idle' && (
                  <div className="w-64 px-3 py-1.5 bg-[#0f172a]/92 bonk-box-light space-y-1">
                    <div
                      className="flex items-center justify-between text-[10px] tabular-nums"
                      style={{ fontFamily: 'var(--font-retro)' }}
                    >
                      <span className={snap.teleporter.state === 'ready' ? 'text-cyan-300' : 'text-yellow-300'}>
                        {snap.teleporter.state === 'ready'
                          ? snap.teleporter.bossAlive
                            ? 'BONK BOSS'
                            : 'PORTAL READY'
                          : snap.teleporter.playerInside
                          ? 'CHARGING'
                          : 'ENTER RING'}
                      </span>
                      <span className="text-white">{snap.teleporter.progress}%</span>
                    </div>
                    <div className="h-2 bg-slate-800 border border-black overflow-hidden">
                      <div
                        className={`h-full transition-[width] duration-150 ${
                          snap.teleporter.state === 'ready' ? 'bg-cyan-400' : 'bg-yellow-400'
                        }`}
                        style={{ width: `${snap.teleporter.progress}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Top-right: Stage / Timer / Difficulty + Controls */}
              <div className="flex items-start gap-2">
                <div className="px-3 py-1.5 bg-[#0f172a]/92 bonk-box-light text-right tabular-nums">
                  <div
                    className="text-sm font-bold text-yellow-300"
                    style={{ fontFamily: 'var(--font-retro)' }}
                  >
                    {formatClock(snap.elapsedTime)}
                  </div>
                  <div className="text-[10px] font-mono text-white">
                    STG {snap.stage} · {snap.stageName} · {snap.difficultyLabel}
                  </div>
                </div>
                <div className="pointer-events-auto flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.togglePause()}
                    aria-label="Pause game"
                    className="p-2 bg-[#0f172a] hover:bg-slate-800 bonk-box-light text-white cursor-pointer"
                  >
                    <Pause className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.toggleMute()}
                    aria-label={snap.muted ? 'Unmute audio' : 'Mute audio'}
                    className="p-2 bg-[#0f172a] hover:bg-slate-800 bonk-box-light text-yellow-300 cursor-pointer"
                  >
                    {snap.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Center Crosshair + Interact Prompt */}
          {snap.mode === 'playing' && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="relative flex flex-col items-center">
                <div className="w-5 h-5 relative flex items-center justify-center">
                  <span className="w-2 h-2 bg-yellow-300 border border-black" />
                  <span className="absolute inset-0 border-2 border-white/80" />
                </div>

                {snap.interactPrompt && (
                  <div className="absolute top-12 whitespace-nowrap px-4 py-2 bg-[#0f172a]/95 bonk-box-light text-center">
                    <div
                      className="text-xs font-bold text-white"
                      style={{ fontFamily: 'var(--font-retro)' }}
                    >
                      [E] {snap.interactPrompt.label}
                    </div>
                    {(snap.interactPrompt.cost !== undefined || snap.interactPrompt.sublabel) && (
                      <div
                        className={`text-[11px] font-mono font-bold tabular-nums mt-0.5 ${
                          snap.interactPrompt.canAfford ? 'text-yellow-300' : 'text-red-400'
                        }`}
                      >
                        {snap.interactPrompt.cost !== undefined
                          ? `$${snap.interactPrompt.cost}`
                          : snap.interactPrompt.sublabel}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Projected floating damage numbers */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {snap.damageNumbers.map((d) => (
              <div
                key={d.id}
                className={`absolute font-bold tabular-nums -translate-x-1/2 -translate-y-1/2 bonk-text-shadow ${
                  d.isHeal
                    ? 'text-lime-300 text-sm'
                    : d.isPlayerHit
                    ? 'text-red-400 text-base'
                    : d.isCrit
                    ? 'text-yellow-300 text-xl'
                    : 'text-white text-sm'
                }`}
                style={{ left: d.x, top: d.y, opacity: d.opacity, fontFamily: 'var(--font-retro)' }}
              >
                {d.isHeal ? `+${d.amount}` : d.isCrit ? `${d.amount}!` : d.amount}
              </div>
            ))}
          </div>

          {/* Item pickup banner */}
          {snap.pickupBanner && (
            <div className="mx-auto mb-2 px-5 py-2.5 bg-[#0f172a]/95 bonk-box-light flex items-center gap-3">
              <div
                className="w-9 h-9 flex items-center justify-center font-bold text-sm bg-slate-900 border-2"
                style={{ borderColor: snap.pickupBanner.color, color: snap.pickupBanner.color, fontFamily: 'var(--font-retro)' }}
              >
                {snap.pickupBanner.count}x
              </div>
              <div>
                <div
                  className="text-xs font-bold text-yellow-300"
                  style={{ fontFamily: 'var(--font-retro)' }}
                >
                  {snap.pickupBanner.name}
                </div>
                <div className="text-xs font-mono text-white">{snap.pickupBanner.effect}</div>
              </div>
            </div>
          )}

          {/* Bottom row: Health + Abilities */}
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="w-full max-w-sm space-y-2">
              <div className="px-3 py-2 bg-[#0f172a]/94 bonk-box-light space-y-1.5">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="font-bold text-white" style={{ fontFamily: 'var(--font-retro)' }}>
                    {activeSurvivor.name}
                  </span>
                  <span className="font-mono font-bold text-lime-300">
                    {snap.hp} / {snap.maxHp}
                  </span>
                </div>
                <div className="h-4 bg-slate-800 border-2 border-black overflow-hidden">
                  <div
                    className={`h-full transition-[width] duration-100 ${
                      snap.hp / snap.maxHp < 0.3 ? 'bg-red-500' : 'bg-lime-400'
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, (snap.hp / snap.maxHp) * 100))}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {(['primary', 'secondary', 'utility', 'special'] as const).map((slot) => {
                  const ab = activeSurvivor.abilities[slot];
                  const cd = snap.cooldowns[slot];
                  const ready = cd <= 0.01;
                  return (
                    <div
                      key={slot}
                      className={`relative px-2 py-2 text-center overflow-hidden ${
                        ready
                          ? 'bg-[#0f172a]/94 bonk-box-light text-white'
                          : 'bg-[#0f172a]/70 border-2 border-slate-600 text-slate-400'
                      }`}
                    >
                      <div className="text-[9px] font-mono text-yellow-300">{ab.key}</div>
                      <div
                        className="text-[10px] font-bold truncate mt-0.5"
                        style={{ fontFamily: 'var(--font-retro)' }}
                      >
                        {ab.name.split(' ')[0]}
                      </div>
                      {!ready && (
                        <div className="mt-0.5 font-mono text-[10px] tabular-nums text-yellow-300">
                          {cd.toFixed(1)}s
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="hidden md:block px-3 py-1.5 bg-[#0f172a]/88 bonk-box-light text-[10px] font-mono text-slate-100">
              WASD Move · Ctrl Slide · Space Jump ({snap.jumpsRemaining}/{snap.maxJumps}) · E Loot · Q/Arrows Turn · Right-Drag Look
            </div>
          </div>
        </div>
      )}

      {/* MEGABONK LEVEL-UP 3-CARD UPGRADE PICKER */}
      {snap?.mode === 'levelup' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-3xl space-y-5 text-center">
            <div className="space-y-1">
              <h2
                className="text-3xl md:text-5xl font-bold text-yellow-300 bonk-text-shadow"
                style={{ fontFamily: 'var(--font-retro)' }}
              >
                LEVEL {snap.level}!
              </h2>
              <p className="inline-block px-3 py-1 bg-[#0f172a] bonk-box-light text-xs font-mono text-cyan-200">
                PICK AN UPGRADE · PRESS 1, 2, OR 3
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {snap.levelUpChoices.map((choice, idx) => {
                const def = getItemDef(choice.itemId);
                const isBonk = choice.rarity === 'BONK';
                const isRare = choice.rarity === 'RARE';
                return (
                  <button
                    key={choice.id}
                    type="button"
                    onClick={() => engineRef.current?.chooseLevelUp(choice.id)}
                    className={`group p-5 text-left flex flex-col justify-between gap-4 transition-transform hover:-translate-y-1 cursor-pointer ${
                      isBonk
                        ? 'bg-yellow-400 text-slate-950 bonk-box'
                        : isRare
                        ? 'bg-[#172554] text-white bonk-box-light'
                        : 'bg-[#0f172a] text-white bonk-box-light'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold border border-black ${
                          isBonk
                            ? 'bg-red-500 text-white'
                            : isRare
                            ? 'bg-cyan-400 text-slate-950'
                            : 'bg-slate-200 text-slate-950'
                        }`}
                        style={{ fontFamily: 'var(--font-retro)' }}
                      >
                        {choice.rarity}
                      </span>
                      <span
                        className={`text-xs font-mono font-bold px-2 py-0.5 border ${
                          isBonk ? 'border-slate-950 bg-yellow-300 text-slate-950' : 'border-white/30 bg-slate-900 text-yellow-300'
                        }`}
                      >
                        [{idx + 1}]
                      </span>
                    </div>

                    <div className="flex flex-col items-center text-center gap-2.5 py-1">
                      <div
                        className="w-16 h-16 flex items-center justify-center text-2xl font-bold border-2 border-black bg-[#090d16]"
                        style={{
                          color: def.color,
                          boxShadow: '3px 3px 0 rgba(0,0,0,0.85)',
                          fontFamily: 'var(--font-retro)',
                        }}
                      >
                        {def.icon}
                      </div>
                      <div
                        className="text-sm font-bold leading-snug"
                        style={{ fontFamily: 'var(--font-retro)' }}
                      >
                        {choice.title}
                      </div>
                      <div
                        className={`text-xs font-mono font-semibold ${
                          isBonk ? 'text-slate-900' : 'text-lime-300'
                        }`}
                      >
                        {choice.effect}
                      </div>
                    </div>

                    <div
                      className={`pt-2 border-t text-[11px] font-mono flex items-center justify-between ${
                        isBonk ? 'border-slate-900/25 text-slate-900' : 'border-white/15 text-slate-300'
                      }`}
                    >
                      <span>Owned</span>
                      <span className="font-bold tabular-nums">{choice.currentStacks}x</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* PAUSE MODAL */}
      {snap?.mode === 'paused' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-xs bg-[#0f172a] bonk-box-light p-6 space-y-4 text-center">
            <h2
              className="text-2xl font-bold text-yellow-300 bonk-text-shadow"
              style={{ fontFamily: 'var(--font-retro)' }}
            >
              PAUSED
            </h2>
            <p className="text-xs text-slate-200 font-mono tabular-nums">
              STG {snap.stage} · {snap.stageName} · {snap.kills} KO
            </p>
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="w-full py-2.5 bg-yellow-400 hover:bg-yellow-300 text-slate-950 font-bold text-sm bonk-box cursor-pointer"
                style={{ fontFamily: 'var(--font-retro)' }}
              >
                RESUME
              </button>
              <button
                type="button"
                onClick={handlePlay}
                className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs bonk-box-light cursor-pointer"
                style={{ fontFamily: 'var(--font-retro)' }}
              >
                RESTART
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToSelect()}
                className="w-full py-2 text-cyan-300 hover:text-white text-xs font-mono cursor-pointer"
              >
                Change Survivor
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER MODAL */}
      {snap?.mode === 'gameover' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/78 p-4">
          <div className="w-full max-w-sm bg-[#0f172a] bonk-box-light p-6 space-y-5 text-center">
            <div className="space-y-1">
              <h2
                className="text-3xl font-bold text-red-400 bonk-text-shadow"
                style={{ fontFamily: 'var(--font-retro)' }}
              >
                BONKED!
              </h2>
              <p className="text-xs font-mono text-slate-200">
                {activeSurvivor.name} fell on {snap.stageName}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 py-3 border-y-2 border-white/15 tabular-nums">
              <div>
                <div className="text-[10px] font-mono text-slate-400">STAGE</div>
                <div
                  className="text-lg font-bold text-yellow-300 mt-0.5"
                  style={{ fontFamily: 'var(--font-retro)' }}
                >
                  {snap.stage}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-mono text-slate-400">KILLS</div>
                <div
                  className="text-lg font-bold text-white mt-0.5"
                  style={{ fontFamily: 'var(--font-retro)' }}
                >
                  {snap.kills}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-mono text-slate-400">TIME</div>
                <div
                  className="text-lg font-bold text-cyan-300 mt-0.5"
                  style={{ fontFamily: 'var(--font-retro)' }}
                >
                  {formatClock(snap.elapsedTime)}
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handlePlay}
                className="w-full inline-flex items-center justify-center gap-2 py-3 bg-yellow-400 hover:bg-yellow-300 text-slate-950 font-bold text-sm bonk-box cursor-pointer"
                style={{ fontFamily: 'var(--font-retro)' }}
              >
                <RotateCcw className="w-4 h-4" />
                <span>RUN AGAIN</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToSelect()}
                className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs bonk-box-light cursor-pointer"
                style={{ fontFamily: 'var(--font-retro)' }}
              >
                ROSTER
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
