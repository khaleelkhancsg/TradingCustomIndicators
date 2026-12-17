/*
 * MNQ Donchian on a 1-MINUTE (or 30-SECOND) chart: calculated on 2-minute bars, drawn on the chart's own candles.
 * (It also runs on a 2-minute chart, bar for bar. On a 30-second chart it builds the 2-minute bars, and the 1-minute bars
 * the VWAP skip and the tags read, from the 30-second ones: the same signals and trades as on a 1-minute chart.)
 *
 * Three presets (`preset`):
 *
 *   50K shipped    the 50K bot's book as the backtesting lab runs it (strategies/donchian_shipped.mjs on the
 *                  $3,000 eval): a 2-min close outside the PREVIOUS 30 bars' high/low, ADX(14) >= 25,
 *                  efficiency(20) >= 0.5 (or 0.45-0.5 when the 2-min EMA 125 is on the breakout's side of the
 *                  EMA 500: the slow-trend rescue), bar opening 08:30 <= t < 15:00 CT. A stop-entry 0.15 ATR
 *                  beyond the signal close, live 10 bars (re-placed as a limit if price is already through
 *                  it); stop 5 ATR (or nearer where the day would reach -$1,000), target 1.75 ATR; 8 lots.
 *                  Day: stop for the day at -$500 (breaker), +$750 (profit block) or -$1,000. Flat from the
 *                  2-min bar opening 15:04 CT. On the held-back months (Jul 15 - Sep 30 2026 starts, 90-day
 *                  pass measure) it passed 56.4% of combines; its coin-flip twin 26.4%.
 *
 *   25K best       the 60%-loop's best 25K setting (research/pass60_ledger.md): the same breakout, without the
 *                  rescue; taken only if the signal close is under LAST WEEK's high (longs) or over last week's
 *                  low (shorts) -- no chasing past the week's range; entered AT MARKET on the next 2-min bar's
 *                  open; target 1.25 ATR, stop 5 ATR from that open; out at the next open if it has not been
 *                  1 ATR in profit 40 bars (80 minutes) after entry; flat from 15:06. Size: 1 lot, 2 after a
 *                  winning trade, back to 1 after a loser. Day: stop for the day after 2 losing trades, at
 *                  +$200 a lot (the +$400 profit block the setting was tested with at 2 lots), or at -$600,
 *                  which the platform enforces LIVE: the stop is set no further than where the day would reach
 *                  -$600, and a loss that would pass it once commission is counted is booked at -$600.
 *                  Picked as best on 2025 - Jul 14 2026 with the $600 counted on closed trades only (worst period
 *                  65.2% of combines passed); with it enforced live, as here, its worst period is 53.3%. On the
 *                  held-back months it passed 35.9% either way (its coin-flip twin 23.2%): it did NOT hold up.
 *
 *   25K $1,250 bot  the $1,250 bot whole (strategies/donchian_1250.mjs, = mnqDonchian1250.js): the 50K breakout and
 *                  stop-entry, only WITH the 10-minute EMA 9/21 (last closed 10-minute bar); half size (4 -> 2 lots)
 *                  once the day's RTH range reaches 0.9 of its 10-session average; stop 5 ATR (or nearer where the day
 *                  would reach -$600), target 1.75 ATR; out at the next open after 20 bars (40 minutes) without 1 ATR
 *                  of profit; -$300 breaker, +$250 profit block, the $600 limit; flat from 15:06.
 *                  PLUS THE VWAP SKIP (`vwapSkip`, on for this preset): no order when the signal's last closed
 *                  1-minute bar is more than 7.3 1-minute ATRs (ATR 14) past the RTH VWAP on the breakout's own side.
 *                  Research (2026-12-15, research/donchian_ema_support.mjs + donchian_vwapdist_control.mjs, 90-day pass
 *                  measure): 2025 45.5% -> 67.9% (the 7.3 was fitted on 2025), 2026 57.9% -> 66.7%, held back (Jul 15
 *                  - Sep 30 starts) 43.6% -> 71.8%, where skipping as many signals at random averaged 37.0 / 48.7 /
 *                  49.3%. A LEAD, not a result: the reading was chosen after looking at 2026, it did not help the two
 *                  other presets, and it failed on NQ 2010-2018. It needs a 1-minute chart (it reads 1-minute bars).
 *
 * Both are 2-minute books: every reading, order and exit is decided on finished 2-minute bars, as the lab and the
 * bots do. On a 1-minute chart the 2-minute bars are built here, clock-aligned (:00-:02, :02-:04, ... ), from the
 * chart's own 1-minute bars; a 2-minute bar counts once its second minute has closed (or, after a gap, when the next
 * bar arrives). A poke through the channel on the first minute that is back inside by the second is no signal.
 *
 * `updates`: "close" (default) counts a 2-minute bar only once it has finished, so nothing drawn ever changes or
 * vanishes; "live" also counts the 2-minute bar whose second minute is still forming, so a signal can appear and go
 * again before that minute closes. The lab's research found reading on the forming bar adds nothing.
 *
 * WHAT IS DRAWN (on the 1-minute candle where the 2-minute bar closed)
 *   thin green/red lines   the Donchian channel the forming 2-minute bar is judged against
 *   grey dashed lines      every round 100 the session has reached (showRound100), each labelled, from where price first
 *                          came to it to now
 *   amber dashed lines     the 4 high-volume nodes of the 5 sessions before this one (showHvn), "HVN 29,712", across the
 *                          whole session. Context only: HVNs showed no bounce or break edge in the lab
 *   grey dotted lines      last week's high and low (25K best: the no-chase lines)
 *   ▲ BUY n / ▼ SELL n     a signal and what it places: a stop-entry (50K, $1,250 bot) or a market order at the next
 *                          open (25K best). ▲ 10m trend down / ▲ stretched 8.1 ATR past VWAP: refused by a gate.
 *                          △/▽ · trend: let through by the slow-trend rescue. · flip: closes the open trade first.
 *                          ▲ past week high: a breakout beyond last week's range, not taken (25K). A bare ▲:
 *                          already in that trade, or too late in the session
 *   gold / red / green     stop-entry (then the entry, for as long as the trade is open), stop, target
 *   + cleared 29,700 · - into 29,800 · + outside value · + broke a refusal  = +2   (showTags) readings beside a placed
 *                          signal: + adds confidence, - takes it away, no sign = no lean; green / red by the net. They are
 *                          DISPLAY ONLY: a round 100 just cleared / ahead before the target, where the signal sits
 *                          against the day's developing RTH value area, and a pin bar against it in the 5 bars before.
 *                          Each had a consistent lean in the lab's research and none is proven; they change no order.
 *   ● BOUGHT n @ price     the fill. TP / SL / TIME / FLIP / FLAT with the trade's dollars ($0.75 a side, no slippage)
 *   BOT DAY DONE           where the bot stops for the day (profit block, breaker, losers). With `dayStops` "show" (the
 *                          default) signals and their orders go on after it; "bot" stops them, as the bot trades.
 *   DAY DONE (day limit)   the platform's daily loss limit: no order after it either way (the account is closed for the
 *                          day); later signals show as "day limit hit, no order"
 *
 * WHERE LABELS GO (2026-12-15, 16): a signal's lines start at its candle and run right, below a buy's low / above a
 * sell's high, spaced in pixels so they stay apart and off the candles at any zoom. The BUY STOP / SL / TP labels sit at
 * the END of the line they name (yellow / red / green), just after its last bar and level with it, like a price tag, so
 * they keep to the line at any zoom; lines still running are labelled at the newest bar's right edge. Fills and exits go
 * just below the line at their bar. The orders still live on the newest bar (a waiting buy / sell stop, an open trade's
 * SL and TP) also span the whole chart as solid lines (showLiveLines); once crossed, filled or cancelled they go back to
 * their normal segment. Labels are each bar's own items, so Tradovate
 * draws a label while its bar is on screen (global items on historical bars drew nothing at all there). A bar that also closed a trade
 * starts its signal lines beyond that exit's label. A run of re-armed signals the same way labels its order once (the
 * lines show the levels), and grey labels (refusals) thin out to one per side in any
 * 5 two-minute bars. On 21 day / preset pairs of 2025-26 the mock's overlap count fell from 208 to 103.
 *
 * The day rules are modelled from this indicator's own trades: it assumes the account trades nothing else.
 * Verified in Node against the backtesting lab's engine, trade for trade, on 1- and 2-minute bars -- tradovate/
 * verify_1m.mjs in the backtesting project.
 */

const predef = require("./tools/predef");
const meta = require("./tools/meta");
let du = (v) => v, px = null, op = null;
try {
  const g = require("./tools/graphics");
  du = g.du || du; px = g.px || null; op = g.op || null;
} catch (e) { /* lines still work */ }
const xAt = (idx, dpx) => (op && px && dpx ? op(du(idx), "+", px(dpx)) : du(idx));

