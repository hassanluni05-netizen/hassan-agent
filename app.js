import * as llm from './llm.js';
import * as db from './store.js';
import { ask, command, AGENTS } from './agents.js';
import { createOrb } from './orb.js';
import { readFile } from './files.js';
import { research, fxHistory, sourceNames } from './research.js';
import * as L from './lib.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const fmt = n => Number(n).toLocaleString('en-US', { maximumFractionDigits: Math.abs(n) < 10 ? 4 : 2 });
const pct = n => (n * 100).toFixed(2) + '%';
const orb = createOrb($('orb'));
const safe = fn => async (...a) => { try { await fn(...a); } catch (e) { alert(e.message || e); } };
const status = () => $('status').textContent = llm.label();

/* ---------- Tabs ---------- */
function show(tab) {
  document.querySelectorAll('.tab').forEach(s => s.classList.toggle('on', s.id === tab));
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  scrollTo(0, 0);
  if (tab === 'market') drawChart();
}
document.querySelectorAll('nav button').forEach(b => b.onclick = () => show(b.dataset.tab));

/* ---------- Chat ---------- */
// Model/web text is only ever inserted as text nodes, never as HTML.
function render(node, text) {
  node.replaceChildren(...L.splitCode(text).map(p => {
    if (p.type === 'text') return document.createTextNode(p.body);
    const use = el('button', { textContent: 'Code tab mein kholo', onclick: () => {
      $('cCode').value = p.body; $('cLang').value = /^py/.test(p.lang) ? 'python' : 'js'; show('code');
    } });
    return el('div', {}, el('pre', { textContent: p.body }), use);
  }));
}

function bubble(role, text, tag) {
  const body = el('div');
  render(body, text);
  const box = el('div', { className: `msg ${role}` }, ...(tag ? [el('small', { textContent: tag })] : []), body);
  $('log').append(box);
  return { box, body };
}

function say(text) {
  if (!$('speak').checked || !window.speechSynthesis) return orb.set('idle');
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/```[\s\S]*?```/g, ' code ').slice(0, 1200));
  u.lang = $('lang').value;
  u.onstart = () => orb.set('speaking');
  u.onend = u.onerror = () => orb.set('idle');
  speechSynthesis.speak(u);
}

let busy = false;
async function send(text) {
  text = text.trim();
  if (!text || busy) return;
  busy = true; $('go').textContent = 'Stop';
  bubble('user', text).box.scrollIntoView({ block: 'nearest' });
  const out = bubble('assistant', '...', 'HASSAN@');
  orb.set('thinking');
  const started = Date.now();
  let waiting = true;
  const tick = setInterval(() => {
    const s = Math.round((Date.now() - started) / 1000);
    if (waiting && s >= 2) out.body.textContent = `Soch raha hoon... ${s}s${llm.isCPU() ? ' (CPU par pehla lafz kuch minute le sakta hai; Stop se rok sakte hain)' : ''}`;
  }, 1000);
  try {
    let history = [];
    // Private tabs can block storage; chat must still work then.
    try {
      history = (await db.all('chat')).slice(-6).map(({ role, content }) => ({ role, content: content.slice(0, 700) }));
      await db.add('chat', { role: 'user', content: text });
    } catch (e) { console.warn('Chat history save nahi hui', e); }
    let reply = await command(text), sources = [];
    if (reply === null) {
      const res = await ask($('mode').value, text, history, {
        agent: n => { waiting = true; $('agentName').textContent = n + ' agent'; out.box.firstChild.textContent = n; },
        text: t => { waiting = false; render(out.body, t); out.box.scrollIntoView({ block: 'nearest' }); },
      });
      reply = res.reply; sources = res.sources || [];
    }
    render(out.body, reply || '(khali jawab)');
    for (const [i, s] of sources.entries()) out.box.append(el('small', {}, el('a', { href: s.url, target: '_blank', rel: 'noopener', textContent: `[${i + 1}] ${s.title}` })));
    say(reply);
    try { await db.add('chat', { role: 'assistant', content: reply }); refreshLists(); } catch (e) { console.warn(e); }
  } catch (e) {
    render(out.body, '⚠️ ' + e.message);
    orb.set('idle');
  }
  clearInterval(tick); status();
  busy = false; $('go').textContent = 'Send';
}

