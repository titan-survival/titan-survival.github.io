export const PRESETS = {
  low: { resolution: 0.6, shadows: 'off', viewDistance: 140, effects: 'low', grass: false, maxColossals: 4 },
  medium: { resolution: 0.8, shadows: 'low', viewDistance: 210, effects: 'medium', grass: true, maxColossals: 6 },
  high: { resolution: 1.0, shadows: 'high', viewDistance: 300, effects: 'high', grass: true, maxColossals: 8 },
};

const DEFAULTS = {
  preset: 'medium',
  ...PRESETS.medium,
  sensitivity: 1.0,
  invertY: false,
  fov: 72,
  masterVolume: 0.8,
  musicVolume: 0.45,
  sfxVolume: 0.85,
  showFps: true,
};

const KEY = 'titan_survival_settings_v1';

export class Settings {
  constructor() {
    this.data = { ...DEFAULTS };
    this.isFresh = true;
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) { Object.assign(this.data, JSON.parse(raw)); this.isFresh = false; }
    } catch { /* ignore */ }
    if (this.isFresh) this.detectHardware();
    this.listeners = new Set();
  }
  /** First run: integrated GPUs get a lighter Medium profile. */
  detectHardware() {
    try {
      const gl = document.createElement('canvas').getContext('webgl');
      const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
      const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
      if (/intel|uhd|hd graphics|iris|mali|adreno/i.test(name)) {
        Object.assign(this.data, PRESETS.medium, { resolution: 0.7, maxColossals: 5, preset: 'custom' });
      }
    } catch { /* ignore */ }
  }
  get(k) { return this.data[k]; }
  set(k, v) {
    this.data[k] = v;
    if (k in PRESETS.low && k !== 'preset') this.data.preset = 'custom';
    this.save();
    this.listeners.forEach((fn) => fn(k, v));
  }
  applyPreset(name) {
    if (!PRESETS[name]) return;
    Object.assign(this.data, PRESETS[name]);
    this.data.preset = name;
    this.save();
    this.listeners.forEach((fn) => fn('preset', name));
  }
  onChange(fn) { this.listeners.add(fn); }
  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* ignore */ }
  }
}
