import { deepMerge } from './utils.js';

export const DEFAULT_SETTINGS = {
  graphics: {
    preset: 'high',
    shadows: 'high', textures: 'high', viewDistance: 1.0, particles: 1.0,
    lighting: 'high', antialias: true, postfx: true, fpsLimit: 0,
    dynamicQuality: true, renderScale: 1.0, uiScale: 1.0,
  },
  audio: { master: 0.8, music: 0.45, sfx: 0.8, ui: 0.6, ambience: 0.5 },
  game: {
    mode: 'allpick', team: 'radiant', difficulty: 'normal',
    edgePan: true, quickCast: false, autoAttack: true, wasdMove: false,
    cameraSpeed: 1.0, showFps: true, healthbars: true, language: 'ru',
    showTips: true, minimapSide: 'left',
  },
  controls: {
    ability1: 'KeyQ', ability2: 'KeyW', ability3: 'KeyE', ability4: 'KeyR',
    extra1: 'KeyD', extra2: 'KeyF',
    item1: 'Digit1', item2: 'Digit2', item3: 'Digit3', item4: 'Digit4', item5: 'Digit5', item6: 'Digit6',
    stop: 'KeyS', attack: 'KeyA', center: 'Space', scoreboard: 'Tab',
    shop: 'KeyB', pause: 'Escape', chat: 'Enter', quickBuy: 'KeyG',
  },
};

export const DEFAULT_PROFILE = {
  name: 'Безымянный',
  level: 1,
  xp: 0,
  shards: 600,
  wins: 0,
  losses: 0,
  kills: 0,
  deaths: 0,
  assists: 0,
  matches: [],
  heroStats: {},
  createdAt: Date.now(),
  avatarSeed: 7,
};

export const DEFAULT_COSMETICS = {
  unlocked: [],
  equipped: {},
  effects: ['fx_default'],
  equippedEffect: 'fx_default',
  showcase: [],
};

class Storage {
  constructor() {
    this.db = null;
    this.fallback = false;
    this.memory = {};
  }

  async init() {
    try {
      this.db = await new Promise((resolve, reject) => {
        const req = indexedDB.open('bepdota-db', 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
        req.onblocked = () => reject(new Error('IndexedDB blocked'));
      });
    } catch (e) {
      console.warn('IndexedDB недоступен, используется localStorage', e);
      this.db = null;
      this.fallback = true;
    }
    return this;
  }

  async get(key, fallbackValue = null) {
    if (this.memory[key] !== undefined) return this.memory[key];
    if (!this.db) {
      try {
        const raw = localStorage.getItem('bepdota:' + key);
        return raw ? JSON.parse(raw) : fallbackValue;
      } catch { return fallbackValue; }
    }
    return await new Promise((resolve) => {
      const tx = this.db.transaction('kv', 'readonly');
      const req = tx.objectStore('kv').get(key);
      req.onsuccess = () => resolve(req.result !== undefined ? req.result : fallbackValue);
      req.onerror = () => resolve(fallbackValue);
    });
  }

  async set(key, value) {
    this.memory[key] = value;
    if (!this.db) {
      try { localStorage.setItem('bepdota:' + key, JSON.stringify(value)); } catch { /* quota */ }
      return;
    }
    await new Promise((resolve) => {
      try {
        const tx = this.db.transaction('kv', 'readwrite');
        tx.objectStore('kv').put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch { resolve(); }
    });
  }

  async loadSettings() {
    const saved = await this.get('settings', {});
    const merged = deepMerge(DEFAULT_SETTINGS, saved);
    // Совместимость со старыми сохранениями
    merged.audio = deepMerge(DEFAULT_SETTINGS.audio, merged.audio || {});
    merged.controls = deepMerge(DEFAULT_SETTINGS.controls, merged.controls || {});
    merged.game = deepMerge(DEFAULT_SETTINGS.game, merged.game || {});
    merged.graphics = deepMerge(DEFAULT_SETTINGS.graphics, merged.graphics || {});
    return merged;
  }

  async loadProfile() {
    const saved = await this.get('profile', null);
    if (!saved) return structuredClone(DEFAULT_PROFILE);
    return deepMerge(structuredClone(DEFAULT_PROFILE), saved);
  }

  async saveProfile(profile) { await this.set('profile', profile); }

  async loadCosmetics() {
    const saved = await this.get('cosmetics', null);
    return saved ? deepMerge(structuredClone(DEFAULT_COSMETICS), saved) : structuredClone(DEFAULT_COSMETICS);
  }

  async saveCosmetics(c) { await this.set('cosmetics', c); }

  async addMatch(record) {
    const profile = await this.loadProfile();
    profile.matches.unshift(record);
    profile.matches = profile.matches.slice(0, 60);
    const hs = profile.heroStats[record.heroId] || { games: 0, wins: 0, kills: 0, deaths: 0, assists: 0 };
    hs.games++; hs.kills += record.kills; hs.deaths += record.deaths; hs.assists += record.assists;
    if (record.win) { hs.wins++; profile.wins++; } else profile.losses++;
    profile.heroStats[record.heroId] = hs;
    profile.kills += record.kills; profile.deaths += record.deaths; profile.assists += record.assists;
    profile.xp += record.win ? 160 : 90;
    profile.shards += record.shardsEarned || 0;
    while (profile.xp >= profile.level * 400) { profile.xp -= profile.level * 400; profile.level++; }
    await this.saveProfile(profile);
    return profile;
  }
}

export const storage = new Storage();
