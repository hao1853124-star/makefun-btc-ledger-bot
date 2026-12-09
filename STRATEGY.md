# Strategy note — BTC Ledger trend bot

## Idea
Trade only confirmed multi-candle uptrends, once per trend, and exit on a
trailing stop. The score is final BTC × (1 − worst drawdown), so avoiding
drawdowns and fees matters as much as catching moves. The 1-candle momentum
baseline whipsaws: on the practice window it made 440 trades, paid 0.232 BTC
of fees, finished at 0.788 BTC with a 21.2% worst drawdown (score
620,892,344,722 pBTC).

## Rules
- Per asset (ETH, SOL, RAY vs BTC), keep the last 8 closes (2 hours).
- Buy 25% of total holdings when the close is above the 8-candle mean AND at
  least 1.00% above the close 8 candles ago.
- While holding, track the highest close since entry; sell 100% when the close
  falls below the 8-candle mean OR 1.50% below that peak.
- All prices are exact integers (BigInt, pBTC); no floats anywhere.

## Ledger
The bot simulates the replay's ledger exactly: BTC balance, per-asset
quantities, fills at the next candle's open with the 0.3% fee, and spends
reserved for orders still waiting to fill. It only orders what can fill, so
on the practice window 0 of 864 decisions were rejected and the bot always
knows its true positions.

## Calibration (practice window Dec 1–4, `grade-local`, process driver)
- v1 (no ledger sim, 40% buys, 0.30% entry): 809,578,148,691 pBTC, 27 rejected.
- v2 (ledger sim, 25% buys, 0.30% entry): 852,789,849,058 pBTC, 0 rejected.
- Parameter sweep: the score rises with the entry threshold and plateaus at
  981–991B for momentum 100–200bp (fewer, cleaner trades). Shipped parameters
  (8 / 100bp / 150bp trail / 25%) sit in the middle of that plateau:
  **991,373,434,259 pBTC** — final 1.0158 BTC, worst drawdown 2.4%, 32 trades,
  0 rejected, 0.026 BTC of fees.

## Honest limits
The final window (Dec 11–14) is different data; no practice-window figure is
a promise. The plateau, not a sharp peak, is what makes these parameters worth
shipping: if the final window is choppy the bot trades little, finishes near
1.0 BTC with a small drawdown, and still scores near 1.0e12 pBTC. If strong
trends appear it rides them at 25% of holdings per asset.
