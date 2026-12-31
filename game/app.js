'use strict';
/* Granite & Gold — an original curling duel. Canvas, physics, AI skip, sweeping. */
const cv = document.getElementById('game'), ctx = cv.getContext('2d');
const W = 1280, H = 800;
const SHEET = { halfW: 3.4, hackX: 0, hogX: 21.5, teeX: 28, backX: 30.6, endX: 32.4 };
const HOUSE_R = [2.2, 1.45, 0.72, 0.18];
const STONE_R = 0.21;
const TEAMS = [
  { name: 'YOU', skip: 'You', color: '#e8b23a', dark: '#8a5d10', light: '#ffe3a1' },
  { name: 'RIVAL', skip: 'M. Voss', color: '#d8402e', dark: '#7c1d10', light: '#ffb3a3' },
];
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
/* Ice changes every end: friction + curl character the skip must read. */
let ICE = { name: 'Championship ice', fric: 0.86, curl: 1 };
const ICE_TYPES = [
  { name: 'Championship ice', fric: 0.86, curl: 1 },
  { name: 'Fast, keen ice', fric: 0.74, curl: 1.18 },
  { name: 'Heavy ice', fric: 0.99, curl: 0.82 },
  { name: 'Swingy ice', fric: 0.82, curl: 1.42 },
];
const RIVALS = ['J. Park', 'M. Voss', 'A. Lindqvist'];
/* Shot Challenge: eight hand-set puzzles. stones:[x,y,team], goal checked at rest. */
const CHALLENGES = [
  { name: '1 · First Draw', brief: 'Empty house. Draw to the button — finish within 0.55 m of centre.', stones: [], allow: 1, goal: 'close', arg: 0.55 },
  { name: '2 · Corner Guard', brief: 'Lay a guard in front of the house (x 24–26.4, off-centre) to protect the scoring lane.', stones: [[27.8, 0.3, 0]], allow: 1, goal: 'guard' },
  { name: '3 · The Takeout', brief: 'Red sits shot rock. Remove it and stay in the house yourself.', stones: [[28.05, 0.1, 1], [27.2, 1.1, 0]], allow: 1, goal: 'takeout' },
  { name: '4 · Freeze', brief: 'Freeze tight against the red shot rock without moving it out.', stones: [[28.15, -0.15, 1]], allow: 1, goal: 'freeze' },
  { name: '5 · Split the House', brief: 'Two reds count. With two stones, finish scoring at least 2.', stones: [[27.75, 0.45, 1], [28.45, -0.5, 1]], allow: 2, goal: 'score', arg: 2 },
  { name: '6 · Around the Guard', brief: 'A red guard blocks the centre. Curl around it and finish shot rock.', stones: [[25.6, 0, 1], [28.3, 0.55, 1]], allow: 1, goal: 'shotrock' },
  { name: '7 · Double Trouble', brief: 'Two reds in the four-foot. Clear both out with one stone — or out-count them.', stones: [[27.8, 0.35, 1], [28.35, -0.3, 1], [26.9, -1.2, 0]], allow: 1, goal: 'clear' },
  { name: '8 · For the Trophy', brief: 'Last stone, down one. Score 2 to win the Granite & Gold trophy.', stones: [[28.1, 0.2, 1], [27.55, -0.75, 0], [28.7, 0.95, 0], [25.9, -0.35, 1]], allow: 1, goal: 'score', arg: 2 },
];
function loadRecord() { try { return JSON.parse(localStorage.getItem('graniteGold') || '{}'); } catch (e) { return {}; } }
function saveRecord(r) { try { localStorage.setItem('graniteGold', JSON.stringify(r)); } catch (e) {} }

let G = null;
function newGame() {
  return {
    phase: 'menu', mode: document.getElementById('modeSel').value,
    endsTotal: +document.getElementById('endsSel').value,
    stonesPer: +document.getElementById('stonesSel').value,
    diff: +document.getElementById('diffSel').value,
    call: 'draw', comment: 'Welcome to the midnight sheet.', crowd: 22,
    grade: '', gradeT: 0, streak: 0, challengeIdx: 0, stars: 0, preStones: [],
    end: 1, hammer: 0, score: [0, 0], endScores: [],
    stones: [], thrown: [0, 0], turn: 1, moving: null,
    aim: null, spin: 0.55, sweep: false, sweepPower: 0,
    camX: 14, shake: 0, msg: '', msgT: 0, particles: [], trail: [],
    aiTimer: 0, time: 0, winner: -1,
  };
}
G = newGame();

/* ---------- audio (synthesised, no assets) ---------- */
let AC = null;
function audio() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (AC && AC.state === 'suspended') AC.resume(); return AC; }
function tone(f, d, type, g, slideTo) {
  const ac = audio(); if (!ac) return;
  const o = ac.createOscillator(), gn = ac.createGain();
  o.type = type || 'sine'; o.frequency.value = f;
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + d);
  gn.gain.setValueAtTime(g || 0.08, ac.currentTime);
  gn.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + d);
  o.connect(gn).connect(ac.destination); o.start(); o.stop(ac.currentTime + d);
}
function noiseBurst(d, freq, g) {
  const ac = audio(); if (!ac) return;
  const n = ac.createBufferSource(), buf = ac.createBuffer(1, ac.sampleRate * d, ac.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / ch.length);
  n.buffer = buf;
  const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
  const gn = ac.createGain(); gn.gain.value = g;
  n.connect(f).connect(gn).connect(ac.destination); n.start();
}
const sfx = {
  release() { noiseBurst(0.5, 500, 0.05); },
  clack(v) { tone(1900 + Math.random() * 500, 0.09, 'triangle', Math.min(0.16, 0.04 + v * 0.05)); noiseBurst(0.05, 3200, 0.06); },
  sweep() { noiseBurst(0.16, 900 + Math.random() * 500, 0.035); },
  score() { [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'sine', 0.07), i * 110)); },
  bad() { tone(196, 0.4, 'sine', 0.07, 147); },
};

