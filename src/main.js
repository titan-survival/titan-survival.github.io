import './style.css';
import { Settings } from './core/Settings.js';
import { AudioEngine } from './audio/AudioEngine.js';
import { Game } from './core/Game.js';
import { listSlots, loadSlot, deleteSlot, latestSlot, SLOT_COUNT } from './save/SaveSystem.js';
import { renderSettings, controlsHTML } from './ui/SettingsView.js';

const settings = new Settings();
const audio = new AudioEngine(settings);
const menu = document.getElementById('menu');
const canvas = document.getElementById('game-canvas');
let game = null;

const TIPS = [
  'Colossals can only be killed by striking the glowing nape at the back of the neck.',
  'Hold Space while grappling to reel in. Release Space to swing and keep your momentum.',
  'Faster strikes hit harder — dive at a nape with grapple momentum for huge damage.',
  'Damage a Colossal’s ankles enough and it will stagger to its knees.',
  'Noise Flares lure Colossals away. Smoke Bombs make them lose track of you.',
  'Armored Colossals have a plate over the nape. Break it with repeated strikes or a Shatter Lance.',
  'Build a Shelter and sleep in it to skip the night and set your respawn point.',
  'Iron ore must be smelted at a campfire or Haven’s forge before it can be used.',
  'Drink from rivers, lakes and wells with E. Empty flasks are refilled automatically.',
];

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function mountainSVG(color, seed, heightPct, step) {
  let pts = '0,100 ';
  let y = 60, x = 0;
  let s = seed;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  while (x <= 200) {
    y = Math.max(10, Math.min(90, y + (rnd() - 0.5) * 22));
    const yy = Math.round(y / step) * step;
    pts += `${x},${yy} ${x + step},${yy} `;
    x += step;
  }
  pts += '200,100';
  return `<svg viewBox="0 0 200 100" preserveAspectRatio="none" style="position:absolute;left:0;bottom:0;width:100%;height:${heightPct}%"><polygon points="${pts}" fill="${color}"/></svg>`;
}

function colossusSVG() {
  const R = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
  const c = '#2a2420', d = '#221d1a';
  return `<div class="menu-colossus"><svg viewBox="0 0 26 42" width="260" height="420" shape-rendering="crispEdges">
    ${R(8, 0, 10, 10, c)}${R(7, 2, 1, 6, d)}${R(18, 2, 1, 6, d)}
    ${R(6, 10, 14, 13, c)}${R(1, 11, 5, 4, c)}${R(20, 11, 5, 4, c)}${R(0, 15, 4, 12, c)}${R(22, 15, 4, 12, c)}
    ${R(7, 23, 5, 19, d)}${R(14, 23, 5, 19, d)}</svg>
    <div class="menu-eye" style="left:100px;top:45px"></div><div class="menu-eye" style="left:146px;top:45px"></div></div>`;
}

function renderMenuShell() {
  let ash = '';
  for (let i = 0; i < 40; i++) ash += `<div class="ash" style="left:${Math.random() * 100}%;top:-${Math.random() * 100}vh;animation-duration:${8 + Math.random() * 14}s;animation-delay:-${Math.random() * 20}s"></div>`;
  menu.innerHTML = `
    <div class="menu-bg"></div><div class="menu-sun"></div>
    ${mountainSVG('#3a4450', 7, 62, 8)}
    ${colossusSVG()}
    ${mountainSVG('#2a3036', 31, 44, 6)}
    <div style="position:absolute;left:0;right:0;bottom:16%;height:20%;background:repeating-linear-gradient(90deg,#3a3a38 0 22px,#333331 22px 24px);border-top:6px solid #4a4a46"></div>
    <div style="position:absolute;left:0;right:0;bottom:36%;height:3%;background:repeating-linear-gradient(90deg,#4a4a46 0 14px,transparent 14px 24px)"></div>
    ${mountainSVG('#15181a', 77, 22, 4)}
    <div class="menu-fog"></div>${ash}
    <div class="menu-content" id="menu-main"></div>
    <div class="menu-version">TITAN SURVIVAL v1.0 · Single-player</div>
    <div id="menu-sub-host"></div>`;
  renderMain();
}

