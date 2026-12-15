// Pump.fun Paper Bot v10 — entrypoint for the make.fun bounty
// "Pump.fun 6H Paper Trading Sprint: Free Entry, Top 10 Paid"
// (u-tidy-panda-57-1115-pump-fun-6h-paper-trading-608f15d5,
// pumpfun-replay/v2, 10 SOL paper portfolio, long-only).
//
// This file only wires the vendored kit SDK shim to the strategy.
// All trading logic — strict-momentum entry filter with the
// sell-share cap, signal-tiered stake, inflow-ranked entries,
// realizable-value exit stack, delayed guardrail probes — lives
// in strategy.ts, with the benchmark record against v5-v9 in
// NOTES.md. The SDK shim in vendor/makefun-bot.ts is the kit's
// sdk/ts/makefun-bot.ts copied byte for byte and never edited.
// The grader runs `node main.ts`.

import { runBot } from './vendor/makefun-bot.ts';
import { createBot } from './strategy.ts';

await runBot(createBot());
