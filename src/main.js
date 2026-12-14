// Точка входа BepDota: загрузка данных, меню, запуск матчей.
import './style.css';
import { storage } from './core/storage.js';
import { AudioEngine } from './core/audio.js';
import { RenderEngine } from './core/engine.js';
import { MainMenu } from './ui/menu.js';
import { GameHUD } from './ui/hud.js';
import { Game } from './game/game.js';
import { clearMaterialCache } from './core/textures.js';

const app = document.getElementById('app');
const boot = document.getElementById('boot');
const bootText = boot?.querySelector('.boot-status');
const bootBar = boot?.querySelector('.boot-bar i');

function bootStatus(text, pct) {
  if (bootText) bootText.textContent = text;
  if (bootBar && pct != null) bootBar.style.width = `${pct}%`;
}

async function main() {
  bootStatus('Пробуждение арены…', 12);
  await storage.init();
  bootStatus('Загрузка профиля…', 30);
  const [settings, profile, cosmetics] = await Promise.all([
    storage.loadSettings(),
    storage.loadProfile(),
    storage.loadCosmetics(),
  ]);
  normalizeCosmetics(cosmetics);
  if (!profile.name || profile.name === 'Безымянный') profile.name = profile.name || 'Игрок';
  const debugParams = new URLSearchParams(location.search);
  const debugQuality = debugParams.get('quality');
  if (debugQuality) {
    settings.graphics.preset = debugQuality;
    settings.graphics.shadows = debugQuality === 'verylow' ? 'off' : debugQuality;
    settings.graphics.postfx = !['verylow', 'low', 'medium'].includes(debugQuality);
  }
  bootStatus('Настройка звука…', 46);
  const audio = new AudioEngine(settings);
  audio.setVolumes(settings.audio);
  const state = {
    settings, profile, cosmetics, audio,
    menu: null,
    game: null,
    hud: null,
    engine: null,
    lastConfig: null,
    returning: false,
  };

  const saveSettings = (s) => {
    storage.set('settings', s).catch(e => console.warn('settings save', e));
  };
  const saveProfile = (p) => {
    storage.saveProfile(p).catch(e => console.warn('profile save', e));
  };
  const saveCosmetics = (c) => {
    storage.saveCosmetics(c).catch(e => console.warn('cosmetics save', e));
  };

  function teardownEngine() {
    const engine = state.engine;
    if (!engine) return;
    try { engine.stop(); } catch { /* noop */ }
    try { engine.composer?.dispose?.(); } catch { /* noop */ }
    try { engine.renderer?.dispose?.(); } catch { /* noop */ }
    try { engine.scene?.clear?.(); } catch { /* noop */ }
    state.engine = null;
  }

  function cleanupMatchDom() {
    state.hud?.dispose?.();
    state.hud = null;
    state.game?.dispose?.();
    state.game = null;
    app.querySelectorAll('.hud, #game-canvas').forEach(n => n.remove());
    app.classList.remove('in-match');
  }

  async function showMenu() {
    if (state.returning) return;
    state.returning = true;
    cleanupMatchDom();
    teardownEngine();
    clearMaterialCache();
    app.replaceChildren();
    app.classList.remove('in-match');
    boot?.classList.remove('hidden');
    bootStatus('Возвращение на арену…', 70);
    try {
      state.profile = await storage.loadProfile();
      state.cosmetics = await storage.loadCosmetics();
      normalizeCosmetics(state.cosmetics);
    } catch (e) {
      console.warn('profile reload', e);
    }
    audio.stopMusic();
    bootStatus('Открытие портала…', 85);
    state.menu = new MainMenu(app, {
      settings: state.settings,
      profile: state.profile,
      cosmetics: state.cosmetics,
      audio,
      onStart: (config) => {
        saveSettings(state.settings);
        startMatch(config).catch(err => showFatal(err));
      },
      onSettingsChanged: (s) => {
        state.settings = s;
        saveSettings(s);
      },
      onSaveProfile: (p) => { state.profile = p; saveProfile(p); },
      onSaveCosmetics: (c) => { state.cosmetics = c; saveCosmetics(c); },
    });
    state.returning = false;
    audio.startMusic('menu');
    bootStatus('Готово', 100);
    setTimeout(() => boot?.classList.add('hidden'), 260);
  }

  async function startMatch(config) {
    if (config.settings) state.settings = config.settings;
    state.menu?.dispose();
    state.menu = null;
    app.replaceChildren();
    app.classList.add('in-match');
    clearMaterialCache();
    boot?.classList.remove('hidden');
    bootStatus('Сборка карты…', 35);

    const canvas = document.createElement('canvas');
    canvas.id = 'game-canvas';
    app.appendChild(canvas);
    const engine = new RenderEngine(canvas, state.settings, { menu: false });
    state.engine = engine;
    bootStatus('Расстановка героев…', 62);

    const gameConfig = {
      heroId: config.heroId,
      mode: config.mode || 'allpick',
      team: config.team || 'radiant',
      difficulty: config.difficulty || 'normal',
      playerName: config.playerName || state.profile.name,
      cosmetics: config.cosmetics || state.cosmetics,
    };
    const game = new Game({
      engine,
      settings: state.settings,
      audio,
      config: gameConfig,
      cosmetics: gameConfig.cosmetics,
      onExit: () => showMenu().catch(err => showFatal(err)),
    });
    state.game = game;
    game.onExit = () => showMenu().catch(err => showFatal(err));

    const hud = new GameHUD(game, {
      root: app,
      onExit: () => showMenu().catch(err => showFatal(err)),
      onRestart: () => {
        const cfg = { ...gameConfig, settings: state.settings };
        restartMatch(cfg).catch(err => showFatal(err));
      },
      onSettingsChanged: (s) => {
        state.settings = s;
        saveSettings(s);
      },
    });
    state.hud = hud;
    state.lastConfig = gameConfig;

    try {
      game.init();
    } catch (e) {
      console.error(e);
      showFatal(e);
      return;
    }
    bootStatus('Бой начинается', 100);
    setTimeout(() => boot?.classList.add('hidden'), 200);

    window.__BEPDOTA__ = { game, hud, engine, state, audio };
    if (debugParams.has('norender')) {
      window.__BEPDOTA__.manualUpdate = (dt = 0.016, steps = 1) => {
        const t0 = performance.now();
        for (let i = 0; i < steps; i++) game.update(dt, performance.now());
        return performance.now() - t0;
      };
      return;
    }
    engine.start((dt) => {
      game.update(dt, performance.now());
      if (game.playerHero) {
        audio.setListener({ x: game.camera?.x ?? game.playerHero.x, z: game.camera?.z ?? game.playerHero.z });
      }
      if (game.time > 0) {
        try { engine.setTimeOfDay((game.time / 900 + 0.0) % 1); } catch { /* noop */ }
      }
    });
  }

  async function restartMatch(config) {
    cleanupMatchDom();
    teardownEngine();
    app.replaceChildren();
    app.classList.remove('in-match');
    await startMatch({ ...config, cosmetics: state.cosmetics });
  }

  function normalizeCosmetics(c) {
    if (!Array.isArray(c.unlocked)) c.unlocked = [];
    if (!c.unlocked.includes('title_rookie')) c.unlocked.push('title_rookie');
    if (!c.title) c.title = 'title_rookie';
    if (!c.equipped) c.equipped = {};
  }

  function showFatal(err) {
    console.error(err);
    boot?.classList.remove('hidden');
    boot.innerHTML = `
      <div class="boot-logo">BepDota</div>
      <div class="boot-fatal">
        <h2>Не удалось запустить матч</h2>
        <p>${String(err?.message || err).replace(/[<>]/g, '')}</p>
        <p class="muted">Попробуйте обновить страницу. Если ошибка повторяется, включите более низкий графический пресет.</p>
        <button class="btn primary" onclick="location.reload()">Перезагрузить</button>
      </div>`;
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.game && state.game.state === 'playing' && !state.game.paused) {
      state.hud?.togglePauseMenu(true);
    }
  });

  window.addEventListener('error', (e) => {
    if (!state.game) console.warn('Ошибка страницы:', e.message);
  });

  await showMenu();
}

main().catch(err => {
  console.error(err);
  if (boot) {
    boot.classList.remove('hidden');
    boot.innerHTML = `<div class="boot-logo">BepDota</div><div class="boot-fatal"><h2>Ошибка загрузки</h2><p>${String(err?.message || err)}</p><button class="btn primary" onclick="location.reload()">Перезагрузить</button></div>`;
  }
});