/* ---------- physics ---------- */
function stepStone(s, dt, sweeping) {
  const sp = Math.hypot(s.vx, s.vy);
  if (sp <= 0) return;
  const fric = ICE.fric * (sweeping ? 0.52 : 1);
  const curlA = s.spin * 0.115 * ICE.curl * Math.min(1, sp / 2.2) * (sweeping ? 0.45 : 1);
  // curl bends perpendicular to travel, stronger as the stone slows
  const px = -s.vy / sp, py = s.vx / sp;
  s.vx += px * curlA * dt; s.vy += py * curlA * dt;
  const ns = Math.max(0, sp - fric * dt);
  const k = sp > 0 ? ns / sp : 0;
  s.vx *= k; s.vy *= k;
  s.x += s.vx * dt; s.y += s.vy * dt;
  s.rot += s.spin * dt * 1.6;
}
function collide(stones) {
  let hardest = 0;
  for (let i = 0; i < stones.length; i++) for (let j = i + 1; j < stones.length; j++) {
    const a = stones[i], b = stones[j];
    if (a.out || b.out) continue;
    let dx = b.x - a.x, dy = b.y - a.y;
    let d = Math.hypot(dx, dy), min = STONE_R * 2;
    if (d === 0) { dx = 0.01; dy = 0; d = 0.01; }
    if (d < min) {
      const nx = dx / d, ny = dy / d, overlap = (min - d) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
      const vn = rvx * nx + rvy * ny;
      if (vn < 0) {
        const e = 0.92, imp = -(1 + e) * vn / 2;
        a.vx -= imp * nx; a.vy -= imp * ny;
        b.vx += imp * nx; b.vy += imp * ny;
        hardest = Math.max(hardest, -vn);
      }
    }
  }
  return hardest;
}
function simulate(stones, thrown, sweepAt) {
  // clone & run to rest; returns final stones. sweepAt: x-range where sweeping applies
  const ss = stones.map(s => ({ ...s }));
  const t = { ...thrown }; ss.push(t);
  for (let i = 0; i < 60 * 22; i++) {
    const dt = 1 / 60;
    const sweeping = sweepAt && t.x > sweepAt[0] && t.x < sweepAt[1];
    for (const s of ss) if (!s.out) stepStone(s, dt, s === t && sweeping);
    collide(ss);
    for (const s of ss) if (!s.out && (Math.abs(s.y) > SHEET.halfW + 0.1 || s.x > SHEET.backX + 0.4)) { s.out = true; s.vx = s.vy = 0; }
    if (ss.every(s => s.out || Math.hypot(s.vx, s.vy) < 0.012)) break;
  }
  return ss;
}
function endScore(stones) {
  const live = stones.filter(s => !s.out && Math.hypot(s.x - SHEET.teeX, s.y) <= HOUSE_R[0] + STONE_R);
  if (!live.length) return { team: -1, pts: 0, counting: [] };
  const dist = s => Math.hypot(s.x - SHEET.teeX, s.y);
  live.sort((a, b) => dist(a) - dist(b));
  const team = live[0].team;
  const oppBest = live.find(s => s.team !== team);
  const counting = live.filter(s => s.team === team && (!oppBest || dist(s) < dist(oppBest)));
  return { team, pts: counting.length, counting };
}

/* ---------- AI skip ---------- */
function aiChoose() {
  const me = 1, stones = G.stones;
  const cur = endScore(stones);
  const lastStone = G.thrown[me] === G.stonesPer - 1;
  let best = null;
  const candidates = [];
  // draws around the button / front of house, and takeout weights at counting stones
  for (const ty of [-0.9, -0.45, 0, 0.45, 0.9]) for (const tx of [26.6, 27.4, 28, 28.5])
    candidates.push({ tx, ty, weight: 'draw' });
  for (const s of stones.filter(s => !s.out && s.team === 0 && Math.hypot(s.x - SHEET.teeX, s.y) < HOUSE_R[0] + 0.6))
    candidates.push({ tx: s.x, ty: s.y, weight: 'hit' });
  for (const s of stones.filter(s => !s.out && s.team === 0 && s.x > 23 && s.x < 26.5))
    candidates.push({ tx: s.x, ty: s.y, weight: 'hit' });
  for (const c of candidates) {
    for (const spin of [-0.7, 0.7]) {
      for (let p = 0; p < 3; p++) {
        const dist = Math.hypot(c.tx - SHEET.hackX, c.ty);
        const speed = Math.sqrt(2 * ICE.fric * dist) * (c.weight === 'hit' ? 1.22 + p * 0.07 : 0.985 + p * 0.022);
        // aim off-line to allow for curl
        const aimY = c.ty - spin * dist * 0.045;
        const ang = Math.atan2(aimY, c.tx - SHEET.hackX);
        const thrown = { x: SHEET.hackX, y: 0, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, spin, team: me, rot: 0, out: false };
        const final = simulate(stones, thrown, null);
        const sc = endScore(final);
        let value = 0;
        if (sc.team === me) value += sc.pts * 10; else if (sc.team === 0) value -= sc.pts * 11;
        const mine = final.filter(s => !s.out && s.team === me);
        if (mine.length) value -= Math.min(...mine.map(s => Math.hypot(s.x - SHEET.teeX, s.y))) * 1.6;
        value -= final.filter(s => s.out && s.team === me).length * 2.2;
        if (lastStone && cur.team === 0) value += sc.team === me ? 6 : 0;
        if (!best || value > best.value) best = { value, ang, speed, spin };
      }
    }
  }
  const err = [0.011, 0.006, 0.0028][G.diff];
  best.ang += (Math.random() * 2 - 1) * err;
  best.speed *= 1 + (Math.random() * 2 - 1) * err * 1.5;
  return best;
}