const COMMON = {
  period: 30, adxMin: 25, adxPeriod: 14, atrPeriod: 14, cooldownBars: 1, effPeriod: 20, effMin: 0.5,
  trendFast: 125, trendSlow: 500, trendMinBars: 1500, startCt: 510, endCt: 900,
  trigAtr: 0.15, armBars: 10, timeExitAtr: 1, lateContracts: 0, lateRangeAdr: 0, adrSessions: 10, vwapSkip: 0,
  emaFilter: false, emaTf: 10, emaFast: 9, emaSlow: 21,
  pointValue: 2, commission: 0.75, slip: 0.25, tick: 0.25, tfMs: 120000,
};
const PRESETS = {
  shipped50k: { ...COMMON, name: "50K shipped", entry: "stop", rescueMin: 0.45, flattenCt: 904, noEntryCt: 895,
                slAtr: 5, tpAtr: 1.75, contracts: 8, timeExitBars: 0,
                dayLossLimit: 1000, capStop: true, breaker: 500, profitBlock: 750, blockPerLot: 0, maxLosses: 0,
                weekGate: false, press: null },
  best25k:    { ...COMMON, name: "25K best", entry: "market", rescueMin: 0, flattenCt: 905, noEntryCt: 895,
                slAtr: 5, tpAtr: 1.25, contracts: 2, timeExitBars: 40,
                dayLossLimit: 600, capStop: true, breaker: 0, profitBlock: 0, blockPerLot: 200, maxLosses: 2,
                weekGate: true, press: { L0: 1, step: 1 } },
  bot1250:    { ...COMMON, name: "25K $1,250 bot", entry: "stop", rescueMin: 0.45, flattenCt: 905, noEntryCt: 895,
                slAtr: 5, tpAtr: 1.75, contracts: 4, lateContracts: 2, lateRangeAdr: 0.9, timeExitBars: 20,
                dayLossLimit: 600, capStop: true, breaker: 300, profitBlock: 250, blockPerLot: 0, maxLosses: 0,
                weekGate: false, press: null, emaFilter: true, vwapSkip: 7.3 },
};

// ── time: UTC -> America/Chicago with US DST rules, no Intl dependency ───
function nthSunday(y, m, n) { const dow = new Date(Date.UTC(y, m, 1)).getUTCDay(); return 1 + ((7 - dow) % 7) + 7 * (n - 1); }
function ctOffsetH(ms) {
  const y = new Date(ms).getUTCFullYear();
  return ms >= Date.UTC(y, 2, nthSunday(y, 2, 2), 8) && ms < Date.UTC(y, 10, nthSunday(y, 10, 1), 7) ? -5 : -6;
}
function ctOf(ms) { const t = new Date(ms + ctOffsetH(ms) * 3600000); return t.getUTCHours() * 60 + t.getUTCMinutes(); }
// The CME session as a day number: rolls over at 16:00 CT, inside the halt. Its week: the lab's weekOf.
function sessionOf(ms) { return Math.floor((ms + (ctOffsetH(ms) + 8) * 3600000) / 86400000); }
const weekOf = (sk) => Math.floor((sk + 3) / 7);
function roundTick(p, K) { return Math.floor(p / K.tick + 0.5) * K.tick; }
const NO_HIST = [];
const RING = 160;   // the most recent labels the newest bar also draws as global items, so they stay on screen

// ── indicators for 2-minute bar i, from bar i-1's state only (idempotent on re-calls) ──
function barState(bars, i, prev, o, h, l, c, ms, K) {
  const aA = 2 / (K.atrPeriod + 1), aX = 2 / (K.adxPeriod + 1);
  const tr = prev ? Math.max(h - l, Math.abs(h - prev.c), Math.abs(l - prev.c)) : h - l;
  const up = prev ? h - prev.h : 0, dn = prev ? prev.l - l : 0;
  const pdm = prev && up > dn && up > 0 ? up : 0, ndm = prev && dn > up && dn > 0 ? dn : 0;
  const atr = prev ? aA * tr + (1 - aA) * prev.atr : tr;
  const trX = prev ? aX * tr + (1 - aX) * prev.trX : tr;
  const pdmX = prev ? aX * pdm + (1 - aX) * prev.pdmX : pdm;
  const ndmX = prev ? aX * ndm + (1 - aX) * prev.ndmX : ndm;
  const pdi = trX === 0 ? 0 : (100 * pdmX) / trX, ndi = trX === 0 ? 0 : (100 * ndmX) / trX, s = pdi + ndi;
  const dx = s === 0 ? 0 : (100 * Math.abs(pdi - ndi)) / s;
  const adx = prev ? aX * dx + (1 - aX) * prev.adx : dx;
  let path = prev ? prev.path + Math.abs(c - prev.c) : 0;
  if (i > K.effPeriod) path -= Math.abs(bars[i - K.effPeriod].c - bars[i - K.effPeriod - 1].c);
  const eff = i >= K.effPeriod ? (path === 0 ? 0 : Math.abs(c - bars[i - K.effPeriod].c) / path) : NaN;
  let dh = NaN, dl = NaN, dhAt = -1, dlAt = -1;
  if (i >= K.period) {
    dh = -Infinity; dl = Infinity;
    for (let j = i - K.period; j < i; j++) { if (bars[j].h >= dh) { dh = bars[j].h; dhAt = j; } if (bars[j].l <= dl) { dl = bars[j].l; dlAt = j; } }
  }
  const side = i >= K.period ? (c > dh ? 1 : c < dl ? -1 : 0) : 0;
  const lastRaw = prev ? prev.lastRaw : -1e9;
  const raw = side !== 0 && !(i - lastRaw < K.cooldownBars) && !(adx < K.adxMin) ? side : 0;
  const ct = ctOf(ms), inWin = K.startCt <= ct && ct < K.endCt;
  const effOk = !(K.effMin > 0) || (Number.isFinite(eff) && eff >= K.effMin);
  const plain = raw !== 0 && inWin && effOk ? raw : 0;
  const aF = 2 / (K.trendFast + 1), aS = 2 / (K.trendSlow + 1);
  const tF = prev ? aF * c + (1 - aF) * prev.tF : c, tS = prev ? aS * c + (1 - aS) * prev.tS : c;
  const trend = Math.sign(tF - tS) || 0, settled = i + 1 >= K.trendMinBars;
  const rescued = plain === 0 && raw !== 0 && inWin && K.rescueMin > 0 && settled && Number.isFinite(eff) && eff >= K.rescueMin && trend === raw;
  const sig = plain !== 0 ? plain : rescued ? raw : 0;
  const sk = sessionOf(ms);
  // how much of its usual RTH range the day has covered (bot1250: half size once it reaches 0.9)
  let hist = prev ? prev.hist : NO_HIST, rHi = NaN, rLo = NaN;
  if (prev && prev.sk === sk) { rHi = prev.rHi; rLo = prev.rLo; }
  else if (prev) hist = hist.concat([prev.rHi > prev.rLo ? prev.rHi - prev.rLo : NaN]).slice(-K.adrSessions);
  if (inWin) { rHi = Number.isNaN(rHi) ? h : Math.max(rHi, h); rLo = Number.isNaN(rLo) ? l : Math.min(rLo, l); }
  let sum = 0, cnt = 0;
  for (const r of hist) if (r > 0) { sum += r; cnt++; }
  const adrPts = cnt ? sum / cnt : NaN, used = adrPts > 0 && Number.isFinite(rHi) ? (rHi - rLo) / adrPts : 0;
  const lots = K.lateRangeAdr > 0 && used >= K.lateRangeAdr ? K.lateContracts : K.contracts;
  // the 10-minute EMA 9/21 on clock-aligned 10-minute bars built from these 2-minute bars, a bucket counted once closed
  const bMs = K.emaTf * 60000, bkt = Math.floor(ms / bMs);
  let hF = prev ? prev.hF : NaN, hS = prev ? prev.hS : NaN, hLast = prev ? prev.hLast : NaN;
  if (K.emaFilter) {
    const aHF = 2 / (K.emaFast + 1), aHS = 2 / (K.emaSlow + 1);
    const close10 = (x) => { hF = Number.isFinite(hF) ? aHF * x + (1 - aHF) * hF : x; hS = Number.isFinite(hS) ? aHS * x + (1 - aHS) * hS : x; };
    if (prev && prev.bkt !== bkt && hLast !== prev.bkt) { close10(prev.c); hLast = prev.bkt; }
    if (ms - bkt * bMs === bMs - K.tfMs) { close10(c); hLast = bkt; }
  }
  const htf = Number.isFinite(hF) ? Math.sign(hF - hS) || 0 : 0;
  return { o, h, l, c, ms, ct, tr, atr, trX, pdmX, ndmX, adx, path, eff, dh, dl, dhAt, dlAt, side, raw,
           lastRaw: raw ? i : lastRaw, inWin, effOk, plain, tF, tS, trend, settled, rescued, sig, sk, lots,
           hist, rHi, rLo, adrPts, used, bkt, hF, hS, hLast, htf, flatCt: K.flattenCt, noEntryCt: K.noEntryCt };
}

// The stop-entry a 50K signal arms, in the live price convention (from the signal close, on real ticks); the
// stop nearer where the day would reach its loss limit after this trade's commission. null: no room left.
function armLevels(sb, dir, K, dayReal, lots) {
  const a = sb.atr, ref = sb.c, T = K.tick;
  const p = roundTick(ref + dir * Math.max(a * K.trigAtr, T), K);
  const raw = roundTick(ref - dir * Math.max(a * K.slAtr, T), K);
  let sl = raw, capped = false;
  if (K.capStop) {
    const budget = K.dayLossLimit + dayReal - 2 * K.commission * lots;
    if (!(budget >= K.pointValue * lots * T)) return null;
    const capPx = p - dir * (budget / (K.pointValue * lots));
    const cap = dir === 1 ? Math.ceil(capPx / T - 1e-9) * T : Math.floor(capPx / T + 1e-9) * T;
    capped = dir === 1 ? cap > raw : cap < raw;
    if (capped) sl = cap;
  }
  return { px: p, ref, lots, sl, capped, tp: roundTick(ref + dir * Math.max(a * K.tpAtr, T), K) };
}

