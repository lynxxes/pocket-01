import { DEFAULT_THEME_ID, UNIFIED_THEMES } from './themes';
import type { ConsoleConfig } from './types';

const DB_NAME = 'pocket01_storage_v1';
const DB_VERSION = 1;
const STORE_KV = 'kv';
const CONFIG_KEY = 'console_config_v2';
const CART_PREFIX = 'cart_save:';
const LS_FALLBACK_PREFIX = 'pocket01_ls:';

export const DEFAULT_CONSOLE_CONFIG: ConsoleConfig = {
  themeId: DEFAULT_THEME_ID,
  activeCartId: 'aa-001-relic-keeper',
  displayContrast: 0,
  pixelGridEnabled: true,
  hapticsEnabled: true,
  audio: {
    masterVolume: 0.76,
    bgmVolume: 0.78,
    sfxEnabled: true,
    bgmEnabled: true,
    lcdHumEnabled: false,
  },
};

interface SavFileEnvelope {
  magic: 'P01SAV';
  version: 1;
  exportedAt: string;
  config: ConsoleConfig;
  cartSaves: Record<string, unknown>;
  checksum: string;
}

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function openDB(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_KV)) {
          db.createObjectStore(STORE_KV);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function kvGet<T>(key: string): Promise<T | null> {
  const db = await openDB();
  if (db) {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_KV, 'readonly');
        const req = tx.objectStore(STORE_KV).get(key);
        req.onsuccess = () => resolve((req.result as T) ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  try {
    const raw = localStorage.getItem(LS_FALLBACK_PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

async function kvSet<T>(key: string, value: T): Promise<void> {
  const db = await openDB();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_KV, 'readwrite');
        tx.objectStore(STORE_KV).put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  try {
    localStorage.setItem(LS_FALLBACK_PREFIX + key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

function normalizeConfig(raw: Record<string, unknown> | null): ConsoleConfig {
  if (!raw) {
    return { ...DEFAULT_CONSOLE_CONFIG, audio: { ...DEFAULT_CONSOLE_CONFIG.audio } };
  }
  const candidateThemeId =
    typeof raw.themeId === 'string' && UNIFIED_THEMES.some((t) => t.id === raw.themeId)
      ? raw.themeId
      : DEFAULT_THEME_ID;
  const activeCartId =
    raw.activeCartId === null || typeof raw.activeCartId === 'string'
      ? (raw.activeCartId as string | null)
      : DEFAULT_CONSOLE_CONFIG.activeCartId;
  const rawAudio = (raw.audio && typeof raw.audio === 'object' ? raw.audio : {}) as Partial<
    ConsoleConfig['audio']
  >;
  const rawContrast = Number(raw.displayContrast);
  const displayContrast = Number.isFinite(rawContrast)
    ? Math.max(-4, Math.min(4, Math.round(rawContrast)))
    : 0;
  return {
    themeId: candidateThemeId,
    activeCartId,
    displayContrast,
    pixelGridEnabled:
      typeof raw.pixelGridEnabled === 'boolean' ? raw.pixelGridEnabled : true,
    hapticsEnabled:
      typeof raw.hapticsEnabled === 'boolean' ? raw.hapticsEnabled : true,
    audio: {
      ...DEFAULT_CONSOLE_CONFIG.audio,
      ...rawAudio,
    },
  };
}

export async function requestDurableStorage(): Promise<boolean> {
  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      const already = await navigator.storage.persisted?.();
      if (already) return true;
      return await navigator.storage.persist();
    }
  } catch {
    // ignore unsupported environments
  }
  return false;
}

export async function loadConsoleConfig(): Promise<ConsoleConfig> {
  const saved = await kvGet<Record<string, unknown>>(CONFIG_KEY);
  return normalizeConfig(saved);
}

export async function saveConsoleConfig(config: ConsoleConfig): Promise<void> {
  await kvSet(CONFIG_KEY, config);
}

export async function loadCartridgeSave(cartId: string): Promise<unknown> {
  return kvGet<unknown>(CART_PREFIX + cartId);
}

export async function saveCartridgeSave(cartId: string, data: unknown): Promise<void> {
  await kvSet(CART_PREFIX + cartId, data);
}

export async function clearCartridgeSave(cartId: string): Promise<void> {
  await kvSet(CART_PREFIX + cartId, null);
}

export function buildSavBlob(
  config: ConsoleConfig,
  cartSaves: Record<string, unknown>,
): { blob: Blob; filename: string } {
  const payload = {
    magic: 'P01SAV' as const,
    version: 1 as const,
    exportedAt: new Date().toISOString(),
    config,
    cartSaves,
  };
  const checksum = fnv1aHex(JSON.stringify(payload));
  const envelope: SavFileEnvelope = { ...payload, checksum };
  const json = JSON.stringify(envelope, null, 2);
  const blob = new Blob([json], { type: 'application/octet-stream' });
  const dateTag = new Date().toISOString().slice(0, 10);
  const cartTag = config.activeCartId ? config.activeCartId.slice(0, 18) : 'console';
  return {
    blob,
    filename: `pocket01-${cartTag}-${dateTag}.sav`,
  };
}

export async function parseSavFile(
  file: File,
): Promise<{ config: ConsoleConfig; cartSaves: Record<string, unknown> }> {
  const text = await file.text();
  let parsed: Partial<SavFileEnvelope>;
  try {
    parsed = JSON.parse(text) as Partial<SavFileEnvelope>;
  } catch {
    throw new Error('CORRUPTED .SAV FORMAT');
  }

  if (parsed.magic !== 'P01SAV' || parsed.version !== 1 || !parsed.config) {
    throw new Error('UNRECOGNIZED POCKET-01 .SAV HEADER');
  }

  const verifyPayload = {
    magic: parsed.magic,
    version: parsed.version,
    exportedAt: parsed.exportedAt,
    config: parsed.config,
    cartSaves: parsed.cartSaves ?? {},
  };
  const expected = fnv1aHex(JSON.stringify(verifyPayload));
  if (parsed.checksum && parsed.checksum !== expected) {
    throw new Error('CHECKSUM MISMATCH IN .SAV FILE');
  }

  return {
    config: normalizeConfig(parsed.config as unknown as Record<string, unknown>),
    cartSaves: parsed.cartSaves ?? {},
  };
}