$('send').onsubmit = e => {
  e.preventDefault();
  if (busy) return llm.stop();
  const t = $('input').value; $('input').value = ''; send(t);
};
$('input').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!busy) $('send').requestSubmit(); } };
$('clearChat').onclick = safe(async () => { if (confirm('Chat history delete karein?')) { await db.clear('chat'); $('log').replaceChildren(); } });
$('mode').append(...[['auto', 'Auto agent'], ['team', 'Team (3 agents)'], ...Object.entries(AGENTS).map(([k, v]) => [k, v[0]])].map(([v, t]) => new Option(t, v)));

/* ---------- Voice input ---------- */
const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
if (!Rec) { $('mic').disabled = true; $('mic').title = 'Is browser mein voice input nahi'; }
$('mic').onclick = () => {
  if (rec) return rec.stop();
  speechSynthesis?.cancel();
  rec = new Rec();
  rec.lang = $('lang').value; rec.interimResults = true;
  let final = '';
  rec.onresult = e => {
    const t = [...e.results].map(r => r[0].transcript).join('');
    $('input').value = t;
    if (e.results[e.results.length - 1].isFinal) final = t;
  };
  rec.onerror = e => { $('agentName').textContent = 'Mic error: ' + e.error; };
  rec.onend = () => { rec = null; $('mic').classList.remove('on'); orb.set('idle'); if (final) { $('input').value = ''; send(final); } };
  rec.start();
  $('mic').classList.add('on'); orb.set('listening');
};

/* ---------- Research ---------- */
$('rSources').append(...sourceNames.map((n, i) => el('label', {}, el('input', { type: 'checkbox', value: n, checked: i === 0 }), ' ' + n)));
let lastResearch = null;
$('rForm').onsubmit = safe(async e => {
  e.preventDefault();
  const picked = [...$('rSources').querySelectorAll('input:checked')].map(i => i.value);
  if (!picked.length) throw new Error('Kam az kam ek source chunein');
  $('rOut').textContent = 'Dhoond raha hoon...'; $('rSum').hidden = true;
  const { results, errors } = await research($('rQuery').value, picked);
  lastResearch = { q: $('rQuery').value, results };
  $('rOut').replaceChildren(
    ...errors.map(x => el('p', { className: 'warn', textContent: 'Source fail: ' + x })),
    ...results.map(r => el('div', { className: 'card' }, el('a', { href: r.url, target: '_blank', rel: 'noopener', textContent: r.title }), el('div', { className: 'note', textContent: r.source }), r.text)),
    ...(results.length ? [] : [el('p', { textContent: 'Kuch nahi mila.' })]));
  $('rSum').hidden = !results.length;
});

// One-off AI answer into a box (summary, debug, plan).
async function aiInto(node, system, user) {
  if (busy) throw new Error('AI abhi masroof hai');
  busy = true; orb.set('thinking');
  try { return await llm.generate([{ role: 'system', content: system }, { role: 'user', content: user.slice(0, 6000) }], t => render(node, t)); }
  finally { busy = false; orb.set('idle'); }
}

$('rSum').onclick = safe(async () => {
  const card = el('div', { className: 'card', textContent: '...' });
  $('rOut').prepend(card);
  try {
    await aiInto(card, 'Summarise only from the sources and cite them like [1]. Reply in Roman Urdu if the question is Roman Urdu.',
      `Question: ${lastResearch.q}\n\n` + lastResearch.results.slice(0, 5).map((r, i) => `[${i + 1}] ${r.title}: ${r.text}`).join('\n'));
  } catch (e) { card.textContent = '⚠️ ' + e.message; }
});

/* ---------- Code ---------- */
let frame = null;
const print = s => { $('cOut').textContent += s + '\n'; $('cOut').scrollTop = 1e9; };
function stopCode() { frame?.remove(); frame = null; }
$('cRun').onclick = () => {
  stopCode();
  $('cOut').textContent = '';
  const job = { lang: $('cLang').value, code: $('cCode').value };
  frame = el('iframe', { src: 'sandbox.html' });
  frame.setAttribute('sandbox', 'allow-scripts');
  const mine = frame;
  addEventListener('message', function on(e) {
    if (mine !== frame) return removeEventListener('message', on);
    if (e.source !== mine.contentWindow) return;
    const m = e.data;
    if (m.ready) mine.contentWindow.postMessage(job, '*');
    if (m.status) $('status').textContent = m.status;
    if (m.out !== undefined && $('cOut').textContent.length < 20000) print(String(m.out).slice(0, 4000));
    if (m.done) { if (!$('cOut').textContent) print('(koi output nahi)'); print(m.failed ? '— error —' : '— khatam —'); status(); removeEventListener('message', on); }
  });
  $('iframeHost').replaceChildren(frame);
};
$('cStop').onclick = () => { if (frame) { stopCode(); print('Rok diya.'); status(); } };
async function codeAI(instruction) {
  const card = $('cOut'); card.textContent = '...';
  const output = card.dataset.last || '';
  await aiInto(card, AGENTS.coder[1] + ' Reply in Roman Urdu.', `${instruction}\nLanguage: ${$('cLang').value}\nCode:\n${$('cCode').value}\nOutput/error:\n${output}`);
}
$('cDebug').onclick = safe(async () => { $('cOut').dataset.last = $('cOut').textContent; await codeAI('Find and fix the bug. Give the corrected full code.'); });
$('cExplain').onclick = safe(async () => { $('cOut').dataset.last = ''; await codeAI('Explain this code simply.'); });