// ── the order lifecycle with the day rules ─────────────────────────────────
const FLAT0 = { pos: 0, dir: 0, sl: 0, tp: 0, fill: 0, posSet: 0, lots: 0, entBar: -1, entAtr: 0, mx: 0, mn: 0, mkt: false,
                capped: false, limFill: false, armDir: 0, armPx: 0, armBar: -1, armBy: -1, armEp: 0, armLots: 0, armAtr: 0,
                armSlD: 0, armTpD: 0, armSlPx: 0, armTpPx: 0, armCapped: false, isLimit: false, armSet: 0, armCount: 0,
                dayReal: 0, dayLot: 0, dayLosses: 0, capHit: false, lastWin: false, doneShown: false };
const NSETS = 3, SETS = ["A", "B", "C"];
const blockedOf = (S, K) => S.capHit || (K.breaker > 0 && S.dayReal <= -K.breaker) || (K.profitBlock > 0 && S.dayReal >= K.profitBlock) ||
  (K.blockPerLot > 0 && S.dayLot >= K.blockPerLot) || (K.maxLosses > 0 && S.dayLosses >= K.maxLosses);
const blockReason = (S, K) => (S.capHit ? "day limit" : K.maxLosses > 0 && S.dayLosses >= K.maxLosses ? S.dayLosses + " losers"
  : (K.profitBlock > 0 && S.dayReal >= K.profitBlock) || (K.blockPerLot > 0 && S.dayLot >= K.blockPerLot) ? "profit block" : "breaker");
// What stops new orders. dayStops "bot": every day rule, as the bot trades. "show" (the indicator's default): only the
// platform's daily loss limit (the account cannot trade past it); the bot's own stops (breaker, profit block, losers) only
// mark DAY DONE, and the signals and their orders go on.
const stopsTrading = (S, K) => (K.dayStops === "bot" ? blockedOf(S, K) : S.capHit);
const lotsFor = (S, K, B) => (K.press ? K.press.L0 + (S.lastWin ? K.press.step : 0) : B.lots);

function stepOrders(S0, B, prevB, i, K) {
  const S = Object.assign({}, S0), ev = { seq: [] };   // seq: the bar's fills and exits, in the order they happened
  const s2 = prevB ? prevB.sig : 0;
  const flatNow = B.ct >= B.flatCt || B.ct < K.startCt;
  const book = (xp, why, exact) => {
    const d = S.pos, slip = K.research ? K.slip : 0;
    const avg = S.fill + d * slip, x = d === 1 ? xp - slip : xp + slip;
    let net = exact !== undefined ? exact : (x - avg) * d * K.pointValue * S.lots - 2 * K.commission * S.lots;
    // the day limit is the platform's: it closes the position the instant the day reaches it, so a stop whose loss
    // would pass it once commission is counted is booked at the limit (the lab's exact mode)
    if (K.capStop && K.dayLossLimit > 0 && !S.capHit && net < -K.dayLossLimit - S.dayReal - 1e-9) net = -K.dayLossLimit - S.dayReal;
    S.dayReal += net; S.dayLot += net / S.lots;
    if (net < 0) S.dayLosses += 1;
    S.lastWin = net > 0;
    if (K.dayLossLimit > 0 && S.dayReal <= -K.dayLossLimit) S.capHit = true;
    // a bar can hold two exits: an opposite signal closes the trade at the open, then the new market entry is
    // stopped or paid inside the same bar. The first is kept as exit0.
    if (ev.exit) ev.exit0 = ev.exit;
    ev.exit = { why, px: xp, pnl: net, capped: why === "SL" && S.capped, lots: S.lots };
    ev.seq.push({ t: "exit", why, pnl: net });
    if (blockedOf(S, K) && !S.doneShown) { ev.dayDone = { reason: blockReason(S, K), day: S.dayReal }; S.doneShown = true; }
    else if (S.capHit && ev.dayDone === undefined && blockReason(S, K) === "day limit" && S.doneLimit !== true) { ev.dayDone = { reason: "day limit", day: S.dayReal }; }
    if (S.capHit) S.doneLimit = true;
    S.pos = 0;
  };
  // A new session: a trade still open came through a session that ended before the flat time (an early close): it
  // is out at that session's last close, on that day's books, as the lab's engine has it.
  if (!prevB || B.sk !== prevB.sk) {
    if (prevB && S.pos !== 0) { book(prevB.c, "FLAT"); ev.exit.early = true; ev.exit.at = prevB.x; ev.seq[ev.seq.length - 1].atMs = prevB.ms; }
    S.dayReal = 0; S.dayLot = 0; S.dayLosses = 0; S.capHit = false; S.doneShown = false; S.doneLimit = false;
  }
  // 1. a working stop-entry (50K). A signal the other way cancels it at this open, before it can fill.
  if (S.pos === 0 && S.armDir !== 0) {
    const opposite = s2 !== 0 && s2 !== S.armDir;
    if (flatNow || i > S.armBy || stopsTrading(S, K) || opposite) {
      ev.expire = { dir: S.armDir, px: S.armPx, why: opposite ? "cancelled" : "no fill" };
      S.armDir = 0;
    } else if (i > S.armBar) {
      const a = S.armDir, p = S.armPx;
      let hit;
      if (i === S.armBar + 1 && !S.isLimit && (a === 1 ? B.o >= p : B.o <= p)) { S.isLimit = true; hit = a === 1 ? B.l <= p : B.h >= p; }
      else hit = S.isLimit ? (a === 1 ? B.l <= p : B.h >= p) : (a === 1 ? B.h >= p : B.l <= p);
      if (hit) {
        S.pos = a; S.dir = a; S.fill = p; S.posSet = S.armSet; S.armDir = 0; S.limFill = S.isLimit; S.mkt = false;
        S.lots = S.armLots; S.entBar = i; S.entAtr = S.armAtr; S.mx = p; S.mn = p;
        if (K.research) {
          const avg = p + a * K.slip, rawSl = S.armEp - a * S.armSlD;
          if (K.capStop) {
            const lossPx = avg - a * ((K.dayLossLimit + S.dayReal) / (K.pointValue * S.lots));
            S.sl = a === 1 ? Math.max(rawSl, lossPx) : Math.min(rawSl, lossPx);
            S.capped = a === 1 ? (S.sl === lossPx && lossPx > rawSl) : (S.sl === lossPx && lossPx < rawSl);
          } else { S.sl = rawSl; S.capped = false; }
          S.tp = S.armEp + a * S.armTpD;
        } else { S.sl = S.armSlPx; S.tp = S.armTpPx; S.capped = S.armCapped; }
        ev.fill = { dir: a, px: p, limit: S.isLimit, lots: S.lots };
        ev.seq.push({ t: "fill", dir: a, lots: S.lots });
      }
    }
  }
  // 2. an open position: a gap through the stop at this open; the exits decided on the closed bar (the time exit,
  // an opposite signal) at this open; only then this bar's range against the stop and target.
  if (S.pos !== 0) {
    if (flatNow) { book(B.o, "FLAT"); return { S, ev }; }
    const d = S.pos, sl = S.sl, tp = S.tp;
    if (prevB && i - 1 >= S.entBar) {
      if (i - 1 === S.entBar && !S.mkt) { S.mx = Math.max(S.mx, prevB.c); S.mn = Math.min(S.mn, prevB.c); }
      else { S.mx = Math.max(S.mx, prevB.h); S.mn = Math.min(S.mn, prevB.l); }
    }
    const capCut = K.research && S.capped ? -K.dayLossLimit - S.dayReal : undefined;
    if (d === 1 ? B.o <= sl : B.o >= sl) { book(B.o, "SL", capCut); return { S, ev }; }
    if (K.timeExitBars > 0 && i - 1 - S.entBar >= K.timeExitBars) {
      const avg = K.research ? S.fill + d * K.slip : S.fill, fav = d === 1 ? S.mx - avg : avg - S.mn;
      if (fav < K.timeExitAtr * S.entAtr) { book(B.o, "TIME"); return { S, ev }; }
    }
    if (s2 !== 0 && s2 !== S.pos) book(B.o, "FLIP");
    else {
      const tpOk = (hit) => hit && !(S.limFill && S.entBar === i && (d === 1 ? B.c < tp : B.c > tp));
      if (d === 1) { if (B.l <= sl) { book(sl, "SL", capCut); return { S, ev }; } if (tpOk(B.h >= tp)) { book(tp, "TP"); return { S, ev }; } }
      else { if (B.h >= sl) { book(sl, "SL", capCut); return { S, ev }; } if (tpOk(B.l <= tp)) { book(tp, "TP"); return { S, ev }; } }
      return { S, ev };
    }
  }
  // 3. the previous bar's signal: a stop-entry (50K; a newer one replaces it) or a market order at this open (25K),
  // if its gate lets it through and the day is not done
  if (S.pos === 0 && s2 !== 0 && prevB.enter && !flatNow && !stopsTrading(S, K) && B.ct < B.noEntryCt) {
    const a = prevB.atr, lots = lotsFor(S, K, prevB);
    if (a > 0 && K.entry === "market") {
      const ref = B.o, slD = Math.max(a * K.slAtr, K.tick), tpD = Math.max(a * K.tpAtr, K.tick);
      S.pos = s2; S.dir = s2; S.fill = ref; S.lots = lots; S.entBar = i; S.entAtr = a; S.mx = ref; S.mn = ref;
      S.mkt = true; S.limFill = false; S.capped = false; S.posSet = S.armCount % NSETS; S.armCount = S.armCount + 1;
      S.sl = K.research ? ref - s2 * slD : roundTick(ref - s2 * slD, K); S.tp = K.research ? ref + s2 * tpD : roundTick(ref + s2 * tpD, K);
      // the day limit as the platform enforces it: the stop no further than where the day would reach it (from the real
      // fill, slippage included, as the engine measures it); on real ticks, rounded toward the entry
      if (K.capStop && K.dayLossLimit > 0) {
        const avg = K.research ? ref + s2 * K.slip : ref, room = K.dayLossLimit + S.dayReal;
        let lossPx = avg - s2 * (room / (K.pointValue * lots));
        if (!K.research) lossPx = s2 === 1 ? Math.ceil(lossPx / K.tick - 1e-9) * K.tick : Math.floor(lossPx / K.tick + 1e-9) * K.tick;
        if (s2 === 1 ? lossPx > S.sl : lossPx < S.sl) { S.sl = lossPx; S.capped = true; }
      }
      ev.fill = { dir: s2, px: ref, limit: false, lots, market: true };
      ev.seq.push({ t: "fill", dir: s2, lots });
      // the entry bar's whole range came after a fill at its open: the stop first, then the target
      const cut = K.research && S.capped ? -K.dayLossLimit - S.dayReal : undefined;
      if (s2 === 1) { if (B.l <= S.sl) book(S.sl, "SL", cut); else if (B.h >= S.tp) book(S.tp, "TP"); }
      else { if (B.h >= S.sl) book(S.sl, "SL", cut); else if (B.l <= S.tp) book(S.tp, "TP"); }
      return { S, ev };
    }
    let L = null;
    if (!(a > 0)) L = null;
    else if (K.research) {
      const ref = B.o, slD = Math.max(a * K.slAtr, K.tick), tpD = Math.max(a * K.tpAtr, K.tick);
      L = { px: ref + s2 * Math.max(a * K.trigAtr, K.tick), ref, lots, sl: ref - s2 * slD, tp: ref + s2 * tpD, capped: false, slD, tpD };
    } else {
      L = armLevels(prevB, s2, K, S.dayReal, lots);
      if (L) { L.slD = Math.abs(L.ref - L.sl); L.tpD = Math.abs(L.tp - L.ref); }
    }
    if (L) {
      S.isLimit = false; S.armDir = s2; S.armBar = i; S.armBy = i + K.armBars; S.armEp = L.ref; S.armPx = L.px;
      S.armSlD = L.slD; S.armTpD = L.tpD; S.armSlPx = L.sl; S.armTpPx = L.tp; S.armCapped = L.capped;
      S.armLots = lots; S.armAtr = a; S.armSet = S.armCount % NSETS; S.armCount = S.armCount + 1;
      ev.arm = { dir: s2, px: L.px, ref: L.ref, lots, sl: L.sl, tp: L.tp };
    }
  }
  return { S, ev };
}

