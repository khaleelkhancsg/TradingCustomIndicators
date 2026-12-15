/*
 * EMA + MACD databox  (Tradovate custom indicator)              ANY TIMEFRAME, ANY BARS.
 *
 * A box in a corner of the chart, one row for the EMA cross and one for the MACD:
 *
 *     EMA 12/26       Long                12 bars
 *     MACD 12/26/9    Potentially short    3 bars
 *
 * EACH ROW is the side of its latest cross:
 *   EMA    Long while the fast EMA is above the slow one, Short while it is below.
 *   MACD   Long while the MACD line is above its signal line, Short while it is below.
 * A difference of exactly zero is not a cross: the row keeps its side.
 * At the defaults the two rows share their EMAs: the MACD line is the 12 EMA minus the 26,
 * so the EMA row reads the MACD line against zero, and the MACD row it against its signal.
 *
 * AND WHETHER IT IS TURNING, on the bar it reads against the bars before it.
 *   MACD   The histogram (the MACD line minus the signal line, as Tradovate's MACD plots
 *          it) is smaller than the bar before: nearer zero.
 *   EMA    The gap between the EMAs closed by more on this bar than on the bar before:
 *          the lines are heading for a cross, and faster.
 *          A gap still closing, but more slowly, is not a warning. That is what a fading
 *          bounce in a drop, or a fading pullback in a rise, looks like: the lagging EMAs
 *          drift together for a while after the move has run out, which the MACD's
 *          histogram already shows. "Closing at all" warns on any closing gap instead,
 *          as the first version did. "Momentum slowing" warns earlier still: as soon as
 *          the gap moves its side's way by less than it did on the bar before, whether
 *          still widening or already closing.
 * On the long side a warning reads Potentially short; on the short side, Potentially
 * long. Each row's warning can be switched off.
 *
 * WEAK WARNINGS: "VWAP slope", "adaptive" by default (1-minute charts; elsewhere it reads as off).
 * With "mark", a warning calling the way the RTH VWAP has
 * already moved over the last 15 minutes reads "Potentially short (weak)" in grey: a Potentially
 * short while VWAP is falling, a Potentially long while it rises. "Hide those warnings" shows the
 * row's plain side instead; "Off" shows every warning as before.
 *   Why: the lab's idea loop (mnq_chart_lab/research/idea_lab.mjs, ledger idea_lab_ledger.md)
 *   screened about 300 ideas on 2026 and confirmed two on 2025, unchanged, against 100 placebo
 *   markets. Both are this one rule. Measured as an 18-point race from the warning's bar close:
 *   - 1m EMA warnings agreeing with VWAP's slope won 4.5 points less often in 2026 (46.8%) and
 *     1.8 less in 2025 (worse than 98 of 100 placebo markets).
 *   - Every row's warnings calling against VWAP's slope won 3.9 points more often than all
 *     warnings in 2026, and 2.2 more in 2025 (beyond 97 of 100).
 *   A few points of win rate, not a strategy: the warnings still do not predict on their own.
 *   Then checked over 17 years (NQ 2010-2018, unseen; MNQ 2019-2026): the rule REVERSES. Warnings
 *   against VWAP's slope did worse in 13 of 17 years (NQ 2010-2018: -1.9 points, beyond all 100
 *   placebo markets the other way), flat in 2022-2024, better only in 2025-2026. A recent regime,
 *   so "mark" is no longer the default; it shows the rule for those trading that regime.
 *   "Adaptive", the default, follows the regime instead: each session it marks the side of VWAP's
 *   slope whose warnings lost over the last 60 sessions (nothing for the first 60). Over 17 years
 *   this held on NQ, MNQ and ES (the lab's confirmed #4); see the README. On 1-minute charts only.
 *
 * FAST ROW: "Fast EMA 3/13", shown on 1-minute charts. Its only reading is its warning: the gap
 *   between EMA 3 and EMA 13 moving its side's way by less than on the bar before ("momentum
 *   slowing"), as Potentially short / long. Of 153 EMA lengths and rules tested on 1-minute MNQ,
 *   this warned best, and it held on NQ 2010-2018 and ES 2010-2026 (the lab's confirmed #3). It
 *   sits beside the 12/26 rows rather than replacing them: its crosses predict nothing, and the
 *   adaptive mark was measured on the 12/26 rows, so the fast row is never marked "(weak)".
 *   VWAP here is the lab's "VWAP (RTH)": the typical price (H + L + C) / 3 weighted by volume,
 *   from 08:30 CT, read against the bar that started 15 minutes or more before. Before 08:45 CT,
 *   outside 08:30-15:00, and on bars of 75 minutes or longer there is no slope and nothing is
 *   marked. Volume is the chart's own, so a tick or range chart's VWAP is its own too.
 *
 * The count is how many bars the row has been on its side, the cross bar included, and
 * the forming bar too while the box reads it. A warning does not reset it: the lines have
 * not crossed.
 *
 * AT BAR CLOSE, BY DEFAULT (since 2026-12-15). The box reads the last finished bar: one change a
 * bar, and no flicker. Every test of the box read finished bars, and reading the forming bar
 * added nothing in the lab (mnq_chart_lab research/databox_live.mjs: live against close gains
 * what random markets gain, and 60% of live flips undo themselves before the minute closes).
 * "Updates: Live" reads the forming bar instead, moving with each tick as Tradovate's EMA and
 * MACD lines do; a row can then change and change back while a bar forms. From 2026-11-23 to
 * 2026-12-15 live was the default; before that this was "Read forming bar", off by default, and
 * a saved value of that setting is no longer read.
 *
 * WHERE IT SITS. In a corner of the chart ("Corner", top right by default), "Box X" and
 * "Box Y" pixels in from it. Tradovate gives an indicator no mouse input, so the box cannot
 * be dragged: move it with these settings. Its text is centred in each column, which reads
 * the same whichever way the platform runs left- or right-aligned text (undocumented).
 *
 * ANY TIMEFRAME. It reads the chart's own bars, whatever they are: minutes, hours,
 * days, ticks, range or Renko. Put it on each chart you want read.
 *
 * THE ARITHMETIC is Tradovate's own (tools/EMA.js, and the built-in MACD). Each EMA is
 * the average of its first n values, then value + 2 / (n + 1) of each step. The MACD
 * is the fast EMA minus the slow one from the first bar. Its signal starts on bar
 * slow - 1. So the rows agree with Tradovate's EMA and MACD drawn on the same chart,
 * at the same settings, to the last digit. A row reads "Warming up" until its slow EMA,
 * or the MACD's signal line, has had its full length.
 */