/* ---------- Lists: files, tasks, memory ---------- */
const delBtn = (store, id) => el('button', { textContent: '✕', ariaLabel: 'Delete', onclick: safe(async () => { await db.del(store, id); refreshLists(); }) });

async function refreshLists() {
  const [files, tasks, memory] = await Promise.all(['files', 'tasks', 'memory'].map(db.all));
  $('fList').replaceChildren(...files.map(f => el('li', {},
    el('span', { textContent: `${f.name} (${f.text.length.toLocaleString()} chars)` }),
    el('button', { textContent: 'Dekho', onclick: () => viewFile(f) }), delBtn('files', f.id))));
  $('tList').replaceChildren(...tasks.map(t => el('li', { className: t.done ? 'done' : '' },
    el('input', { type: 'checkbox', checked: t.done, onchange: safe(async () => { await db.put('tasks', { ...t, done: !t.done }); refreshLists(); }) }),
    el('span', { textContent: t.text }), delBtn('tasks', t.id))));
  const q = $('mSearch').value;
  $('mList').replaceChildren(...(q ? L.search(q, memory, 20) : [...memory].reverse()).map(m => el('li', {}, el('span', { textContent: m.text }), delBtn('memory', m.id))));
}

function viewFile(f) {
  const rows = /\.csv$/i.test(f.name) ? L.csvStats(L.parseCSV(f.text)).filter(c => c.count) : [];
  const answer = el('div', { className: 'card', hidden: true });
  $('fView').replaceChildren(
    el('h2', { textContent: f.name }),
    ...rows.map(c => el('p', { className: 'note', textContent: `${c.name}: count ${c.count}, min ${fmt(c.min)}, max ${fmt(c.max)}, average ${fmt(c.mean)}, total ${fmt(c.sum)}` })),
    el('pre', { textContent: f.text.slice(0, 3000) + (f.text.length > 3000 ? '\n…' : '') }),
    el('button', { textContent: 'AI khulasa (shuru ka hissa)', onclick: safe(async () => {
      answer.hidden = false; answer.textContent = '...';
      try { await aiInto(answer, 'Summarise this document in short Roman Urdu points.', f.text.slice(0, 5000)); }
      catch (e) { answer.textContent = '⚠️ ' + e.message; }
    }) }),
    el('button', { textContent: 'Sawal poochein', onclick: () => { $('mode').value = 'files'; show('chat'); $('input').value = `${f.name}: `; $('input').focus(); } }),
    answer);
}

$('fInput').onchange = safe(async () => {
  for (const file of $('fInput').files) {
    try {
      $('fStatus').textContent = `${file.name} parh raha hoon...`;
      const doc = await readFile(file, (p, n) => $('fStatus').textContent = `Page ${p}/${n}`);
      await db.add('files', { name: doc.name, text: doc.text });
      $('fStatus').textContent = `${file.name} ready.`;
    } catch (e) { $('fStatus').textContent = `${file.name}: ${e.message}`; }
  }
  $('fInput').value = '';
  refreshLists();
});

$('tForm').onsubmit = safe(async e => { e.preventDefault(); await db.add('tasks', { text: $('tText').value, done: false }); $('tText').value = ''; refreshLists(); });
$('tPlan').onclick = safe(async () => {
  const goal = $('tText').value.trim();
  if (!goal) throw new Error('Pehle goal likhein');
  $('tPlan').disabled = true; $('tPlan').textContent = 'Soch raha...';
  try {
    const text = await aiInto(el('div'), AGENTS.planner[1], goal);
    const steps = L.parseSteps(text);
    if (!steps.length) throw new Error('Model ne saaf steps nahi diye. Dobara try karein.');
    for (const s of steps) await db.add('tasks', { text: s, done: false });
    $('tText').value = ''; refreshLists();
  } finally { $('tPlan').disabled = false; $('tPlan').textContent = 'AI plan'; }
});
$('mForm').onsubmit = safe(async e => { e.preventDefault(); await db.add('memory', { text: $('mText').value }); $('mText').value = ''; refreshLists(); });
$('mSearch').oninput = refreshLists;
$('mExport').onclick = safe(async () => {
  const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(await db.exportAll())], { type: 'application/json' })), download: 'hassan-backup.json' });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