// Will the signal on bar B place an order at the next bar? Known at B's close, except an exit the next bar could
// trigger first. A flip's result is estimated at this close.
function previewArm(S, B, K) {
  if (B.sig === 0 || !B.enter || S.pos === B.sig || !(B.atr > 0) || stopsTrading(S, K)) return null;
  const nct = ctOf(B.ms + K.tfMs);
  if (nct < K.startCt || nct >= B.noEntryCt || nct >= B.flatCt) return null;
  let day = S.dayReal, st = S;
  if (S.pos !== 0) {
    const net = (B.c - S.fill) * S.pos * K.pointValue * S.lots - 2 * K.commission * S.lots;
    day += net;
    st = Object.assign({}, S, { dayReal: day, dayLot: S.dayLot + net / S.lots, dayLosses: S.dayLosses + (net < 0 ? 1 : 0), lastWin: net > 0,
                                capHit: K.dayLossLimit > 0 && day <= -K.dayLossLimit });
    if (stopsTrading(st, K)) return null;
  }
  const lots = lotsFor(st, K, B);
  if (K.entry === "market") {
    const ref = B.c;   // the next open is not known yet: the levels from the close, as an estimate
    return { market: true, px: ref, ref, lots, sl: roundTick(ref - B.sig * Math.max(B.atr * K.slAtr, K.tick), K), tp: roundTick(ref + B.sig * Math.max(B.atr * K.tpAtr, K.tick), K), capped: false };
  }
  return armLevels(B, B.sig, K, day, lots);
}

// ── the tags beside a signal: display only, they never change an order ─────────────────────
// Readings with a consistent lean in the backtesting lab's research, none proven (2026-12-15):
//   round 100s       research/donchian_levels.mjs + donchian_round100_check.mjs: a breakout that had just cleared a round
//                    100 (within 0.5 ATR behind) did better in 2019-24, 2025 and 2026 on two of the three books; one ahead
//                    before the target did worse in 2025-26 only
//   value area       research/donchian_absorption.mjs: a breakout from inside the day's developing RTH value area (70%)
//                    did worse than one already outside it its way, in all six book-years, not significant
//   broke a refusal  research/pin_bars.mjs: a pin bar (one wick >= the body, the other <= half of it) AGAINST the breakout
//                    in the five 2-minute bars before it marked the better trades of the two shipped books in both years
const pinOf = (o, h, l, c) => { const body = Math.max(Math.abs(c - o), 0.25), up = h - Math.max(o, c), dn = Math.min(o, c) - l;
  return up >= body && dn <= 0.5 * up ? -1 : dn >= body && up <= 0.5 * dn ? 1 : 0; };
function vpNew() { return { bins: {}, total: 0, lo: Infinity, hi: -Infinity }; }
// a bar's volume spread evenly over its 1-point bins, as the lab's Profile.add
function vpAdd(P, low, high, vol) {
  if (!(vol > 0)) return;
  const s = Math.floor(low), e = Math.floor(high), w = vol / (e - s + 1);
  for (let k = s; k <= e; k++) P.bins[k] = (P.bins[k] || 0) + w;
  P.total += vol; if (s < P.lo) P.lo = s; if (e > P.hi) P.hi = e;
}
// the value area as the lab's Profile.valueArea: out from the POC (lowest of a tie), always to the heavier neighbour (a tie
// goes up), until frac of the volume is inside
function vpValueArea(P, frac) {
  let poc = P.lo, mx = -1;
  for (let k = P.lo; k <= P.hi; k++) { const x = P.bins[k] || 0; if (x > mx) { mx = x; poc = k; } }
  let lo = poc, hi = poc, acc = mx; const target = frac * P.total;
  while (acc < target) {
    const up = hi < P.hi ? P.bins[hi + 1] || 0 : -1, dn = lo > P.lo ? P.bins[lo - 1] || 0 : -1;
    if (up < 0 && dn < 0) break;
    if (up >= dn) { hi++; acc += up; } else { lo--; acc += dn; }
  }
  return { val: lo + 0.5, vah: hi + 0.5 };
}
// The high-volume nodes of the 5 whole sessions before this one (all hours), as the lab's compositeLevels: 1-point bins,
// smoothed with a Gaussian of 1.5% of the 10-session average RTH range (at least 1 bin), peaks at least 8% of that range
// apart and at least a tenth of the tallest, the 4 most prominent. Fixed for the session.
function gaussSmooth(v, sigma) {
  const n = v.length, r = Math.ceil(4 * sigma), w = []; let sum = 0;
  for (let k = -r; k <= r; k++) { const x = Math.exp(-0.5 * (k / sigma) * (k / sigma)); w.push(x); sum += x; }
  const at = (i) => { const m = 2 * n; let j = ((i % m) + m) % m; if (j >= n) j = m - 1 - j; return v[j]; };
  const out = new Array(n);
  for (let i = 0; i < n; i++) { let s2 = 0; for (let k = -r; k <= r; k++) s2 += w[k + r] * at(i + k); out[i] = s2 / sum; }
  return out;
}
function findPeaks(y, distance, minProm) {
  const n = y.length, peaks = [];
  for (let i = 1; i < n - 1; i++) {
    if (!(y[i] > y[i - 1])) continue;
    let j = i; while (j + 1 < n && y[j + 1] === y[i]) j++;
    if (j + 1 < n && y[j + 1] < y[i]) peaks.push((i + j) >> 1);
    i = j;
  }
  const order = peaks.slice().sort((a, b) => y[b] - y[a]), keep = new Set(peaks), out = [];
  for (const p of order) { if (!keep.has(p)) continue; for (const q of peaks) if (q !== p && Math.abs(q - p) < distance) keep.delete(q); }
  for (const p of peaks) {
    if (!keep.has(p)) continue;
    let l = y[p], r = y[p];
    for (let i = p - 1; i >= 0 && y[i] <= y[p]; i--) if (y[i] < l) l = y[i];
    for (let i = p + 1; i < n && y[i] <= y[p]; i++) if (y[i] < r) r = y[i];
    if (y[p] - Math.max(l, r) >= minProm) out.push({ i: p, prom: y[p] - Math.max(l, r) });
  }
  return out;
}
function compositeHvns(done, rthRanges, nodes) {
  if (done.length < 5) return null;
  let sum = 0, c = 0; for (const r of rthRanges.slice(-10)) if (r === r) { sum += r; c++; }
  if (c < 5) return null;
  const U = sum / c, last = done.slice(-5);
  let lo = Infinity, hi = -Infinity; for (const d of last) { lo = Math.min(lo, d.lo); hi = Math.max(hi, d.hi); }
  const raw = new Array(hi - lo + 1).fill(0);
  for (const d of last) for (let k = d.lo; k <= d.hi; k++) raw[k - lo] += d.bins[k] || 0;
  const sm = gaussSmooth(raw, Math.max(1, 0.015 * U));
  let mx = 0; for (const x of sm) if (x > mx) mx = x;
  const top = findPeaks(sm, Math.max(2, Math.floor(0.08 * U)), 0.1 * mx).sort((a, b) => b.prom - a.prom).slice(0, nodes);
  return { U, prices: top.map((t) => lo + t.i + 0.5).sort((a, b) => a - b) };
}
const thou = (v) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