const predef = require("./tools/predef");
const meta = require("./tools/meta");
const { px } = require("./tools/graphics");

const COLORS = {
    long: "#26a65b", short: "#d1566e",
    potShort: "#e0a341", potLong: "#a8d36a",
    label: "#c3c2b7", dim: "#898781", box: "#0e1116", edge: "#3a404c"
};
const KEEP = 3;    // bars of state kept: the bar being mapped and the two before it

// The corners the box can sit in. Tradovate's `origin` moves a graphic's zero to a corner
// of the chart and keeps the axes' direction: x still grows to the right and y down. So
// from a right-hand corner, a point inside the chart has a negative x ("we need to use
// negative numbers to move into the visible quadrant", its Creating Advanced Custom
// Indicators guide), and from a bottom corner a negative y.
const CORNERS = {
    topLeft: { right: false, bottom: false, origin: null },
    topRight: { right: true, bottom: false, origin: { cs: "grid", h: "right", v: "top" } },
    bottomLeft: { right: false, bottom: true, origin: { cs: "grid", h: "left", v: "bottom" } },
    bottomRight: { right: true, bottom: true, origin: { cs: "grid", h: "right", v: "bottom" } }
};

// Tradovate's EMA as a step from the previous bar's state, so a bar mapped again as it
// forms starts from the same place every time: the average of the first `n` values,
// then prev + 2 / (n + 1) * (x - prev), in the same order as tools/EMA.js.
function emaStep(prev, x, n) {
    if (!prev || prev.count < n) {
        const count = prev ? prev.count + 1 : 1, total = (prev ? prev.total : 0) + x;
        return { count, total, v: total / count };
    }
    return { count: prev.count + 1, total: prev.total, v: prev.v + (2 / (n + 1)) * (x - prev.v) };
}