/* ---------- flow ---------- */
function startEnd() {
  G.stones = []; G.thrown = [0, 0]; G.moving = null; G.trail = []; G.particles = []; G.counting = null;
  ICE = ICE_TYPES[Math.floor(Math.random() * ICE_TYPES.length)];
  TEAMS[1].skip = RIVALS[G.diff];
  G.turn = 1 - G.hammer; // hammer throws last
  G.phase = 'aim'; G.aim = null; G.camX = 12;
  G.comment = 'End ' + G.end + ' on ' + ICE.name.toLowerCase() + '. ' + (G.hammer === 0 ? 'You hold the hammer.' : TEAMS[1].skip + ' holds the hammer.');
  say(ICE.name + ' · ' + (G.hammer === 0 ? 'You hold the hammer — last stone is yours.' : TEAMS[1].skip + ' holds the hammer this end.'));
  syncCallButtons();
}
function startChallenge(idx) {
  const c = CHALLENGES[idx];
  G.challengeIdx = idx; G.mode = 'challenge';
  ICE = ICE_TYPES[idx % ICE_TYPES.length];
  G.stones = c.stones.map(([x, y, team]) => ({ x, y, vx: 0, vy: 0, spin: 0.5, team, rot: x * 1.7, out: false }));
  G.thrown = [0, 0]; G.moving = null; G.trail = []; G.particles = []; G.counting = null;
  G.turn = 0; G.phase = 'aim'; G.aim = null; G.camX = 12; G.end = idx + 1; G.endsTotal = CHALLENGES.length; G.stonesPer = c.allow; G.score = [G.stars, 0]; G.endScores = [];
  G.call = c.goal === 'takeout' || c.goal === 'clear' ? 'takeout' : c.goal === 'guard' ? 'guard' : c.goal === 'freeze' ? 'freeze' : 'draw';
  G.comment = c.name + ' — ' + ICE.name + '.';
  say(c.brief);
  syncCallButtons();
}
function challengeResult() {
  const c = CHALLENGES[G.challengeIdx];
  const live = G.stones.filter(s => !s.out);
  const mine = live.filter(s => s.team === 0), reds = live.filter(s => s.team === 1);
  const dist = s => Math.hypot(s.x - SHEET.teeX, s.y);
  const sc = endScore(G.stones);
  let ok = false, detail = '';
  if (c.goal === 'close') { const d = mine.length ? Math.min(...mine.map(dist)) : 99; ok = d <= c.arg; detail = 'Closest stone ' + d.toFixed(2) + ' m from the button (target ≤ ' + c.arg + ' m).'; }
  else if (c.goal === 'guard') { ok = mine.some(s => s.x >= 23.8 && s.x <= 26.6 && Math.abs(s.y) > 0.25); detail = ok ? 'Guard posted in front of the house.' : 'No stone finished in the guard zone (front of house, off-centre).'; }
  else if (c.goal === 'takeout') { ok = !reds.some(s => dist(s) <= HOUSE_R[0] + STONE_R) && mine.some(s => dist(s) <= HOUSE_R[0] + STONE_R); detail = ok ? 'Red removed, yours stays counting.' : 'Red must leave the house while yours stays in.'; }
  else if (c.goal === 'freeze') { const r = reds[0]; ok = !!r && mine.some(s => Math.hypot(s.x - r.x, s.y - r.y) <= 0.62) && dist(r) <= HOUSE_R[0] + STONE_R; detail = ok ? 'Frozen tight — beautiful touch.' : 'Finish touching-close to red without knocking it out.'; }
  else if (c.goal === 'score') { ok = sc.team === 0 && sc.pts >= c.arg; detail = 'You count ' + (sc.team === 0 ? sc.pts : 0) + ' (needed ' + c.arg + ').'; }
  else if (c.goal === 'shotrock') { ok = sc.team === 0 && sc.pts >= 1; detail = ok ? 'Around the guard and shot rock!' : 'Red still counts — curl around the guard.'; }
  else if (c.goal === 'clear') { ok = !reds.some(s => dist(s) <= HOUSE_R[0] + STONE_R) || (sc.team === 0 && sc.pts >= 2); detail = ok ? 'House cleared of red counters.' : 'Reds still count in the house.'; }
  const stars = ok ? (G.thrown[0] <= 1 ? 3 : 2) : 0;
  return { ok, detail, stars };
}
function settleChallenge() {
  const c = CHALLENGES[G.challengeIdx], r = challengeResult();
  G.counting = endScore(G.stones).counting;
  if (r.ok) {
    G.stars += r.stars; sfx.score(); G.crowd = Math.min(100, G.crowd + 30);
    burst(SHEET.teeX, 0, '#ffd98a', 110);
    const rec = loadRecord(); rec.bestStars = Math.max(rec.bestStars || 0, G.stars); saveRecord(rec);
  } else { sfx.bad(); G.crowd = Math.max(5, G.crowd - 12); }
  const last = G.challengeIdx >= CHALLENGES.length - 1;
  document.getElementById('endTitle').textContent = r.ok ? '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars) + '  ' + c.name : c.name;
  document.getElementById('endText').textContent = (r.ok ? 'Puzzle solved!\n' : 'Not this time.\n') + r.detail +
    '\n\nChallenge stars so far: ' + G.stars + ' / ' + (CHALLENGES.length * 3) +
    (last && r.ok ? '\n🏆 Every puzzle solved — Granite & Gold champion!' : '');
  document.getElementById('nextBtn').textContent = !r.ok ? 'Retry puzzle' : last ? 'Back to menu' : 'Next puzzle';
  document.getElementById('endPanel').classList.remove('hidden');
  G.phase = 'between';
}
function say(t) { G.msg = t; G.msgT = 4.2; }
function deliver(team, ang, speed, spin) {
  const s = { x: SHEET.hackX, y: 0, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, spin, team, rot: 0, out: false, fresh: true };
  G.preReds = G.stones.filter(o => !o.out && o.team === 1 && Math.hypot(o.x - SHEET.teeX, o.y) <= HOUSE_R[0] + STONE_R);
  G.stones.push(s); G.thrown[team]++; G.moving = s; G.phase = 'run'; G.trail = [];
  G.aiSweepPlan = team === 1 ? Math.random() : 0;
  sfx.release();
}
function gradeShot(s) {
  if (s.team !== 0) {
    const sc = endScore(G.stones);
    G.comment = sc.team === 1 ? TEAMS[1].skip + ' sits shot rock. Pressure on.' : sc.team === 0 ? 'You still count — ' + TEAMS[1].skip + ' must chase.' : 'House is open. Who blinks first?';
    return;
  }
  const dist = Math.hypot(s.x - SHEET.teeX, s.y);
  const reds = G.stones.filter(o => !o.out && o.team === 1);
  let q = 0; // 0 miss .. 3 perfect
  if (!s.out) {
    if (G.call === 'draw') q = dist <= 0.4 ? 3 : dist <= 0.95 ? 2 : dist <= HOUSE_R[0] ? 1 : 0;
    else if (G.call === 'guard') q = (s.x >= 23.8 && s.x <= 26.6 && Math.abs(s.y) > 0.25) ? 3 : (s.x >= 22.5 && s.x < 27.5) ? 1 : 0;
    else if (G.call === 'takeout') q = G.removedRed ? (dist <= HOUSE_R[0] + STONE_R ? 3 : 2) : 0;
    else if (G.call === 'freeze') { const d = reds.length ? Math.min(...reds.map(r => Math.hypot(s.x - r.x, s.y - r.y))) : 9; q = d <= 0.55 ? 3 : d <= 0.95 ? 2 : d <= 1.5 ? 1 : 0; }
  }
  const labels = ['OFF TARGET', 'IN PLAY', 'GREAT SHOT!', 'PERFECT!'];
  G.grade = labels[q]; G.gradeT = 1.6;
  G.streak = q >= 2 ? G.streak + 1 : 0;
  G.crowd = Math.max(5, Math.min(100, G.crowd + [ -8, 4, 14, 24 ][q]));
  G.comment = q === 3 ? 'The crowd is on its feet — textbook ' + G.call + '!' :
    q === 2 ? 'Lovely weight on that ' + G.call + (G.streak > 1 ? ' — ' + G.streak + ' in a row!' : '.') :
    q === 1 ? 'In play, but the skip wanted more.' : 'That one got away. Reset and read the ice.';
  if (q >= 2) burst(s.x, s.y, '#ffd98a', 36);
}
function settleEnd() {
  const sc = endScore(G.stones);
  G.counting = sc.counting;
  let text;
  if (sc.team === -1) {
    text = 'Blank end — nobody counts.\nThe hammer stays where it is.';
    G.endScores.push([0, 0]);
  } else {
    G.score[sc.team] += sc.pts;
    const row = [0, 0]; row[sc.team] = sc.pts; G.endScores.push(row);
    text = (sc.team === 0 ? 'You score ' : TEAMS[1].skip + ' scores ') + sc.pts + (sc.pts === 1 ? ' point.' : ' points.') +
      (sc.pts >= 3 ? '\nA big end — the house is yours.' : '');
    G.hammer = 1 - sc.team;
    if (sc.team === 0) sfx.score(); else sfx.bad();
  }
  const done = G.end >= G.endsTotal && G.score[0] !== G.score[1];
  document.getElementById('endTitle').textContent = done ? 'Final' : 'End ' + G.end + ' of ' + G.endsTotal;
  document.getElementById('endText').textContent = text + '\n\nScore — You ' + G.score[0] + ' · ' + G.score[1] + ' ' + TEAMS[1].skip +
    (done ? (G.score[0] > G.score[1] ? '\n🏆 You take the Granite & Gold trophy!' : '\nThe trophy goes to ' + TEAMS[1].skip + '.') :
      (G.end >= G.endsTotal ? '\nTied — one extra end decides it.' : ''));
  document.getElementById('nextBtn').textContent = done ? 'Play again' : 'Next end';
  document.getElementById('endPanel').classList.remove('hidden');
  G.phase = done ? 'over' : 'between';
  burst(SHEET.teeX, 0, sc.team === 0 ? '#ffd98a' : '#ff9a86', 90);
}
function burst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 0.6 + Math.random() * 2.6;
    G.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, color, r: 0.03 + Math.random() * 0.05 });
  }
}