const down = (v, dp) => { const m = Math.pow(10, dp); return (Math.floor(v * m) / m).toFixed(dp); };
function readings(B) { return ["ADX " + down(B.adx, 0), "eff " + down(B.eff, 2) + (B.rescued ? " + trend" : "")].join(" · "); }
function refusal(B, K) {
  const r = [];
  if (B.adx < K.adxMin) r.push("ADX " + down(B.adx, 0));
  if (!B.effOk) r.push("eff " + down(B.eff, 2) + (K.rescueMin > 0 && B.raw !== 0 && B.eff >= K.rescueMin ? (B.settled ? " vs trend" : ", no trend yet") : ""));
  return "× " + r.join(" · ");
}
const usd = (v) => (v >= 0 ? "+$" : "-$") + String(Math.round(Math.abs(v))).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const COL = { up: "#26a65b", dn: "#d1566e", gold: "#e0c341", time: "#e0893a", grey: "#9aa4b2", day: "#c9a0ff", week: "#8a8f98", round: "#7d8590", hvn: "#c08a3e" };
const num = (v, d) => (v !== undefined && v !== null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d);

class mnqDonchian1m {
  init() { this.m = []; this.b2 = []; this.s2 = []; this.vp = null; this.cp = null; }

  // the day's RTH volume profile from FINISHED 1-minute bars (a bar is added once the next one has arrived, so a re-called
  // forming bar is never counted twice); a new session starts a new one
  vpCatchUp(idx) {
    if (idx === 0 || !this.vp) { this.vp = { next: 0, sk: null, P: vpNew() }; this.cp = { sk: null, cur: null, done: [], rth: [], hvn: null }; }
    while (this.vp.next < idx) {
      const q = this.m[this.vp.next]; this.vp.next++;
      if (!q) continue;
      if (q.sk1 !== this.vp.sk) { this.vp.sk = q.sk1; this.vp.P = vpNew(); }
      if (q.ct1 >= 510 && q.ct1 < 900) vpAdd(this.vp.P, q.l1, q.h1, q.v1);
      // the session's whole profile (every hour) and its RTH range, for the composite
      const cp = this.cp;
      if (q.sk1 !== cp.sk) this.cpRoll(q.sk1);
      vpAdd(cp.cur.P, q.l1, q.h1, q.v1);
      if (q.ct1 >= 510 && q.ct1 < 900) { cp.cur.rHi = Math.max(cp.cur.rHi, q.h1); cp.cur.rLo = Math.min(cp.cur.rLo, q.l1); }
    }
  }

  // a new session: the last one joins the finished list, and the HVNs for the new one are worked out from the 5 before it
  cpRoll(sk) {
    const cp = this.cp;
    if (cp.cur) {
      if (cp.cur.P.total > 0) cp.done.push({ lo: cp.cur.P.lo, hi: cp.cur.P.hi, bins: cp.cur.P.bins });
      if (cp.done.length > 5) cp.done.shift();
      cp.rth.push(cp.cur.rHi > cp.cur.rLo ? cp.cur.rHi - cp.cur.rLo : NaN);
      if (cp.rth.length > 10) cp.rth.shift();
    }
    cp.sk = sk; cp.cur = { P: vpNew(), rHi: -Infinity, rLo: Infinity };
    cp.hvn = compositeHvns(cp.done, cp.rth, 4);
  }

  // the tags for a signal on 2-minute bar k, whose last 1-minute bar is `gate`
  tagsFor(k, B, gate, K) {
    const d = B.sig, c = B.c, a = B.atr, tags = [];
    if (a > 0) {
      // the round 100 at or behind the close (the breakout's side) and the next one ahead
      const behind = d > 0 ? Math.floor(c / 100) * 100 : Math.ceil(c / 100) * 100, nextR = behind + d * 100;
      const back = d * (c - behind), fwd = d * (nextR - c);
      if (back > 0 && back <= 0.5 * a) tags.push({ t: "cleared " + thou(behind), s: 1 });
      if (fwd > 0 && fwd <= K.tpAtr * a) tags.push({ t: "into " + thou(nextR), s: -1 });
    }
    if (gate && gate.ct1 >= 510 && gate.ct1 < 900 && this.vp && this.vp.sk === gate.sk1) {
      let P = this.vp.P;
      if (gate.idx1 >= this.vp.next) { P = { bins: Object.assign({}, P.bins), total: P.total, lo: P.lo, hi: P.hi }; vpAdd(P, gate.l1, gate.h1, gate.v1); }
      if (P.total > 0) {
        const va = vpValueArea(P, 0.7), above = c > va.vah, below = c < va.val;
        B.valueSide = !above && !below ? 1 : (d > 0 ? above : below) ? 0 : 2;
        tags.push(B.valueSide === 1 ? { t: "inside value", s: -1 } : B.valueSide === 0 ? { t: "outside value", s: 1 } : { t: "outside value, against", s: 0 });
      }
    }
    let refused = false;
    for (let j = Math.max(0, k - 5); j < k; j++) { const q = this.b2[j]; if (q && pinOf(q.o, q.h, q.l, q.c) === -d) refused = true; }
    B.refused = refused;
    // the $1,250 bot's breakouts showed no lean either way after a refusal; the two shipped books' did better
    if (refused) tags.push({ t: "broke a refusal", s: K.emaFilter ? 0 : 1 });
    return tags;
  }

  // The settings: the preset, then the few a chart may change. A chart saved before a setting existed hands the
  // indicator nothing for it, so every setting falls back to the preset's.
  config() {
    const P = this.props || {};
    const base = PRESETS[P.preset] || PRESETS.shipped50k;
    const K = Object.assign({}, base, { research: !!P.__research });
    // `contracts`: 0 (the default) keeps the preset's size; before 2026-12-15 it defaulted to 8, the 50K preset's own
    if (P.contracts !== undefined && num(P.contracts, 0) > 0 && !base.press) K.contracts = num(P.contracts, base.contracts);
    if (K.lateRangeAdr > 0 && K.contracts !== base.contracts) K.lateContracts = Math.max(1, Math.round(K.contracts * base.lateContracts / base.contracts));
    K.dayStops = P.dayStops === "bot" ? "bot" : "show";
    if (P.vwapSkip === "off") K.vwapSkip = 0;
    else if (P.vwapSkip === "on") K.vwapSkip = PRESETS.bot1250.vwapSkip;
    if (P.__noPress) K.press = null;
    if (P.__dayLossLimit !== undefined) K.dayLossLimit = num(P.__dayLossLimit, K.dayLossLimit);
    return K;
  }

  // One 2-minute bar has closed: its readings, its order step. k = its index among the 2-minute bars.
  close2(k, a, gate, K) {
    const prevB = k > 0 ? this.b2[k - 1] : undefined;
    const B = barState(this.b2, k, prevB, a.o, a.h, a.l, a.c, a.bucket * K.tfMs, K);
    // 25K: no chasing past last week's range (the lab's week-levels band, "nochase": a long needs the close under
    // last week's high, a short over last week's low; no week behind it yet, nothing is taken)
    B.weekHi = gate.pH; B.weekLo = gate.pL; B.x = a.lastIdx;
    const wk = Number.isFinite(gate.pH) && Number.isFinite(gate.pL) && gate.pH > gate.pL;
    B.weekOk = !K.weekGate || (B.sig === 1 ? wk && B.c < gate.pH : B.sig === -1 ? wk && B.c > gate.pL : true);
    // bot1250: only with the 10-minute EMA 9/21
    B.htfOk = !K.emaFilter || B.htf === B.sig;
    // the VWAP skip (research/donchian_ema_support.mjs): no order when the signal's last closed 1-minute bar is more
    // than vwapSkip 1-minute ATRs past the RTH VWAP on the breakout's own side -- the move is already stretched. Read
    // from the 1-minute bars, so only on a 1-minute chart; outside RTH there is no VWAP and nothing is skipped.
    B.vwapDist = B.sig !== 0 && gate.vw1 === gate.vw1 && gate.atr1 > 0 ? (B.sig * (gate.c1 - gate.vw1)) / gate.atr1 : NaN;
    B.vwapOk = !(K.vwapSkip > 0) || !(B.vwapDist >= K.vwapSkip);
    B.gateOk = B.weekOk && B.htfOk && B.vwapOk;
    B.enter = B.sig !== 0 && B.gateOk;
    B.tags = B.sig !== 0 ? this.tagsFor(k, B, gate, K) : null;
    B.tagNet = B.tags ? B.tags.reduce((v, x) => v + x.s, 0) : 0;
    this.b2[k] = B;
    if (k >= 256) { this.b2[k - 256] = undefined; this.s2[k - 256] = undefined; }
    const prevS = k > 0 && this.s2[k - 1] ? this.s2[k - 1] : FLAT0;
    const { S, ev } = stepOrders(prevS, B, prevB, k, K);
    this.s2[k] = S;
    // the channel the next 2-minute bar will be judged against
    let ndh = NaN, ndl = NaN;
    if (k + 1 >= K.period) { ndh = -Infinity; ndl = Infinity; for (let j = k + 1 - K.period; j <= k; j++) { ndh = Math.max(ndh, this.b2[j].h); ndl = Math.min(ndl, this.b2[j].l); } }
    return { k, B, S, ev, prevB, pre: K.research ? null : previewArm(S, B, K), ndh, ndl, x: a.lastIdx };
  }