// One row on a bar, from the same row on the bar before. `diff` is its histogram, and
// `rule` when it warns:
//   "shrink"  the bar is smaller than the one before (nearer zero): the MACD row's
//   "speed"   the bar moved toward zero, and by more than the bar before moved: the EMA row's
//   "slowing" the bar moved less its side's way than the bar before did, widening more slowly
//             or closing: momentum fading, the EMA row's other choice
//   "off"
function rowStep(prev, diff, rule) {
    const side = diff > 0 ? 1 : diff < 0 ? -1 : prev ? prev.side : 0;
    const bars = prev && side === prev.side ? prev.bars + 1 : 1;
    const move = prev ? diff - prev.diff : NaN;
    let warn = 0;
    if (prev && side !== 0) {
        if (rule === "shrink") warn = side === 1 ? (diff < prev.diff ? -1 : 0) : diff > prev.diff ? 1 : 0;
        else if (rule === "speed" && Number.isFinite(prev.move)) {
            warn = side === 1 ? (move < 0 && move < prev.move ? -1 : 0) : move > 0 && move > prev.move ? 1 : 0;
        } else if (rule === "slowing" && Number.isFinite(prev.move)) {
            warn = side === 1 ? (move < prev.move ? -1 : 0) : move > prev.move ? 1 : 0;
        }
    }
    return { side, bars, warn, diff, move };
}
// ── the RTH VWAP and its slope (the "VWAP slope" setting) ───────────────────────────────
// Chicago time from UTC with US daylight-saving rules, no Intl (as mnqMacdFade1250.js does).
function nthSunday(y, m, n) {
    const dow = new Date(Date.UTC(y, m, 1)).getUTCDay();
    return 1 + ((7 - dow) % 7) + 7 * (n - 1);
}
function ctOffsetH(ms) {
    const y = new Date(ms).getUTCFullYear();
    return ms >= Date.UTC(y, 2, nthSunday(y, 2, 2), 8) && ms < Date.UTC(y, 10, nthSunday(y, 10, 1), 7) ? -5 : -6;
}
const RTH_OPEN = 8 * 60 + 30, RTH_CLOSE = 15 * 60, SLOPE_MS = 15 * 60000;
// One bar of the RTH VWAP (typical price (H + L + C) / 3, weighted by volume, from 08:30 CT;
// none outside 08:30-15:00), from the bar before: the lab's "VWAP (RTH)".
function vwapStep(prev, ms, h, l, c, v) {
    const local = ms + ctOffsetH(ms) * 3600000, day = Math.floor(local / 86400000), ct = Math.floor(local / 60000) % 1440;
    if (ct < RTH_OPEN || ct >= RTH_CLOSE) return { day, on: false, pv: 0, vv: 0, v: NaN };
    const fresh = !prev || prev.day !== day || !prev.on;
    const tp = (h + l + c) / 3, vol = v > 0 ? v : 0;
    const pv = (fresh ? 0 : prev.pv) + tp * vol, vv = (fresh ? 0 : prev.vv) + vol;
    return { day, on: true, pv, vv, v: vv > 0 ? pv / vv : tp };
}

// ── "Adaptive": the side of VWAP's slope whose warnings won lately ───────────────────────
// Each RTH session, every new warning on a bar closing 08:30-14:55 CT is raced: does price go
// 0.064% of its price the called way before as far the other way, by 15:05 CT? A bar reaching both
// counts against both. Warnings against VWAP's slope and with it are tallied apart. From the 61st
// session on, the side that won less over the last 60 sessions is the weak one.
// This is the lab's ADAPT rule (light_check.mjs, idea ADAPT; confirmed #4), whose warnings are the
// 1-minute and the 5-minute rows', MACD before EMA. On a 1-minute chart the box forms the 5-minute
// bars itself, clock-aligned, and runs its rows on them with the chart's settings; the research
// used the defaults. Tested on 1-minute charts only. Each bar's state is new objects built from the
// bar before's, never changed after, so a bar mapped again as it forms starts from the same place.
const ADAPT_DAYS = 60, RACE = 0.00064, RACE_FIRST = 8 * 60 + 30, RACE_LAST = 14 * 60 + 55, RACE_END = 15 * 60 + 5;
const codeOf = (r, ready) => (!ready || !r || r.side === 0 ? 0 : r.side === 1 ? (r.warn ? 2 : 1) : r.warn ? 4 : 3);
const onsetOf = (a, z) => (z === 4 && a !== 4 ? 1 : z === 2 && a !== 2 ? -1 : 0);
// The 5-minute rows on a 1-minute chart: each 5-minute bar closes on the 1-minute bar that ends it,
// or, after a gap, on the next bar there is; its rows then step from the last closed bar's.
function fiveStep(prev, ms, h, l, c, p) {
    const bucket = Math.floor(ms / 300000);
    let agg = prev ? prev.agg : null, rows = prev ? prev.rows : null;
    const closeAgg = (a, r) => {
        const idx = r ? r.idx + 1 : 0, x = a.c;
        const ef = emaStep(r && r.ef, x, p.emaFast), es = emaStep(r && r.es, x, p.emaSlow);
        const mf = emaStep(r && r.mf, x, p.macdFast), m5 = emaStep(r && r.ms, x, p.macdSlow), line = mf.v - m5.v;
        const sg = idx >= p.macdSlow - 1 ? emaStep(r && r.sg, line, p.macdSignal) : null;
        return {
            idx, ef, es, mf, ms: m5, sg,
            ema: rowStep(r && r.ema, ef.v - es.v, emaRule(p.emaWarning)),
            macd: sg ? rowStep(r && r.macd, line - sg.v, macdRule(p.macdWarning)) : null,
            emaReady: idx >= p.emaSlow, macdReady: !!sg && sg.count >= p.macdSignal
        };
    };
    if (agg && agg.bucket !== bucket) { rows = closeAgg(agg, rows); agg = null; }
    agg = agg ? { bucket, h: Math.max(agg.h, h), l: Math.min(agg.l, l), c } : { bucket, h, l, c };
    if ((bucket + 1) * 300000 <= ms + 60000) { rows = closeAgg(agg, rows); agg = null; }
    return { agg, rows, e: rows ? codeOf(rows.ema, rows.emaReady) : 0, m: rows ? codeOf(rows.macd, rows.macdReady) : 0 };
}
function adaptStep(prev, prevS, S, ms, h, l, c) {
    const local = ms + ctOffsetH(ms) * 3600000, day = Math.floor(local / 86400000), ct = Math.floor(local / 60000) % 1440;
    let hist = prev ? prev.hist : [], cur = prev ? prev.cur : null, curDay = prev ? prev.curDay : -1, mode = prev ? prev.mode : 0;
    let pend = prev ? prev.pend : [];
    const tally = (cr, g, win) => { const k = g === "a" ? 0 : 2; cr[k]++; cr[k + 1] += win ? 1 : 0; };
    // races still running: this bar settles them, or the day's 15:05 ends them as losses
    if (pend.length) {
        const live = ct < RACE_END && day === pend[0].day, next = [];
        cur = cur.slice();
        for (const q of pend) {
            if (!live) { tally(cur, q.g, false); continue; }
            const up = h - q.P >= q.R, dn = q.P - l >= q.R;
            if (up || dn) tally(cur, q.g, q.d === 1 ? !dn : !up); else next.push(q);
        }
        pend = next;
    }
    // a new warning on a counted bar
    const close = ct + 1;
    if (close >= RACE_FIRST && close <= RACE_LAST && prevS) {
        const p5 = prevS.f5 || { e: 0, m: 0 };
        const d = onsetOf(codeOf(prevS.macd, prevS.macdReady), codeOf(S.macd, S.macdReady)) || onsetOf(codeOf(prevS.ema, prevS.emaReady), codeOf(S.ema, S.emaReady))
            || onsetOf(p5.m, S.f5.m) || onsetOf(p5.e, S.f5.e);
        if (d) {
            if (day !== curDay) {   // the session's first warning: last session's tally joins the history
                if (cur && curDay >= 0) { hist = hist.concat([cur]); if (hist.length > ADAPT_DAYS) hist = hist.slice(hist.length - ADAPT_DAYS); }
                cur = [0, 0, 0, 0]; curDay = day;
                if (hist.length < ADAPT_DAYS) mode = 0;
                else {
                    let an = 0, aw = 0, wn = 0, ww = 0;
                    for (const z of hist) { an += z[0]; aw += z[1]; wn += z[2]; ww += z[3]; }
                    mode = an && wn ? (aw / an - ww / wn > 0 ? -1 : 1) : 0;   // -1: against the slope won; +1: with it
                }
            }
            if (S.slope) pend = pend.concat([{ d, P: c, R: RACE * c, g: d * S.slope < 0 ? "a" : "w", day }]);
        }
    }
    return { hist, cur, curDay, mode, pend };
}

