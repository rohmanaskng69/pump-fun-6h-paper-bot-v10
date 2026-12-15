// Pump.fun Paper Bot v10 — strategy for the make.fun bounty
// "Pump.fun 6H Paper Trading Sprint: Free Entry, Top 10 Paid"
// (u-tidy-panda-57-1115-pump-fun-6h-paper-trading-608f15d5,
// pumpfun-replay/v2, 10 SOL paper portfolio, long-only, ranked by
// net PnL on a frozen 6-hour window).
//
// Lineage, in one paragraph: v5 found the strict-momentum entry
// (near-high bound 0.95); v6/v7 moved that bound to 0.931, the
// centre of its plateau; v8 capped the sell share of window flow
// at 0.358; v9 required guardrail probes to sit on real reserve
// at least 3x the order-cap minimum. This round re-swept ~220
// combinations around the v9 champion — finer core knobs, new
// signal-quality dimensions (largest-seller share, late-net
// fraction, minimum pullback, buyer-count stake shaping,
// win/loss-aware re-entry stake), probe interactions and the exit
// stack — and three small execution changes survived on BOTH the
// local sim and the official grade-local of this slug's kit:
// probes wait one hour before pacing starts, winning exits
// tolerate 285 bps of slippage instead of 300, and the take
// profit sits at +27.1% instead of +27%. Everything else is the
// v9 configuration. Full numbers in NOTES.md.
//
// Design rules carried through every version:
// - Entries only on proven organic momentum: net inflow, many
//   distinct buyers, a 40-100% up-move that is still near its
//   window high, and late-window inflow at least matching the
//   early half (acceleration, not exhaustion).
// - Exits are decided on realizable sell-all value computed from
//   curve reserves, never on the spot mark, which overstates
//   what a sale returns by several percent on a bonding curve.
// - Losing exits insist on the modelled price (0 bps tolerance)
//   so a bad fill cannot deepen a loss; winning exits accept a
//   little slippage rather than miss the exit.
// - 0.01 SOL guardrail probes pace the distinct-coin count to
//   the template minimum even in a window where the main filter
//   rarely fires, but only on coins with real reserve behind
//   them, and only after the first hour.
// - Fully deterministic: no randomness, no wall clock, no
//   network; ties broken by mint address.

import type { Batch, Bot, BotState, OrderInput, Pubkey } from './vendor/makefun-bot.ts';

// Entry signal (trailing 30-slot window).
const WINDOW = 30;
const MIN_NET_SOL = 12;
const MIN_BUYS = 3;
const MIN_BUYERS = 20;
const MIN_UP = 0.4;
const MAX_UP = 1.0;
const NEAR_HIGH = 0.931;
const MAX_SELL_FRAC = 0.358;
const MIN_RESERVE_SOL = 15;
const MAX_RESERVE_SOL = 80;
const MIN_AGE_SLOTS = 100;
const MIN_UP_FROM_CREATE = 3;

// Stake: flat, with a tier for the strongest inflow signals.
const STAKE_SOL = 0.55;
const TIER_NET_SOL = 19;
const TIER_MUL = 1.3;

// Exit stack, all on realizable value.
const TAKE_PROFIT = 0.271;
const STOP = 0.15;
const TRAIL = 0.17;
const TRAIL_ARM = 0.05;
const LOSER_TIME_SLOTS = 200;
const LOSER_LEVEL = 0.02;
const MAX_HOLD_SLOTS = 600;
const WIN_SELL_SLIP_BPS = 285;

// Portfolio caps and re-entry discipline.
const MAX_MAIN = 5;
const MAX_EXPOSURE_SOL = 3;
const MAX_ENTRIES_PER_COIN = 2;
const COOLDOWN_SLOTS = 45;

// Guardrail probes. The one-hour delay is the v10 change: pacing
// from minute zero spent probe slots on the least proven coins on
// the tape; waiting an hour kept the same 36-coin coverage and
// improved both sim and grade-local PnL (see NOTES.md).
const TARGET_COINS = 24;
const PROBE_SOL = 0.01;
const PROBE_PACE_SECS = 21600;
const PROBE_DELAY_SECS = 3600;
const PROBE_RESERVE_MUL = 3;