  map(d, i) {
    const P = this.props || {}, K = this.config();
    const idx = typeof i === "number" ? i : d.index();
    const t = d.timestamp();
    let ms = t instanceof Date ? t.getTime() : Number(t);
    const prev = idx > 0 ? this.m[idx - 1] : undefined;
    const gap = prev ? ms - prev.ms : Infinity;
    const minGap = Math.min(prev ? prev.minGap : Infinity, gap > 0 ? gap : Infinity);
    const tfChart = minGap === 30000 || minGap === 60000 || minGap === 120000 ? minGap : minGap === Infinity ? 60000 : minGap;
    if (P.barTimeIsClose) ms -= tfChart;
    const o = d.open(), h = d.high(), l = d.low(), c = d.close();

    // last week's high and low (all sessions), as each 1-minute bar could know them
    const wkKey = weekOf(sessionOf(ms));
    let wH = prev ? prev.wH : -Infinity, wL = prev ? prev.wL : Infinity, pH = prev ? prev.pH : NaN, pL = prev ? prev.pL : NaN;
    if (prev && prev.wkKey !== wkKey) { pH = prev.wH; pL = prev.wL; wH = -Infinity; wL = Infinity; }
    wH = Math.max(wH, h); wL = Math.min(wL, l);

    // The RTH VWAP (typical price x volume from 08:30 CT) and the 1-minute ATR 14 (EMA of the true range), as of the last
    // finished MINUTE: the VWAP skip and the tags read 1-minute bars, as the research did. On a 1-minute chart those are the
    // chart's bars; on a 30-second chart they are built here from its bars (clock-aligned minutes, a minute counting once
    // its last 30 seconds have closed); on a 2-minute chart there are none, and the skip and the value tag are off.
    const sk1 = sessionOf(ms), ct1 = ctOf(ms), v = typeof d.volume === "function" ? Number(d.volume()) || 0 : 0;
    const sub = tfChart < 60000, mk = Math.floor(ms / 60000), cont = sub && prev && prev.mk === mk && !prev.mDone;
    const mo = cont ? prev.mo : o, mh = cont ? Math.max(prev.mh, h) : h, ml = cont ? Math.min(prev.ml, l) : l, mc = c, mv = cont ? prev.mv + v : v;
    const mDone = !sub || ms + tfChart >= (mk + 1) * 60000;
    const A = prev ? { vS: prev.vS, vPV: prev.vPV, vw1: prev.vw1, atr1: prev.atr1, c1: prev.c1, vsk: prev.vsk } : { vS: 0, vPV: 0, vw1: NaN, atr1: NaN, c1: NaN, vsk: null };
    const closeMinute = (key, oo, hh, ll, cc, vv) => {
      const t0 = key * 60000, sk0 = sessionOf(t0), ct0 = ctOf(t0);
      if (A.vsk !== sk0) { A.vS = 0; A.vPV = 0; A.vsk = sk0; }
      A.vw1 = NaN;
      if (ct0 >= 510 && ct0 < 900) { const tp = (hh + ll + cc) / 3; A.vS += vv; A.vPV += tp * vv; A.vw1 = A.vS > 0 ? A.vPV / A.vS : tp; }
      const tr = Number.isFinite(A.c1) ? Math.max(hh - ll, Math.abs(hh - A.c1), Math.abs(ll - A.c1)) : hh - ll;
      A.atr1 = Number.isFinite(A.atr1) ? (2 / 15) * tr + (13 / 15) * A.atr1 : tr; A.c1 = cc;
    };
    if (tfChart <= 60000) {
      if (sub && prev && prev.mk !== mk && !prev.mDone) closeMinute(prev.mk, prev.mo, prev.mh, prev.ml, prev.mc, prev.mv);   // a minute a gap left open
      if (mDone) closeMinute(mk, mo, mh, ml, mc, mv);
    }
    const M = { ms, minGap, wkKey, wH, wL, pH, pL, agg: prev ? prev.agg : null, k: prev ? prev.k : 0, last: prev ? prev.last : null,
                sk1, vS: A.vS, vPV: A.vPV, vw1: A.vw1, atr1: A.atr1, c1: A.c1, vsk: A.vsk, mk, mo, mh, ml, mc, mv, mDone,
                ct1, l1: l, h1: h, v1: v, idx1: idx };
    this.vpCatchUp(idx);
    if (this.cp.sk !== sk1) this.cpRoll(sk1);   // every bar before this one is in: the new session's HVNs are ready now
    const closes = [];
    const bucket = Math.floor(ms / K.tfMs);
    // a 2-minute bar left open by the bar before (its second minute was forming, or missing): it is finished now
    if (M.agg && M.agg.bucket !== bucket) { const r = this.close2(M.k, M.agg, prev, K); closes.push(r); M.last = r; M.k += 1; M.agg = null; }
    M.agg = M.agg ? { bucket, o: M.agg.o, h: Math.max(M.agg.h, h), l: Math.min(M.agg.l, l), c, lastIdx: idx } : { bucket, o, h, l, c, lastIdx: idx };
    const ends = ms + tfChart >= (bucket + 1) * K.tfMs;
    const forming = typeof d.isLast === "function" && d.isLast() && P.updates !== "live";
    if (ends && !forming) { const r = this.close2(M.k, M.agg, M, K); closes.push(r); M.last = r; M.k += 1; M.agg = null; }
    this.m[idx] = M;
    if (idx >= 64) this.m[idx - 64] = undefined;

    const out = {};
    const items = [];
    const text = (key, x, y, str, fill, align, size, bold, dy) => items.push({
      tag: "Text", key: key + "_" + x, text: str,
      point: { x: du(x), y: dy && op && px ? op(du(y), dy > 0 ? "+" : "-", px(Math.abs(dy))) : du(y) },
      style: { fontSize: size || 11, fontWeight: bold ? "bold" : "normal", fill }, textAlignment: align || "centerMiddle" });
    const textAt = (key, xv, xi, y, str, fill, align, size, bold) => items.push({ tag: "Text", key: key + "_" + xi, text: str, point: { x: xv, y: du(y) },
      style: { fontSize: size || 11, fontWeight: bold ? "bold" : "normal", fill }, textAlignment: align || "centerMiddle" });
    // A signal's labels: starting just right of its candle and running right, into the room a breakout moves away from,
    // `dy` pixels below a buy's low (above a sell's high). Pixels, not points, so the lines keep apart at any zoom and stay
    // clear of the candle; the stop / target labels sit on the other side, to the left.
    // x is the candle itself (du only) and the gap from it is two spaces: a point with op() on BOTH axes drew no text at all on
    // Tradovate (2026-12-16), while every label that has drawn there offsets one axis only, as mnqDonchian1250.js does
    const underLine = (key, xi, p2, str, fill, size, bold) => items.push({ tag: "Text", key: key + "_" + xi, text: "  " + str,
      point: { x: du(xi), y: op && px ? op(du(p2), "+", px(9)) : du(p2) }, style: { fontSize: size || 10, fontWeight: bold ? "bold" : "normal", fill }, textAlignment: "leftMiddle" });
    const block = (key, xi, y, dy, str, fill, size, bold) => items.push({
      tag: "Text", key: key + "_" + xi, text: "  " + str,
      point: { x: du(xi), y: op && px ? op(du(y), dy > 0 ? "+" : "-", px(Math.abs(dy))) : du(y) },
      style: { fontSize: size || 11, fontWeight: bold ? "bold" : "normal", fill }, textAlignment: "leftMiddle" });
    if (idx >= 20 && tfChart !== 30000 && tfChart !== 60000 && tfChart !== 120000) {
      if (idx === 20 || ctOf(ms) === K.startCt) text("tf", idx, h, "mnqDonchian1m needs a 30-SECOND, 1- or 2-MINUTE chart", COL.gold, "centerMiddle", 13, true);
      if (items.length) out.graphics = { items };
      return out;
    }

    // lines: the channel the forming 2-minute bar is judged against, last week's range, the working order
    const L2 = M.last;
    if (P.showChannel !== false && L2 && Number.isFinite(L2.ndh)) { out.dcHigh = L2.ndh; out.dcLow = L2.ndl; }
    if (P.showWeek !== false && K.weekGate && Number.isFinite(pH)) { out.weekHigh = pH; out.weekLow = pL; }
    if (P.showTrend !== false && K.rescueMin > 0 && L2 && L2.B.settled) { out.trendFast = L2.B.tF; out.trendSlow = L2.B.tS; }
    // The dashed level lines are GRAPHICS, not plots (2026-12-16): a plot is one line that had to jump from level to level,
    // so lines came and went and could be joined across levels. Each level is now its own horizontal segment, one per session,
    // from where it began to the bar drawing it (see below). Graphics do not
    // stretch the price scale, so every round 100 the session has reached is drawn, not just the two nearest.
    const sesNew = !prev || prev.sk1 !== sk1;
    M.sesStart = sesNew ? idx : prev.sesStart;
    M.sHi = sesNew ? h : Math.max(prev.sHi, h); M.sLo = sesNew ? l : Math.min(prev.sLo, l);
    M.rs = sesNew || !prev.rs ? {} : Object.assign({}, prev.rs);   // round 100 -> the bar its line starts
    for (let lv = Math.floor(M.sLo / 100) * 100; lv <= Math.ceil(M.sHi / 100) * 100; lv += 100) if (M.rs[lv] === undefined) M.rs[lv] = idx;
    M.hvnP = this.cp && this.cp.hvn && this.cp.sk === sk1 ? this.cp.hvn.prices : null;
    // the session's first RTH bar: the labels sit there (or where a line starts, if later), where a day's chart is looked at
    const inRth1 = ct1 >= 510 && ct1 < 900;
    M.rth0 = sesNew || prev.rth0 === undefined ? (inRth1 ? idx : undefined) : prev.rth0;
    const levelLine = (key, from, to, p2, color) => items.push({ tag: "LineSegments", key, lineStyle: { lineWidth: 1, color, lineStyle: 3 },
      lines: [{ tag: "Line", a: { x: du(from), y: du(p2) }, b: { x: du(to), y: du(p2) }, infiniteStart: false, infiniteEnd: false }] });
    const levelText = (key, from, p2, str, color) => items.push({ tag: "Text", key, text: str,
      point: { x: du(from), y: op && px ? op(du(p2), "-", px(7)) : du(p2) }, style: { fontSize: 9, fill: color }, textAlignment: "leftMiddle" });
    // Each bar's items are drawn while that bar is on screen. So every 5th bar of the session (and the newest) draws each level
    // from where it began to itself: whichever of those bars is on screen carries the line. A level's label is its own bar's
    // item, at 08:30 for the levels standing then, or at the bar a later one began.
    const isNewest = typeof d.isLast !== "function" || d.isLast();
    if ((idx - M.sesStart) % 5 === 0 || isNewest) {
      if (P.showRound100 !== false) for (const k3 of Object.keys(M.rs)) { const lv = Number(k3); levelLine("r100_" + lv + "_" + idx, M.rs[lv], idx, lv, COL.round); }
      if (P.showHvn !== false && M.hvnP) M.hvnP.forEach((p2, q) => levelLine("hvn" + q + "_" + idx, M.sesStart, idx, p2, COL.hvn));
    }
    if (M.rth0 === idx) {
      if (P.showRound100 !== false) for (const k3 of Object.keys(M.rs)) { const lv = Number(k3); levelText("r100t_" + lv + "_" + idx, idx, lv, thou(lv), COL.round); }
      if (P.showHvn !== false && M.hvnP) M.hvnP.forEach((p2, q) => levelText("hvnt" + q + "_" + idx, idx, p2, "HVN " + thou(p2), COL.hvn));
    } else if (M.rth0 !== undefined && P.showRound100 !== false) {
      for (const k3 of Object.keys(M.rs)) { const lv = Number(k3); if (M.rs[lv] === idx) levelText("r100t_" + lv + "_" + idx, idx, lv, thou(lv), COL.round); }
    }
    // the order lines, and what each says (for its label)
    M.pl = {};
    if (L2) {
      const S = L2.S, put = (set, key, v, t, col) => { out[key + SETS[set]] = v; M.pl[key + SETS[set]] = { v, t, col }; };
      const stopTxt = (d2) => (d2 === 1 ? "BUY STOP " : "SELL STOP "), sl = (v, capped) => "SL " + v.toFixed(2) + (capped ? " · day limit" : "");
      const pre = L2.pre;
      if (pre && !pre.market) { const set = S.armCount % NSETS; put(set, "trig", pre.px, stopTxt(L2.B.sig) + pre.px.toFixed(2), COL.gold); put(set, "stop", pre.sl, sl(pre.sl, pre.capped), COL.dn); put(set, "target", pre.tp, "TP " + pre.tp.toFixed(2), COL.up); }
      if (S.armDir !== 0) { put(S.armSet, "trig", S.armPx, stopTxt(S.armDir) + S.armPx.toFixed(2), COL.gold); put(S.armSet, "stop", S.armSlPx, sl(S.armSlPx, S.armCapped), COL.dn); put(S.armSet, "target", S.armTpPx, "TP " + S.armTpPx.toFixed(2), COL.up); }
      // an open trade: its entry (yellow, at the fill: a stop-entry's line simply carries on), its stop and its target, for as
      // long as the trade is open
      if (S.pos !== 0) { put(S.posSet, "trig", S.fill, "ENTRY " + S.fill.toFixed(2), COL.gold); put(S.posSet, "stop", S.sl, sl(S.sl, S.capped), COL.dn); put(S.posSet, "target", S.tp, "TP " + S.tp.toFixed(2), COL.up); }
    }
    // Each order line is labelled at its END, like a price tag: just after its last bar, level with the line, so the label
    // keeps to the line at any zoom (2026-12-16: labels set along a line drifted from it as the chart zoomed). A line that
    // ended on the bar before is labelled by this bar (pointing back at that bar); the lines still running on the newest bar
    // are labelled at its right edge, as the platform's own indicators label the newest bar: global items under fixed keys,
    // on the last bar only, an empty text where a line is not running.
    if (P.showMarkers !== false && P.showLineLabels !== false) {
      if (prev && prev.pl) for (const k6 of Object.keys(prev.pl)) {
        const a6 = prev.pl[k6], b6 = M.pl[k6];
        if (b6 && Math.abs(b6.v - a6.v) < 1e-9) continue;
        items.push({ tag: "Text", key: "end_" + k6 + "_" + (idx - 1), text: a6.t, point: { x: xAt(idx - 1, 4), y: du(a6.v) },
          style: { fontSize: 10, fontWeight: "normal", fill: a6.col }, textAlignment: "leftMiddle" });
      }
      if (isNewest) for (const set of SETS) for (const kind of ["trig", "stop", "target"]) {
        const k6 = kind + set, b6 = M.pl[k6];
        items.push({ tag: "Text", key: "now_" + k6, global: true, text: b6 ? b6.t : "", point: { x: xAt(idx, 4), y: du(b6 ? b6.v : c) },
          style: { fontSize: 10, fontWeight: "normal", fill: b6 ? b6.col : COL.grey }, textAlignment: "leftMiddle" });
      }
    }
    // The orders live on the newest bar (a stop-entry waiting, the next bar's order a signal has just set up, an open trade's
    // stop and target) also span the whole chart, a solid line through their level both ways, so they read against any
    // candle. Once crossed, filled or cancelled, the full line goes (its key is sent again empty: a zero-length line) and the
    // order shows as it always does. Global items, on the last bar only, fixed keys (as the platform's own indicators do).
    if (isNewest && P.showLiveLines !== false) for (const set of SETS) for (const kind of ["trig", "stop", "target"]) {
      const k6 = kind + set, b6 = M.pl[k6];
      items.push(b6
        ? { tag: "LineSegments", key: "full_" + k6, global: true, lineStyle: { lineWidth: 1, color: b6.col },
            lines: [{ tag: "Line", a: { x: du(Math.max(0, idx - 1)), y: du(b6.v) }, b: { x: du(idx), y: du(b6.v) }, infiniteStart: true, infiniteEnd: true }] }
        : { tag: "LineSegments", key: "full_" + k6, global: true, lineStyle: { lineWidth: 1, color: COL.grey },
            lines: [{ tag: "Line", a: { x: du(idx), y: du(c) }, b: { x: du(idx), y: du(c) }, infiniteStart: false, infiniteEnd: false }] });
    }

    if (P.showMarkers !== false) {
      const labels = P.showLineLabels !== false, why = P.showWhy !== false;
      for (const r of closes) {
        const { B, S, ev, pre, prevB, x, k: k2 } = r;
        // grey labels thin out: one per side in any 5 two-minute bars, so a run of refusals reads once
        const greyNear = (side) => { for (let j = k2 - 1; j >= Math.max(0, k2 - 5); j--) { const q = this.b2[j]; if (q && q.labSide === side) return true; } return false; };
        const halted = stopsTrading(S, K);
        if (B.sig !== 0 && halted && K.dayStops !== "bot" && S.pos !== -B.sig) {
          // past the platform's daily loss limit: the signal, but no order (the account is closed for the day)
          if (!greyNear(B.sig)) { block("s", x, B.sig === 1 ? B.l : B.h, B.sig === 1 ? 14 : -14, (B.sig === 1 ? "▲" : "▼") + " · day limit hit, no order", COL.grey, 11, false); B.labSide = B.sig; }
        } else if (B.sig !== 0 && !B.gateOk && !halted) {
          // refused by a gate: no order, but it still exits and cancels
          const long = B.sig === 1, closes2 = S.pos === -B.sig;
          const why = !B.weekOk ? (long ? "past week high" : "past week low") : !B.htfOk ? K.emaTf + "m trend " + (B.htf === 1 ? "up" : B.htf === -1 ? "down" : "flat")
            : "stretched " + down(B.vwapDist, 1) + " ATR past VWAP";
          if (closes2 || (P.showSkipped !== false && !greyNear(B.sig))) { block("s", x, long ? B.l : B.h, long ? 14 : -14, (long ? "▲ " : "▼ ") + why + (closes2 ? " · closes trade" : ""), COL.grey, 11, false); B.labSide = B.sig; }
        } else if (B.sig !== 0 && (pre || !halted)) {
          const long = B.sig === 1, mark = B.rescued ? (long ? "△" : "▽") : (long ? "▲" : "▼");
          const col = long ? COL.up : COL.dn, y = long ? B.l : B.h, sg = long ? 1 : -1;
          // on a bar that also closed a trade, start beyond that exit's label (and its DAY DONE line)
          const y0 = ev.exit ? (ev.dayDone ? 42 : 28) : 14;
          B.labSide = B.sig;
          let str = mark;
          if (pre) {
            const q = [];
            if (B.rescued) q.push("trend");
            if (pre.market) q.push("at next open");
            if (S.pos === -B.sig) q.push("flip");
            else if (S.armDir !== 0) q.push(S.armDir === B.sig ? "moves stop if unfilled" : "cancels " + (S.armDir === 1 ? "buy" : "sell") + " stop");
            str = mark + " " + (long ? "BUY " : "SELL ") + pre.lots + (q.length ? " · " + q.join(" · ") : "");
          } else if (S.pos === -B.sig) str = mark + " · closes trade";
          else if (S.pos !== B.sig) str = mark + " · too late";
          block("s", x, y, y0 * sg, str, col, 13, true);
          const showWhy2 = pre && why && !(prevB && prevB.sig === B.sig);
          if (showWhy2) block("w", x, y, (y0 + 14) * sg, readings(B), col, 10, false);
          if (pre && P.showTags !== false && B.tags && B.tags.length && !(prevB && prevB.sig === B.sig)) {
            // + adds confidence, - takes it away, no sign = no lean; the net decides the colour
            const line = B.tags.map((g) => (g.s > 0 ? "+ " : g.s < 0 ? "- " : "") + g.t).join(" · ") + "  = " + (B.tagNet > 0 ? "+" : "") + B.tagNet;
            block("g", x, y, (y0 + (showWhy2 ? 27 : 14)) * sg, line, B.tagNet > 0 ? COL.up : B.tagNet < 0 ? COL.dn : COL.week, 10, B.tagNet !== 0);
          }
        } else if (B.sig === 0 && B.side !== 0 && B.inWin && P.showSkipped !== false && S.pos !== B.side && !halted && !(prevB && prevB.side === B.side) && !greyNear(1) && !greyNear(-1)) {
          block("r", x, B.side === 1 ? B.l : B.h, B.side === 1 ? 12 : -12, refusal(B, K), COL.grey, 9, false); B.labSide = B.side;
        }
        if (ev.fill) {
          const f = ev.fill;
          text("f", x, f.px, "●", COL.gold, "centerMiddle", 12, true);
          underLine("fl", x, f.px, (f.dir === 1 ? "BOUGHT " : "SOLD ") + f.lots + " @ " + f.px.toFixed(2) + (f.limit ? " (limit)" : f.market ? " (open)" : ""), COL.gold, 10, false);
        }
        if (ev.exit0) {
          const e = ev.exit0, name0 = e.why === "TIME" ? "TIME " + 2 * K.timeExitBars + "m" : e.why;
          underLine("x0", x, e.px, name0 + " " + usd(e.pnl), e.why === "TP" ? COL.up : e.why === "SL" ? COL.dn : COL.grey, 11, true);
        }
        if (ev.exit) {
          const e = ev.exit, name = e.why === "TIME" ? "TIME " + 2 * K.timeExitBars + "m" : e.early ? "FLAT early close" : e.why;
          const fill = e.why === "TP" ? COL.up : e.why === "SL" ? COL.dn : e.why === "TIME" ? COL.time : COL.grey;
          const ex = e.early && e.at !== undefined ? e.at : x;
          underLine("x", ex, e.px, name + " " + usd(e.pnl) + (e.capped ? " · day limit" : ""), fill, 11, true);
        }
        // DAY DONE: one line beyond the exit's label, on the side away from price (above an exit above the close, below one under it)
        if (ev.dayDone) { const ey = ev.exit ? ev.exit.px : B.c; block("dd", ev.exit && ev.exit.early && ev.exit.at !== undefined ? ev.exit.at : x, ey, 23, (ev.dayDone.reason === "day limit" || K.dayStops === "bot" ? "DAY DONE " : "BOT DAY DONE ") + usd(ev.dayDone.day) + " (" + ev.dayDone.reason + (ev.dayDone.reason === "day limit" || K.dayStops === "bot" ? ")" : "; signals go on)"), COL.day, 10, true); }
        if (ev.expire) underLine("e", x, ev.expire.px, ev.expire.why, COL.grey, 9, false);
      }
    }
    // The newest labels never vanish (2026-12-17). Tradovate draws a bar's own item only while that bar is on screen, so a
    // label whose bar had just scrolled off went, though its text would still have shown. So each bar's labels also join a
    // ring of the most recent RING labels, kept in the bar's own state, and the newest bar sends the whole ring again as
    // global items under fixed keys (rg0, rg1, ...; an empty text where the ring is short): the platform's own pattern,
    // global items on the last bar only. A recent label's global copy sits exactly on its own bar's copy.
    const mine = items.filter((it) => it.tag === "Text" && !it.global);
    M.ring = (prev && prev.ring ? prev.ring : []).concat(mine.map((it) => ({ text: it.text, point: it.point, style: it.style, textAlignment: it.textAlignment })));
    if (M.ring.length > RING) M.ring = M.ring.slice(M.ring.length - RING);
    if (isNewest) for (let k = 0; k < RING; k++) {
      const q = M.ring[k];
      items.push(q ? { tag: "Text", key: "rg" + k, global: true, text: q.text, point: q.point, style: q.style, textAlignment: q.textAlignment }
        : { tag: "Text", key: "rg" + k, global: true, text: "", point: { x: du(idx), y: du(c) }, style: { fontSize: 9, fill: COL.grey }, textAlignment: "leftMiddle" });
    }
    if (items.length) out.graphics = { items };
    if (P.__research !== undefined) out._ev = { closes, idx };
    return out;
  }
}

