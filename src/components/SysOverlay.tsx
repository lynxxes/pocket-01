import React, { useRef, useState } from 'react';
import {
  CHASSIS_THEMES,
  SCREEN_DISPLAY_TYPES,
  SCREEN_PALETTES,
} from '../engine/themes';
import type { AudioSettings, ConsoleConfig, ScreenDisplayTypeId } from '../engine/types';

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
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/65 p-2.5 backdrop-blur-[2px] sm:items-center"
      onClick={onClose}
    >
      <div
        className="flex max-h-[86dvh] w-full max-w-[440px] flex-col overflow-hidden rounded-[20px] border border-white/14 bg-[#16181C]/96 text-[#E6E9EF] shadow-[0_24px_60px_rgba(0,0,0,0.85)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between border-b border-white/10 bg-[#111317] px-4 py-3">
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
              EJECT CART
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
        <div className="grid grid-cols-3 border-b border-white/10 bg-[#131519] text-[10px] font-bold tracking-[0.16em] uppercase">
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
        <div className="pocket-scroll flex-1 overflow-y-auto p-4">
          {tab === 'hardware' && (
            <div className="space-y-5">
              {/* 5 Physical Screen Display Types */}
              <section>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-[10px] font-extrabold tracking-[0.18em] text-white/70 uppercase">
                    DISPLAY PANEL (5)
                  </h3>
                  <span className="text-[9px] text-amber-300/90 uppercase">
                    {SCREEN_DISPLAY_TYPES.find((s) => s.id === config.screenTypeId)?.name}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {SCREEN_DISPLAY_TYPES.map((st) => {
                    const active = config.screenTypeId === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() =>
                          onUpdateConfig({ screenTypeId: st.id as ScreenDisplayTypeId })
                        }
                        className={`flex cursor-pointer flex-col rounded-lg border px-2.5 py-2 text-left transition-colors ${
                          active
                            ? 'border-amber-400 bg-amber-400/12 text-white'
                            : 'border-white/10 bg-white/3 text-white/75 hover:border-white/25'
                        }`}
                      >
                        <span className="text-[10px] font-bold tracking-[0.08em] uppercase">
                          {st.name}
                        </span>
                        <span className="text-[8px] text-white/45">{st.shortDesc}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 20 Matte / Textured Chassis Themes */}
              <section>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-[10px] font-extrabold tracking-[0.18em] text-white/70 uppercase">
                    CHASSIS SHELL (20)
                  </h3>
                  <span className="text-[9px] text-amber-300/90 uppercase">
                    {CHASSIS_THEMES.find((c) => c.id === config.chassisId)?.name}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {CHASSIS_THEMES.map((theme, idx) => {
                    const active = config.chassisId === theme.id;
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        onClick={() => onUpdateConfig({ chassisId: theme.id })}
                        className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors ${
                          active
                            ? 'border-amber-400 bg-amber-400/14 text-white'
                            : 'border-white/10 bg-white/3 text-white/75 hover:border-white/25'
                        }`}
                      >
                        <span
                          className="h-4 w-4 shrink-0 rounded-full border border-white/25 shadow-inner"
                          style={{ backgroundColor: theme.swatch }}
                        />
                        <span className="truncate text-[9px] font-bold tracking-[0.04em]">
                          {String(idx + 1).padStart(2, '0')} {theme.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 20 2-Bit Monochrome Screen Palettes */}
              <section>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-[10px] font-extrabold tracking-[0.18em] text-white/70 uppercase">
                    2-BIT SCREEN PALETTE (20)
                  </h3>
                  <span className="text-[9px] text-amber-300/90 uppercase">
                    {SCREEN_PALETTES.find((p) => p.id === config.paletteId)?.name}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {SCREEN_PALETTES.map((pal, idx) => {
                    const active = config.paletteId === pal.id;
                    return (
                      <button
                        key={pal.id}
                        type="button"
                        onClick={() => onUpdateConfig({ paletteId: pal.id })}
                        className={`flex cursor-pointer flex-col gap-1 rounded-lg border px-2 py-1.5 text-left transition-colors ${
                          active
                            ? 'border-amber-400 bg-amber-400/14 text-white'
                            : 'border-white/10 bg-white/3 text-white/75 hover:border-white/25'
                        }`}
                      >
                        <div className="flex h-2.5 w-full overflow-hidden rounded-[3px] border border-black/60">
                          {pal.colors.map((hex, cIdx) => (
                            <span
                              key={cIdx}
                              className="flex-1"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                        <span className="truncate text-[9px] font-bold tracking-[0.04em]">
                          {String(idx + 1).padStart(2, '0')} {pal.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {tab === 'audio' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-white/10 bg-white/4 p-3.5">
                <div className="mb-2 flex items-center justify-between text-[10px] font-bold tracking-[0.14em] uppercase">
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
                    'HARDWARE FOLEY & 8-BIT SFX',
                    'Micro-switch clicks, cart latches & game tones',
                  ],
                  [
                    'bgmEnabled',
                    'CHIPTUNE BACKGROUND MUSIC',
                    'Toggleable 2-channel pulse + triangle music',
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
              {/* Storage Durability Card */}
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

              {/* .sav File Export & Reload */}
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

              {/* Reset Active Cartridge Save */}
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