// The settings as rules; a setting saved as on / off by the first version still reads.
const emaRule = (v) => (v === false || v === "off" ? "off" : v === "closer" ? "shrink" : v === "slowing" ? "slowing" : "speed");
const macdRule = (v) => (v === false || v === "off" ? "off" : "shrink");
// A chart saved before a setting existed hands the indicator nothing for it, so a missing VWAP-slope
// setting reads as the default (adaptive), and missing fast-row lengths as the tested 3 and 13.
const vwapRule = (v) => (v === "off" || v === "hide" || v === "mark" ? v : "adaptive");
function fastLens(p) {
    const f = Number(p.fastEmaFast) >= 1 ? Math.round(Number(p.fastEmaFast)) : 3;
    const s = Number(p.fastEmaSlow) > f ? Math.round(Number(p.fastEmaSlow)) : Math.max(13, f + 1);
    return [f, s];
}

// A row's text and colour. `slope` is the RTH VWAP's direction over the last 15 minutes (+1, -1,
// or 0 when there is none), and `rule` the "VWAP slope" setting: a warning calling the way VWAP
// is already going is the weaker kind, so "mark" dims it and adds "(weak)", "hide" shows the
// row's plain side instead, and "off" leaves every warning as it is.
function stateText(r, ready, slope, rule, mode) {
    if (!ready || r.side === 0) return ["Warming up", COLORS.dim];
    // "adaptive": the weak side is the one that lost over the last 60 sessions (mode -1: warnings
    // with the slope are weak, as "mark"; +1: those against it; 0, before 60 sessions: none)
    const weakWay = rule === "adaptive" ? -(mode || 0) : rule === "off" ? 0 : 1;
    const weak = r.warn && slope !== 0 && weakWay !== 0 && r.warn === weakWay * slope;
    const warn = r.warn && !(weak && rule === "hide");
    if (r.side === 1) return warn ? [weak ? "Potentially short (weak)" : "Potentially short", weak ? COLORS.dim : COLORS.potShort] : ["Long", COLORS.long];
    return warn ? [weak ? "Potentially long (weak)" : "Potentially long", weak ? COLORS.dim : COLORS.potLong] : ["Short", COLORS.short];
}

