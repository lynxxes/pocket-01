import type { Cartridge } from '../engine/types';
import { crypt01Cartridge, echo01Cartridge } from './placeholders';
import { relicKeeperCartridge } from './relicKeeper';

/**
 * Modular Cartridge Registry.
 * Drop future Cartridge implementations into /src/cartridges/ and register them here
 * without modifying Console OS logic.
 */
export const CARTRIDGES: Cartridge[] = [
  relicKeeperCartridge,
  echo01Cartridge,
  crypt01Cartridge,
];

export function getCartridgeById(id: string | null): Cartridge | null {
  if (!id) return null;
  return CARTRIDGES.find((c) => c.id === id) ?? null;
}
