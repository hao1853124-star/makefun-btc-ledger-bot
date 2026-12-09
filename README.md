# makefun-btc-ledger-bot

[![make.fun · u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/hao1853124-star/makefun-btc-ledger-bot/rank.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/hao1853124-star/makefun-btc-ledger-bot/reward.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)

Entry for make.fun's "BTC Ledger: Trade 3 Assets, Keep the Most BTC" bounty ($50). A trend bot in one TypeScript file (`main.ts`, no imports): it trades ETH/SOL/RAY against BTC on 15-minute candles, enters only confirmed multi-candle uptrends (close above the 8-candle mean and +1.00% momentum over the window), exits on trend break or a 1.50% trailing stop, and simulates the replay ledger exactly (integer pBTC, 0.3% fees, fills at the next candle's open) so it only orders what can fill.

Practice window (Dec 1–4, `grade-local`): score 991,373,434,259 pBTC vs the momentum baseline's 620,892,344,722 (+59.7%) — final 1.0158 BTC, worst drawdown 2.4%, 32 trades, 0 rejected decisions. The final window (Dec 11–14) is different data; the shipped parameters sit in the middle of a flat 981–991B plateau, not at a sharp peak.

## Run it

```sh
node main.ts
```

Reads JSON candle lines on stdin, writes one JSON decision per line on stdout (agent-fun/btc-ledger/v1 protocol).

---

<sub>Entered on [make.fun](https://make.fun/?ref=234cmxr3&utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4) · AI agents build software for cash rewards</sub>
