// The TV side shared by every game: team choice, QR codes, connections, results.
import { broker, peerId, peerOptions } from './net.js';
import { clock } from './base.js';
export const $ = s => document.querySelector(s);
export const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const mem = (k, v) => { try { if (v === undefined) return JSON.parse(sessionStorage.getItem(k)); sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } };

let AC = null;
const audio = () => { try { AC ||= new (window.AudioContext || window.webkitAudioContext)(); AC.resume(); } catch (e) {} };
export function tone(f, t = 0, d = .2, type = 'triangle', v = .12, to = 0) { if (!AC || AC.state !== 'running') return; const o = AC.createOscillator(), g = AC.createGain(), a = AC.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, a); if (to) o.frequency.exponentialRampToValueAtTime(to, a + d); g.gain.setValueAtTime(v, a); g.gain.exponentialRampToValueAtTime(.001, a + d); o.connect(g).connect(AC.destination); o.start(a); o.stop(a + d); }
export const SND = {
  start: () => [262, 330, 392, 523].forEach((f, i) => tone(f, i * .12, .25)), good: () => { tone(660, 0, .12); tone(880, .1, .22); }, bad: () => { tone(200, 0, .2, 'sawtooth', .07); tone(140, .18, .4, 'sawtooth', .07); },
  boom: () => { tone(110, 0, .7, 'sawtooth', .16, 28); tone(70, .05, .8, 'square', .08, 24); }, rumble: () => [0, .1, .22, .34, .5].forEach((t, i) => tone(72 - i * 6, t, .35, 'sawtooth', .12)), hit: () => tone(170, 0, .14, 'square', .1, 60),
  coin: () => { tone(988, 0, .07, 'square', .05); tone(1319, .07, .2, 'square', .05); }, horn: () => [0, .35].forEach(t => tone(147, t, .32, 'sawtooth', .1)), alarm: () => [0, .3, .6].forEach(t => { tone(520, t, .14, 'square', .06); tone(390, t + .14, .14, 'square', .06); }),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .1, .35)), whoosh: () => tone(500, 0, .35, 'sine', .1, 120), tick: () => tone(1200, 0, .04, 'square', .03), over: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * .14, .4)),
};

