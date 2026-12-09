// BTC Ledger trend bot v2: confirmed-trend entries with a full ledger simulation.
//
// v1 scored 809,578,148,691 pBTC on the practice window (baseline: 620,892,344,722)
// but had 27 rejected decisions: a 40%-of-holdings buy can exceed the BTC
// balance once two positions are held, and the bot then mis-tracks what it
// holds. v2 simulates the replay's ledger exactly (integer pBTC, 0.3% fees,
// fills at the next candle's open), so it only orders what can fill and always
// knows its real positions. That also lets it size buys off the true balance.
// v2 (LOOKBACK 8, momentum 30bp, trail 100bp, buy 25%) scored 852,789,849,058
// with 0 rejections. A parameter sweep then showed the score rises with the
// entry threshold and plateaus at 981-991B for momentum 100-200bp (fewer,
// cleaner trades; 32 trades at 100bp/150bp trail vs 440 for the baseline), so
// the shipped parameters sit in the middle of that plateau, not at an extreme:
// LOOKBACK 8, BUY_MOM_BP 100, TRAIL_BP 150, BUY_PCT 25, scoring
// 991,373,434,259 pBTC on the practice window (final 1.0158 BTC, worst
// drawdown 2.4%, 32 trades, 0 rejected). The final window (Dec 11-14) is
// different data, so no practice-window figure is a promise; the plateau, not
// a sharp peak, is what makes these parameters worth shipping.
//
// Strategy, per asset, unchanged from v1: enter a confirmed multi-candle
// uptrend (close above the LOOKBACK-candle mean and at least BUY_MOM_BP above
// the close LOOKBACK candles ago), exit on trend break or a TRAIL_BP trailing
// stop. The score is final BTC x (1 - worst drawdown), so fewer, cleaner
// trades beat churn: v1 paid 0.113 BTC of fees on 98 trades vs the baseline's
// 0.232 BTC on 440.
//
// The grader runs `node /bot/main.ts` with this directory mounted at /bot.
// One file, no imports, erasable TypeScript (node 22 runs it as it is).

const STEP_MS = 15 * 60_000;
const LOOKBACK = 8; // candles in the trend window (2 hours)
const BUY_MOM_BP = 100; // 1.00% momentum over the window to enter
const TRAIL_BP = 150; // 1.50% below the peak since entry to exit
const BUY_PCT = 25; // percent of total holdings per entry
const SELL_PCT = 100;
const HOLD = { action: 'hold' } as const;
const SCALE = 1_000_000_000_000n; // pBTC per BTC, and 1e-12 units per asset unit

/** One asset's view: closes history, position, pending order, peak, last close. */
interface AssetView {
  closes: bigint[];
  qty: bigint; // in 1e-12 units
  lastClose: bigint; // pBTC per whole unit, 0 until first line
  pending: { side: 'buy' | 'sell'; t: number; spend: bigint; sellQty: bigint } | null;
  peak: bigint | null;
}

const views = new Map<string, AssetView>();
let btcBalance = SCALE; // 1 BTC of paper money, in pBTC

/** Value of a position at a price, floored, exactly as the replay values it. */
function value(qty: bigint, price: bigint): bigint {
  return (qty * price) / SCALE;
}

/** Total holdings E: BTC balance plus every position at its latest close. */
function totalHoldings(): bigint {
  let e = btcBalance;
  for (const v of views.values()) e += value(v.qty, v.lastClose);
  return e;
}

/** BTC still free to spend: balance less the spends of buys still waiting to fill. */
function freeBalance(): bigint {
  let free = btcBalance;
  for (const v of views.values()) {
    if (v.pending !== null && v.pending.side === 'buy') free -= v.pending.spend;
  }
  return free;
}

async function* stdinLines(): AsyncGenerator<string> {
  let rest: Buffer = Buffer.alloc(0);
  for await (const chunk of process.stdin as AsyncIterable<Buffer>) {
    rest = rest.length === 0 ? chunk : Buffer.concat([rest, chunk]);
    for (let nl = rest.indexOf(0x0a); nl !== -1; nl = rest.indexOf(0x0a)) {
      yield rest.subarray(0, nl).toString('utf8');
      rest = rest.subarray(nl + 1);
    }
  }
  if (rest.length > 0) yield rest.toString('utf8');
}

/** Mean of the closes, as a BigInt (floor). */
function sma(closes: bigint[]): bigint {
  let sum = 0n;
  for (const c of closes) sum += c;
  return sum / BigInt(closes.length);
}

function decide(line: string): object {
  let c: { asset?: unknown; t?: unknown; open?: unknown; close?: unknown };
  try {
    c = JSON.parse(line);
  } catch {
    return HOLD;
  }
  if (c === null || typeof c !== 'object') return HOLD;
  const { asset, t, open, close } = c;
  if (
    typeof asset !== 'string' ||
    !Number.isSafeInteger(t) ||
    typeof open !== 'string' ||
    typeof close !== 'string' ||
    !/^[0-9]{1,20}$/.test(open) ||
    !/^[0-9]{1,20}$/.test(close)
  )
    return HOLD;
  let v = views.get(asset);
  if (v === undefined)
    views.set(asset, (v = { closes: [], qty: 0n, lastClose: 0n, pending: null, peak: null }));
  const o = BigInt(open);
  const k = BigInt(close);
  const now = t as number;

  // Settle the pending order decided on this asset's previous line: it fills
  // at this candle's open only when this is the very next step; a later line
  // means it was rejected (no candle) and nothing changes.
  if (v.pending !== null) {
    const p = v.pending;
    v.pending = null;
    if (now === p.t + STEP_MS) {
      if (p.side === 'buy') {
        const bought = (((p.spend * 9970n) / 10000n) * SCALE) / o;
        if (bought > 0n) {
          v.qty += bought;
          btcBalance -= p.spend;
        }
      } else {
        const sold = p.sellQty > v.qty ? v.qty : p.sellQty;
        if (sold > 0n) {
          const proceeds = (value(sold, o) * 9970n) / 10000n;
          v.qty -= sold;
          btcBalance += proceeds;
        }
      }
    }
  }
  v.lastClose = k;
  v.closes.push(k);
  if (v.closes.length > LOOKBACK) v.closes.shift();
  const held = v.qty > 0n;
  if (held && (v.peak === null || k > v.peak)) v.peak = k;
  if (!held) v.peak = null;

  if (v.closes.length < LOOKBACK) return HOLD;
  const avg = sma(v.closes);
  const oldest = v.closes[0];
  // Momentum in basis points over the window, integer math.
  const momBp = ((k - oldest) * 10000n) / oldest;

  if (!held && k > avg && momBp >= BigInt(BUY_MOM_BP)) {
    const e = totalHoldings();
    const spend = (e * BigInt(BUY_PCT)) / 100n;
    if (spend > 0n && spend <= freeBalance()) {
      v.pending = { side: 'buy', t: now, spend, sellQty: 0n };
      return { action: 'buy', pct: BUY_PCT };
    }
    return HOLD;
  }
  if (held) {
    const trailHit = v.peak !== null && k * 10000n < v.peak * BigInt(10000 - TRAIL_BP);
    if (k < avg || trailHit) {
      // Sell 100%: the whole position (the replay caps at the position anyway).
      v.pending = { side: 'sell', t: now, spend: 0n, sellQty: v.qty };
      return { action: 'sell', pct: SELL_PCT };
    }
  }
  return HOLD;
}

for await (const line of stdinLines()) {
  if (!process.stdout.write(`${JSON.stringify(decide(line))}\n`))
    await new Promise<void>((resolve) => process.stdout.once('drain', resolve));
}