// The fast row shows only its warning: the research measured its warnings (confirmed #3), and its
// crosses, like any EMA's, predict nothing. Never marked "(weak)": #4 was measured on the other rows.
function fastText(r, ready) {
    if (!ready || r.side === 0) return ["Warming up", COLORS.dim];
    if (!r.warn) return ["No warning", COLORS.dim];
    return r.warn === -1 ? ["Potentially short", COLORS.potShort] : ["Potentially long", COLORS.potLong];
}

// ── the Learned row: the lab's learned databox (mnq_chart_lab src/databox_model.mjs) ──────────
// The person labels stretches of the lab's chart with what the box should read there, and the lab fits a
// multinomial logistic model to the labels (databox_fit.mjs), which writes its weights into the block
// below. This row reads every bar with that model: the same 20 features as the lab (each in ATRs, clipped
// at +-6), class probabilities averaged over the last `smooth` bars, the likeliest reading shown. Every
// feature comes from bars up to this one, so it is what the box could have shown live. Its EMAs and ATRs
// are seeded on the first value, as the lab's are (not Tradovate's average of the first n), so the
// numbers are the lab's own; research/verify_learned_row.mjs holds the two equal bar by bar.
// <learned-model> (written by mnq_chart_lab/databox_fit.mjs; do not edit by hand)
const LEARNED = null;
// </learned-model>
const LEARNED_NAMES = ["", "Long", "Potentially short", "Short", "Potentially long", "Neutral"];
const LEARNED_COLORS = ["", COLORS.long, COLORS.potShort, COLORS.short, COLORS.potLong, COLORS.dim];
const LD = 20, LBACK = 31;
// the lab's EMA: the first value, then a * x + (1 - a) * prev
function e1(prev, x, n) { if (prev === undefined || prev === null || !Number.isFinite(prev)) return x; const a = 2 / (n + 1), b = 1 - a; return a * x + b * prev; }
const lclip = (x) => (Number.isFinite(x) ? Math.max(-6, Math.min(6, x)) : 0);
const trOf = (h, l, pc) => { if (pc === undefined) return h - l; const a = h - l, b = Math.abs(h - pc), c = Math.abs(l - pc); return a > b ? (a > c ? a : c) : (b > c ? b : c); };
// One bar of the Learned row from the bar before's. back(k): this bar's record k bars back ({c, h, vw}).
function learnStep(prev, ms, h, l, c, vw, back, idx) {
    const L = {
        n: prev ? prev.n + 1 : 1, c,
        atr: e1(prev && prev.atr, trOf(h, l, prev ? prev.c : undefined), 14),
        e3: e1(prev && prev.e3, c, 3), e12: e1(prev && prev.e12, c, 12), e13: e1(prev && prev.e13, c, 13), e26: e1(prev && prev.e26, c, 26)
    };
    L.line = L.e12 - L.e26; L.sig = e1(prev && prev.sig, L.line, 9); L.hist = L.line - L.sig;
    // the 5-minute bars, clock-aligned, each closed on the bar that ends it (or the next bar there is)
    const bucket = Math.floor(ms / 300000);
    let agg = prev ? prev.agg : null, f5 = prev ? prev.f5 : null;
    const close5 = (a, r) => {
        const o = { k: r ? r.k + 1 : 0, c: a.c, atr: e1(r && r.atr, trOf(a.h, a.l, r ? r.c : undefined), 14), e12: e1(r && r.e12, a.c, 12), e26: e1(r && r.e26, a.c, 26) };
        o.line = o.e12 - o.e26; o.sig = e1(r && r.sig, o.line, 9); o.hist = o.line - o.sig;
        o.pg = r ? r.e12 - r.e26 : NaN; o.ph = r ? r.hist : NaN;
        return o;
    };
    if (agg && agg.bucket !== bucket) { f5 = close5(agg, f5); agg = null; }
    agg = agg ? { bucket, h: Math.max(agg.h, h), l: Math.min(agg.l, l), c } : { bucket, h, l, c };
    if ((bucket + 1) * 300000 <= ms + 60000) { f5 = close5(agg, f5); agg = null; }
    L.agg = agg; L.f5 = f5;
    // the features (the lab's order)
    const F = new Array(LD).fill(0), a = L.atr;
    if (a > 0 && idx >= 30) {
        const p1 = back(1), g = L.e12 - L.e26, gp = p1.e12 - p1.e26, fq = L.e3 - L.e13, fp = p1.e3 - p1.e13;
        F[0] = lclip(g / a); F[1] = lclip((g - gp) / a); F[2] = lclip(fq / a); F[3] = lclip((fq - fp) / a);
        F[4] = lclip(L.hist / a); F[5] = lclip((L.hist - p1.hist) / a); F[6] = lclip((L.hist - back(3).hist) / a);
        F[7] = lclip((c - L.e13) / a); F[8] = lclip((c - L.e26) / a);
        const A = f5 && f5.k >= 1 ? f5.atr : NaN;
        if (A > 0) { const G = f5.e12 - f5.e26; F[9] = lclip(G / A); F[10] = lclip((G - f5.pg) / A); F[11] = lclip(f5.hist / A); F[12] = lclip((f5.hist - f5.ph) / A); F[13] = lclip((c - f5.e26) / A); }
        if (Number.isFinite(vw)) { F[14] = lclip((c - vw) / a); const v15 = back(15).vw; if (Number.isFinite(v15)) F[15] = lclip((vw - v15) / a); }
        F[16] = lclip((c - back(5).c) / a); F[17] = lclip((c - back(15).c) / a); F[18] = lclip((c - back(30).c) / a);
        let path = 0; for (let j = 29; j >= 0; j--) path += Math.abs((j === 0 ? c : back(j).c) - back(j + 1).c);
        F[19] = path > 0 ? Math.abs(c - back(30).c) / path : 0;
    }
    // the model's probabilities, and the reading averaged over the last `smooth` bars
    const m = LEARNED, K = m.classes.length, z = new Array(K);
    let mx = -Infinity;
    for (let k = 0; k < K; k++) { const w = m.W[k]; let t = w[LD]; for (let j = 0; j < LD; j++) t += w[j] * ((F[j] - m.mean[j]) / m.sd[j]); z[k] = t; if (t > mx) mx = t; }
    let tot = 0; for (let k = 0; k < K; k++) { z[k] = Math.exp(z[k] - mx); tot += z[k]; }
    L.p = z.map((v) => v / tot);
    let best = -1, bk = 0;
    for (let k = 0; k < K; k++) { let t = 0; for (let j = Math.min(idx, (m.smooth || 1) - 1); j >= 0; j--) t += (j === 0 ? L : back(j)).p[k]; if (t > best) { best = t; bk = k; } }
    L.code = a > 0 && idx >= 30 ? m.classes[bk] : 0;
    return L;
}
const learnedOn = (p, is1m) => !!LEARNED && (p.learnedRow === "on" || (p.learnedRow !== "off" && is1m));