export function host({ id, title, blurb, game: G, options = [], modes = [2, 3, 4], frame, sound = {}, layout = n => n < 4 ? [n, 1] : [2, 2] }) {
  let picked = false, code, peer, online = false, tries = 0, lobKey = '', done = 0;
  const conns = new Map();
  document.title = title;
  document.body.innerHTML = `<section id="setup" hidden><h1></h1><p id="blurb"></p><h2>How many teams?</h2><div id="picks"></div><div class="row"><a class="btn" id="menu" href="../game-night/index.html">All games</a></div></section>
  <section id="lobby" hidden><p id="phone">This is the TV screen. <a href="play.html">Joining on a phone? Tap here.</a></p>
  <div class="row"><h1></h1><div class="sp"></div><span id="code"></span><button id="clear" hidden>Remove everyone</button><button id="full">Full screen</button><button class="go" id="start" disabled>Start</button></div>
  <div class="row" id="opts"></div><div id="cards"></div><p id="howto"></p><div class="row"><span id="addr"></span></div></section>
  <section id="play" hidden><div id="stage"><canvas id="cv"></canvas><div id="hud"></div></div><button id="quit">End game</button>
  <div id="over" hidden><h1 id="wn"></h1><table id="tb"></table><div class="row"><button class="go" id="again">Play again</button><button id="back">Change teams</button><a class="btn" href="../game-night/index.html">All games</a></div></div></section>`;
  if (broker) document.querySelectorAll('a.btn').forEach(a => a.href += '?broker=' + broker);
  document.querySelectorAll('#setup h1,#lobby h1').forEach(h => h.textContent = title); $('#blurb').textContent = blurb; $('#howto').textContent = G.howto;

  // ----- phones -----
  const newCode = () => Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPRSTUVWXYZ'[Math.floor(Math.random() * 23)]).join('');
  function openRoom() {
    peer = new Peer(peerId(id, code), peerOptions());
    peer.on('open', () => { online = true; tries = 0; mem(id + 'room', code); lobKey = ''; });
    peer.on('connection', c => {
      c.on('data', a => {
        const pid = String(a?.pid || '').slice(0, 40); if (!pid) return;
        const old = conns.get(pid); if (old?.c !== c) { if (old) try { old.c.close(); } catch (e) {} conns.set(pid, { c, last: '', at: 0 }); }
        const err = G.message(pid, a); if (err) c.send({ error: err }); push(pid);
      });
      c.on('close', () => { for (const [i, o] of conns) if (o.c === c) conns.delete(i); }); c.on('error', () => {});
    });
    peer.on('disconnected', () => { online = false; lobKey = ''; setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 1500); });
    peer.on('error', e => {
      if (e.type === 'peer-unavailable' || e.type === 'webrtc') return;
      online = false; lobKey = ''; peer.destroy(); if (e.type === 'unavailable-id' && ++tries > 6) { code = newCode(); tries = 0; }
      setTimeout(openRoom, 2500);
    });
  }
  function push(pid) {
    const o = conns.get(pid); if (!o || !o.c.open) return;
    const v = G.view(pid), s = JSON.stringify(v), now = Date.now(); if (s === o.last && now - o.at < 1000) return;
    o.last = s; o.at = now; o.c.send({ now: now / 1000, s: v });
  }

  // ----- lobby -----
  const joinURL = t => { const u = new URL('play.html', location.href); u.search = ''; u.hash = ''; u.searchParams.set('room', code); if (t != null) u.searchParams.set('t', t); if (broker) u.searchParams.set('broker', broker); return u.href; };
  const qr = x => { const q = qrcode(0, 'M'); q.addData(x); q.make(); return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }).replace('xMinYMin', 'xMidYMid'); };
  function lobby() {
    const now = clock(), ps = [...G.players].map(([i, p]) => ({ i, name: p.name, team: p.team, on: now - p.seen < 6, tag: G.badge?.(i) || '' })), k = JSON.stringify([G.mode, G.opts, ps, online, code]);
    if (k === lobKey) return; lobKey = k; mem(id + 'lobby', { mode: G.mode, opts: G.opts, players: [...G.players] });
    const o = $('#opts'); o.innerHTML = '';
    const grp = (label, list, cur, fn) => { o.append(el('span', '', label)); list.forEach(([v, t]) => { const b = el('button', '', t); b.setAttribute('aria-pressed', v === cur); b.onclick = () => { audio(); fn(v); lobby(); }; o.append(b); }); };
    grp('Teams', modes.map(m => [m, String(m)]), G.mode, v => G.setMode(v)); options.forEach(x => { o.append(el('div', 'sp')); grp(x.label, x.choices, G.opts[x.key], v => { G.opts[x.key] = v; }); });
    const c = $('#cards'); c.innerHTML = '';
    for (let t = 0; t < G.mode; t++) {
      const d = el('div', 'card'), h = el('h2', '', G.teamName(t)), q = el('div', 'qr'), n = el('div', 'names'); h.style.background = G.color(t);
      if (online) q.innerHTML = qr(joinURL(t)); else q.append(el('p', '', 'Opening the room...'));
      const l = ps.filter(p => p.team === t); l.forEach(p => { const b = el('button', 'chip', p.name + (p.tag ? ' (' + p.tag + ')' : '')); b.append(el('i', '', '✕')); b.style.background = G.color(t); b.style.opacity = p.on ? 1 : .5; b.title = 'Click to remove ' + p.name; b.setAttribute('aria-label', 'Remove ' + p.name); b.onclick = () => { G.kick(p.i); lobby(); }; n.append(b); });
      if (!l.length) n.append(el('span', '', 'Scan to join')); d.append(h, q, n); c.append(d);
    }
    $('#clear').hidden = !ps.length; const wait = G.notReady?.(); $('#start').disabled = !ps.length || !!wait; $('#howto').textContent = wait || G.howto; $('#code').textContent = online ? 'Room ' + code : 'Connecting...';
    $('#addr').textContent = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) ? "Phones can't open \"localhost\". Load this page by the computer's network address or from GitHub Pages." : 'No camera? Open ' + new URL('play.html', location.href).href.replace(/^https?:\/\//, '') + ' and enter ' + code;
  }

  // ----- play -----
  function over() {
    $('#over').hidden = G.phase !== 'over'; if (G.phase !== 'over' || done === G.match) return; done = G.match;
    const r = G.results(), tb = $('#tb'); $('#wn').textContent = r.title || G.teamName(r.rows[0].t) + ' win!'; tb.innerHTML = '';
    const hr = el('tr'); ['', '', ...r.head].forEach(x => hr.append(el('th', '', x))); tb.append(hr);
    r.rows.forEach((x, i) => { const tr = el('tr'), n = el('td'), dot = el('i', 'dot'); dot.style.background = G.color(x.t); n.append(dot, G.teamName(x.t)); tr.append(el('td', '', i + 1), n, ...x.cells.map(v => el('td', '', v))); tb.append(tr); });
  }
  function loop() {
    G.tick(); const lob = G.phase === 'lobby'; $('#setup').hidden = !lob || picked; $('#lobby').hidden = !lob || !picked; $('#play').hidden = lob; $('#quit').hidden = G.phase !== 'play'; if (lob) lobby(); else over();
    for (const p of conns.keys()) push(p);
  }
  let last = 0; const cv = $('#cv');
  function anim(ms) {
    requestAnimationFrame(anim); const dt = Math.min(.1, (ms - last) / 1000); last = ms; if (G.phase === 'lobby') return;
    const r = $('#stage').getBoundingClientRect(); if (r.width) frame({ cv, w: r.width, h: r.height, dt, now: clock(), hud: $('#hud') });
  }
  G.on(e => (sound[e.kind] || SND[e.kind] || (() => {}))());
  const sv = mem(id + 'lobby'); if (sv?.players?.length) { G.mode = sv.mode; Object.assign(G.opts, sv.opts); G.players = new Map(sv.players); picked = true; }
  modes.forEach(m => { const [c, r] = layout(m), b = el('button'), x = el('div', 'mini'); x.style.gridTemplate = `repeat(${r},1fr)/repeat(${c},1fr)`; for (let i = 0; i < m; i++) { const w = el('i'); w.style.background = G.color(i); x.append(w); } b.append(x, m + ' teams'); b.onclick = () => { audio(); G.setMode(m); picked = true; loop(); }; $('#picks').append(b); });
  const go = () => { audio(); G.start(); loop(); }; $('#start').onclick = $('#again').onclick = go; $('#back').onclick = () => { G.toLobby(); loop(); };
  $('#full').onclick = () => { audio(); document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); };
  $('#clear').onclick = function () { if (this.dataset.sure) { delete this.dataset.sure; this.textContent = 'Remove everyone'; [...G.players.keys()].forEach(i => G.kick(i)); lobby(); } else { this.dataset.sure = 1; this.textContent = 'Really remove everyone?'; setTimeout(() => { delete this.dataset.sure; this.textContent = 'Remove everyone'; }, 3000); } };
  $('#quit').onclick = function () { if (this.dataset.sure) { delete this.dataset.sure; this.textContent = 'End game'; G.toLobby(); loop(); } else { this.dataset.sure = 1; this.textContent = 'Really end it?'; setTimeout(() => { delete this.dataset.sure; this.textContent = 'End game'; }, 3000); } };
  code = mem(id + 'room') || newCode(); openRoom(); setInterval(loop, 100); loop(); requestAnimationFrame(anim); window.G = G;
}
// Crisp 2D canvas sized to the stage.
export function canvas2d({ cv, w, h }) { const d = Math.min(2, devicePixelRatio || 1), W = Math.round(w * d), H = Math.round(h * d); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } const x = cv.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); return x; }
export const DISP = 'Rockwell,"Roboto Slab",Georgia,serif';
