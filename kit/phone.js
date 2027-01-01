// One phone page for every game. The TV sends a list of things to show, this draws them.
import { peerId, peerOptions } from './net.js';
const $ = s => document.querySelector(s), m = $('#m'), GAME = document.body.dataset.game, TITLE = document.title;
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
let bag = {}; const store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return bag[k]; } }, set: (k, v) => { bag[k] = v; try { localStorage.setItem(k, v); } catch (e) {} } };
let pid = store.get('pid'); if (!pid) { pid = Math.random().toString(36).slice(2) + Date.now().toString(36); store.set('pid', pid); }
const Q = new URLSearchParams(location.search), want = Q.get('t') === null ? null : +Q.get('t');
let code = (Q.get('room') || '').toUpperCase(), S = null, key = '', off = 0, fails = 0, joined = false, errBox = null, buzzed = null, drag = false, later = false;
const buzz = p => { try { navigator.vibrate?.(p); } catch (e) {} };
const btn = (t, c, f) => { const b = el('button', c, t); b.onclick = f; return b; };
const wipe = c => { m.innerHTML = ''; m.className = c || ''; };

let peer = null, conn = null, heard = 0, attempt = 0, retry = null;
const send = a => { if (conn?.open) conn.send({ pid, ...a }); };
function connect() {
  clearTimeout(retry); const my = ++attempt; heard = Date.now(); try { conn?.close(); } catch (e) {} try { peer?.destroy(); } catch (e) {}
  const again = () => { if (my === attempt) { clearTimeout(retry); retry = setTimeout(connect, 1500); } };
  peer = new Peer(peerOptions());
  peer.on('open', () => {
    conn = peer.connect(peerId(GAME, code), { reliable: true, serialization: 'json' }); conn.on('open', () => { fails = 0; send({ type: 'hi' }); });
    conn.on('data', d => { if (my !== attempt) return; heard = Date.now(); $('#lost').hidden = true; if (d.error) { if (errBox) errBox.textContent = d.error; joined = false; return; } off = d.now - Date.now() / 1000; S = d.s; render(); });
    conn.on('close', again); conn.on('error', again);
  });
  peer.on('error', e => { fails++; if (!S) { if (e.type === 'peer-unavailable' && fails > 2) return codeView('No game found for room ' + code + '. Check the code.'); waitView(); } again(); });
}
setInterval(() => { if (!code) return; send({ type: 'ping' }); if (heard && Date.now() - heard > 4500) { $('#lost').hidden = !S; if (Date.now() - heard > 7000) connect(); } }, 1500);
const awake = async () => { try { await navigator.wakeLock.request('screen'); } catch (e) {} };
document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (S?.you) awake(); if (code && Date.now() - heard > 2500) connect(); });