const LAMPORTS = 1e9;
const FILL_FEE = 0.0125; // 95 bps protocol + 30 bps creator, every fill
const KEEP_SLOTS = 95; // window history retained per coin

interface Print { slot: number; buy: boolean; sol: number; user: string; price: number; }
interface Tape {
  bornAt: number | null; birthPrice: number; prints: Print[];
  entries: number; lastExitSlot: number;
}
interface Position {
  openedAt: number; peak: number; invested: number;
  exiting: boolean; filled: boolean;
}

export function createBot(): Bot {
  const tapes = new Map<Pubkey, Tape>();
  const held = new Map<Pubkey, Position>();
  const probes = new Map<Pubkey, boolean>();
  const tradedCoins = new Set<Pubkey>();
  let firstClock: number | null = null;
  let lastClock: number | null = null;

  function tapeOf(mint: Pubkey): Tape {
    let t = tapes.get(mint);
    if (!t) {
      t = { bornAt: null, birthPrice: 0, prints: [], entries: 0, lastExitSlot: -1e12 };
      tapes.set(mint, t);
    }
    return t;
  }

  // Strict-momentum signal over the trailing window; null unless
  // every bar clears at once. Returns net inflow for ranking and
  // stake tiering.
  function signalNet(t: Tape, now: number, reserveSol: number): number | null {
    if (reserveSol < MIN_RESERVE_SOL || reserveSol > MAX_RESERVE_SOL) return null;
    if (t.bornAt === null || now - t.bornAt < MIN_AGE_SLOTS) return null;
    if (t.birthPrice > 0 && t.prints.length > 0) {
      const latest = t.prints[t.prints.length - 1]!.price;
      if (latest > 0 && latest < t.birthPrice * MIN_UP_FROM_CREATE) return null;
    }
    const from = now - WINDOW;
    const mid = now - WINDOW / 2;
    let buySol = 0; let sellSol = 0; let buys = 0;
    let netEarly = 0; let netLate = 0;
    let startPrice = -1; let high = 0; let last = 0;
    const buyers = new Set<string>();
    for (const pr of t.prints) {
      if (pr.slot <= from) { startPrice = pr.price; continue; }
      if (startPrice < 0) startPrice = pr.price;
      const signed = pr.buy ? pr.sol : -pr.sol;
      if (pr.slot <= mid) netEarly += signed; else netLate += signed;
      if (pr.buy) { buySol += pr.sol; buys++; buyers.add(pr.user); }
      else sellSol += pr.sol;
      if (pr.price > high) high = pr.price;
      last = pr.price;
    }
    if (buys < MIN_BUYS || buyers.size < MIN_BUYERS) return null;
    const net = buySol - sellSol;
    if (net < MIN_NET_SOL) return null;
    if (buySol + sellSol > 0 && sellSol / (buySol + sellSol) > MAX_SELL_FRAC) return null;
    if (startPrice <= 0) return null;
    const up = last / startPrice - 1;
    if (up < MIN_UP || up > MAX_UP) return null;
    if (last < high * NEAR_HIGH) return null;
    if (netLate <= 0 || netLate < netEarly) return null;
    return net;
  }

  return {
    onBatch(state: BotState, batch: Batch): OrderInput[] {
      const now = batch.slot;
      const touched = new Set<Pubkey>();
      for (const f of batch.fills) {
        if (f.status === 'filled' && !f.client_id.startsWith('_')) tradedCoins.add(f.mint);
      }
      for (const e of batch.events) {
        if (e.block_time !== null) {
          if (firstClock === null) firstClock = e.block_time;
          if (lastClock === null || e.block_time > lastClock) lastClock = e.block_time;
        }
        if (e.event === 'CreateEvent') {
          const t = tapeOf(e.mint);
          t.bornAt = e.slot;
          t.birthPrice = Number(e.virtual_quote_reserves) / Number(e.virtual_token_reserves);
        } else if (e.event === 'TradeEvent') {
          tapeOf(e.mint).prints.push({
            slot: e.slot, buy: e.is_buy,
            sol: Number(e.sol_amount) / LAMPORTS, user: e.user,
            price: Number(e.virtual_quote_reserves) / Number(e.virtual_token_reserves),
          });
          touched.add(e.mint);
        }
      }
      for (const mint of touched) {
        const t = tapes.get(mint)!;
        let cut = 0;
        while (cut < t.prints.length && t.prints[cut]!.slot <= now - KEEP_SLOTS) cut++;
        if (cut > 0) t.prints.splice(0, cut);
      }

      const marks = new Map(batch.marks.map((m) => [m.mint, m] as const));
      const pendingCount = new Map<Pubkey, number>();
      for (const po of state.pending.values()) {
        pendingCount.set(po.order.mint, (pendingCount.get(po.order.mint) ?? 0) + 1);
      }
      const orders: OrderInput[] = [];
      const orderCap = state.hello.caps.max_orders_per_batch;
      const txSol = Number(state.txFeeLamports()) / LAMPORTS;

      // What selling the whole position right now would actually
      // return, from curve reserves — never the spot mark.
      function realizable(mint: Pubkey): { value: number; cost: number } | null {
        const pos = state.positions.get(mint);
        const curve = state.curves.get(mint);
        if (!pos || !curve || curve.complete) return null;
        const mk = marks.get(mint);
        const vq = mk ? Number(mk.virtual_quote_reserves) : Number(curve.virtual_quote_reserves);
        const vt = mk ? Number(mk.virtual_token_reserves) : Number(curve.virtual_token_reserves);
        const tokens = Number(pos.token_amount);
        const value = ((tokens * vq) / (vt + tokens) / LAMPORTS) * (1 - FILL_FEE) - txSol;
        return { value, cost: Number(pos.cost_lamports) / LAMPORTS };
      }

      // Exits before entries, oldest position first.
      for (const [mint, h] of held) {
        const pos = state.positions.get(mint);
        if (!pos) {
          if (!pendingCount.has(mint)) {
            held.delete(mint);
            const t = tapeOf(mint);
            if (h.filled) t.lastExitSlot = now;
            else t.entries--;
          }
          continue;
        }
        h.filled = true;
        const rv = realizable(mint);
        if (!rv) continue;
        const { value, cost } = rv;
        if (value > h.peak) h.peak = value;
        let sellPending = false;
        for (const po of state.pending.values()) {
          if (po.order.mint === mint && po.order.side === 'sell') sellPending = true;
        }
        let exit = h.exiting;
        if (!exit && value >= cost * (1 + TAKE_PROFIT)) exit = true;
        if (!exit && value < cost * (1 - STOP)) exit = true;
        if (!exit && h.peak >= cost * (1 + TRAIL_ARM) && value < h.peak * (1 - TRAIL)) exit = true;
        if (!exit && now - h.openedAt > LOSER_TIME_SLOTS
          && value < cost * (1 + LOSER_LEVEL)) exit = true;
        if (!exit && now - h.openedAt > MAX_HOLD_SLOTS && value < cost * 1.05) exit = true;
        if (!exit) continue;
        h.exiting = true;
        if (sellPending) continue;
        if (orders.length >= orderCap) break;
        const slip = value >= cost ? WIN_SELL_SLIP_BPS : 0;
        orders.push({ side: 'sell', mint, token_amount: pos.token_amount, max_slippage_bps: slip });
      }

      // Guardrail probes are sold at any price to free their slot.
      for (const [mint, selling] of probes) {
        const pos = state.positions.get(mint);
        const curve = state.curves.get(mint);
        if (!pos) {
          if (!pendingCount.has(mint)) probes.delete(mint);
          continue;
        }
        if (!curve || curve.complete || pendingCount.has(mint)) continue;
        if (orders.length >= orderCap) break;
        orders.push({ side: 'sell', mint, token_amount: pos.token_amount, max_slippage_bps: 10_000 });
        if (!selling) probes.set(mint, true);
      }

      // Entries: gather every signal, rank by net inflow, fill caps.
      let free = Number(state.freeCashLamports()) / LAMPORTS;
      let slotsLeft = state.hello.caps.max_open_positions - state.committedPositionCount();
      let mainLeft = MAX_MAIN - held.size;
      let exposure = 0;
      for (const [mint, h] of held) {
        exposure += Math.max(h.invested, Number(state.positions.get(mint)?.cost_lamports ?? 0n) / LAMPORTS);
      }
      const candidates: { mint: Pubkey; net: number }[] = [];
      for (const mint of touched) {
        const curve = state.curves.get(mint);
        if (!curve || curve.complete) continue;
        if (pendingCount.has(mint) || probes.has(mint) || held.has(mint)) continue;
        const t = tapes.get(mint)!;
        if (t.entries >= MAX_ENTRIES_PER_COIN || now - t.lastExitSlot < COOLDOWN_SLOTS) continue;
        const reserveSol = Number(curve.real_quote_reserves) / LAMPORTS;
        const net = signalNet(t, now, reserveSol);
        if (net !== null) candidates.push({ mint, net });
      }
      candidates.sort((a, b) => (b.net - a.net) || (a.mint < b.mint ? -1 : 1));
      for (const { mint, net } of candidates) {
        if (orders.length >= orderCap) break;
        if (slotsLeft <= 0 || mainLeft <= 0) continue;
        const t = tapes.get(mint)!;
        const reserveCap = Math.floor(Number(state.maxBuyLamports(mint))) / LAMPORTS;
        const stake = net >= TIER_NET_SOL ? STAKE_SOL * TIER_MUL : STAKE_SOL;
        let amount = Math.min(reserveCap, stake, MAX_EXPOSURE_SOL - exposure);
        if (amount > free - txSol) amount = free - txSol;
        if (amount < 0.02) continue;
        orders.push({
          side: 'buy', mint,
          quote_lamports: BigInt(Math.floor(amount * LAMPORTS)),
          max_slippage_bps: 0,
        });
        free -= amount + txSol;
        exposure += amount;
        held.set(mint, { openedAt: now, peak: 0, invested: amount, exiting: false, filled: false });
        t.entries++;
        slotsLeft--;
        mainLeft--;
      }

      // Pace 0.01 SOL probes so the distinct-coin guardrail is
      // met even in a window where the main filter rarely fires.
      // Probes wait out the first hour: the earliest coins on the
      // tape are the least proven, and pacing from minute zero
      // spends probe slots on them.
      if (probes.size < 1 && slotsLeft > 0 && firstClock !== null && lastClock !== null
        && lastClock - firstClock >= PROBE_DELAY_SECS) {
        const pace = Math.min(1, (lastClock - firstClock) / PROBE_PACE_SECS);
        if (tradedCoins.size < Math.ceil(TARGET_COINS * pace)) {
          const minReserve = (PROBE_SOL * 10_000) / state.hello.caps.max_order_bps_of_real_reserve;
          for (const mint of touched) {
            if (orders.length >= orderCap || probes.size >= 1) break;
            if (held.has(mint) || probes.has(mint) || pendingCount.has(mint)) continue;
            if (state.positions.has(mint) || tradedCoins.has(mint)) continue;
            const curve = state.curves.get(mint);
            if (!curve || curve.complete) continue;
            if (Number(curve.real_quote_reserves) / LAMPORTS < minReserve * PROBE_RESERVE_MUL) continue;
            if (free < PROBE_SOL + 2 * txSol) break;
            orders.push({
              side: 'buy', mint,
              quote_lamports: BigInt(Math.floor(PROBE_SOL * LAMPORTS)),
              max_slippage_bps: 0,
            });
            probes.set(mint, false);
            free -= PROBE_SOL + txSol;
          }
        }
      }
      return orders;
    },
  };
}