/* ---------- input ---------- */
let mouse = { x: 0, y: 0, down: false };
function toWorld(px, py) {
  const scale = 62;
  return { x: G.camX + (px - W / 2) / scale, y: (py - 400) / scale };
}
function toScreen(x, y) {
  const scale = 62;
  return { x: W / 2 + (x - G.camX) * scale, y: 400 + y * scale };
}
cv.addEventListener('pointerdown', e => {
  audio();
  const r = cv.getBoundingClientRect();
  mouse.x = (e.clientX - r.left) * W / r.width; mouse.y = (e.clientY - r.top) * H / r.height; mouse.down = true;
  if (G.phase === 'aim' && G.turn === 0) G.aim = { sx: mouse.x, sy: mouse.y };
});
cv.addEventListener('pointermove', e => {
  const r = cv.getBoundingClientRect();
  mouse.x = (e.clientX - r.left) * W / r.width; mouse.y = (e.clientY - r.top) * H / r.height;
});
window.addEventListener('pointerup', () => {
  if (G.phase === 'aim' && G.turn === 0 && G.aim) {
    const dx = G.aim.sx - mouse.x, dy = G.aim.sy - mouse.y;
    const pull = Math.hypot(dx, dy);
    if (pull > 24) {
      const ang = Math.atan2(dy, dx);
      const speed = 3.4 + Math.min(1, pull / 340) * 4.6;
      deliver(0, ang, speed, G.spin);
    }
    G.aim = null;
  }
  mouse.down = false;
});
let spaceDown = false;
window.addEventListener('keydown', e => {
  if (e.code === 'Space') { spaceDown = true; e.preventDefault(); }
  if (e.key === 'q' || e.key === 'Q') G.spin = Math.max(-1, G.spin - 0.25);
  if (e.key === 'e' || e.key === 'E') G.spin = Math.min(1, G.spin + 0.25);
  const calls = { 1: 'draw', 2: 'guard', 3: 'takeout', 4: 'freeze' };
  if (calls[e.key]) { G.call = calls[e.key]; syncCallButtons(); }
});
window.addEventListener('keyup', e => { if (e.code === 'Space') spaceDown = false; });

function syncCallButtons() {
  const box = document.getElementById('shotCalls');
  const show = G.phase === 'aim' && G.turn === 0;
  box.classList.toggle('hidden', !show);
  box.querySelectorAll('.callBtn').forEach(b => b.classList.toggle('active', b.dataset.call === G.call));
}
document.querySelectorAll('.callBtn').forEach(b => b.onclick = () => { G.call = b.dataset.call; syncCallButtons(); });
function showRecord() {
  const r = loadRecord(), el = document.getElementById('recordLine');
  el.textContent = (r.bestStars ? '★ Challenge best ' + r.bestStars + '/24   ' : '') + (r.wins ? '🏆 Match wins ' + r.wins : '');
}
showRecord();
document.getElementById('startBtn').onclick = () => {
  audio();
  G = newGame(); document.getElementById('menu').classList.add('hidden');
  if (G.mode === 'challenge') { G.stars = 0; startChallenge(0); }
  else { if (G.mode === 'quick') G.endsTotal = 2; startEnd(); }
};
document.getElementById('nextBtn').onclick = () => {
  document.getElementById('endPanel').classList.add('hidden');
  if (G.mode === 'challenge') {
    const r = challengeResult(), last = G.challengeIdx >= CHALLENGES.length - 1;
    if (!r.ok) startChallenge(G.challengeIdx);
    else if (last) { document.getElementById('menu').classList.remove('hidden'); G = newGame(); showRecord(); syncCallButtons(); }
    else startChallenge(G.challengeIdx + 1);
    return;
  }
  if (G.phase === 'over') {
    if (G.score[0] > G.score[1]) { const rec = loadRecord(); rec.wins = (rec.wins || 0) + 1; saveRecord(rec); }
    document.getElementById('menu').classList.remove('hidden'); G = newGame(); showRecord(); syncCallButtons(); return;
  }
  G.end++; startEnd();
};

/* ---------- update ---------- */
let lastT = performance.now(), sweepSfxT = 0;
function update(now) {
  const dt = Math.min(0.033, (now - lastT) / 1000); lastT = now;
  if (shot) { G.time += dt; draw(); requestAnimationFrame(update); return; }
  G.time += dt;
  if (G.msgT > 0) G.msgT -= dt;
  G.shake *= Math.pow(0.001, dt);
  for (const p of G.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96; p.life -= dt * 0.8; }
  G.particles = G.particles.filter(p => p.life > 0);

  if (G.phase === 'aim' && G.turn === 1 && !shot) {
    G.aiTimer += dt;
    G.camX += (10 - G.camX) * dt * 2;
    if (G.aiTimer > 1.15) {
      G.aiTimer = 0;
      const c = aiChoose();
      deliver(1, c.ang, c.speed, c.spin);
      say(TEAMS[1].skip + ' delivers…');
    }
  }
  if (G.phase === 'aim' && G.turn === 0) G.camX += (10.5 - G.camX) * dt * 2.5;

  if (G.phase === 'run' && G.moving) {
    const s = G.moving;
    const wantSweep = s.team === 0 ? (mouse.down || spaceDown) : (G.aiSweepPlan > 0.35 && s.x > 14 && s.x < 27.5);
    G.sweep = wantSweep && Math.hypot(s.vx, s.vy) > 0.25;
    G.sweepPower += ((G.sweep ? 1 : 0) - G.sweepPower) * dt * 7;
    const sub = 4;
    for (let i = 0; i < sub; i++) {
      for (const st of G.stones) if (!st.out) stepStone(st, dt / sub, st === s && G.sweep);
      const hit = collide(G.stones);
      if (hit > 0.35) { sfx.clack(hit); G.shake = Math.min(7, hit * 2.4); burst(s.x + STONE_R, s.y, '#cfe8ff', 14); }
    }
    if (Math.hypot(s.vx, s.vy) > 0.2) {
      G.trail.push({ x: s.x, y: s.y, sweep: G.sweep, t: G.time });
      if (G.trail.length > 260) G.trail.shift();
      if (G.sweep) {
        sweepSfxT -= dt;
        if (sweepSfxT <= 0) { sfx.sweep(); sweepSfxT = 0.17; }
        for (let i = 0; i < 3; i++)
          G.particles.push({ x: s.x + 0.35, y: s.y + (Math.random() - 0.5) * 0.7, vx: 0.4 + Math.random(), vy: (Math.random() - 0.5) * 1.6, life: 0.55, color: '#dff1ff', r: 0.025 + Math.random() * 0.04 });
      }
    }
    for (const st of G.stones) {
      if (!st.out && (Math.abs(st.y) > SHEET.halfW + 0.05 || st.x > SHEET.backX + 0.35)) {
        st.out = true; st.vx = st.vy = 0;
        if (st === s) say('Through the house and out — that stone is gone.');
        burst(st.x, st.y, '#9fc6ea', 18);
      }
    }
    const focus = Math.max(s.x, 12);
    G.camX += (Math.min(23.5, focus) - G.camX) * dt * 2.2;
    const allRest = G.stones.every(st => st.out || Math.hypot(st.vx, st.vy) < 0.015);
    if (allRest) {
      for (const st of G.stones) { st.vx = st.vy = 0; }
      if (!s.out && s.x < SHEET.hogX && s.fresh) {
        s.out = true; say('Short of the hog line — stone removed.');
      }
      s.fresh = false; G.moving = null; G.sweep = false;
      G.removedRed = (G.preReds || []).some(r => r.out);
      gradeShot(s);
      if (G.mode === 'challenge') {
        if (G.thrown[0] >= CHALLENGES[G.challengeIdx].allow) { G.phase = 'settle'; G.aiTimer = 0; G.camX = 23.5; }
        else { G.turn = 0; G.phase = 'aim'; say('One more stone — ' + CHALLENGES[G.challengeIdx].brief); }
      } else if (G.thrown[0] >= G.stonesPer && G.thrown[1] >= G.stonesPer) {
        G.phase = 'settle'; G.aiTimer = 0; G.camX = 23.5;
      } else {
        G.turn = 1 - G.turn; G.phase = 'aim'; G.aiTimer = 0;
        if (G.turn === 0) say('Your stone. Call it, then drag back to deliver.');
      }
      syncCallButtons();
    }
  }
  if (G.phase === 'settle') {
    G.aiTimer += dt;
    if (G.aiTimer > 1.1) { if (G.mode === 'challenge') settleChallenge(); else settleEnd(); }
  }
  if (G.gradeT > 0) G.gradeT -= dt;
  G.crowd += (22 - G.crowd) * dt * 0.03;
  draw();
  requestAnimationFrame(update);
}

