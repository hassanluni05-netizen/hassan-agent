// Pure logic: no browser APIs, so test.mjs can check it in Node.

/* ---------- Calculator (no eval) ---------- */
export function calc(expr) {
  const s = String(expr).replace(/\s+/g, '').replace(/×/g, '*').replace(/÷/g, '/');
  let i = 0;
  const fail = () => { throw new Error('Galat expression'); };
  function sum() { let v = term(); while (s[i] === '+' || s[i] === '-') { const o = s[i++]; const r = term(); v = o === '+' ? v + r : v - r; } return v; }
  function term() { let v = unary(); while (i < s.length && '*/%'.includes(s[i])) { const o = s[i++]; const r = unary(); v = o === '*' ? v * r : o === '/' ? v / r : v % r; } return v; }
  function unary() { if (s[i] === '-') { i++; return -unary(); } if (s[i] === '+') { i++; return unary(); } return power(); }
  function power() { const v = atom(); if (s[i] === '^') { i++; return v ** unary(); } return v; }
  function atom() {
    if (s[i] === '(') { i++; const v = sum(); if (s[i++] !== ')') fail(); return v; }
    const m = /^(\d+(\.\d*)?|\.\d+)/.exec(s.slice(i)); if (!m) fail(); i += m[0].length; return Number(m[0]);
  }
  const v = sum();
  if (i !== s.length || !Number.isFinite(v)) fail();
  return v;
}

/* ---------- Text search (BM25) ---------- */
export const words = t => String(t).toLowerCase().match(/[\p{L}\p{N}_]+/gu) || [];

export function chunk(text, size = 900, overlap = 150) {
  const t = String(text).replace(/[ \t]+/g, ' ').trim(), out = [];
  for (let i = 0; i < t.length; i += size - overlap) {
    out.push(t.slice(i, i + size));
    if (i + size >= t.length) break;
  }
  return out;
}

export function search(query, docs, limit = 4) {
  const q = [...new Set(words(query))].filter(w => w.length > 1);
  if (!q.length || !docs.length) return [];
  const toks = docs.map(d => words(d.text));
  const avg = toks.reduce((a, t) => a + t.length, 0) / docs.length || 1;
  const df = Object.fromEntries(q.map(w => [w, toks.filter(t => t.includes(w)).length]));
  return docs.map((d, n) => {
    let score = 0;
    for (const w of q) {
      const f = toks[n].filter(x => x === w).length;
      if (f) score += Math.log(1 + (docs.length - df[w] + .5) / (df[w] + .5)) * f * 2.2 / (f + 1.2 * (.25 + .75 * toks[n].length / avg));
    }
    return { ...d, score };
  }).filter(d => d.score > 0).sort((a, b) => b.score - a.score).slice(0, limit);
}

// Small CPU models have a short memory (2048 tokens) and read slowly, so trim the prompt.
export function fitMessages(messages) {
  const [first, ...rest] = messages, last = rest.pop();
  return [
    { ...first, content: first.content.slice(0, 1800) },
    ...rest.slice(-2).map(m => ({ ...m, content: m.content.slice(0, 300) })),
    ...(last ? [{ ...last, content: last.content.slice(0, 1800) }] : []),
  ];
}

/* ---------- Agent router (English + Roman Urdu) ---------- */
const RULES = [
  ['coder', /\b(code|coding|debug|bug|error|python|javascript|html|css|function|script|program)\b/i],
  ['market', /\b(stocks?|forex|market|trad(e|ing)|rsi|sma|ema|currency|eur|usd|gbp|jpy|pkr|chart|shares?)\b/i],
  ['business', /\b(business|karobar|profit|munafa|invoice|bill|loan|emi|marketing|customer|price|pricing|break.?even|roi|sales?)\b/i],
  ['files', /\b(file|pdf|document|csv|upload(ed)?|attachment)\b/i],
  ['planner', /\b(plan|planning|schedule|roadmap|tasks?|steps?|mansooba|todo)\b/i],
  ['research', /\b(research|search|latest|news|wikipedia|dhoond\w*|talash|maloomat|who is|what is)\b/i],
];
export const route = text => (RULES.find(([, re]) => re.test(text)) || ['chat'])[0];

export function parseSteps(text) {
  return String(text).split('\n')
    .map(l => /^\s*(?:\d+[.)]|[-*•])\s+(.+)/.exec(l)?.[1].replace(/\*\*/g, '').trim())
    .filter(Boolean).slice(0, 12);
}

export function splitCode(text) {
  const out = [], re = /```(\w*)\n?([\s\S]*?)(```|$)/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ type: 'text', body: text.slice(last, m.index) });
    out.push({ type: 'code', lang: m[1].toLowerCase(), body: m[2] });
    last = re.lastIndex;
  }
  if (last < text.length) out.push({ type: 'text', body: text.slice(last) });
  return out;
}

/* ---------- CSV ---------- */
export function parseCSV(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  const t = String(text).replace(/^﻿/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) {
      if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some(x => x !== '')) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some(x => x !== '')) rows.push(row);
  return rows;
}

const num = v => { const s = String(v ?? '').replace(/,/g, '').trim(); return s === '' ? NaN : Number(s); };

export function csvStats(rows) {
  const [head, ...body] = rows;
  if (!head) return [];
  return head.map((name, c) => {
    const v = body.map(r => num(r[c])).filter(Number.isFinite);
    if (!v.length) return { name, count: 0 };
    const sum = v.reduce((a, b) => a + b, 0);
    return { name, count: v.length, min: v.reduce((a, b) => Math.min(a, b)), max: v.reduce((a, b) => Math.max(a, b)), mean: sum / v.length, sum };
  });
}

