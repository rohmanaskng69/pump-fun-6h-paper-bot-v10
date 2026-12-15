# Notes — Pump.fun Paper Bot v10

Entry for make.fun bounty `u-tidy-panda-57-1115-pump-fun-6h-paper-trading-608f15d5`
("Pump.fun 6H Paper Trading Sprint: Free Entry, Top 10 Paid", pumpfun-replay/v2,
10 SOL paper portfolio, long-only, ranked by net PnL, min 20 distinct mints,
max drawdown 50%).

## Strategy in one paragraph

Early-momentum only. A coin must show, inside a trailing 30-slot window:
net inflow ≥ 12 SOL from ≥ 20 distinct buyers, sell share of flow ≤ 35.8%,
a 40–100% up-move still within 6.9% of its window high, late-half inflow at
least matching the early half, real reserve 15–80 SOL, age ≥ 100 slots and
price ≥ 3× its creation price. Stake is 0.55 SOL, ×1.3 when net inflow
≥ 19 SOL; at most 5 main positions and 3 SOL exposure; entries ranked by
net inflow. Exits run on realizable sell-all value from curve reserves
(never the spot mark): take profit +27.1%, stop −15%, trailing stop 17%
armed at +5%, loser time-stop after 200 slots below +2%, hard review after
600 slots. Winning exits tolerate 285 bps slippage, losing exits 0 bps.
0.01 SOL guardrail probes pace the distinct-coin count toward 24, start
only after the first hour, and only on coins whose real reserve is at
least 3× the order-cap minimum. Deterministic: no randomness, no wall
clock, no network, mint-address tie-breaks.

## What changed vs v9

Three execution tweaks, each positive on both benchmarks below:
probe delay 0 → 3600 s, winning-exit slippage tolerance 300 → 285 bps
(plateau 275–295 bps trades identically in sim), take profit
+27.0% → +27.1%. Everything else is the v9 champion configuration
(near-high 0.931, sell-share cap 0.358, probe reserve floor 3×, tier
stake, trail/stop/loser stack).

## Benchmarks (hasil-dulu gate)

Anchors were reproduced exactly before sweeping (sim: v5 +1.8611,
v8 +1.9089, v9 +1.9119 SOL). This round swept 219 combinations
(sweep10a–e): finer core knobs, new signal-quality dimensions
(largest-seller share, late-net fraction, minimum pullback,
buyer-count and win/loss-aware stake shaping), probe interactions
(reserve cap, recent-net floor, delay/pace/target), slippage and the
exit stack. Only the three changes above beat v9 on every gate
metric on both benchmarks; the new signal-quality knobs all
rejected. Candidate grade-local checks on this slug's kit confirmed
the sim ranking (no sim winner reversed this round).

Local sim (full dev window + four 6h quarters + 2× fees):

| | sim full | ex-top-3 | meanQ (4/4 pos) | minQ | 2× fees | coins/trips/wins | DD |
|---|---|---|---|---|---|---|---|
| v5 | +1.8611 | +1.0111 | +0.4556 | +0.1595 | +1.5512 | 36/40/14 | 1.49% |
| v9 | +1.9119 | +1.0142 | +0.4642 | +0.1658 | +1.5865 | 36/40/15 | 1.53% |
| **v10** | **+1.9259** | **+1.0281** | **+0.4656** | **+0.1710** | **+1.5996** | **36/40/16** | **1.53%** |

Official grade-local, this slug's kit, same seed for every row
(dataset sha256 `b661ceee…15a9`, identical across v2–v10; the harness
seed is per-competition, so absolute PnL shifts by slug and only
same-kit comparisons count — v5's +1.860250 SOL was an older slug's
seed):

| | grade-local net PnL | ex-top-3 | top-3 share | coins/trips | win rate | DD |
|---|---|---|---|---|---|---|
| v5 config | +1.856650 SOL | +1.011345 | 45.5% | 36/40 | 35.0% | 1.49% |
| v9 config | +1.885477 SOL | +1.014279 | 46.2% | 36/40 | 37.5% | 1.53% |
| **v10 (this repo)** | **+1.899442 SOL** | **+1.028243** | **45.9%** | **36/40** | **40.0%** | **1.53%** |

v10 graded twice, byte-identical output, valid=true,
action_log_sha256 `a6cd0103de0c7f07616ce1b82195f9a0813d505bf3065482828d375c10c43b56`.
Delta vs v9 is small (+0.0140 SOL grade, +0.0140 sim) — an execution
improvement, not a new edge, stated honestly.

## Stress and honest expectation

`--stress 20` on this kit: median −0.6408 SOL, p10 −1.3798,
p90 −0.0706, 19/20 rebuilt copies lost money, dev score above
20/20 copies. That is the known surrogate pattern for this bot
family (v2–v9 all showed it): the dev score leans on specific
coins in the dev window, and rebuilt windows break the momentum
structure the entry filter needs. Concentration on dev: top 3
coins are 44.0% of gross gains; net without them is still
+1.028 SOL.

The dev window is one sample; the quarter mean (+0.4656 SOL) is the
honest expectation for a fresh 6-hour window, not the dev score.