class EmaMacdDatabox {
    init() {
        this.st = [];
        this.vwAt = [];    // each bar's RTH VWAP and start time, for the 15-minute slope
        this.lr = [];      // the Learned row's state on the last LBACK bars
    }

    map(d, i) {
        const p = this.props;
        const idx = typeof i === "number" ? i : d.index();
        const prev = idx > 0 ? this.st[idx - 1] : null;
        const x = d.value();

        // the EMA row: fast against slow
        const ef = emaStep(prev && prev.ef, x, p.emaFast);
        const es = emaStep(prev && prev.es, x, p.emaSlow);
        // the MACD row: Tradovate's MACD, its signal from bar slow - 1
        const mf = emaStep(prev && prev.mf, x, p.macdFast);
        const ms = emaStep(prev && prev.ms, x, p.macdSlow);
        const line = mf.v - ms.v;
        const sg = idx >= p.macdSlow - 1 ? emaStep(prev && prev.sg, line, p.macdSignal) : null;

        // the fast row: EMA 3/13 by default, warning when momentum slows (confirmed #3, 1-minute charts)
        const [fastF, fastS] = fastLens(p);
        const ff = emaStep(prev && prev.ff, x, fastF);
        const fs = emaStep(prev && prev.fs, x, fastS);

        const S = {
            ef, es, mf, ms, sg, ff, fs,
            ema: rowStep(prev && prev.ema, ef.v - es.v, emaRule(p.emaWarning)),
            macd: sg ? rowStep(prev && prev.macd, line - sg.v, macdRule(p.macdWarning)) : null,
            fast: rowStep(prev && prev.fast, ff.v - fs.v, "slowing"),
            emaReady: idx >= p.emaSlow,
            macdReady: !!sg && sg.count >= p.macdSignal,
            fastReady: idx >= fastS
        };
        // the RTH VWAP on this bar, and its direction since the bar that started 15 minutes or more
        // before this one (on 1-minute bars, 15 bars back; none before 08:45 CT, as in the research)
        const t = d.timestamp(), barMs = t instanceof Date ? t.getTime() : Number(t);
        // a 1-minute chart: the smallest step between bars so far is one minute (a gap never shortens it)
        S.at = barMs;   // (S.ms is the MACD's slow EMA)
        S.gap = prev ? (barMs > prev.at ? Math.min(prev.gap, barMs - prev.at) : prev.gap) : Infinity;
        S.is1m = S.gap === 60000;
        S.vw = vwapStep(prev && prev.vw, barMs, d.high(), d.low(), d.close(), d.volume());
        this.vwAt[idx] = { ms: barMs, v: S.vw.v };
        S.slope = 0;
        if (Number.isFinite(S.vw.v)) {
            let k = idx - 1;
            while (k >= 0 && this.vwAt[k] && this.vwAt[k].ms > barMs - SLOPE_MS) k--;
            const ref = k >= 0 && this.vwAt[k] && barMs - this.vwAt[k].ms <= SLOPE_MS + 60 * 60000 ? this.vwAt[k].v : NaN;
            if (Number.isFinite(ref)) S.slope = S.vw.v > ref ? 1 : S.vw.v < ref ? -1 : 0;
        }
        if (vwapRule(p.vwapSlope) === "adaptive") {
            S.f5 = fiveStep(prev && prev.f5, barMs, d.high(), d.low(), d.close(), p);
            S.ad = adaptStep(prev && prev.ad, prev, S, barMs, d.high(), d.low(), d.close());
        }
        // the Learned row (on 1-minute charts by default; it needs the lab's fitted model)
        if (learnedOn(p, S.is1m)) {
            const lr = this.lr, back = (k) => lr[idx - k] || { c: NaN, hist: NaN, vw: NaN, e3: NaN, e12: NaN, e13: NaN, e26: NaN, p: [] };
            const L = learnStep(prev && prev.lr, barMs, d.high(), d.low(), d.close(), S.vw.v, back, idx);
            L.vw = S.vw.v; lr[idx] = L; S.lr = L;
            if (idx >= LBACK) lr[idx - LBACK] = undefined;
        }
        if (idx >= 400) this.vwAt[idx - 400] = undefined;
        this.st[idx] = S;
        if (idx >= KEEP) this.st[idx - KEEP] = undefined;

        const out = {};
        if (p.showEmas && idx >= p.emaSlow) {
            out.emaFast = ef.v;
            out.emaSlow = es.v;
        }
        if (d.isLast()) {
            const live = p.updates === "live";
            out.graphics = { items: this.box(live || !prev ? S : prev, live) };
        }
        return out;
    }