function renderMain() {
  const latest = latestSlot();
  const el = document.getElementById('menu-main');
  el.innerHTML = `
    <div class="logo">TITAN<span>SURVIVAL</span></div>
    <div class="tagline">Beyond the walls, the giants wait</div>
    <button class="btn primary" data-a="continue" ${latest ? '' : 'disabled'}>Continue${latest ? ` <span style="opacity:.6;font-size:13px">— ${esc(latest.meta.name)}</span>` : ''}</button>
    <button class="btn" data-a="new">New Game</button>
    <button class="btn" data-a="worlds">World Selection</button>
    <button class="btn" data-a="settings">Settings</button>
    <button class="btn" data-a="controls">Controls</button>
    <button class="btn" data-a="credits">Credits</button>`;
  el.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', () => {
    audio.init();
    audio.play('click');
    const a = b.dataset.a;
    if (a === 'continue' && latest) startGame(latest.slot, loadSlot(latest.slot));
    else if (a === 'new') showNewGame();
    else if (a === 'worlds') showWorlds();
    else if (a === 'settings') showSub((p) => renderSettings(p, settings, closeSub));
    else if (a === 'controls') showSub((p) => { p.innerHTML = `<div class="win-head"><h2 class="title">Controls</h2></div>${controlsHTML()}<button class="btn" style="margin-top:16px">Back</button>`; p.querySelector('.btn').addEventListener('click', closeSub); });
    else if (a === 'credits') showCredits();
  }));
}

function showSub(fill) {
  const host = document.getElementById('menu-sub-host');
  host.innerHTML = '<div class="menu-sub"><div class="panel"></div></div>';
  const p = host.querySelector('.panel');
  host.querySelector('.menu-sub').addEventListener('mousedown', (e) => { if (e.target.classList.contains('menu-sub')) closeSub(); });
  fill(p);
}
function closeSub() { document.getElementById('menu-sub-host').innerHTML = ''; renderMain(); }

function showNewGame() {
  const slots = listSlots();
  const firstEmpty = slots.findIndex((s) => !s);
  const def = firstEmpty >= 0 ? firstEmpty : 0;
  showSub((p) => {
    p.innerHTML = `<div class="win-head"><h2 class="title">New Game</h2><span class="x" data-x>BACK ✕</span></div>
      <div class="form-row"><label>World name</label><input type="text" id="ng-name" maxlength="24" value="Calder Basin"></div>
      <div class="form-row"><label>World seed</label><input type="text" id="ng-seed" maxlength="10" value="${Math.floor(Math.random() * 999999)}"></div>
      <div class="form-row"><label>Save slot</label><select id="ng-slot">${slots.map((s, i) => `<option value="${i}" ${i === def ? 'selected' : ''}>Slot ${i + 1} — ${s ? `overwrite "${esc(s.meta.name)}"` : 'empty'}</option>`).join('')}</select></div>
      <p class="sub" style="text-transform:none">The seed shapes the terrain, forests and resources. Story locations are always in the same place.</p>
      <button class="btn primary" id="ng-go">Begin Survival</button>`;
    p.querySelector('[data-x]').addEventListener('click', closeSub);
    p.querySelector('#ng-go').addEventListener('click', () => {
      const slot = +p.querySelector('#ng-slot').value;
      const name = p.querySelector('#ng-name').value.trim() || 'Calder Basin';
      let seed = parseInt(p.querySelector('#ng-seed').value, 10);
      if (!Number.isFinite(seed)) seed = [...p.querySelector('#ng-seed').value].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 999999;
      if (slots[slot] && !confirm(`Overwrite "${slots[slot].meta.name}"?`)) return;
      deleteSlot(slot);
      startGame(slot, null, { name, seed, created: Date.now() });
    });
  });
}

function showWorlds() {
  showSub((p) => {
    const slots = listSlots();
    const rows = slots.map((s, i) => s
      ? `<div class="slot"><div class="info"><div class="name">${esc(s.meta.name)}</div><div class="meta">Slot ${i + 1} · Level ${s.meta.level} · Day ${s.meta.day || 1} · ${esc(s.meta.mission)} · ${Math.round((s.meta.playTime || 0) / 60)} min played<br>Seed ${s.meta.seed} · Saved ${new Date(s.meta.savedAt).toLocaleString()}</div></div>
         <button class="btn small primary" data-load="${i}">Play</button><button class="btn small danger" data-del="${i}">Delete</button></div>`
      : `<div class="slot"><div class="info"><div class="name" style="color:#6a6a60">Empty slot ${i + 1}</div><div class="meta">No world saved here.</div></div><button class="btn small" data-new>New</button></div>`).join('');
    p.innerHTML = `<div class="win-head"><h2 class="title">World Selection</h2><span class="x" data-x>BACK ✕</span></div>${rows}<p class="sub" style="text-transform:none">${SLOT_COUNT} save slots · Progress is stored in this browser.</p>`;
    p.querySelector('[data-x]').addEventListener('click', closeSub);
    p.querySelectorAll('[data-load]').forEach((b) => b.addEventListener('click', () => startGame(+b.dataset.load, loadSlot(+b.dataset.load))));
    p.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => { if (confirm('Delete this world permanently?')) { deleteSlot(+b.dataset.del); showWorlds(); } }));
    p.querySelectorAll('[data-new]').forEach((b) => b.addEventListener('click', showNewGame));
  });
}

