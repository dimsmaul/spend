// Turns the advisor's bulk request (names, as the model writes them) into the bulk-edit engine's
// selector and patch (ids). Pure, so the card and tests share it.
import type { BulkPatch, BulkSelector } from '@/features/transactions';
import type { Wallet } from '@/types';
import { resolveWallet, type BulkRequest } from './actions';

export type EngineRequest =
  | { ok: true; selector: BulkSelector; patch: BulkPatch }
  | { ok: false; error: string; params?: Record<string, string> };

export function toEngine({ filter, set }: BulkRequest, wallets: Wallet[]): EngineRequest {
  const named = [...(filter.wallets ?? []), ...(set.wallet ? [set.wallet] : []), ...(set.transfer ? [set.transfer] : [])];
  const missing = named.find((name) => !resolveWallet(name, wallets));
  if (missing !== undefined) return { ok: false, error: 'advisor.action.unknownWallet', params: { name: missing } };
  const id = (name: string) => resolveWallet(name, wallets)!.id;
  const selector: BulkSelector = {
    filter: {
      ...(filter.wallets ? { wallets: filter.wallets.map(id) } : {}),
      ...(filter.categories ? { categories: filter.categories } : {}),
      ...(filter.type ? { type: filter.type } : {}),
      ...(filter.q ? { q: filter.q } : {}),
      ...(filter.min !== undefined ? { min: filter.min } : {}),
      ...(filter.max !== undefined ? { max: filter.max } : {}),
    },
    // Always explicit dates: the model was told to write them, and open ends mean "no limit".
    range: { from: filter.from ?? null, to: filter.to ?? null },
  };
  const patch: BulkPatch = set.transfer
    ? { kind: 'toTransfer', wallet_id: id(set.transfer), ...(set.fee !== undefined ? { admin_fee: set.fee } : {}) }
    : set.rules
    ? { kind: 'applyRules' }
    : {
        kind: 'set',
        ...(set.category ? { category: set.category } : {}),
        ...(set.wallet ? { wallet_id: id(set.wallet) } : {}),
        ...(set.description ? { description: set.description } : {}),
      };
  return { ok: true, selector, patch };
}