$('mImport').onchange = safe(async () => {
  const f = $('mImport').files[0];
  if (f && confirm('Restore se mojooda data replace ho jayega. Theek?')) { await db.importAll(JSON.parse(await f.text())); location.reload(); }
  $('mImport').value = '';
});

/* ---------- Market ---------- */
for (const c of ['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'AUD', 'CAD', 'CNY', 'INR', 'TRY']) { $('fxBase').add(new Option(c)); $('fxQuote').add(new Option(c)); }
$('fxBase').value = 'EUR'; $('fxQuote').value = 'USD';
let series = [];

function drawChart() {
  const c = $('chart'), w = c.clientWidth, h = 220, d = devicePixelRatio || 1;
  if (!w) return;
  c.width = w * d; c.height = h * d;
  const g = c.getContext('2d'); g.scale(d, d);
  if (series.length < 2) return;
  const v = series.map(x => x.close), lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1;
  const line = (vals, color) => {
    g.beginPath(); g.strokeStyle = color; g.lineWidth = 1.5;
    let pen = false;
    vals.forEach((y, i) => { if (y == null) return; const X = i / (v.length - 1) * w, Y = h - 20 - (y - lo) / span * (h - 36); pen ? g.lineTo(X, Y) : g.moveTo(X, Y); pen = true; });
    g.stroke();
  };
  line(v, '#3fe0ff'); line(L.sma(v, 20), '#ffb02e'); line(L.sma(v, 50), '#ff5fa2');
  g.fillStyle = '#8fa6bf'; g.font = '11px system-ui';
  g.fillText(fmt(hi), 2, 10); g.fillText(fmt(lo), 2, h - 22);
  g.fillText(series[0].date, 2, h - 4); g.textAlign = 'right'; g.fillText(series.at(-1).date, w - 2, h - 4);
}

const stats = (node, obj) => node.replaceChildren(...Object.entries(obj).flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v })]));

function setSeries(data, name) {
  if (data.length < 2) throw new Error('Kaafi price data nahi');
  series = data;
  const v = data.map(x => x.close), r = L.rsi(v).at(-1);
  $('pInfo').textContent = `${name}: ${data.length} points, aakhri tareekh ${data.at(-1).date}`;
  stats($('pStats'), {
    'Aakhri price': fmt(v.at(-1)), 'Poore period ka change': pct(v.at(-1) / v[0] - 1),
    'RSI (14)': r == null ? 'data kam' : r.toFixed(1), 'EMA 20': v.length >= 20 ? fmt(L.ema(v, 20).at(-1)) : 'data kam',
    'Volatility (saalana, daily data)': pct(L.volatility(v)), 'Max drawdown': pct(L.maxDrawdown(v)),
  });
  $('bOut').replaceChildren();
  drawChart();
}
$('fxLoad').onclick = safe(async () => {
  const b = $('fxBase').value, q = $('fxQuote').value;
  $('pInfo').textContent = 'Load ho raha hai...';
  try { setSeries(await fxHistory(b, q), `${b}/${q} (ECB)`); }
  catch (e) { $('pInfo').textContent = 'Data nahi aaya: ' + e.message; }
});
$('pCsv').onchange = safe(async () => { const f = $('pCsv').files[0]; if (f) setSeries(L.priceSeries(L.parseCSV(await f.text())), f.name); $('pCsv').value = ''; });
$('bRun').onclick = safe(() => {
  const r = L.backtest(series.map(x => x.close), +$('bFast').value, +$('bSlow').value, +$('bCost').value);
  stats($('bOut'), { 'SMA strategy return': pct(r.strategy), 'Buy and hold return': pct(r.buyHold), 'Position changes': r.trades, 'Yaad rahe': 'Purana result, aage ki guarantee nahi' });
});
addEventListener('resize', drawChart);

