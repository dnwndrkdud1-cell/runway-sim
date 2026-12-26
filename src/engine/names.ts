import type { GameState } from './types'
export function resolveOfferName(s: GameState, id: string): { client: string; amount: number; title: string } | null {
  const c = s.contracts.find(x => x.id === id) ?? s.closed.find(x => x.id === id)
  return c ? { client: c.client, amount: c.listAmount, title: c.title } : null
}
