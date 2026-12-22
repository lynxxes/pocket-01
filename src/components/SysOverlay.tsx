import React, { useRef, useState } from 'react';
import { UNIFIED_THEMES, getUnifiedTheme } from '../engine/themes';
import type { AudioSettings, ConsoleConfig } from '../engine/types';

interface SysOverlayProps {
  open: boolean;
  config: ConsoleConfig;
  storagePersisted: boolean | null;
  lastSavedAt: string | null;
  activeCartLabel: string;
  onUpdateConfig: (patch: Partial<ConsoleConfig>) => void;
  onUpdateAudio: (patch: Partial<AudioSettings>) => void;
  onExportSav: () => void;
  onImportSav: (file: File) => Promise<void>;
  onResetCartSave: () => void;
  onOpenCartDrawer: () => void;
  onClose: () => void;
}

type SysTab = 'hardware' | 'audio' | 'saves';

export const SysOverlay: React.FC<SysOverlayProps> = ({
  open,
  config,
  storagePersisted,
  lastSavedAt,
  activeCartLabel,
  onUpdateConfig,
  onUpdateAudio,
  onExportSav,
  onImportSav,
  onResetCartSave,
  onOpenCartDrawer,
  onClose,
}) => {
  const [tab, setTab] = useState<SysTab>('hardware');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const activeTheme = getUnifiedTheme(config.themeId);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      await onImportSav(file);
      setStatusMsg(`LOADED ${file.name.toUpperCase()}`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'INVALID .SAV FILE');
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/62 p-2.5 pr-8 backdrop-blur-[2px] sm:items-center sm:p-2.5"
      onClick={onClose}
    >
      <div
        className="flex max-h-[82dvh] w-full max-w-[392px] flex-col overflow-hidden rounded-[18px] border border-white/14 bg-[#15171B]/95 text-[#E6E9EF] shadow-[0_24px_60px_rgba(0,0,0,0.88)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between border-b border-white/10 bg-[#101216] px-4 py-3">
          <div>
            <div className="text-[9px] font-extrabold tracking-[0.22em] text-amber-400 uppercase">
              POCKET-01 // SYSTEM UTILITY
            </div>
            <div className="mt-0.5 text-[12px] font-bold tracking-[0.12em] text-white uppercase">
              SYS MENU
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCartDrawer();
              }}
              className="cursor-pointer rounded border border-amber-400/40 bg-amber-400/12 px-2.5 py-1 text-[9px] font-bold tracking-[0.12em] text-amber-300 uppercase hover:bg-amber-400/22"
            >
              ↻ REAR BAY
            </button>
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded border border-white/15 bg-white/8 px-2.5 py-1 text-[9px] font-bold tracking-[0.14em] text-white uppercase hover:bg-white/15"
            >
              RESUME
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-3 border-b border-white/10 bg-[#121418] text-[10px] font-bold tracking-[0.16em] uppercase">
          {(
            [
              ['hardware', 'HARDWARE'],
              ['audio', 'AUDIO'],
              ['saves', 'SAVE DATA'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setStatusMsg(null);
                setConfirmReset(false);
              }}
              className={`cursor-pointer border-b-2 py-2.5 transition-colors ${
                tab === id
                  ? 'border-amber-400 bg-white/6 text-amber-300'
                  : 'border-transparent text-white/50 hover:text-white/80'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Tab Body */}
        <div className="pocket-scroll flex-1 overflow-y-auto p-3.5">
          {tab === 'hardware' && (
            <div className="space-y-3">
              {/* Active Theme Summary Banner */}
              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/4 px-3 py-2.5">
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-6 w-6 shrink-0 rounded-md border border-white/25 shadow-inner"
                    style={{ backgroundColor: activeTheme.swatch }}
                  />
                  <div>
                    <div className="text-[10px] font-extrabold tracking-[0.14em] text-white uppercase">
                      {activeTheme.name}
                    </div>
                    <div className="text-[8.5px] tracking-[0.08em] text-white/55 uppercase">
                      {activeTheme.opticLabel}
                    </div>
                  </div>
                </div>
                <div className="flex h-3 w-16 overflow-hidden rounded border border-black/70">
                  {activeTheme.colors.map((hex, i) => (
                    <span key={i} className="flex-1" style={{ backgroundColor: hex }} />
                  ))}
                </div>
              </div>

              {/* 20 Curated Unified Hardware Themes */}
              <div className="flex items-center justify-between px-0.5">
                <h3 className="text-[9.5px] font-extrabold tracking-[0.18em] text-white/65 uppercase">
                  HARDWARE THEMES (20)
                </h3>
                <span className="text-[7.5px] tracking-[0.12em] text-amber-300/80 uppercase">
                  ROLL JOG • CLICK OK
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {UNIFIED_THEMES.map((theme, idx) => {
                  const active = config.themeId === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => onUpdateConfig({ themeId: theme.id })}
                      className={`flex cursor-pointer flex-col gap-1.5 rounded-xl border p-2.5 text-left transition-all ${
                        active
                          ? 'border-amber-400 bg-amber-400/14 text-white shadow-[0_0_0_1px_rgba(251,191,36,0.25)]'
                          : 'border-white/10 bg-white/3 text-white/80 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-4 w-4 shrink-0 rounded-[4px] border border-white/25 shadow-inner"
                            style={{ backgroundColor: theme.swatch }}
                          />
                          <span className="truncate text-[9.5px] font-extrabold tracking-[0.05em]">
                            {String(idx + 1).padStart(2, '0')} {theme.name}
                          </span>
                        </div>
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{
                            backgroundColor: theme.ledColor,
                            boxShadow: active ? `0 0 6px ${theme.ledGlow}` : 'none',
                          }}
                        />
                      </div>

                      {/* Paired 2-Bit Screen Palette Strip */}
                      <div className="flex h-2 w-full overflow-hidden rounded-[3px] border border-black/70">
                        {theme.colors.map((hex, cIdx) => (
                          <span
                            key={cIdx}
                            className="flex-1"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>

                      <div className="truncate text-[7.5px] font-semibold tracking-[0.08em] text-white/50 uppercase">
                        {theme.opticLabel}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'audio' && (
            <div className="space-y-3">
              {/* Prominent MUSIC: ON/OFF Toggle (never mutes mechanical button clicks) */}
              <button
                type="button"
                onClick={() => onUpdateAudio({ bgmEnabled: !config.audio.bgmEnabled })}
                className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-amber-400/30 bg-amber-400/10 p-3.5 text-left hover:border-amber-400/50"
              >
                <div className="pr-3">
                  <div className="text-[10.5px] font-extrabold tracking-[0.14em] text-amber-200 uppercase">
                    MUSIC: {config.audio.bgmEnabled ? 'ON' : 'OFF'}
                  </div>
                  <div className="mt-0.5 text-[9px] text-white/60">
                    16-bit SNES/JRPG synthesizer soundtrack (mechanical clicks stay active)
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-full px-3 py-1 text-[9.5px] font-extrabold tracking-[0.14em] uppercase ${
                    config.audio.bgmEnabled
                      ? 'bg-emerald-400/25 text-emerald-300'
                      : 'bg-white/10 text-white/45'
                  }`}
                >
                  {config.audio.bgmEnabled ? 'ON' : 'OFF'}
                </span>
              </button>

              {/* Independent Music Volume Slider */}
              <div className="rounded-xl border border-white/10 bg-white/4 p-3.5">
                <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold tracking-[0.14em] uppercase">
                  <span>MUSIC VOLUME</span>
                  <span className="text-amber-300">
                    {Math.round((config.audio.bgmVolume ?? 0.78) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round((config.audio.bgmVolume ?? 0.78) * 100)}
                  onChange={(e) =>
                    onUpdateAudio({ bgmVolume: Number(e.target.value) / 100 })
                  }
                  className="h-2 w-full cursor-pointer accent-amber-400"
                />
                <div className="mt-1 text-[8px] tracking-[0.08em] text-white/40 uppercase">
                  TIP: HOLD SELECT + UP/DOWN IN GAME FOR QUICK MUSIC VOL
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/4 p-3.5">
                <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold tracking-[0.14em] uppercase">
                  <span>MASTER VOLUME</span>
                  <span className="text-amber-300">
                    {Math.round(config.audio.masterVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(config.audio.masterVolume * 100)}
                  onChange={(e) =>
                    onUpdateAudio({ masterVolume: Number(e.target.value) / 100 })
                  }
                  className="h-2 w-full cursor-pointer accent-amber-400"
                />
              </div>

              {(
                [
                  [
                    'sfxEnabled',
                    'HARDWARE FOLEY & GAME SFX',
                    'Dry mechanical switch clicks, jog ticks, cart latches & combat SFX',
                  ],
                  [
                    'lcdHumEnabled',
                    'SUBTLE LCD / HARDWARE HUM',
                    'Ultra-faint nostalgic 60Hz/120Hz electronics hum',
                  ],
                ] as const
              ).map(([key, title, desc]) => {
                const enabled = config.audio[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onUpdateAudio({ [key]: !enabled })}
                    className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-white/4 p-3.5 text-left hover:border-white/20"
                  >
                    <div className="pr-3">
                      <div className="text-[10px] font-extrabold tracking-[0.12em] text-white uppercase">
                        {title}
                      </div>
                      <div className="mt-0.5 text-[9px] text-white/50">{desc}</div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-[9px] font-extrabold tracking-[0.14em] uppercase ${
                        enabled
                          ? 'bg-emerald-400/20 text-emerald-300'
                          : 'bg-white/10 text-white/45'
                      }`}
                    >
                      {enabled ? 'ON' : 'OFF'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'saves' && (
            <div className="space-y-3.5">
              <div className="rounded-xl border border-white/10 bg-white/4 p-3.5 text-[10px]">
                <div className="flex items-center justify-between">
                  <span className="font-bold tracking-[0.14em] text-white/60 uppercase">
                    ACTIVE CARTRIDGE
                  </span>
                  <span className="font-extrabold text-amber-300 uppercase">
                    {activeCartLabel}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <span className="font-bold tracking-[0.14em] text-white/60 uppercase">
                    PERSISTENT STORAGE
                  </span>
                  <span
                    className={`font-bold uppercase ${
                      storagePersisted ? 'text-emerald-300' : 'text-white/65'
                    }`}
                  >
                    {storagePersisted === null
                      ? 'CHECKING...'
                      : storagePersisted
                        ? 'LOCKED (DURABLE)'
                        : 'STANDARD LOCAL'}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <span className="font-bold tracking-[0.14em] text-white/60 uppercase">
                    LAST AUTO-SAVE
                  </span>
                  <span className="text-white/75">{lastSavedAt ?? 'READY'}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    onExportSav();
                    setStatusMsg('EXPORTED .SAV BACKUP FILE');
                  }}
                  className="cursor-pointer rounded-xl border border-amber-400/45 bg-amber-400/15 px-3 py-3 text-center text-[10px] font-extrabold tracking-[0.14em] text-amber-200 uppercase hover:bg-amber-400/25"
                >
                  EXPORT .SAV FILE
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="cursor-pointer rounded-xl border border-sky-400/40 bg-sky-400/12 px-3 py-3 text-center text-[10px] font-extrabold tracking-[0.14em] text-sky-200 uppercase hover:bg-sky-400/22"
                >
                  RELOAD .SAV FILE
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".sav,application/octet-stream,application/json"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>

              <div className="rounded-xl border border-rose-500/25 bg-rose-500/8 p-3">
                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="w-full cursor-pointer text-center text-[10px] font-bold tracking-[0.14em] text-rose-300 uppercase hover:text-rose-200"
                  >
                    WIPE ACTIVE CARTRIDGE SAVE RAM
                  </button>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[9px] font-bold text-rose-200 uppercase">
                      ERASE SAVE RAM?
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="cursor-pointer rounded border border-white/20 px-2 py-1 text-[9px] font-bold text-white/75 uppercase"
                      >
                        CANCEL
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onResetCartSave();
                          setConfirmReset(false);
                          setStatusMsg('CARTRIDGE SAVE RAM CLEARED');
                        }}
                        className="cursor-pointer rounded bg-rose-500 px-2.5 py-1 text-[9px] font-extrabold text-white uppercase"
                      >
                        CONFIRM
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {statusMsg && (
                <div className="rounded-lg border border-emerald-400/35 bg-emerald-400/10 px-3 py-2 text-center text-[10px] font-bold tracking-[0.12em] text-emerald-200 uppercase">
                  {statusMsg}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