module.exports = {
  name: "mnqDonchian1m",
  description: "MNQ Donchian on a 1-minute chart (2-minute book): 50K shipped, 25K best, or the $1,250 bot with the VWAP skip",
  calculator: mnqDonchian1m,
  params: {
    preset: predef.paramSpecs.enum({ shipped50k: "50K shipped (the 50K bot's book)", best25k: "25K best (the 60% loop's 25K setting)", bot1250: "25K $1,250 bot (donchian_1250) + VWAP skip" }, "shipped50k"),
    vwapSkip: predef.paramSpecs.enum({ preset: "As the preset (on for the $1,250 bot)", on: "On: skip signals over 7.3 1-min ATRs past VWAP", off: "Off" }, "preset"),
    updates: predef.paramSpecs.enum({ close: "At bar close: a 2-minute bar counts once it has finished", live: "Live: also the 2-minute bar still forming" }, "close"),
    contracts: predef.paramSpecs.number(0, 1, 0),   // 0 = the preset's size (8 / pressing 1-2 / 4 with late 2)
    showChannel: predef.paramSpecs.bool(true),
    showWeek: predef.paramSpecs.bool(true),
    showTrend: predef.paramSpecs.bool(true),
    showMarkers: predef.paramSpecs.bool(true),
    showWhy: predef.paramSpecs.bool(true),
    showSkipped: predef.paramSpecs.bool(true),
    showLineLabels: predef.paramSpecs.bool(true),
    dayStops: predef.paramSpecs.enum({ show: "Signals go on after the bot's day stops (DAY DONE marks them); the daily loss limit still stops orders", bot: "Stop like the bot: nothing after DAY DONE" }, "show"),
    showTags: predef.paramSpecs.bool(true),
    showLiveLines: predef.paramSpecs.bool(true),
    showRound100: predef.paramSpecs.bool(true),
    showHvn: predef.paramSpecs.bool(true),
    barTimeIsClose: predef.paramSpecs.bool(false),
  },
  inputType: meta.InputType.BARS,
  areaChoice: (meta.AreaChoice || {}).OVERLAY,
  plots: {
    dcHigh: { title: "Donchian high" }, dcLow: { title: "Donchian low" },
    weekHigh: { title: "Last week's high" }, weekLow: { title: "Last week's low" },
    trendFast: { title: "Trend EMA 125" }, trendSlow: { title: "Trend EMA 500" },
    trigA: { title: "Stop-entry / entry" }, stopA: { title: "Stop" }, targetA: { title: "Target" },
    trigB: { title: "Stop-entry / entry (2)" }, stopB: { title: "Stop (2)" }, targetB: { title: "Target (2)" },
    trigC: { title: "Stop-entry / entry (3)" }, stopC: { title: "Stop (3)" }, targetC: { title: "Target (3)" },
  },
  tags: ["MNQ bot"],
  schemeStyles: {
    dark: {
      dcHigh: { color: "#3d7a5a" }, dcLow: { color: "#7a3d3d" }, weekHigh: { color: "#8a8f98" }, weekLow: { color: "#8a8f98" },
      trendFast: { color: "#4a6f99" }, trendSlow: { color: "#6f5a99" },
      trigA: { color: "#e0c341" }, stopA: { color: "#d1566e" }, targetA: { color: "#26a65b" },
      trigB: { color: "#e0c341" }, stopB: { color: "#d1566e" }, targetB: { color: "#26a65b" },
      trigC: { color: "#e0c341" }, stopC: { color: "#d1566e" }, targetC: { color: "#26a65b" },
    },
  },
};
