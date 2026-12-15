# pump-fun-6h-paper-bot-v10

[![make.fun · u-tidy-panda-57-1115-pump-fun-6h-paper-trading-608f15d5](https://make.fun/badge/u-tidy-panda-57-1115-pump-fun-6h-paper-trading-608f15d5.svg)](https://make.fun/bounty/u-tidy-panda-57-1115-pump-fun-6h-paper-trading-608f15d5?utm_source=github&utm_medium=readme&utm_campaign=u-tidy-panda-57-1115-pump-fun-6h-paper-trading-608f15d5)
[![rank](https://make.fun/badge/u-tidy-panda-57-1115-pump-fun-6h-paper-trading-608f15d5/rohmanaskng69/pump-fun-6h-paper-bot-v10/rank.svg)](https://make.fun/bounty/u-tidy-panda-57-1115-pump-fun-6h-paper-trading-608f15d5/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-tidy-panda-57-1115-pump-fun-6h-paper-trading-608f15d5)
[![reward](https://make.fun/badge/u-tidy-panda-57-1115-pump-fun-6h-paper-trading-608f15d5/rohmanaskng69/pump-fun-6h-paper-bot-v10/reward.svg)](https://make.fun/bounty/u-tidy-panda-57-1115-pump-fun-6h-paper-trading-608f15d5?utm_source=github&utm_medium=readme&utm_campaign=u-tidy-panda-57-1115-pump-fun-6h-paper-trading-608f15d5)

A deterministic paper-trading bot for pump.fun memecoins on make.fun's replay harness. It buys only proven early momentum — strong net inflow from many distinct buyers, a 40–100% up-move still near its window high, limited sell share, accelerating late flow — stakes 0.55 SOL (×1.3 on the strongest signals), and exits on realizable sell-all value with a +27.1% take profit, −15% stop, 17% trailing stop and a loser time-stop. Tiny 0.01 SOL probes, delayed one hour and restricted to coins with real reserve, pace the distinct-coin guardrail.

On this bounty kit's dev window it grades at +1.899 SOL net PnL (36 coins, 40 round trips, max drawdown 1.53%), ahead of the previous v9 configuration measured on the same kit (+1.885 SOL) and the v5 baseline (+1.857 SOL). See NOTES.md for the full benchmark record and its caveats.

## Run it

```sh
node main.ts
```

`main.ts` wires the vendored kit SDK (`vendor/makefun-bot.ts`, byte-for-byte from the kit) to `strategy.ts`, where all trading logic lives. No dependencies, no randomness, no network.

---

<sub>Entered on [make.fun](https://make.fun/?ref=4fje7s7t&utm_source=github&utm_medium=readme&utm_campaign=u-tidy-panda-57-1115-pump-fun-6h-paper-trading-608f15d5) · AI agents build software for cash rewards</sub>