function waitView() { if (key === 'wait') return; key = 'wait'; wipe('mid'); m.append(el('h1', '', 'Finding the TV...'), el('p', 'note', 'Room ' + code)); }
function codeView(msg) {
  attempt++; clearTimeout(retry); try { peer?.destroy(); } catch (e) {} code = ''; fails = 0; key = 'code'; wipe('mid');
  const i = el('input'); i.maxLength = 4; i.placeholder = 'Room code'; i.setAttribute('aria-label', 'Room code'); i.autocapitalize = 'characters'; i.autocomplete = 'off'; i.style.textAlign = 'center';
  const go = () => { const v = i.value.trim().toUpperCase(); if (v.length === 4) { code = v; connect(); waitView(); } }; i.onkeydown = e => { if (e.key === 'Enter') go(); };
  const e = el('p', 'danger', msg || ''); e.setAttribute('role', 'alert'); m.append(el('h1', '', TITLE), el('p', 'note', 'Enter the 4 letters shown on the TV.'), i, btn('Find the game', 'go', go), e);
}
function joinView() {
  wipe(); document.documentElement.style.setProperty('--team', '#2b5e5a'); let t = want !== null && want < S.palette.length ? want : null;
  const i = el('input'); i.maxLength = 14; i.placeholder = 'Your name'; i.setAttribute('aria-label', 'Your name'); i.value = store.get('name') || ''; i.autocomplete = 'off';
  const err = el('p', 'danger'), g = el('div', 'teams'); err.setAttribute('role', 'alert');
  S.palette.forEach((p, k) => { const b = btn(p.name, k === t ? 'sel' : '', () => { t = k; [...g.children].forEach((c, j) => c.classList.toggle('sel', j === k)); }); b.style.background = p.color; g.append(b); });
  m.append(el('h1', '', TITLE), i, el('p', 'tag', 'Your team'), g, btn('Join the game', 'go', () => { if (!i.value.trim()) { err.textContent = 'Type your name first.'; i.focus(); return; } store.set('name', i.value.trim()); errBox = err; joined = true; awake(); send({ type: 'join', name: i.value, team: t }); }), err);
}
function render() {
  const y = S.you, need = !y || (S.phase === 'lobby' && want !== null && want < S.palette.length && want !== y.team && !joined);
  $('#top').hidden = need; if (need) { const k = 'join' + S.palette.length; if (k !== key) { key = k; joinView(); } return; }
  document.documentElement.style.setProperty('--team', y.color); $('#tn').textContent = y.teamName; $('#cash').textContent = S.screen?.score ?? '';
  if (S.phase !== 'play' || !S.screen) {
    const k = JSON.stringify([S.phase, y, S.mates, S.rank, S.items, S.wait]); if (k === key) return; key = k; wipe(S.phase === 'lobby' ? '' : 'mid');
    if (S.phase === 'over') { m.append(el('div', 'big' + (S.rank === 1 ? ' good' : ''), S.rank === 1 ? 'You win!' : S.winner + ' won'), el('h2', '', 'You finished ' + S.rank + ' of ' + S.of)); if (y.host) m.append(btn('Play again', 'go', () => send({ type: 'start' }))); }
    else if (S.phase === 'play') m.append(el('h1', '', "You're in, " + y.name), el('p', 'note', "A game is under way. You'll be in the next one."));
    else { m.append(el('h1', '', "You're in, " + y.name), el('p', '', S.mates.length ? 'With ' + S.mates.join(', ') : 'No teammates yet.'), el('h2', '', 'How to play'), el('p', '', S.howto)); m.append(S.wait ? el('p', 'note', S.wait) : y.host ? btn('Everyone is here. Start!', 'go', () => send({ type: 'start' })) : el('p', 'note', 'The game starts from the TV.')); }
    (S.items || []).forEach(x => m.append(draw(x, 0)));
    return;
  }
  const c = S.screen; if (c.buzz && c.buzz[0] !== buzzed) { buzzed = c.buzz[0]; buzz(c.buzz[1]); }
  if (c.ink) page?.restore(c.ink);
  const live = x => x.t === 'bar' || x.t === 'map' || x.live;      // these redraw in place, so buttons under your thumb stay put
  const k = JSON.stringify([c.items.some(x => x.t === 'guess') ? 0 : c.n, c.mid, c.items.map(x => live(x) ? x.t : x)]);
  if (k === key) { c.items.forEach((x, i) => { if (live(x)) m.children[i].replaceWith(draw(x, c.n)); }); return; }
  if (drag) { later = true; return; }
  if (c.clean) { draft = ''; num = 1; } key = k; wipe(c.mid ? 'mid' : ''); c.items.forEach(x => m.append(draw(x, c.n)));
}
const act = (id, v, n) => send({ type: 'a', id, v, n });
function draw(x, n) {
  if (x.t === 'h') return el('h2', x.cls, x.text); if (x.t === 'p') return el('p', x.cls, x.text); if (x.t === 'big') return el('div', 'big ' + (x.cls || ''), x.text);
  if (x.t === 'btn') { const b = el('button', (x.cls || '') + (x.sel ? ' sel' : '')); b.append(el('span', '', x.text)); if (x.sub) b.append(el('small', '', x.sub)); b.disabled = !!x.off; b.setAttribute('aria-pressed', !!x.sel); if (x.fast) b.onpointerdown = e => { e.preventDefault(); act(x.id, x.v ?? 1, n); buzz(12); }; else b.onclick = () => { act(x.id, x.v ?? 1, n); buzz(15); }; return b; }
  if (x.t === 'grid') { const g = el('div', 'grid'); g.style.gridTemplateColumns = `repeat(${x.cols || 2},1fr)`; x.items.forEach(i => g.append(i ? draw(i, n) : el('span'))); return g; }
  if (x.t === 'bar') { const w = el('div', 'meter ' + (x.cls || '')), i = el('i'); i.style.width = Math.max(0, Math.min(100, x.v)) + '%'; w.append(i, el('span', '', x.text || '')); return w; }
  if (x.t === 'slide') {
    const w = el('div', 'slide'), o = el('output', '', x.value + (x.unit || '')), r = el('input'); r.type = 'range'; r.min = x.min; r.max = x.max; r.step = x.step || 1; r.value = x.value; r.setAttribute('aria-label', x.label);
    const up = () => { r.style.setProperty('--p', 100 * (r.value - x.min) / (x.max - x.min) + '%'); }; up();
    r.onpointerdown = () => { drag = true; }; r.oninput = () => { o.textContent = r.value + (x.unit || ''); up(); act(x.id, +r.value, n); }; r.onpointerup = r.onpointercancel = () => { drag = false; act(x.id, +r.value, n); if (later) { later = false; render(); } };
    const nud = d => btn(d < 0 ? '−' : '+', 'nud', () => { r.value = +r.value + d * (x.step || 1); r.oninput(); }), row = el('div', 'nrow'); row.append(nud(-1), r, nud(1)); const lab = el('div', 'lab'); lab.append(el('b', '', x.label), o); w.append(lab, row); return w;
  }
  if (x.t === 'pad') { const g = el('div', 'pad'); [['u', '▲', 'Up'], ['l', '◀', 'Left'], ['r', '▶', 'Right'], ['d', '▼', 'Down']].forEach(([c, s, l]) => { const b = el('button', c, s); b.setAttribute('aria-label', l); b.disabled = !x.dirs.includes(c); let iv; const f = () => act('move', c, n); b.onpointerdown = e => { e.preventDefault(); b.setPointerCapture(e.pointerId); f(); iv = setInterval(f, 170); }; b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => clearInterval(iv); g.append(b); }); return g; }
  if (x.t === 'map') { const c = el('canvas', 'map'), R = x.rows, s = 24; c.width = R[0].length * s; c.height = R.length * s; c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Museum map'); paint(c.getContext('2d'), x, s); return c; }
  if (x.t === 'board') return board(x, n);
  if (x.t === 'clue') return clue(x, n);
  if (x.t === 'war') return war(x, n);
  if (x.t === 'draw') return sketch(x, n);
  if (x.t === 'sling') return sling(x, n);
  if (x.t === 'guess') return guess(n);
  return el('span');
}
// Handlers: the word board. Colours are only ever sent to handlers.
let aim = null, tvLook = null; const wideQ = matchMedia('(orientation:landscape)'); wideQ.addEventListener?.('change', () => { key = ''; if (S) render(); });
function board(x, n) {
  const w = el('div', 'board'), tv = tvLook ?? wideQ.matches, act2 = x.tap === 'reveal'; if (!x.cards.some(c => c.i === aim && !c.open)) aim = null;
  const go = el('button', 'go stick'), label = () => { const c = x.cards.find(c => c.i === aim); go.textContent = c ? 'Turn over ' + c.i + ': ' + c.w : ''; go.hidden = !c; w.querySelectorAll('.wc').forEach(b => b.classList.toggle('aim', +b.dataset.i === aim)); };
  const card = c => { const b = el('button', 'wc' + (c.k ? ' k-' + c.k : '') + (c.open ? ' open' : '') + (c.mine ? ' sel' : '')); b.dataset.i = c.i; b.append(el('small', '', (c.k === 'trap' ? '✕ ' : c.k === 'own' ? '★ ' : '') + c.i), el('span', '', c.w)); if (c.color) b.style.setProperty('--k', c.color); b.disabled = !!c.open || !x.tap; b.onclick = () => { buzz(15); if (act2) { aim = aim === c.i ? null : c.i; label(); } else act('point', c.i, n); }; return b; };
  if (x.groups) { const t = el('div', 'row2'); [['By team', false], ['Same as TV', true]].forEach(([s, v]) => t.append(btn(s, tv === v ? 'sel' : '', () => { tvLook = v; key = ''; render(); }))); w.append(t); }
  if (tv || !x.groups) { const g = el('div', 'wg' + (tv ? ' tv' : '')); if (tv) g.style.gridTemplateColumns = `repeat(${x.cols},1fr)`; x.cards.forEach(c => g.append(card(c))); w.append(g); }
  else x.groups.forEach(([title, k]) => { const l = x.cards.filter(c => c.g === k); if (!l.length) return; const g = el('div', 'wg'); l.sort((a, b) => !!a.open - !!b.open).forEach(c => g.append(card(c))); w.append(el('p', 'tag', title + ' (' + l.filter(c => !c.open).length + ' left)'), g); });
  if (act2) { go.onclick = () => { if (aim !== null) { const v = aim; aim = null; act('reveal', v, n); } }; w.append(go); label(); } return w;
}
// Castle Siege: pull back from anywhere on the pad, then let go to fire.
function sling(x, n) {
  const w = el('div', 'sling'), cv = el('canvas'), lab = el('p', 'disp', ''), W = 800, H = 640, O = [W * .66, H * .3], MAX = 400; cv.width = W; cv.height = H; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Pull back to aim'); const g = cv.getContext('2d'); let id = null, at = null, a = 45, p = 0, timer = 0;
  const spot = (a, p) => [O[0] - Math.cos(a * Math.PI / 180) * p / 100 * MAX, O[1] + Math.sin(a * Math.PI / 180) * p / 100 * MAX];
  const draw = () => {
    g.clearRect(0, 0, W, H); const q = spot(a, p); g.lineCap = 'round';
    if (x.last) { const l = spot(x.last.a, x.last.p); g.setLineDash([10, 12]); g.strokeStyle = '#ffffff80'; g.lineWidth = 5; g.beginPath(); g.arc(l[0], l[1], 46, 0, 7); g.stroke(); g.setLineDash([]); g.fillStyle = '#ffffffb0'; g.font = '700 26px system-ui'; g.textAlign = 'center'; if (p < 8) g.fillText('last shot', l[0], l[1] + 9); }
    if (p >= 8) { const u = [(O[0] - q[0]) / p / 4, (O[1] - q[1]) / p / 4]; g.fillStyle = '#ffe08a'; for (let i = 1; i < 6; i++) { g.beginPath(); g.arc(O[0] + u[0] * i * 48, O[1] + u[1] * i * 48 + i * i * 1.6, 11 - i, 0, 7); g.fill(); } }
    g.strokeStyle = '#8a5a33'; g.lineWidth = 26; g.beginPath(); g.moveTo(O[0], O[1] + 30); g.lineTo(O[0], H - 20); g.stroke(); g.strokeStyle = '#e9dcc3'; g.lineWidth = 12; g.beginPath(); g.moveTo(O[0] - 20, O[1]); g.lineTo(...q); g.lineTo(O[0] + 20, O[1]); g.stroke();
    g.fillStyle = '#9a948c'; g.beginPath(); g.arc(q[0], q[1], 46, 0, 7); g.fill(); g.strokeStyle = x.color; g.lineWidth = 9; g.stroke(); g.fillStyle = '#77716a'; [[-14, -12, 10], [15, 8, 13], [-8, 20, 7]].forEach(([i, j, r]) => { g.beginPath(); g.arc(q[0] + i, q[1] + j, r, 0, 7); g.fill(); });
    lab.textContent = id === null ? 'Drag back here' : p < 8 ? 'Keep pulling, or let go to cancel' : `Power ${Math.round(p)}, angle ${Math.round(a)}°`;
  };
  const move = e => { const b = cv.getBoundingClientRect(), k = W / b.width, dx = Math.max(0, (at[0] - e.clientX) * k), dy = Math.max(0, (e.clientY - at[1]) * k); p = Math.min(100, Math.hypot(dx, dy) / MAX * 100); if (p > 3) a = Math.max(10, Math.min(80, Math.atan2(dy, dx) * 180 / Math.PI)); draw(); timer ||= setTimeout(() => { timer = 0; if (id !== null) act('aim', { a, p }, n); }, 60); };
  const stop = fire => { clearTimeout(timer); timer = 0; id = null; drag = false; if (fire && p >= 8) { act('fire', { a, p }, n); buzz(60); } else { p = 0; act('aim', { a, p: 0 }, n); } draw(); if (later) { later = false; render(); } };
  cv.onpointerdown = e => { if (id !== null) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (z) {} id = e.pointerId; at = [e.clientX, e.clientY]; drag = true; p = 0; draw(); };
  cv.onpointermove = e => { if (e.pointerId === id) move(e); }; cv.onpointerup = e => { if (e.pointerId === id) { move(e); stop(true); } }; cv.onpointercancel = e => { if (e.pointerId === id) stop(false); };
  cv.ontouchstart = cv.ontouchmove = e => e.preventDefault(); draw(); w.append(cv, lab); return w;
}
// Doodle Duel: the drawing page. Lines show here at once and are sent to the TV a few times a second.
let page = null, pen = 0, nib = 0, typed = '';
function sketch(x, n) {
  const w = el('div', 'sketch'), cv = el('canvas'), S = 900; cv.width = cv.height = S; const g = cv.getContext('2d'); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Drawing page');
  const old = page?.k === x.k ? page.L : null, L = old || [], ER = x.inks.length - 1; let cur = null, sent = 0, timer = 0;
  const line = (s, from = 0) => { const p = s.p; g.strokeStyle = g.fillStyle = x.inks[s.c]; g.lineWidth = x.pens[s.w] * S / 1000; g.lineCap = g.lineJoin = 'round'; const k = S / 1000; g.beginPath(); if (p.length < 4) { g.arc(p[0] * k, p[1] * k, g.lineWidth / 2, 0, 7); g.fill(); return; } g.moveTo(p[from] * k, p[from + 1] * k); for (let i = from + 2; i < p.length; i += 2) g.lineTo(p[i] * k, p[i + 1] * k); g.stroke(); };
  const all = () => { g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); L.forEach(s => line(s)); };
  const flush = () => { clearTimeout(timer); timer = 0; if (cur && cur.p.length > sent) { act('ink', { i: cur.i, c: cur.c, w: cur.w, p: cur.p.slice(sent, sent + 400) }, n); sent += 400; if (sent < cur.p.length) flush(); else sent = cur.p.length; } };
  const at = e => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * 1000, (e.clientY - b.top) / b.height * 1000].map(v => Math.max(0, Math.min(1000, Math.round(v)))); };
  cv.onpointerdown = e => { if (cur) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (z) {} drag = true; cur = { i: (L.length ? L[L.length - 1].i : 0) + 1, c: pen, w: pen === ER ? 2 : nib, p: at(e), id: e.pointerId }; L.push(cur); sent = 0; line(cur); timer = setTimeout(flush, 70); };
  cv.onpointermove = e => { if (!cur || e.pointerId !== cur.id) return; const from = Math.max(0, cur.p.length - 2); (e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]).forEach(z => { const q = at(z), p = cur.p; if (Math.hypot(q[0] - p[p.length - 2], q[1] - p[p.length - 1]) >= 4) p.push(...q); }); if (cur.p.length > from + 2) { line(cur, from); timer ||= setTimeout(flush, 70); } };
  cv.onpointerup = cv.onpointercancel = e => { if (!cur || e.pointerId !== cur.id) return; flush(); cur = null; drag = false; if (later) { later = false; render(); } };
  cv.ontouchstart = cv.ontouchmove = e => e.preventDefault();
  const inks = el('div', 'inks'), tools = el('div', 'tools'), show = () => { [...inks.children].forEach((b, i) => b.classList.toggle('on', i === pen)); [...tools.children].forEach((b, i) => b.classList.toggle('sel', i < 2 && i === nib && pen !== ER)); };
  x.inks.forEach((c, i) => { const b = btn(i === ER ? 'Erase' : '', i === ER ? 'er' : '', () => { pen = i; show(); }); b.style.background = c; b.setAttribute('aria-label', i === ER ? 'Eraser' : ['Black', 'Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Purple', 'Brown'][i]); inks.append(b); });
  tools.append(btn('Thin', '', () => { nib = 0; if (pen === ER) pen = 0; show(); }), btn('Thick', '', () => { nib = 1; if (pen === ER) pen = 0; show(); }), btn('Undo', '', () => { if (cur) return; L.pop(); all(); act('undo', 1, n); }), btn('Clear', '', () => { if (cur) return; L.length = 0; all(); act('clear', 1, n); }));
  if (!old) { pen = 0; act('echo', 1, n); }                // a phone that was refreshed gets its picture back from the TV
  page = { k: x.k, L, restore: s => { if (L.length) return; L.push(...s.map(q => ({ ...q, p: [...q.p] }))); all(); } }; all(); show(); w.append(cv, inks, tools); return w;
}
function guess(n) {
  const w = el('form', 'guess'), i = el('input'), b = el('button', 'go', 'Guess'); i.placeholder = 'Type a guess'; i.setAttribute('aria-label', 'Your guess'); i.maxLength = 30; i.autocomplete = 'off'; i.enterKeyHint = 'send'; i.value = typed; i.oninput = () => { typed = i.value; }; w.onsubmit = e => { e.preventDefault(); if (i.value.trim()) act('guess', i.value, n); i.value = typed = ''; i.focus(); }; w.append(i, b); return w;
}
// War Council: the plotting map. You only ever receive your own team's plans.
let wF = null, wT = null, wPlace = true, wN = -1, wPool = 0;
function shade(c, f, to = 16) { const p = [1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * f + to * (1 - f))); return `rgb(${p})`; }
function war(x, n) {
  if (wN !== n) { wN = n; wF = wT = null; wPlace = x.pool > 0; } else if (wPlace && !x.pool && wPool) wPlace = false; wPool = x.pool;
  const w = el('div', 'war'), H = x.code.length, W = x.code[0].length, css = Math.min(m.clientWidth - 36 || 354, wideQ.matches ? innerHeight * .74 * W * 1.732 / (H * 1.5) : 900), u = css / ((W + .5) * 1.732), hh = (H * 1.5 + .5) * u, cv = el('canvas'), k = 2, L = x.lands, mineL = i => L[i][2] === 1, id = (r, c) => { const z = x.code[r]?.[c]; return !z || z === '.' ? -1 : z.charCodeAt(0) - 48; }, pos = (c, r) => [((c + (r & 1) * .5) + .5) * 1.732 * u, (r * 1.5 + 1) * u], P = i => pos(...x.mid[i]);
  cv.width = css * k; cv.height = hh * k; cv.style.width = css + 'px'; cv.style.height = hh + 'px'; const g = cv.getContext('2d'), nb = wF !== null && mineL(wF) ? x.adj[wF] : [];
  const order = (f, t) => x.orders.find(o => o.me && o.f === f && o.t === t), spare = i => L[i][1] - 1 - x.orders.filter(o => o.me && o.f === i).reduce((a, o) => a + o.n, 0), hex = (a, b, r) => { g.beginPath(); for (let q = 0; q < 6; q++) { const z = Math.PI / 6 + q * Math.PI / 3; g.lineTo(a + Math.cos(z) * r, b + Math.sin(z) * r); } g.closePath(); };
  const arrow = (f, t, c, o, lab) => { const [a, b] = P(f), [d, e] = P(t), l = Math.hypot(d - a, e - b), ux = (d - a) / l, uy = (e - b) / l, s = 13, z = l - 11; g.globalAlpha = o; g.strokeStyle = g.fillStyle = c; g.lineWidth = 4.5; g.beginPath(); g.moveTo(a + ux * s, b + uy * s); g.lineTo(a + ux * (z - 6), b + uy * (z - 6)); g.stroke(); g.beginPath(); g.moveTo(a + ux * z, b + uy * z); g.lineTo(a + ux * (z - 11) - uy * 8, b + uy * (z - 11) + ux * 8); g.lineTo(a + ux * (z - 11) + uy * 8, b + uy * (z - 11) - ux * 8); g.fill(); g.globalAlpha = 1; if (lab) { const mx = a + ux * l * .5 - uy * 12, my = b + uy * l * .5 + ux * 12; g.font = '800 12px system-ui'; g.lineWidth = 3.5; g.strokeStyle = '#0b1114'; g.strokeText(lab, mx, my + 4); g.fillStyle = c; g.fillText(lab, mx, my + 4); } };
  g.scale(k, k); g.textAlign = 'center'; for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { const i = id(r, c); if (i < 0) continue; const [t, , me] = L[i], col = t < 0 ? '#7d7466' : x.colors[t]; hex(...pos(c, r), u * 1.04); g.fillStyle = shade(col, t === x.team ? (me ? 1 : .5) : t < 0 ? .75 : .8, 24); g.fill(); if (nb.includes(i)) { g.fillStyle = 'rgba(255,255,255,.2)'; g.fill(); } }
  const edge = (test, c, lw) => { g.strokeStyle = c; g.lineWidth = lw; g.lineCap = 'round'; g.beginPath(); for (let r = 0; r < H; r++) for (let q = 0; q < W; q++) { const i = id(r, q); if (i < 0) continue; const [a, b] = pos(q, r); [[q + 1, r, 0], [q + (r & 1), r + 1, 1], [q - 1 + (r & 1), r + 1, 2], [q - 1, r, 3], [q - 1 + (r & 1), r - 1, 4], [q + (r & 1), r - 1, 5]].forEach(([y, z, s]) => { const j = id(z, y); if (test(i, j)) { const v = s * Math.PI / 3; g.moveTo(a + Math.cos(v - Math.PI / 6) * u, b + Math.sin(v - Math.PI / 6) * u); g.lineTo(a + Math.cos(v + Math.PI / 6) * u, b + Math.sin(v + Math.PI / 6) * u); } }); } g.stroke(); };
  edge((i, j) => j >= 0 && i !== j, '#0b1114', 2); edge((i, j) => j >= 0 && x.realm[i] !== x.realm[j], '#ffc857', 2.4); if (wF !== null) edge((i, j) => i === wF && j !== wF, '#fff', 4); if (wT !== null) edge((i, j) => i === wT && j !== wT, '#fff', 2.5);
  L.forEach((l, i) => { const [a, b] = P(i); g.beginPath(); g.arc(a, b, 11, 0, 7); g.fillStyle = l[2] ? '#fff' : '#0b1114d0'; g.fill(); g.fillStyle = l[2] ? '#10181c' : '#fff'; g.font = '800 13px system-ui'; g.fillText(l[1], a, b + 4.5); if (x.put[i]) { g.fillStyle = '#ffc857'; g.font = '800 12px system-ui'; g.fillText('+' + x.put[i], a + 17, b - 7); } });
  x.orders.filter(o => !o.me).forEach(o => arrow(o.f, o.t, '#ffffff', .5, String(o.n))); x.orders.filter(o => o.me).forEach(o => arrow(o.f, o.t, L[o.t][0] === x.team ? '#8fe8b0' : '#ffe07a', 1, String(o.n)));
  const redo = () => { key = ''; render(); }; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Map of the war');
  cv.onclick = e => { const b = cv.getBoundingClientRect(), px = (e.clientX - b.left) / b.width * css, py = (e.clientY - b.top) / b.height * hh; let bi = -1, bd = (u * 2.2) ** 2; for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { const i = id(r, c); if (i < 0) continue; const [a, y] = pos(c, r), d = (a - px) ** 2 + (y - py) ** 2; if (d < bd) { bd = d; bi = i; } } if (bi < 0) return; buzz(12);
    if (wPlace) { if (mineL(bi) && x.pool) { wF = bi; act('put', { t: bi, d: 1 }, n); } else if (mineL(bi)) wF = bi; else { say(L[bi][0] === x.team ? L[bi][3] + ' commands ' + x.names[bi] + '.' : 'You can only place armies on your own bright lands.'); return; } wT = null; redo(); return; }
    if (wF !== null && nb.includes(bi) && !(mineL(bi) && wT === null && false)) { wT = bi; if (!order(wF, bi)) { const s = spare(wF); if (s > 0) act('order', { f: wF, t: bi, n: s }, n); } redo(); } else if (mineL(bi)) { wF = bi; wT = null; redo(); } else { wF = wT = null; redo(); say(L[bi][0] === x.team ? L[bi][3] + ' commands ' + x.names[bi] + '.' : 'Tap one of your own bright lands first.'); } };
  const tabs = el('div', 'row2'); tabs.append(btn(x.pool ? `Place armies (${x.pool})` : 'Armies placed', wPlace ? 'sel' : '', () => { wPlace = true; wT = null; redo(); }), btn('Give orders', wPlace ? '' : 'sel', () => { wPlace = false; wT = null; redo(); })); const info = el('div', 'winfo'), say = t => { info.innerHTML = ''; info.append(el('p', '', t)); };
  if (wPlace) { if (wF !== null && x.put[wF]) { const r = el('div', 'wrow'); r.append(el('b', '', `${x.names[wF]} +${x.put[wF]}`), btn('−', 'nud', () => act('put', { t: wF, d: -1 }, n)), btn('+', 'nud', () => act('put', { t: wF, d: 1 }, n))); info.append(r); } else say(x.pool ? 'Tap your bright lands to place new armies.' : 'All placed. Now give your orders.'); }
  else if (wF !== null && wT !== null) {
    const o = order(wF, wT), have = o ? o.n : 0, foe = L[wT][0] !== x.team, r = el('div', 'wrow'), set = v => act('order', { f: wF, t: wT, n: v }, n), max = have + spare(wF); r.append(el('b', '', `${foe ? 'Attack' : 'Move to'} ${x.names[wT]}`), btn('−', 'nud', () => set(have - 1)), el('output', '', have), btn('+', 'nud', () => set(have + 1))); info.append(r);
    if (max < 1) info.append(el('p', '', 'No armies to spare here. One always stays behind.')); else if (foe) { const all = x.orders.filter(q => q.t === wT), sum = all.reduce((a, q) => a + q.n, 0), str = sum * (1 + Math.min(x.flankMax, x.flank * (new Set(all.map(q => q.f)).size - 1))), q = str / (L[wT][1] * x.dug); if (sum) info.append(el('p', q > 1.25 ? 'good' : q > .85 ? '' : 'danger', `Your team sends ${sum}${all.length > 1 ? ` from ${all.length} sides` : ''} against ${L[wT][1]}. ${q > 1.25 ? 'Should win' : q > .85 ? 'Could go either way' : 'Likely to fail'} if they add nothing.`)); }
    if (have) info.append(btn('Cancel this order', '', () => { set(0); wT = null; redo(); }));
  } else if (wF !== null) { const s = spare(wF), out = x.orders.some(o => o.me && o.f === wF); say(`${x.names[wF]}: ${out ? `${s} still free` : 'dug in, defends better'}. Tap a neighbor to attack or move there.`); info.append(el('p', 'note', x.realms[x.realm[wF]] + ' if you hold it all')); }
  else say('Tap one of your lands, then where to send its armies. Lands that send nobody dig in and defend better.');
  w.append(tabs, cv, info); return w;
}
let draft = '', num = 1;
function clue(x, n) {
  const w = el('div', 'clue'), i = el('input'), err = el('p', 'danger', x.err || ''), row = el('div', 'nums'); i.maxLength = 24; i.placeholder = 'One-word clue'; i.setAttribute('aria-label', 'Your one-word clue'); i.autocomplete = 'off'; i.autocapitalize = 'characters'; i.value = draft; i.oninput = () => { draft = i.value; }; err.setAttribute('role', 'alert');
  [...Array(10).keys(), 99].forEach(v => { const b = btn(v === 99 ? '∞' : String(v), v === num ? 'sel' : '', () => { num = v; [...row.children].forEach(c => c.classList.toggle('sel', c === b)); }); row.append(b); });
  const go = btn('Send the clue', 'go', () => { if (!i.value.trim()) { err.textContent = 'Type a clue first.'; i.focus(); return; } act('clue', { w: i.value, n: num }, n); }); i.onkeydown = e => { if (e.key === 'Enter') i.blur(); }; w.append(i, el('p', 'note', 'How many words does it point to?'), row, go, err); return w;
}
// The lookout's map in Blind Heist.
function paint(g, x, s) {
  x.rows.forEach((r, j) => [...r].forEach((ch, i) => { g.fillStyle = ch === '#' ? '#26323a' : '#efe4c8'; g.fillRect(i * s, j * s, s, s); if (ch === 'E') { g.fillStyle = '#2f9e6b'; g.fillRect(i * s + 2, j * s + 2, s - 4, s - 4); } }));
  g.fillStyle = 'rgba(214,58,45,.38)'; x.see.forEach(([i, j]) => g.fillRect(i * s, j * s, s, s));
  x.gems.forEach(([i, j]) => { g.fillStyle = '#1f86c9'; g.beginPath(); g.moveTo((i + .5) * s, j * s + 3); g.lineTo((i + 1) * s - 3, (j + .5) * s); g.lineTo((i + .5) * s, (j + 1) * s - 3); g.lineTo(i * s + 3, (j + .5) * s); g.fill(); });
  x.guards.forEach(([i, j, a, b]) => { g.fillStyle = '#b3261e'; g.beginPath(); g.arc((i + .5) * s, (j + .5) * s, s * .38, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo((i + .5) * s, (j + .5) * s); g.lineTo((i + .5 + a * .4) * s, (j + .5 + b * .4) * s); g.stroke(); });
  g.fillStyle = x.color; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc((x.me[0] + .5) * s, (x.me[1] + .5) * s, s * .4, 0, 7); g.fill(); g.stroke();
}
(function bar() { const c = S?.phase === 'play' && S.screen, i = $('#bar i'); let f = 0; if (c && c.until) f = Math.max(0, Math.min(1, (c.until - Date.now() / 1000 - off) / (c.until - c.since))); i.style.width = f * 100 + '%'; $('#bar').classList.toggle('low', f < .3); requestAnimationFrame(bar); })();
if (code) { connect(); waitView(); } else codeView();