    // The box: always the same keys, so the platform replaces it rather than stacking it.
    // It is laid out from its own top-left corner, then placed from the chart's corner.
    box(S, live) {
        const p = this.props, fs = Math.max(8, p.fontSize), step = fs + 7;
        const em = fs * 0.56;            // about one character's width
        const showFast = p.fastRow === "on" || (p.fastRow !== "off" && S.is1m), [fastF, fastS] = fastLens(p);
        const rows = [
            { label: `EMA ${p.emaFast}/${p.emaSlow}`, r: S.ema, ready: S.emaReady },
            { label: `MACD ${p.macdFast}/${p.macdSlow}/${p.macdSignal}`, r: S.macd || { side: 0 }, ready: S.macdReady },
            { label: `Fast EMA ${fastF}/${fastS}`, r: S.fast, ready: S.fastReady, fast: true, hidden: !showFast },
            { label: "Learned", learned: true, hidden: !S.lr }
        ];
        const shown = rows.filter((r) => !r.hidden);
        const labelW = Math.max(...shown.map((r) => r.label.length)) * em;
        // "adaptive" is the 1-minute rule; on other charts it reads as off
        const set = vwapRule(p.vwapSlope), rule = set === "adaptive" && !S.is1m ? "off" : set;
        // the state is bold, wider than `em` a character: size its column for that
        const stateW = (rule === "mark" || rule === "adaptive" ? "Potentially short (weak)" : "Potentially short").length * fs * 0.62;
        const learnedText = (L) => (!L || !L.code ? ["Warming up", COLORS.dim] : [LEARNED_NAMES[L.code], LEARNED_COLORS[L.code]]);
        const ageW = p.showBars ? "999 bars".length * em : 0;
        // Each line of text is centred in its column. Tradovate's docs do not say which way
        // "leftMiddle" text runs from its point, and read the other way, left-aligned text runs
        // out of the box's left side; centred text means the same either way.
        const xLabel = 8 + labelW / 2, xState = 8 + labelW + 14 + stateW / 2, xAge = 8 + labelW + 14 + stateW + 14 + ageW / 2;
        const width = 8 + labelW + 14 + stateW + (p.showBars ? 14 + ageW : 0) + 8;
        const height = (shown.length + 1) * step + 6;

        // a point x pixels from the box's left edge and y from its top
        const c = CORNERS[p.corner] || CORNERS.topRight;
        const X = (x) => px(c.right ? x - p.boxX - width : p.boxX + x);
        const Y = (y) => px(c.bottom ? y - p.boxY - height : p.boxY + y);
        const at = c.origin ? { origin: c.origin } : {};

        const outline = () => [{ tag: "Polygon", points: [
            { x: X(0), y: Y(0) }, { x: X(width), y: Y(0) },
            { x: X(width), y: Y(height) }, { x: X(0), y: Y(height) }
        ] }];
        const items = [{
            tag: "Shapes", key: "dbBox", global: true, ...at, primitives: outline(),
            fillStyle: { color: COLORS.box, opacity: 0.9 }
        }, {
            tag: "ContourShapes", key: "dbEdge", global: true, ...at, primitives: outline(),
            lineStyle: { lineWidth: 1, color: COLORS.edge }
        }, {
            tag: "Text", key: "dbHead", global: true, ...at,
            point: { x: X(width / 2), y: Y(3 + step / 2) },
            text: `EMA + MACD, ${live ? "live" : "at bar close"}`, style: { fontSize: fs - 2, fill: COLORS.dim }, textAlignment: "centerMiddle"
        }];
        // every row keeps its keys; a hidden row draws empty text, so the platform still replaces it
        rows.forEach((row, k) => {
            const y = Y(3 + (Math.min(k, shown.length - 1) + 1.5) * step);
            const [text, fill] = row.hidden ? ["", COLORS.dim] : row.learned ? learnedText(S.lr) : row.fast ? fastText(row.r, row.ready) : stateText(row.r, row.ready, S.slope || 0, rule, S.ad ? S.ad.mode : 0);
            const n = !row.fast && !row.learned && !row.hidden && row.ready && row.r.side !== 0 ? row.r.bars : 0;
            items.push(
                { tag: "Text", key: "dbLabel" + k, global: true, ...at, point: { x: X(xLabel), y },
                  text: row.hidden ? "" : row.label, style: { fontSize: fs, fill: COLORS.label }, textAlignment: "centerMiddle" },
                { tag: "Text", key: "dbState" + k, global: true, ...at, point: { x: X(xState), y },
                  text, style: { fontSize: fs, fontWeight: "bold", fill }, textAlignment: "centerMiddle" },
                { tag: "Text", key: "dbBars" + k, global: true, ...at, point: { x: X(xAge), y },
                  text: p.showBars && n ? `${n} bar${n === 1 ? "" : "s"}` : "",
                  style: { fontSize: fs - 1, fill: COLORS.dim }, textAlignment: "centerMiddle" }
            );
        });
        return items;
    }
}