/* ---------- Business ---------- */
const TOOLS = {
  profit: ['Profit margin', { cost: 'Cost per item', price: 'Sale price', qty: 'Quantity' }],
  breakEven: ['Break-even', { fixed: 'Fixed kharcha', price: 'Sale price', variable: 'Cost per item' }],
  loan: ['Loan qist (EMI)', { amount: 'Loan amount', rate: 'Saalana interest %', months: 'Mahine' }],
  roi: ['ROI', { invested: 'Invest kiya', returned: 'Wapas mila' }],
  positionSize: ['Trade position size', { balance: 'Account balance', riskPct: 'Risk % per trade', entry: 'Entry price', stop: 'Stop loss' }],
};
$('tool').append(...Object.entries(TOOLS).map(([k, v]) => new Option(v[0], k)));
function toolForm() {
  $('bizForm').replaceChildren(...Object.entries(TOOLS[$('tool').value][1]).map(([name, ph]) => el('div', { className: 'row' }, el('input', { name, placeholder: ph, ariaLabel: ph, type: 'number', step: 'any', required: true }))), el('button', { textContent: 'Calculate' }));
  $('bizOut').replaceChildren();
}
$('tool').onchange = toolForm; toolForm();
$('bizForm').onsubmit = safe(e => {
  e.preventDefault();
  const values = Object.fromEntries([...new FormData($('bizForm'))].map(([k, v]) => [k, Number(v)]));
  stats($('bizOut'), Object.fromEntries(Object.entries(L.business[$('tool').value](values)).map(([k, v]) => [k, fmt(v)])));
});
$('invMake').onclick = safe(() => {
  const items = L.parseItems($('invItems').value);
  if (!items.length) throw new Error('Items likhein');
  const t = L.invoiceTotal(items, +$('invTax').value);
  const tr = (cells, tag = 'td') => el('tr', {}, ...cells.map(c => el(tag, { textContent: c })));
  $('invoice').replaceChildren(el('div', { className: 'card' },
    el('h2', { textContent: 'Invoice' }), el('p', { textContent: `${$('invTo').value || 'Customer'} — ${new Date().toLocaleDateString('en-GB')}` }),
    el('table', {}, tr(['Item', 'Qty', 'Price', 'Total'], 'th'), ...items.map(i => tr([i.name, i.qty, fmt(i.price), fmt(i.qty * i.price)])),
      tr(['Subtotal', '', '', fmt(t.subtotal)]), tr(['Tax', '', '', fmt(t.tax)]), tr(['Total', '', '', fmt(t.total)], 'th'))));
  $('invPrint').hidden = false;
});
$('invPrint').onclick = () => window.print();

/* ---------- Setup ---------- */
$('model').append(...[...llm.CPU_MODELS, ...llm.MODELS].map(([v, t]) => new Option(t, v)));
$('load').onclick = async () => {
  $('load').disabled = true; $('prog').hidden = false;
  try {
    await llm.loadBrowserModel($('model').value, (text, p) => { $('loadMsg').textContent = text; $('prog').value = p; });
    $('loadMsg').textContent = 'Model tayyar hai. Chat tab par jayein.';
    localStorage.setItem('model', $('model').value);
  } catch (e) { $('loadMsg').textContent = '⚠️ ' + (e.message || e); }
  $('load').disabled = false; $('prog').hidden = true; status();
};
$('sUse').onclick = safe(async () => { await llm.useServer($('sUrl').value, $('sModel').value); status(); $('loadMsg').textContent = 'Server connect ho gaya.'; });
const gpu = await llm.hasWebGPU();
if (gpu) $('gpuNote').hidden = true;
let saved = null;
try { saved = localStorage.getItem('model'); } catch {}
if (!gpu) {
  // GPU models cannot run here, so grey them out and keep a CPU model selected.
  for (const o of $('model').options) if (!o.value.startsWith('cpu:')) { o.disabled = true; o.text += ' (WebGPU chahiye)'; }
  $('gpuNote').textContent = 'Is phone par WebGPU nahi. CPU model use hoga: chalta hai, lekin jawab dheere aata hai.';
}
$('model').value = saved && (gpu || saved.startsWith('cpu:')) ? saved : gpu ? llm.MODELS[0][0] : 'cpu:qwen';

/* ---------- Start ---------- */
(await db.all('chat').catch(() => [])).slice(-30).forEach(m => bubble(m.role, m.content));
if (!$('log').children.length) bubble('assistant', 'Assalam o alaikum! Main HASSAN@ hoon. AI chat ke liye ⚙️ Setup mein model load karein.\nAbhi bhi chalega: "yaad rakho mera naam ...", "task: ...", "25*4+10".', 'HASSAN@');
refreshLists().catch(e => console.warn(e));
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
