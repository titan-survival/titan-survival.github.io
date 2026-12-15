import { PRESETS } from '../core/Settings.js';

export const CONTROLS = [
  ['W A S D', 'Move'], ['Mouse', 'Look'], ['Space', 'Jump / reel in rope'], ['Shift', 'Sprint / gas burst while grappling'],
  ['F', 'Fire / release grapple hook'], ['Left click', 'Attack / use held item'], ['Right click', 'Block (shield) / release hook'],
  ['E', 'Interact / gather (hold)'], ['1 – 8', 'Select hotbar slot (press again for weapon)'], ['I', 'Inventory'], ['C', 'Crafting'],
  ['B', 'Build mode (R rotate, X remove, wheel/1-0 select)'], ['M', 'World map'], ['Tab', 'Character & equipment'], ['V', 'First / third person'],
  ['Mouse wheel', 'Camera distance'], ['Esc', 'Pause / close menus'],
];

export function controlsHTML() {
  return `<div class="controls-list">${CONTROLS.map(([k, v]) => `<b>${k}</b><span>${v}</span>`).join('')}</div>`;
}

export function renderSettings(el, settings, onBack, inGame = false) {
  const s = settings;
  const row = (label, input) => `<div class="form-row"><label>${label}</label>${input}</div>`;
  const range = (key, min, max, step, fmt = (v) => v) => `<input type="range" data-k="${key}" min="${min}" max="${max}" step="${step}" value="${s.get(key)}"><span class="val" data-v="${key}">${fmt(s.get(key))}</span>`;
  const sel = (key, opts) => `<select data-k="${key}">${opts.map(([v, l]) => `<option value="${v}" ${String(s.get(key)) === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const fmts = {
    resolution: (v) => `${Math.round(v * 100)}%`, masterVolume: (v) => `${Math.round(v * 100)}`, musicVolume: (v) => `${Math.round(v * 100)}`,
    sfxVolume: (v) => `${Math.round(v * 100)}`, sensitivity: (v) => Number(v).toFixed(2), viewDistance: (v) => `${v}m`, fov: (v) => `${v}°`,
  };
  el.innerHTML = `
    <div class="win-head"><h2 class="title">Settings</h2><span class="x" data-act="back">BACK ✕</span></div>
    <div class="sub">Graphics</div>
    ${row('Quality preset', sel('preset', [['low', 'Low (integrated GPU)'], ['medium', 'Medium'], ['high', 'High'], ['custom', 'Custom']]))}
    ${row('Render resolution', range('resolution', 0.5, 1, 0.05, fmts.resolution))}
    ${row('Shadows', sel('shadows', [['off', 'Off'], ['low', 'Low'], ['high', 'High']]))}
    ${row('View distance', range('viewDistance', 100, 320, 10, fmts.viewDistance))}
    ${row('Effects', sel('effects', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]))}
    ${row('Grass & flowers', sel('grass', [['true', 'On'], ['false', 'Off']]))}
    ${row('Max roaming Colossals', range('maxColossals', 2, 10, 1))}
    ${row('Field of view', range('fov', 55, 95, 1, fmts.fov))}
    ${row('Show FPS', sel('showFps', [['true', 'On'], ['false', 'Off']]))}
    <div class="sub" style="margin-top:14px">Controls</div>
    ${row('Mouse sensitivity', range('sensitivity', 0.2, 3, 0.05, fmts.sensitivity))}
    ${row('Invert Y', sel('invertY', [['false', 'Off'], ['true', 'On']]))}
    <div class="sub" style="margin-top:14px">Audio</div>
    ${row('Master volume', range('masterVolume', 0, 1, 0.05, fmts.masterVolume))}
    ${row('Music volume', range('musicVolume', 0, 1, 0.05, fmts.musicVolume))}
    ${row('Effects volume', range('sfxVolume', 0, 1, 0.05, fmts.sfxVolume))}
    <p class="sub" style="text-transform:none;margin-top:12px">${inGame ? 'Grass and effect particle counts fully apply after reloading the world.' : 'Tip: on Intel UHD 620, use the Low or Medium preset at 720p.'}</p>
    <div style="margin-top:14px"><button class="btn" data-act="back">Back</button></div>`;
  el.querySelectorAll('[data-act=back]').forEach((b) => b.addEventListener('click', onBack));
  el.querySelectorAll('[data-k]').forEach((inp) => {
    const key = inp.dataset.k;
    const handler = () => {
      let v = inp.value;
      if (inp.type === 'range') v = parseFloat(v);
      if (v === 'true') v = true; else if (v === 'false') v = false;
      if (key === 'preset') {
        if (PRESETS[v]) { s.applyPreset(v); renderSettings(el, s, onBack, inGame); }
        return;
      }
      s.set(key, v);
      const out = el.querySelector(`[data-v="${key}"]`);
      if (out) out.textContent = (fmts[key] || ((x) => x))(v);
      const ps = el.querySelector('[data-k=preset]');
      if (ps && s.get('preset') === 'custom') ps.value = 'custom';
    };
    inp.addEventListener(inp.type === 'range' ? 'input' : 'change', handler);
  });
}