function showCredits() {
  showSub((p) => {
    p.innerHTML = `<div class="win-head"><h2 class="title">Credits</h2><span class="x" data-x>BACK ✕</span></div>
      <div class="credits">
      <p><b style="color:var(--amber2)">TITAN SURVIVAL</b> — an original single-player voxel survival game.</p>
      <p>Game design, world building, procedural art, creature AI, systems programming, UI and procedural audio were created for this project. Every model, texture, sound and piece of music is generated at runtime — no external assets.</p>
      <p>Built with <b>Three.js</b>, <b>Vite</b>, the Web Audio API and plain JavaScript, HTML5 and CSS3.</p>
      <p>Typefaces: Black Ops One and Rajdhani (Google Fonts, SIL Open Font License).</p>
      <p style="color:var(--muted)">For everyone who ever looked up at a wall and wondered what was on the other side.</p></div>
      <button class="btn" data-x>Back</button>`;
    p.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', closeSub));
  });
}

function startGame(slot, saveData, meta) {
  if (game) return;
  const m = saveData ? saveData.meta : meta;
  const loading = document.getElementById('loading');
  loading.classList.remove('hidden');
  const fill = loading.querySelector('.fill');
  document.getElementById('loading-tip').textContent = TIPS[Math.floor(Math.random() * TIPS.length)];
  document.getElementById('loading-text').textContent = saveData ? `Loading "${m.name}"` : `Generating "${m.name}"`;
  fill.style.transition = 'width 2.5s ease-out';
  requestAnimationFrame(() => { fill.style.width = '85%'; });
  setTimeout(() => {
    try {
      game = new Game({ canvas, settings, audio, slot, meta: { name: m.name, seed: m.seed, created: m.created }, saveData });
      window.__game = game;
      fill.style.transition = 'width 0.2s'; fill.style.width = '100%';
      menu.classList.add('hidden');
      setTimeout(() => loading.classList.add('hidden'), 250);
      game.start();
    } catch (e) {
      console.error(e);
      document.getElementById('loading-text').textContent = 'Failed to start the world — see console. Reload to try again.';
    }
  }, 120);
}

// ---------- access gate ----------
const PASS_HASH = '9baf3a40312f39849f46dad1040f2f039f1cffa1238c41e9db675315cfad39b6';
const UNLOCK_KEY = 'titan_survival_unlocked';

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function showLock() {
  renderMenuShell();
  document.getElementById('menu-main').style.visibility = 'hidden';
  const host = document.getElementById('menu-sub-host');
  host.innerHTML = `<div class="menu-sub"><div class="panel lock-panel" style="width:420px;text-align:center">
      <div class="logo" style="font-size:44px">TITAN<span>SURVIVAL</span></div>
      <div class="sub" style="margin:6px 0 18px">Restricted area — Wall Guard clearance required</div>
      <form id="lock-form">
        <input type="password" id="lock-input" placeholder="Enter access code" autocomplete="off"
          style="width:100%;background:#0e1312;border:1px solid var(--line2);color:var(--text);padding:12px;font-family:var(--font);font-size:20px;text-align:center;letter-spacing:4px">
        <div id="lock-err" style="color:#e07a6a;min-height:22px;margin:8px 0;font-size:15px"></div>
        <button class="btn primary" type="submit" style="width:100%">Open the Gate</button>
      </form></div></div>`;
  const input = host.querySelector('#lock-input');
  const err = host.querySelector('#lock-err');
  const panel = host.querySelector('.lock-panel');
  setTimeout(() => input.focus(), 50);
  host.querySelector('#lock-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    audio.init();
    const ok = (await sha256(input.value.trim().toLowerCase())) === PASS_HASH;
    if (ok) {
      try { sessionStorage.setItem(UNLOCK_KEY, '1'); } catch { /* ignore */ }
      audio.play('missionComplete');
      host.innerHTML = '';
      document.getElementById('menu-main').style.visibility = '';
      renderMain();
    } else {
      audio.play('error');
      err.textContent = 'Access denied. The gate stays shut.';
      input.value = '';
      panel.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-10px)' }, { transform: 'translateX(10px)' }, { transform: 'translateX(0)' }], { duration: 260 });
    }
  });
}

let unlocked = false;
try { unlocked = sessionStorage.getItem(UNLOCK_KEY) === '1'; } catch { /* ignore */ }
if (unlocked) renderMenuShell();
else showLock();