// Reads a price history CSV and returns it oldest-first.
export function priceSeries(rows) {
  const head = (rows[0] || []).map(h => h.trim().toLowerCase());
  const col = head.findIndex(h => /^(adj[ _]?close|close|price|rate|last)/.test(h));
  if (col < 0) throw new Error('CSV mein "Close" ya "Price" column chahiye');
  const dc = head.findIndex(h => /^(date|time)/.test(h));
  const data = rows.slice(1).map((r, i) => ({ date: dc < 0 ? String(i + 1) : r[dc], close: num(r[col]) })).filter(d => d.close > 0);
  if (data.length > 1 && dc >= 0) {
    const a = Date.parse(data[0].date), b = Date.parse(data.at(-1).date);
    if (a > b) data.reverse();
  }
  return data;
}

/* ---------- Market indicators ---------- */
export function sma(v, n) {
  let sum = 0;
  return v.map((x, i) => { sum += x; if (i >= n) sum -= v[i - n]; return i >= n - 1 ? sum / n : null; });
}

export function ema(v, n) {
  const k = 2 / (n + 1);
  let prev = null, sum = 0;
  return v.map((x, i) => {
    if (i < n - 1) { sum += x; return null; }
    prev = prev === null ? (sum + x) / n : x * k + prev * (1 - k);
    return prev;
  });
}

export function rsi(v, n = 14) {
  const out = v.map(() => null);
  if (v.length <= n) return out;
  let gain = 0, loss = 0;
  for (let i = 1; i < v.length; i++) {
    const d = v[i] - v[i - 1], g = Math.max(d, 0), l = Math.max(-d, 0);
    if (i <= n) { gain += g / n; loss += l / n; }
    else { gain = (gain * (n - 1) + g) / n; loss = (loss * (n - 1) + l) / n; }
    if (i >= n) out[i] = loss === 0 ? (gain === 0 ? 50 : 100) : 100 - 100 / (1 + gain / loss);
  }
  return out;
}

export function maxDrawdown(v) {
  let peak = v[0] ?? 0, worst = 0;
  for (const x of v) { peak = Math.max(peak, x); worst = Math.min(worst, x / peak - 1); }
  return worst;
}

export function volatility(v) {
  const r = v.slice(1).map((x, i) => Math.log(x / v[i]));
  if (r.length < 2) return 0;
  const m = r.reduce((a, b) => a + b, 0) / r.length;
  return Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / (r.length - 1)) * Math.sqrt(252);
}

// Long-only SMA crossover. A signal seen at close i is filled at close i+1 (no look-ahead).
export function backtest(prices, fast = 10, slow = 30, costPct = 0.1) {
  if (!(fast >= 1 && slow > fast)) throw new Error('Fast SMA, slow SMA se chhota hona chahiye');
  if (prices.length < slow + 2) throw new Error(`Kam az kam ${slow + 2} prices chahiye`);
  const f = sma(prices, fast), s = sma(prices, slow);
  let equity = 1, pos = 0, trades = 0;
  for (let i = slow; i < prices.length; i++) {
    if (pos) equity *= prices[i] / prices[i - 1];
    const want = f[i - 1] > s[i - 1] ? 1 : 0;
    if (want !== pos) { equity *= 1 - costPct / 100; pos = want; trades++; }
  }
  return { strategy: equity - 1, buyHold: prices.at(-1) / prices[slow - 1] - 1, trades };
}

/* ---------- Business ---------- */
const pos = (v, name) => { if (!(v > 0)) throw new Error(`${name} 0 se bara hona chahiye`); return v; };
export const business = {
  profit({ cost, price, qty }) {
    pos(price, 'Price');
    const profit = (price - cost) * qty;
    return { Profit: profit, 'Margin %': (price - cost) / price * 100, 'Markup %': cost > 0 ? (price - cost) / cost * 100 : 0 };
  },
  breakEven({ fixed, price, variable }) {
    pos(price - variable, 'Price minus variable cost');
    const units = Math.ceil(fixed / (price - variable));
    return { 'Units bechne honge': units, 'Sales amount': units * price };
  },
  loan({ amount, rate, months }) {
    pos(amount, 'Amount'); pos(months, 'Months');
    const r = rate / 1200;
    const emi = r ? amount * r / (1 - (1 + r) ** -months) : amount / months;
    return { 'Monthly qist': emi, 'Total adaigi': emi * months, 'Total interest': emi * months - amount };
  },
  roi({ invested, returned }) {
    pos(invested, 'Investment');
    return { 'Net faida': returned - invested, 'ROI %': (returned - invested) / invested * 100 };
  },
  // Units = risk / stop distance. Result is in the pair's quote currency terms.
  positionSize({ balance, riskPct, entry, stop }) {
    pos(balance, 'Balance'); pos(riskPct, 'Risk %'); pos(Math.abs(entry - stop), 'Entry-stop fasla');
    const risk = balance * riskPct / 100;
    return { 'Risk amount': risk, 'Units / shares': Math.floor(risk / Math.abs(entry - stop)) };
  },
};

export function invoiceTotal(items, taxPct = 0) {
  const subtotal = items.reduce((a, i) => a + i.qty * i.price, 0);
  const tax = subtotal * taxPct / 100;
  return { subtotal, tax, total: subtotal + tax };
}

export function parseItems(text) {
  return String(text).split('\n').filter(l => l.trim()).map(l => {
    const p = l.split(',').map(x => x.trim());
    const price = Number(p.pop()), qty = Number(p.pop()), name = p.join(', ');
    if (!name || !(qty > 0) || !(price >= 0)) throw new Error(`Ghalat line: "${l}" (format: naam, qty, price)`);
    return { name, qty, price };
  });
}
