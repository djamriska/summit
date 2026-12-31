// Shared rules for every game: players, teams, and the start/end of a match.
// A game extends Base and fills in begin(), step(), input(), phone() and results().
export const rnd = n => Math.floor(Math.random() * n);
export const pick = a => a[rnd(a.length)];
export const rand = (a, b) => a + Math.random() * (b - a);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const clock = () => Date.now() / 1000;

export class Base {
  constructor(names) {
    this.names = names;                 // [['Team', '#color'], ...]
    this.mode = 2; this.phase = 'lobby'; this.players = new Map(); this.teams = new Map(); this.opts = {}; this.listeners = []; this.match = 0;
  }
  on(f) { this.listeners.push(f); }
  event(kind, text = '', team = null) { this.listeners.forEach(f => f({ kind, text, team })); }
  teamName(t) { return this.names[t][0]; }
  color(t) { return this.names[t][1]; }
  members(t, active) { const now = clock(); return [...this.players].filter(([, p]) => p.team === t && (!active || now - p.seen < 6)).map(([id]) => id); }
  name(pid) { return this.players.get(pid)?.name || ''; }
  isHost(pid) { return this.players.keys().next().value === pid; }
  join(pid, name, team) {
    name = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 14);
    if (!name) return 'Type your name first.';
    const known = this.players.get(pid);
    if (this.phase !== 'lobby') {
      if (known) team = known.team; else if (!this.teams.has(team)) return "That team isn't playing this round. Try the next one.";
    }
    if (!Number.isInteger(team) || team < 0 || team >= this.mode) team = [...Array(this.mode).keys()].sort((a, b) => this.members(a).length - this.members(b).length)[0];
    if (!known && this.members(team).length >= 6) return 'That team is full.';
    this.players.set(pid, { name, team, seen: clock() });
    if (!known && this.phase === 'play') this.joined?.(pid, team);
    return null;
  }
  setMode(m) { if (this.phase !== 'lobby') return; this.mode = m; let i = 0; for (const p of this.players.values()) p.team = i++ % m; }
  kick(pid) { if (this.phase === 'lobby') this.players.delete(pid); }
  start() {
    const live = [...Array(this.mode).keys()].filter(t => this.members(t).length);
    if (this.phase === 'play' || !live.length) return;
    this.phase = 'play'; this.match++; this.teams = new Map(live.map(t => [t, { t }])); this.began = clock();
    this.begin(); this.event('start');
  }
  toLobby() { this.phase = 'lobby'; this.teams = new Map(); }
  end() { this.phase = 'over'; this.event('over'); }
  tick() { if (this.phase === 'play') this.step(clock()); }
  // Take turns fairly, skipping anyone whose phone has gone to sleep.
  rotate(T, key = 'turn') { const a = this.members(T.t, true), m = a.length ? a : this.members(T.t); T[key] = (T[key] ?? rnd(9)) + 1; return m[T[key] % m.length] ?? null; }
  message(pid, a) {
    if (!a || typeof a !== 'object') return;
    const p = this.players.get(pid); if (p) p.seen = clock();
    if (a.type === 'join') return this.join(pid, a.name, a.team);
    if (!p) return;
    if (a.type === 'start' && this.isHost(pid)) return void this.start();
    if (a.type === 'a' && this.phase === 'play' && this.teams.has(p.team)) this.input(pid, p, String(a.id), a.v, a.n);
  }
  view(pid) {
    const p = this.players.get(pid), out = { phase: this.phase, palette: this.names.slice(0, this.mode).map(([name, color]) => ({ name, color })), howto: this.howto };
    if (!p) return out;
    out.you = { name: p.name, team: p.team, teamName: this.teamName(p.team), color: this.color(p.team), host: this.isHost(pid) };
    out.mates = this.members(p.team).filter(m => m !== pid).map(m => this.name(m));
    if (this.phase === 'play' && this.teams.has(p.team)) out.screen = this.phone(pid, p, this.teams.get(p.team));
    if (this.phase === 'over') { const r = this.results().rows, i = r.findIndex(x => x.t === p.team); out.rank = i + 1; out.of = r.length; out.winner = this.teamName(r[0].t); out.score = r[i]?.cells[0]; }
    return out;
  }
}