/* ---------- drawing ---------- */
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function drawStone(s, scale) {
  const p = toScreen(s.x, s.y), r = STONE_R * scale;
  ctx.save();
  ctx.fillStyle = 'rgba(10,30,55,.35)';
  ctx.beginPath(); ctx.ellipse(p.x + 3, p.y + r * 0.55, r * 1.02, r * 0.42, 0, 0, 7); ctx.fill();
  const g = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.15, p.x, p.y, r);
  g.addColorStop(0, '#f4f7fa'); g.addColorStop(0.55, '#b9c4cf'); g.addColorStop(1, '#6d7b88');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(40,55,70,.55)'; ctx.lineWidth = 1.5; ctx.stroke();
  // granite speckle
  ctx.fillStyle = 'rgba(70,85,100,.35)';
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + s.rot, d = r * (0.35 + (i % 3) * 0.2);
    ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 1.6, 0, 7); ctx.fill();
  }
  // coloured handle cap
  const t = TEAMS[s.team];
  const cg = ctx.createRadialGradient(p.x - r * 0.2, p.y - r * 0.25, 2, p.x, p.y, r * 0.62);
  cg.addColorStop(0, t.light); cg.addColorStop(0.6, t.color); cg.addColorStop(1, t.dark);
  ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.6, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.3)'; ctx.stroke();
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(s.rot || 0);
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  rr(-r * 0.42, -r * 0.13, r * 0.84, r * 0.26, r * 0.13); ctx.fill();
  ctx.restore();
  if (G.counting && G.counting.includes(s)) {
    ctx.strokeStyle = 'rgba(255,217,138,' + (0.65 + 0.35 * Math.sin(G.time * 6)) + ')';
    ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, p.y, r + 6, 0, 7); ctx.stroke();
  }
  ctx.restore();
}
function draw() {
  const scale = 62;
  // arena backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0a1526'); bg.addColorStop(0.5, '#0d1e38'); bg.addColorStop(1, '#081120');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  // arena stands: tiered crowd rows top & bottom, banners, floodlights
  for (const baseY of [0, H - 64]) {
    for (let row = 0; row < 4; row++) {
      ctx.fillStyle = 'rgba(' + (18 + row * 7) + ',' + (34 + row * 8) + ',' + (62 + row * 10) + ',.95)';
      ctx.fillRect(0, baseY + row * 16, W, 16);
      for (let i = 0; i < 110; i++) {
        const x = (i * 47.3 + row * 19) % W, bob = Math.sin(G.time * (2 + G.crowd / 28) + i * 1.7 + row) * (G.crowd > 55 ? 2.4 : 0.7);
        ctx.fillStyle = ['#8fa8c4', '#b08a4a', '#7a8aa0', '#c4ccd6', '#6d7f96'][(i + row * 2) % 5];
        ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.arc(x, baseY + row * 16 + 9 + bob, 2.6, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
      }
    }
  }
  for (const fx of [150, 1130]) {
    const cone = ctx.createLinearGradient(fx, 70, fx + (fx < 640 ? 190 : -190), 400);
    cone.addColorStop(0, 'rgba(255,240,200,.20)'); cone.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = cone; ctx.beginPath();
    ctx.moveTo(fx, 70); ctx.lineTo(fx + (fx < 640 ? 330 : -330), 620); ctx.lineTo(fx + (fx < 640 ? 60 : -60), 640); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff3cf'; ctx.beginPath(); ctx.arc(fx, 68, 9, 0, 7); ctx.fill();
  }
  ctx.save();
  if (G.shake > 0.2) ctx.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake);
  const left = toScreen(-2.2, 0).x, right = toScreen(SHEET.endX, 0).x;
  const top = 400 - SHEET.halfW * scale, bot = 400 + SHEET.halfW * scale;
  // ice
  const ice = ctx.createLinearGradient(0, top, 0, bot);
  ice.addColorStop(0, '#d9ecfa'); ice.addColorStop(0.5, '#eef7ff'); ice.addColorStop(1, '#cfe6f8');
  ctx.fillStyle = ice; rr(left, top, right - left, bot - top, 26); ctx.fill();
  ctx.save(); rr(left, top, right - left, bot - top, 26); ctx.clip();
  // pebble texture + skate scratches
  ctx.fillStyle = 'rgba(120,165,205,.20)';
  for (let i = 0; i < 420; i++) {
    const x = left + ((i * 271.3) % Math.max(1, right - left)), y = top + ((i * 97.7) % (bot - top));
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.strokeStyle = 'rgba(140,185,225,.28)'; ctx.lineWidth = 1;
  for (let i = 0; i < 26; i++) {
    const y = top + ((i * 61.3) % (bot - top));
    ctx.beginPath(); ctx.moveTo(left, y);
    ctx.bezierCurveTo(left + (right - left) * 0.3, y + 14, left + (right - left) * 0.7, y - 14, right, y + 6); ctx.stroke();
  }
  // centre line
  ctx.strokeStyle = 'rgba(90,140,190,.5)'; ctx.setLineDash([10, 8]); ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(left, 400); ctx.lineTo(right, 400); ctx.stroke(); ctx.setLineDash([]);
  // house rings
  const tee = toScreen(SHEET.teeX, 0);
  const ringCols = ['#2e6fd8', '#ffffff', '#d8402e', '#ffffff'];
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = ringCols[i];
    ctx.beginPath(); ctx.arc(tee.x, tee.y, HOUSE_R[i] * scale, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(30,60,100,.35)'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  ctx.fillStyle = '#123a6b'; ctx.beginPath(); ctx.arc(tee.x, tee.y, 4, 0, 7); ctx.fill();
  // lines: hog, tee, back, hack
  function vline(x, col, wdt, label) {
    const p = toScreen(x, 0);
    ctx.strokeStyle = col; ctx.lineWidth = wdt;
    ctx.beginPath(); ctx.moveTo(p.x, top + 6); ctx.lineTo(p.x, bot - 6); ctx.stroke();
    if (label) { ctx.fillStyle = col; ctx.font = '700 13px Segoe UI'; ctx.textAlign = 'center'; ctx.fillText(label, p.x, top + 24); }
  }
  vline(SHEET.hogX, 'rgba(216,64,46,.85)', 5, 'HOG LINE');
  vline(SHEET.teeX, 'rgba(30,60,100,.45)', 2, '');
  vline(SHEET.backX, 'rgba(30,60,100,.6)', 3, 'BACK');
  const hack = toScreen(SHEET.hackX, 0);
  ctx.fillStyle = '#33506e'; rr(hack.x - 26, 392, 34, 7, 3); ctx.fill(); rr(hack.x - 26, 403, 34, 7, 3); ctx.fill();
  ctx.fillStyle = 'rgba(30,60,100,.7)'; ctx.font = '700 13px Segoe UI'; ctx.textAlign = 'center';
  ctx.fillText('HACK', hack.x, top + 24);
  // brush trail ribbon
  if (G.trail.length > 1) {
    for (let pass = 0; pass < 2; pass++) {
      ctx.beginPath();
      G.trail.forEach((p, i) => { const s = toScreen(p.x, p.y); i ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y); });
      ctx.strokeStyle = pass === 0 ? 'rgba(255,255,255,.75)' : 'rgba(90,160,230,.55)';
      ctx.lineWidth = pass === 0 ? 17 : 7; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
    }
    // swept sheen sparkles along trail
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    G.trail.forEach((p, i) => { if (p.sweep && i % 4 === 0) { const s = toScreen(p.x, p.y); ctx.fillRect(s.x - 1, s.y - 8 + (i % 16), 2.5, 2.5); } });
  }
  // aim prediction
  if (G.phase === 'aim' && G.turn === 0 && G.aim) {
    const dx = G.aim.sx - mouse.x, dy = G.aim.sy - mouse.y, pull = Math.hypot(dx, dy);
    if (pull > 12) {
      const ang = Math.atan2(dy, dx), speed = 3.4 + Math.min(1, pull / 340) * 4.6;
      const sim = simulate(G.stones, { x: 0, y: 0, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, spin: G.spin, team: 0, rot: 0, out: false }, null);
      // dotted path from a quick trace
      let s = { x: 0, y: 0, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, spin: G.spin };
      ctx.fillStyle = 'rgba(20,70,140,.75)';
      for (let i = 0; i < 60 * 14; i++) {
        stepStone(s, 1 / 60, false);
        if (i % 9 === 0) { const p = toScreen(s.x, s.y); ctx.beginPath(); ctx.arc(p.x, p.y, 3.4, 0, 7); ctx.fill(); }
        if (Math.hypot(s.vx, s.vy) < 0.05) break;
      }
      const end = sim[sim.length - 1], ep = toScreen(end.x, end.y);
      ctx.strokeStyle = 'rgba(20,70,140,.9)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(ep.x, ep.y, STONE_R * scale, 0, 7); ctx.stroke();
      // power bar
      ctx.fillStyle = 'rgba(8,20,40,.75)'; rr(440, 596, 400, 26, 13); ctx.fill();
      const pw = Math.min(1, pull / 340);
      const pg = ctx.createLinearGradient(440, 0, 840, 0);
      pg.addColorStop(0, '#57c46a'); pg.addColorStop(0.65, '#ffd98a'); pg.addColorStop(1, '#d8402e');
      ctx.fillStyle = pg; rr(444, 600, 392 * pw, 18, 9); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '800 14px Segoe UI'; ctx.textAlign = 'center';
      ctx.fillText(pw < 0.42 ? 'DRAW WEIGHT' : pw < 0.72 ? 'FIRM' : 'TAKEOUT WEIGHT', 640, 614);
    }
  }
  // stones (resting first, moving last)
  const sorted = [...G.stones].filter(s => !s.out).sort((a, b) => (a === G.moving) - (b === G.moving));
  for (const s of sorted) drawStone(s, scale);
  // delivery stone waiting at hack
  if (G.phase === 'aim') drawStone({ x: 0, y: 0, team: G.turn, rot: G.spin * 0.6 }, scale);
  // sweepers
  if (G.phase === 'run' && G.moving && G.sweepPower > 0.08) {
    const s = G.moving, p = toScreen(s.x, s.y);
    for (const side of [-1, 1]) {
      const bx = p.x + 30, by = p.y + side * 26 + Math.sin(G.time * 26 + side) * 9;
      ctx.save(); ctx.translate(bx, by); ctx.rotate(0.5 + Math.sin(G.time * 26 + side) * 0.35);
      ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(34, -30 * side); ctx.stroke();
      ctx.fillStyle = TEAMS[s.team].color; rr(-20, -7, 42, 14, 6); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      for (let i = 0; i < 6; i++) ctx.fillRect(-18 + i * 7, 6, 3, 7);
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(10,40,80,.85)'; ctx.font = '900 17px Segoe UI'; ctx.textAlign = 'center';
    ctx.fillText('SWEEP!  SWEEP!', p.x + 30, p.y - 52);
  }
  // called-shot target marker
  if (G.phase === 'aim' && G.turn === 0) {
    let tx = SHEET.teeX, ty = 0;
    if (G.call === 'guard') { tx = 25.4; ty = G.spin >= 0 ? -0.8 : 0.8; }
    if (G.call === 'takeout' || G.call === 'freeze') {
      const reds = G.stones.filter(s => !s.out && s.team === 1);
      if (reds.length) { const r = reds.reduce((a, b) => Math.hypot(a.x - SHEET.teeX, a.y) < Math.hypot(b.x - SHEET.teeX, b.y) ? a : b); tx = r.x; ty = r.y; }
    }
    const tp = toScreen(tx, ty), pulse = 16 + Math.sin(G.time * 5) * 4;
    ctx.strokeStyle = 'rgba(255,170,40,.95)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(tp.x, tp.y, pulse, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(tp.x - pulse - 7, tp.y); ctx.lineTo(tp.x - pulse + 6, tp.y);
    ctx.moveTo(tp.x + pulse - 6, tp.y); ctx.lineTo(tp.x + pulse + 7, tp.y); ctx.stroke();
    ctx.fillStyle = 'rgba(120,64,0,.92)'; ctx.font = '900 13px Segoe UI'; ctx.textAlign = 'center';
    ctx.fillText(G.call.toUpperCase(), tp.x, tp.y - pulse - 9);
  }
  // curler figures: deliverer crouched at hack, skip calling line at house
  function curler(x, y, team, pose) {
    const p = toScreen(x, y), c = TEAMS[team].color;
    ctx.save(); ctx.translate(p.x, p.y);
    ctx.fillStyle = 'rgba(10,30,55,.3)'; ctx.beginPath(); ctx.ellipse(0, 20, 24, 6, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#1c2f47'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-4, 4); ctx.lineTo(pose ? -20 : -10, 18); ctx.moveTo(4, 4); ctx.lineTo(pose ? 14 : 10, 18); ctx.stroke();
    ctx.fillStyle = c; rr(-11, -22, 22, 28, 9); ctx.fill();
    ctx.fillStyle = '#f2c49b'; ctx.beginPath(); ctx.arc(0, -31, 9, 0, 7); ctx.fill();
    ctx.fillStyle = TEAMS[team].dark; ctx.beginPath(); ctx.arc(0, -35, 9, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(9, -12); ctx.lineTo(30, pose ? 12 : 16); ctx.stroke();
    ctx.fillStyle = c; rr(20, (pose ? 8 : 12), 22, 8, 4); ctx.fill();
    ctx.restore();
  }
  if (G.phase === 'aim') curler(-0.85, 0.55, G.turn, true);
  curler(SHEET.teeX + 2.7, 2.65, G.turn === 0 ? 0 : 1, false);
  // particles
  for (const p of G.particles) {
    const s = toScreen(p.x, p.y);
    ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(s.x, s.y, p.r * scale, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore(); // unclip
  // sheet frame
  ctx.strokeStyle = 'rgba(150,200,255,.5)'; ctx.lineWidth = 3; rr(left, top, right - left, bot - top, 26); ctx.stroke();
  ctx.restore(); // unshake
  drawHUD(scale);
}
function drawHUD(scale) {
  // top scoreboard
  ctx.fillStyle = 'rgba(6,14,28,.88)'; rr(24, 18, 660, 92, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(150,200,255,.35)'; ctx.lineWidth = 1.5; rr(24, 18, 660, 92, 14); ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd98a'; ctx.font = '900 21px Segoe UI';
  ctx.fillText('GRANITE & GOLD', 44, 48);
  ctx.fillStyle = '#cfe2f5'; ctx.font = '700 16px Segoe UI';
  ctx.fillText('END ' + Math.min(G.end, G.endsTotal) + ' / ' + G.endsTotal + (G.end > G.endsTotal ? '  (extra)' : ''), 44, 76);
  ctx.fillText('HAMMER: ' + (G.hammer === 0 ? 'YOU 🔨' : TEAMS[1].skip.toUpperCase() + ' 🔨'), 200, 76);
  // team rows
  for (let t = 0; t < 2; t++) {
    const x = 400 + t * 0, y = 40 + t * 34;
    ctx.fillStyle = TEAMS[t].color; ctx.beginPath(); ctx.arc(412, y - 5, 9, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '800 17px Segoe UI';
    ctx.fillText((t === 0 ? 'YOU' : TEAMS[1].skip.toUpperCase()) + '  ' + G.score[t], 430, y);
    // stones remaining pips
    for (let i = 0; i < G.stonesPer; i++) {
      ctx.fillStyle = i < G.stonesPer - G.thrown[t] ? TEAMS[t].color : 'rgba(255,255,255,.18)';
      ctx.beginPath(); ctx.arc(560 + i * 14, y - 5, 4.5, 0, 7); ctx.fill();
    }
  }
  // end-by-end strip
  ctx.fillStyle = 'rgba(6,14,28,.82)'; rr(24, 118, 660, 34, 10); ctx.fill();
  ctx.font = '700 13px Segoe UI'; ctx.fillStyle = '#8fb4d8';
  ctx.fillText('ENDS', 40, 140);
  for (let i = 0; i < Math.max(G.endsTotal, G.endScores.length); i++) {
    const x = 110 + i * 52;
    ctx.fillStyle = i + 1 === G.end ? '#ffd98a' : '#cfe2f5';
    const sc = G.endScores[i];
    ctx.fillText((i + 1) + ': ' + (sc ? sc[0] + '–' + sc[1] : '·'), x, 140);
  }
  // spin indicator
  if (G.phase === 'aim' && G.turn === 0) {
    const sy = G.mode === 'challenge' ? 244 : 18;
    ctx.fillStyle = 'rgba(6,14,28,.85)'; rr(1010, sy, 246, 92, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(150,200,255,.35)'; rr(1010, sy, 246, 92, 14); ctx.stroke();
    ctx.fillStyle = '#cfe2f5'; ctx.font = '800 14px Segoe UI'; ctx.textAlign = 'center';
    ctx.fillText('CURL  (Q / E)', 1133, sy + 26);
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(1040, sy + 56); ctx.lineTo(1226, sy + 56); ctx.stroke();
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath(); ctx.arc(1133 + G.spin * 88, sy + 56, 10, 0, 7); ctx.fill();
    ctx.fillStyle = '#8fb4d8'; ctx.font = '700 12px Segoe UI';
    ctx.fillText('◀ in-turn', 1072, sy + 80); ctx.fillText('out-turn ▶', 1196, sy + 80);
  }
  // message
  if (G.msgT > 0 && G.msg) {
    ctx.globalAlpha = Math.min(1, G.msgT);
    ctx.fillStyle = 'rgba(6,14,28,.85)';
    const wdt = Math.max(340, G.msg.length * 9.5);
    rr(W / 2 - wdt / 2, 742, wdt, 40, 12); ctx.fill();
    ctx.fillStyle = '#eaf2fb'; ctx.font = '700 17px Segoe UI'; ctx.textAlign = 'center';
    ctx.fillText(G.msg, W / 2, 768);
    ctx.globalAlpha = 1;
  }
  // commentary + crowd meter (right side)
  ctx.fillStyle = 'rgba(6,14,28,.88)'; rr(880, 118, 376, 74, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(150,200,255,.35)'; ctx.lineWidth = 1.5; rr(880, 118, 376, 74, 12); ctx.stroke();
  ctx.fillStyle = '#ffd98a'; ctx.font = '900 12px Segoe UI'; ctx.textAlign = 'left';
  ctx.fillText('🎙 COMMENTARY', 898, 140);
  ctx.fillStyle = '#eaf2fb'; ctx.font = '600 14.5px Segoe UI';
  const words = (G.comment || '').split(' '); let line = '', ly = 162;
  for (const w of words) { if ((line + w).length > 42) { ctx.fillText(line, 898, ly); ly += 18; line = ''; } line += w + ' '; }
  if (line && ly < 196) ctx.fillText(line, 898, ly);
  ctx.fillStyle = 'rgba(255,255,255,.16)'; rr(880, 200, 376, 16, 8); ctx.fill();
  const cg2 = ctx.createLinearGradient(880, 0, 1256, 0);
  cg2.addColorStop(0, '#57c46a'); cg2.addColorStop(0.7, '#ffd98a'); cg2.addColorStop(1, '#d8402e');
  ctx.fillStyle = cg2; rr(882, 202, 372 * Math.min(1, G.crowd / 100), 12, 6); ctx.fill();
  ctx.fillStyle = 'rgba(6,14,28,.85)'; rr(880, 218, 190, 20, 9); ctx.fill();
  ctx.fillStyle = '#cfe2f5'; ctx.font = '800 11px Segoe UI';
  ctx.fillText('CROWD ' + Math.round(G.crowd) + (G.streak > 1 ? '   🔥 STREAK ×' + G.streak : ''), 892, 232);
  if (G.mode === 'challenge') {
    ctx.fillStyle = 'rgba(6,14,28,.88)'; rr(880, 18, 376, 92, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(255,217,138,.5)'; rr(880, 18, 376, 92, 14); ctx.stroke();
    ctx.fillStyle = '#ffd98a'; ctx.font = '900 19px Segoe UI';
    ctx.fillText(CHALLENGES[G.challengeIdx].name.toUpperCase(), 898, 48);
    ctx.fillStyle = '#cfe2f5'; ctx.font = '700 15px Segoe UI';
    ctx.fillText('★ ' + G.stars + ' stars   ·   ' + ICE.name, 898, 76);
    ctx.fillText('Stones left: ' + Math.max(0, CHALLENGES[G.challengeIdx].allow - G.thrown[0]), 898, 98);
  } else {
    ctx.fillStyle = 'rgba(6,14,28,.82)'; rr(880, 244, 246, 34, 10); ctx.fill();
    ctx.fillStyle = '#8fb4d8'; ctx.font = '700 13px Segoe UI'; ctx.textAlign = 'center';
    ctx.fillText('ICE: ' + ICE.name.toUpperCase(), 1003, 266);
  }
  // big shot grade
  if (G.gradeT > 0 && G.grade) {
    ctx.globalAlpha = Math.min(1, G.gradeT);
    ctx.font = '900 54px Segoe UI'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(6,14,28,.55)'; ctx.fillText(G.grade, 642, 252);
    ctx.fillStyle = G.grade === 'PERFECT!' ? '#ffd98a' : '#ffffff';
    ctx.fillText(G.grade, 640, 248);
    ctx.globalAlpha = 1;
  }
  // minimap: whole sheet
  const mx = 330, my = 648, mw = 620, mh = 62;
  ctx.fillStyle = 'rgba(6,14,28,.8)'; rr(mx - 8, my - 8, mw + 16, mh + 16, 12); ctx.fill();
  const ice2 = ctx.createLinearGradient(0, my, 0, my + mh);
  ice2.addColorStop(0, '#cfe6f8'); ice2.addColorStop(1, '#e8f4fd');
  ctx.fillStyle = ice2; rr(mx, my, mw, mh, 8); ctx.fill(); ctx.save(); rr(mx, my, mw, mh, 8); ctx.clip();
  const mxOf = x => mx + (x + 2.2) / (SHEET.endX + 2.2) * mw;
  const myOf = y => my + mh / 2 + y / (SHEET.halfW * 2) * mh;
  ctx.fillStyle = '#2e6fd8'; ctx.beginPath(); ctx.arc(mxOf(SHEET.teeX), myOf(0), HOUSE_R[0] / (SHEET.endX + 2.2) * mw, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(mxOf(SHEET.teeX), myOf(0), HOUSE_R[1] / (SHEET.endX + 2.2) * mw, 0, 7); ctx.fill();
  ctx.fillStyle = '#d8402e'; ctx.beginPath(); ctx.arc(mxOf(SHEET.teeX), myOf(0), HOUSE_R[2] / (SHEET.endX + 2.2) * mw, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(216,64,46,.8)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(mxOf(SHEET.hogX), my + 3); ctx.lineTo(mxOf(SHEET.hogX), my + mh - 3); ctx.stroke();
  // camera window
  ctx.strokeStyle = 'rgba(255,217,138,.9)'; ctx.lineWidth = 2;
  const vw = (W / scale) / (SHEET.endX + 2.2) * mw;
  rr(mxOf(G.camX) - vw / 2, my + 2, vw, mh - 4, 6); ctx.stroke();
  for (const s of G.stones) if (!s.out) {
    ctx.fillStyle = TEAMS[s.team].color;
    ctx.beginPath(); ctx.arc(mxOf(s.x), myOf(s.y), 4.5, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 1; ctx.stroke();
  }
  ctx.restore(); ctx.fillStyle = '#8fb4d8'; ctx.font = '700 11px Segoe UI'; ctx.textAlign = 'left';
  ctx.fillText('SHEET', mx, my - 14);
}

/* ---------- staged scenes for screenshots ---------- */
function stage(kind) {
  document.getElementById('menu').classList.add('hidden');
  G = newGame(); G.endsTotal = 4; G.stonesPer = 6; G.end = 3; G.hammer = 0;
  G.score = [4, 3]; G.endScores = [[2, 0], [0, 2], [2, 1]]; G.crowd = 78; G.streak = 2; G.comment = 'The crowd is on its feet — textbook draw!'; ICE = ICE_TYPES[3];
  const put = (x, y, team) => G.stones.push({ x, y, vx: 0, vy: 0, spin: 0.5, team, rot: x, out: false });
  if (kind === 'cover') {
    put(27.7, 0.35, 0); put(28.45, -0.55, 1); put(27.15, -1.0, 0); put(28.9, 0.75, 1);
    put(26.3, 0.9, 1); put(25.6, -0.4, 0); put(29.6, -0.2, 1);
    G.thrown = [3, 4]; G.turn = 0; G.phase = 'run'; G.camX = 21.5;
    const s = { x: 22.6, y: 0.55, vx: 2.6, vy: -0.05, spin: 0.6, team: 0, rot: 1, out: false, fresh: true };
    G.stones.push(s); G.moving = s; G.sweep = true; G.sweepPower = 1;
    for (let i = 0; i < 90; i++) G.trail.push({ x: 15.5 + i * 0.079, y: 1.25 - i * 0.0078 + Math.sin(i / 9) * 0.05, sweep: i > 25, t: i });
    G.grade = 'PERFECT!'; G.gradeT = 2; say('SWEEP! Carry it to the button…');
  } else if (kind === 'aim') {
    put(27.8, -0.4, 1); put(28.5, 0.6, 0); put(26.4, 0.5, 1);
    G.thrown = [2, 3]; G.turn = 0; G.phase = 'aim';
    G.aim = { sx: 640, sy: 400 }; mouse.x = 400; mouse.y = 428; G.camX = 8;
    say('Drag back to aim — release to deliver.');
  } else if (kind === 'house') {
    put(27.85, 0.22, 0); put(28.4, -0.5, 1); put(27.3, 0.95, 0); put(28.95, 0.45, 1);
    put(26.7, -0.7, 0); put(29.5, -0.9, 1); put(25.9, 0.3, 1); put(27.0, -1.5, 0);
    G.thrown = [6, 6]; G.phase = 'settle'; G.aiTimer = -999; G.camX = 23.5;
    G.counting = endScore(G.stones).counting;
    say('Counting stones ringed in gold.');
  } else if (kind === 'sweep') {
    put(27.9, 0.3, 1); put(26.2, -0.8, 0);
    G.thrown = [4, 4]; G.turn = 1; G.phase = 'run'; G.camX = 20;
    const s = { x: 21.8, y: -0.5, vx: 3.1, vy: 0.04, spin: -0.6, team: 1, rot: 2, out: false, fresh: true };
    G.stones.push(s); G.moving = s; G.sweep = true; G.sweepPower = 1;
    for (let i = 0; i < 80; i++) G.trail.push({ x: 15 + i * 0.085, y: -1.3 + i * 0.01, sweep: i > 20, t: i });
    say(TEAMS[1].skip + ' is sweeping hard…');
  }
  if (kind === 'challenge') {
    G.mode = 'challenge'; G.challengeIdx = 5; G.stars = 11; G.crowd = 64;
    G.stones = []; put(25.6, 0, 1); put(28.3, 0.55, 1); put(27.4, -0.9, 0);
    G.thrown = [0, 0]; G.turn = 0; G.phase = 'aim'; G.call = 'draw'; G.camX = 19.5; G.end = 6; G.endsTotal = 8; G.stonesPer = 1; G.score = [11, 0]; G.endScores = [];
    G.comment = 'Around the guard — can she curl it in?';
    G.aim = { sx: 640, sy: 400 }; mouse.x = 415; mouse.y = 418;
    say(CHALLENGES[5].brief);
  }
  if (shot) { draw(); }
}
if (shot) stage(shot);
requestAnimationFrame(update);
