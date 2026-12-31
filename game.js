// Summit: the rules. Every number worth tuning is in SETTINGS.
import { Base, clock, rnd, shuffle, pick } from './kit/base.js';
export const SETTINGS = {
  height: 40, camps: [14, 27],                    // you can't fall below a camp once you've reached it
  levels: { easy: { up: 2, down: 1 }, medium: { up: 4, down: 3 }, hard: { up: 7, down: 6 } },
  chooseSeconds: 12, questionSeconds: 20,
  secondsPerStep: .55, hurtSlowdown: .7,          // each lost heart makes climbing this much slower
  restSeconds: 8, lastCallSeconds: 60,
};
export const ITEMS = { med: ['Healing pack', 'Hearts restored'], boots: ['Spiked boots', 'Twice as fast for 3 climbs'], rope: ['Safety rope', 'Stops your next fall'], hook: ['Grappling hook', 'Next climb goes 3 higher'] };
export function parseCSV(text) {
  const rows = []; let row = [], cell = '', q = false; text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) { const c = text[i]; if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; } else if (c === '"') q = true; else if (c === ',') { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else if (c !== '\r') cell += c; }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const bank = { easy: [], medium: [], hard: [] };
  rows.slice(1).forEach(r => { r = r.map(c => c.trim()); if (r.length < 6 || !r.slice(0, 6).every(Boolean)) return; (bank[(r[6] || '').toLowerCase()] || bank.medium).push({ cat: r[0], q: r[1], right: r[2], wrong: r.slice(3, 6) }); });
  return bank;
}
export class Game extends Base {
  constructor(bank, used = [], onUsed = () => {}) { super([['Yaks', '#c8452f'], ['Goats', '#7a55d0'], ['Eagles', '#0b8060'], ['Bears', '#2467c0']]); this.bank = bank; this.used = new Set(used); this.onUsed = onUsed; }
  howto = 'Race to the top of the mountain. Pick how hard your question is: harder ones climb further, but you fall further if you miss. Falls hurt, and hurt climbers are slower. Grab healing packs and gear on the way up.';
  begin() {
    const kinds = shuffle(['med', 'boots', 'rope', 'hook', 'med', 'boots', 'rope', 'hook']), spots = [4, 8, 12, 17, 21, 25, 31, 35]; this.items = spots.map((h, i) => ({ h: h + rnd(2), kind: kinds[i] })); this.items[3].kind = this.items[6].kind = 'med';
    this.finish = []; this.lastCall = 0;
    for (const T of this.teams.values()) { Object.assign(T, { h: 0, from: 0, hearts: 3, boots: 0, rope: 0, hook: 0, got: new Set(), right: 0, asked: 0, falls: 0, n: 0 }); this.set(T, 'ready', 3); }
  }
  set(T, state, secs, d = {}) { T.n++; T.state = state; T.since = clock(); T.until = T.since + secs; T.d = d; }
  draw(level) { let pool = this.bank[level].filter(q => !this.used.has(q.q)); if (!pool.length) { this.bank[level].forEach(q => this.used.delete(q.q)); pool = this.bank[level]; } const q = pick(pool); this.used.add(q.q); this.onUsed([...this.used]); const opts = shuffle([q.right, ...q.wrong]); return { cat: q.cat, q: q.q, opts, right: opts.indexOf(q.right) }; }
  choose(T) { T.leader = this.rotate(T); this.set(T, 'choose', SETTINGS.chooseSeconds); }
  ask(T, level) { this.set(T, 'question', SETTINGS.questionSeconds, { level, q: this.draw(level), picks: new Map() }); }
  answer(T, v) { const q = T.d.q, ok = v === q.right; T.asked++; if (ok) T.right++; this.set(T, 'reveal', 2.6, { ...T.d, choice: v, ok }); this.event(ok ? 'good' : 'bad'); }
  move(T) {
    const S = SETTINGS, L = S.levels[T.d.level], from = T.h; let msg = [], fall = false, speed = S.secondsPerStep * (1 + S.hurtSlowdown * (3 - T.hearts));
    if (T.d.ok) {
      const up = L.up + (T.hook ? 3 : 0); if (T.hook) { T.hook = 0; msg.push('Hook: 3 higher'); } T.h = Math.min(S.height, T.h + up);
      if (T.boots) { speed /= 2; T.boots--; }
      this.items.forEach((it, i) => { if (it.h > from && it.h <= T.h && !T.got.has(i)) { T.got.add(i); msg.push(ITEMS[it.kind][0] + '!'); if (it.kind === 'med') T.hearts = 3; else T[it.kind] = it.kind === 'boots' ? 3 : 1; } });
    } else if (T.rope) { T.rope = 0; msg.push('Your rope held!'); }
    else {
      const camp = Math.max(0, ...S.camps.filter(c => c <= T.h)); T.h = Math.max(camp, T.h - L.down); fall = T.h < from; if (fall) T.falls++;
      if (fall && T.d.level !== 'easy') { T.hearts--; msg.push('Hurt! Climbing slower'); } else if (!fall) msg.push('Safe on the ledge'); this.event(fall ? 'whoosh' : 'hit'); speed = .12;
    }
    T.from = from; this.set(T, 'move', Math.max(1.2, Math.abs(T.h - from) * speed), { msg: msg.join('. '), fall, ok: T.d.ok }); if (msg.length && T.d.ok) this.event('coin');
  }
  land(T) {
    if (T.h >= SETTINGS.height) { this.finish.push(T.t); this.set(T, 'top', 1e9, { place: this.finish.length }); this.event('win'); if (this.finish.length === this.teams.size) return this.end(); if (!this.lastCall) this.lastCall = clock() + SETTINGS.lastCallSeconds; return; }
    if (T.hearts <= 0) { this.set(T, 'rest', SETTINGS.restSeconds); return; } this.choose(T);
  }
  step(now) {
    if (this.lastCall && now >= this.lastCall) return this.end();
    for (const T of this.teams.values()) {
      if (['choose', 'question'].includes(T.state)) { const m = this.members(T.t, true); if (m.length && !m.includes(T.leader)) T.leader = m[0]; }
      if (now < T.until || this.phase !== 'play') continue;
      if (T.state === 'ready') this.choose(T); else if (T.state === 'choose') this.ask(T, 'easy'); else if (T.state === 'question') this.answer(T, -1); else if (T.state === 'reveal') this.move(T); else if (T.state === 'move') this.land(T); else if (T.state === 'rest') { T.hearts = 2; this.choose(T); }
    }
  }
  input(pid, p, id, v, n) {
    const T = this.teams.get(p.team); if (n !== T.n) return;
    if (id === 'level' && T.state === 'choose' && pid === T.leader && SETTINGS.levels[v]) this.ask(T, v);
    if (T.state === 'question' && v >= 0 && v < 4) { if (id === 'pick') T.d.picks.set(pid, v); else if (id === 'lock' && pid === T.leader && T.d.picks.has(pid)) this.answer(T, T.d.picks.get(pid)); }
  }
  phone(pid, p, T) {
    const S = SETTINGS, gear = [T.boots && `boots (${T.boots})`, T.rope && 'rope', T.hook && 'hook'].filter(Boolean), status = { t: 'p', cls: 'note', text: `Hearts: ${T.hearts} of 3` + (gear.length ? '. Gear: ' + gear.join(', ') : '') }, base = { score: T.h + ' of ' + S.height, n: T.n, items: [] }, lead = T.leader === pid, L = this.name(T.leader), d = T.d;
    if (T.state === 'choose') return { ...base, until: T.until, since: T.since, buzz: lead && ['c' + T.n, 60], items: [{ t: 'h', text: lead ? 'You lead. How hard?' : L + ' is choosing' }, ...Object.entries(S.levels).map(([k, l]) => ({ t: 'btn', id: 'level', v: k, off: !lead, text: k[0].toUpperCase() + k.slice(1), sub: `Climb ${l.up + (T.hook ? 3 : 0)}. ` + (T.rope ? 'Your rope stops a fall.' : `Miss and fall ${l.down}${k === 'easy' ? '' : ', and get hurt'}.`) })), status] };
    if (T.state === 'question') return { ...base, until: T.until, since: T.since, items: [{ t: 'p', cls: 'tag', text: d.q.cat + ' (' + d.level + ')' }, { t: 'h', text: d.q.q }, ...d.q.opts.map((o, i) => { const w = [...d.picks].filter(([x, v]) => v === i && x !== pid).map(([x]) => this.name(x)).join(', '); return { t: 'btn', id: 'pick', v: i, text: o, sub: w || undefined, sel: d.picks.get(pid) === i }; }), lead ? { t: 'btn', id: 'lock', cls: 'go', text: 'Lock it in', off: !d.picks.has(pid) } : { t: 'p', cls: 'note', text: `Tap what you think. ${L} locks it in.` }] };
    if (T.state === 'reveal') return { ...base, buzz: ['r' + T.n, d.ok ? 40 : [120, 60, 200]], items: [{ t: 'big', cls: d.ok ? 'good' : 'danger', text: d.ok ? 'Right!' : d.choice < 0 ? "Time's up!" : 'Slipping!' }, { t: 'h', text: d.q.q }, ...d.q.opts.map((o, i) => ({ t: 'btn', id: 'x', off: true, text: o, cls: 'opt' + (i === d.q.right ? ' right' : i === d.choice ? ' bad' : '') }))] };
    if (T.state === 'move') return { ...base, mid: 1, items: [{ t: 'big', cls: d.fall ? 'danger' : d.ok ? 'good' : '', text: d.fall ? 'Falling!' : d.ok ? 'Climbing!' : 'Hanging on!' }, { t: 'h', text: d.msg || '' }, status] };
    if (T.state === 'rest') return { ...base, mid: 1, until: T.until, since: T.since, items: [{ t: 'big', cls: 'danger', text: 'Worn out' }, { t: 'p', text: 'Your team has to rest and patch up.' }] };
    if (T.state === 'top') return { ...base, mid: 1, items: [{ t: 'big', cls: 'good', text: 'You made it!' }, { t: 'p', text: d.place === 1 ? 'First to the summit.' : 'You reached the summit.' }] };
    return { ...base, mid: 1, items: [{ t: 'big', text: 'Get ready' }] };
  }
  results() { const pl = t => { const i = this.finish.indexOf(t); return i < 0 ? 99 : i; }; return { head: ['Height', 'Answers right', 'Falls'], rows: [...this.teams.values()].sort((a, b) => pl(a.t) - pl(b.t) || b.h - a.h || b.right - a.right).map(T => ({ t: T.t, cells: [T.h >= SETTINGS.height ? 'Summit' : T.h + ' of ' + SETTINGS.height, T.right + ' of ' + T.asked, T.falls] })) }; }
}