module.exports = {
    name: "emaMacdDatabox",
    description: "EMA + MACD databox: each row's side, and when its histogram shrinks",
    calculator: EmaMacdDatabox,
    params: {
        emaFast: predef.paramSpecs.period(12),
        emaSlow: predef.paramSpecs.period(26),
        macdFast: predef.paramSpecs.period(12),
        macdSlow: predef.paramSpecs.period(26),
        macdSignal: predef.paramSpecs.period(9),
        emaWarning: predef.paramSpecs.enum({ speed: "Gap closing faster than the bar before", closer: "Gap closing at all", slowing: "Momentum slowing: gap moving less than the bar before", off: "Off" }, "speed"),
        macdWarning: predef.paramSpecs.bool(true),
        updates: predef.paramSpecs.enum({ close: "At bar close", live: "Live: the forming bar, every tick" }, "close"),
        vwapSlope: predef.paramSpecs.enum({ adaptive: "Adaptive (1-minute charts): mark the side of VWAP's slope that lost over the last 60 sessions", mark: "Mark warnings that agree with VWAP's 15-minute slope (weak)", hide: "Hide those warnings", off: "Off" }, "adaptive"),
        fastRow: predef.paramSpecs.enum({ auto: "On 1-minute charts", on: "On", off: "Off" }, "auto"),
        fastEmaFast: predef.paramSpecs.period(3),
        fastEmaSlow: predef.paramSpecs.period(13),
        learnedRow: predef.paramSpecs.enum({ auto: "On 1-minute charts, once the lab has fitted it", on: "On", off: "Off" }, "auto"),
        showBars: predef.paramSpecs.bool(true),
        showEmas: predef.paramSpecs.bool(false),
        fontSize: predef.paramSpecs.number(13, 1, 8),
        corner: predef.paramSpecs.enum({ topRight: "Top right", topLeft: "Top left", bottomRight: "Bottom right", bottomLeft: "Bottom left" }, "topRight"),
        boxX: predef.paramSpecs.number(8, 1, 0),
        boxY: predef.paramSpecs.number(30, 1, 0)
    },
    validate(obj) {
        if (obj.emaSlow <= obj.emaFast) return meta.error("emaSlow", "The slow EMA should be longer than the fast one");
        if (obj.macdSlow <= obj.macdFast) return meta.error("macdSlow", "The MACD's slow period should be longer than its fast one");
        if (obj.fastEmaSlow <= obj.fastEmaFast) return meta.error("fastEmaSlow", "The fast row's slow EMA should be longer than its fast one");
    },
    inputType: meta.InputType.BARS,
    areaChoice: meta.AreaChoice.OVERLAY,
    plots: {
        emaFast: { title: "Fast EMA" },
        emaSlow: { title: "Slow EMA" }
    },
    tags: ["Trend"],
    schemeStyles: {
        dark: {
            emaFast: predef.styles.plot("#e0c341"),
            emaSlow: predef.styles.plot("#5b9bd5")
        }
    }
};
