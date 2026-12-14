// Главное меню BepDota: игра, герои, магазин косметики, PLUS, профиль, настройки.
import { HEROES, HERO_BY_ID, ATTR_COLOR, ATTR_RU, ROLE_RU, ROLES } from '../data/heroes.js';
import { SHOP_ITEMS, ITEM_BY_ID } from '../data/items.js';
import { SKINS, TITLES, SKIN_BY_ID, TITLE_BY_ID, AVATAR_COLORS, PLUS_QUESTS, paletteForHero } from '../data/cosmetics.js';
import { storage, DEFAULT_PROFILE, DEFAULT_COSMETICS } from '../core/storage.js';
import { RenderEngine } from '../core/engine.js';
import { MenuScene } from './menuScene.js';
import { HeroViewer } from './heroViewer.js';
import { SettingsPanel } from './settingsPanel.js';
import { heroPortrait, abilityIcon, itemIcon } from './icons.js';
import { el, esc, fmtTime, fmtNum, fmtClock, keyLabel, statLine } from './dom.js';

const TABS = [
  { id: 'play', label: 'Играть', icon: '⚔' },
  { id: 'heroes', label: 'Герои', icon: '✦' },
  { id: 'shop', label: 'Магазин', icon: '◈' },
  { id: 'plus', label: 'PLUS', icon: '★' },
  { id: 'profile', label: 'Профиль', icon: '☗' },
  { id: 'settings', label: 'Настройки', icon: '⚙' },
];

const ABILITY_KIND_RU = {
  nuke: 'Магический урон', projectile: 'Снаряд', skillshot: 'Линейный выстрел', aoe: 'Урон по области',
  nova: 'Волна урона', buff: 'Усиление', heal: 'Лечение', blink: 'Перемещение', summon: 'Призыв',
  passive: 'Пассивная', global: 'Глобальная', dot_area: 'Зона урона', chain: 'Цепная молния',
  meteor: 'Метеор', execute: 'Казнь', trap: 'Ловушка', shield: 'Барьер',
};

const DIFFICULTY_LABELS = { easy: 'Лёгкая', normal: 'Обычная', hard: 'Сложная', nightmare: 'Кошмар' };
const MODE_LABELS = { allpick: 'All Pick', turbo: 'Turbo' };

function winRate(stats) {
  if (!stats || !stats.games) return null;
  return Math.round((stats.wins / stats.games) * 100);
}

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export class MainMenu {
  constructor(app, opts) {
    this.app = app;
    this.settings = opts.settings;
    this.profile = opts.profile;
    this.cosmetics = opts.cosmetics;
    this.audio = opts.audio;
    this.onStart = opts.onStart || (() => {});
    this.onSettingsChanged = opts.onSettingsChanged || (() => {});
    this.onSaveProfile = opts.onSaveProfile || (() => {});
    this.onSaveCosmetics = opts.onSaveCosmetics || (() => {});
    this.tab = 'play';
    this.selectedHeroId = HERO_BY_ID.thundermaw ? 'thundermaw' : HEROES[0].id;
    this.playFilter = { attr: 'all', search: '' };
    this.galleryFilter = { attr: 'all', role: 'all', search: '' };
    this.shopCat = 'skins';
    this.viewer = null;
    this.settingsPanel = null;
    this.modalNode = null;
    this.selectedShopItem = null;
    this.build();
    this.engine = new RenderEngine(this.canvas, this.settings, { menu: true });
    this.scene = new MenuScene(this.engine);
    this.engine.start((dt, time) => this.scene.update(dt, time / 1000));
    this.audio?.startMusic('menu');
    this.setTab('play');
  }

  build() {
    const root = el('div', 'menu-root');
    root.innerHTML = `
      <canvas class="menu-canvas"></canvas>
      <div class="menu-shade"></div>
      <header class="menu-header">
        <div class="brand">
          <div class="brand-mark">B</div>
          <div class="brand-text"><b>BepDota</b><span>Арена легенд</span></div>
        </div>
        <nav class="menu-tabs">
          ${TABS.map(t => `<button class="menu-tab" data-tab="${t.id}"><i>${t.icon}</i><span>${t.label}</span></button>`).join('')}
        </nav>
        <div class="menu-actions">
          <button class="profile-chip" data-action="profileChip" title="Профиль">
            <span class="avatar" id="header-avatar"></span>
            <span class="profile-chip-text"><b id="header-name"></b><small id="header-level"></small></span>
          </button>
          <div class="shard-chip" title="Осколки"><i>◆</i><b id="header-shards"></b></div>
          <button class="icon-btn" data-action="sound" title="Звук">🔊</button>
          <button class="icon-btn" data-action="fullscreen" title="Полный экран">⛶</button>
        </div>
      </header>
      <main class="menu-content"></main>
      <footer class="menu-footer">
        <span>BepDota • процедурная MOBA</span>
        <span class="footer-hint">50 героев · 127 предметов · 5×5</span>
      </footer>
      <div class="modal-root"></div>
    `;
    this.root = root;
    this.app.appendChild(root);
    this.canvas = root.querySelector('.menu-canvas');
    this.content = root.querySelector('.menu-content');
    this.modalRoot = root.querySelector('.modal-root');
    this.header = root.querySelector('.menu-header');

    root.addEventListener('click', (e) => this.onClick(e));
    root.addEventListener('input', (e) => this.onInput(e));
    this.updateHeader();
  }

  updateHeader() {
    const p = this.profile;
    const level = p.level || 1;
    const color = AVATAR_COLORS[(p.avatarSeed || 0) % AVATAR_COLORS.length];
    const av = this.root?.querySelector('#header-avatar');
    if (av) {
      av.textContent = (p.name || 'Б').trim().charAt(0).toUpperCase();
      av.style.background = `radial-gradient(circle at 35% 30%, ${color}, #1a2330 75%)`;
    }
    const name = this.root?.querySelector('#header-name');
    if (name) name.textContent = p.name || 'Игрок';
    const lvl = this.root?.querySelector('#header-level');
    if (lvl) lvl.textContent = `Уровень ${level}`;
    const shards = this.root?.querySelector('#header-shards');
    if (shards) shards.textContent = fmtNum(p.shards || 0);
    const sound = this.root?.querySelector('[data-action="sound"]');
    if (sound) sound.textContent = (this.settings.audio.master || 0) <= 0.001 ? '🔇' : '🔊';
    for (const b of this.root?.querySelectorAll('.menu-tab') || []) b.classList.toggle('active', b.dataset.tab === this.tab);
  }

  setProfile(profile) {
    this.profile = profile;
    this.updateHeader();
    this.setTab(this.tab);
  }

  setSettings(settings) {
    this.settings = settings;
    this.engine?.applyQuality(settings);
    this.audio?.setVolumes(settings.audio);
    this.updateHeader();
  }

  setCosmetics(cosmetics) {
    this.cosmetics = cosmetics;
    this.setTab(this.tab);
  }

  setTab(tab) {
    if (!TABS.some(t => t.id === tab)) tab = 'play';
    this.tab = tab;
    this.closeModal();
    this.destroySettingsPanel();
    this.updateHeader();
    this.audio?.play('ui_tab');
    if (tab === 'play') this.renderPlay();
    else if (tab === 'heroes') this.renderHeroes();
    else if (tab === 'shop') this.renderShop();
    else if (tab === 'plus') this.renderPlus();
    else if (tab === 'profile') this.renderProfile();
    else if (tab === 'settings') this.renderSettings();
    this.content.scrollTop = 0;
  }

  onClick(e) {
    const tab = e.target.closest('[data-tab]');
    if (tab) { this.setTab(tab.dataset.tab); return; }
    const action = e.target.closest('[data-action]');
    if (action) this.handleAction(action.dataset.action, action, e);
  }

  handleAction(action, node, e) {
    switch (action) {
      case 'profileChip': this.setTab('profile'); break;
      case 'sound': this.toggleSound(); break;
      case 'fullscreen': this.toggleFullscreen(); break;
      case 'randomHero': this.randomHero(); break;
      case 'startMatch': this.startMatch(); break;
      case 'mode': this.settings.game.mode = node.dataset.mode; this.persistSettings(); this.setTab('play'); break;
      case 'team': this.settings.game.team = node.dataset.team; this.persistSettings(); this.setTab('play'); break;
      case 'difficulty': this.settings.game.difficulty = node.dataset.diff; this.persistSettings(); this.setTab('play'); break;
      case 'pickHero': this.selectHero(node.dataset.heroId, false); break;
      case 'openHero': this.openHeroModal(node.dataset.heroId); break;
      case 'closeModal': this.closeModal(); break;
      case 'selectFromModal': {
        const id = this.modalHeroId;
        this.closeModal();
        this.selectHero(id, true);
        break;
      }
      case 'buySkin': this.buySkin(node.dataset.skinId); break;
      case 'equipSkin': this.equipSkin(node.dataset.skinId, node.dataset.heroId); break;
      case 'buyTitle': this.buyTitle(node.dataset.titleId); break;
      case 'equipTitle': this.equipTitle(node.dataset.titleId); break;
      case 'shopCat': this.shopCat = node.dataset.cat; this.selectedShopItem = null; this.renderShop(); break;
      case 'claimQuest': this.claimQuest(node.dataset.quest); break;
      case 'claimDaily': this.claimDaily(); break;
      case 'claimLevel': this.claimLevel(node.dataset.level); break;
      case 'cycleAvatar': this.cycleAvatar(); break;
      case 'saveName': this.saveName(); break;
      case 'resetProfile': this.confirmReset(); break;
      case 'confirmReset': this.resetProfile(); break;
      case 'openSettingsModal': this.openSettingsModal(); break;
      case 'closeSettingsModal': this.destroySettingsPanel(); this.closeModal(); break;
      default: break;
    }
  }

  onInput(e) {
    const search = e.target.closest('[data-search]');
    if (search) {
      const key = search.dataset.search;
      this[key].search = search.value;
      if (key === 'playFilter') this.renderPlayGrid();
      else this.renderGalleryGrid();
      return;
    }
  }

  // ────────────────────────────── Играть ──────────────────────────────
  renderPlay() {
    const hero = HERO_BY_ID[this.selectedHeroId] || HEROES[0];
    const mode = this.settings.game.mode || 'allpick';
    const team = this.settings.game.team || 'radiant';
    const diff = this.settings.game.difficulty || 'normal';
    const stats = this.profile.heroStats?.[hero.id];
    const wr = winRate(stats);
    this.content.innerHTML = `
      <section class="screen play-screen">
        <div class="screen-head">
          <div>
            <div class="eyebrow">Подготовка к битве</div>
            <h1>Выбор героя</h1>
          </div>
          <div class="screen-head-actions">
            <button class="btn ghost" data-action="randomHero">Случайный герой</button>
            <button class="btn primary start-btn" data-action="startMatch">Начать матч</button>
          </div>
        </div>
        <div class="play-layout">
          <aside class="play-side">
            <div class="panel match-setup">
              <h3>Матч</h3>
              <div class="setup-group">
                <span class="setup-label">Режим</span>
                <div class="segmented">
                  <button class="${mode === 'allpick' ? 'active' : ''}" data-action="mode" data-mode="allpick">All Pick</button>
                  <button class="${mode === 'turbo' ? 'active' : ''}" data-action="mode" data-mode="turbo">Turbo</button>
                </div>
                <p class="muted small">${mode === 'turbo' ? 'Ускоренный фарм, быстрые волны и сниженное время возрождения.' : 'Классические правила: три линии, лес, Рошан и полный набор предметов.'}</p>
              </div>
              <div class="setup-group">
                <span class="setup-label">Сторона</span>
                <div class="segmented">
                  <button class="${team === 'radiant' ? 'active' : ''}" data-action="team" data-team="radiant">Свет</button>
                  <button class="${team === 'dire' ? 'active' : ''}" data-action="team" data-team="dire">Тьма</button>
                </div>
              </div>
              <div class="setup-group">
                <span class="setup-label">Сложность ботов</span>
                <div class="segmented wrap">
                  ${Object.entries(DIFFICULTY_LABELS).map(([id, label]) => `<button class="${diff === id ? 'active' : ''}" data-action="difficulty" data-diff="${id}">${label}</button>`).join('')}
                </div>
              </div>
              <div class="setup-info">
                <div><span>Формат</span><b>5 × 5</b></div>
                <div><span>Союзники</span><b>4 бота</b></div>
                <div><span>Цель</span><b>Древний врага</b></div>
              </div>
            </div>
            <div class="panel selected-hero">
              <div class="selected-portrait" style="--attr:${ATTR_COLOR[hero.attr]}">
                <img src="${heroPortrait(hero, paletteForHero(this.cosmetics, hero.id), 256)}" alt="${esc(hero.name)}">
                <span class="attr-tag">${ATTR_RU[hero.attr]}</span>
              </div>
              <div class="selected-name">
                <h2>${esc(hero.name)}</h2>
                <div class="subtitle">${esc(hero.title)}</div>
                <div class="role-tags">${hero.roles.map(r => `<span>${ROLE_RU[r] || r}</span>`).join('')}</div>
              </div>
              <div class="selected-stats">
                ${statLine('Урон', Math.round(hero.stats.dmg + hero.stats[hero.attr]))}
                ${statLine('Броня', hero.stats.armor.toFixed(1))}
                ${statLine('Скорость', hero.stats.speed)}
                ${statLine('Атака', hero.ranged ? 'Дальняя' : 'Ближняя')}
              </div>
              <div class="selected-abilities">
                ${hero.abilities.map((a, i) => `<div class="mini-ability" title="${esc(a.name)}"><img src="${abilityIcon(a, 72)}" alt=""><span>${['Q', 'W', 'E', 'R'][i]}</span></div>`).join('')}
              </div>
              <button class="btn ghost full" data-action="openHero" data-hero-id="${hero.id}">Открыть 3D-просмотр</button>
            </div>
            <div class="panel hero-record">
              <h3>Личная статистика</h3>
              ${wr == null ? '<p class="muted">Вы ещё не играли этим героем.</p>' : `
                <div class="record-row"><span>Побед</span><b>${stats.wins} / ${stats.games}</b></div>
                <div class="winrate-bar"><i style="width:${wr}%"></i></div>
                <div class="muted small">Винрейт ${wr}%</div>`}
              <div class="record-row"><span>Всего матчей</span><b>${this.profile.matches?.length || 0}</b></div>
              <div class="record-row"><span>Побед / поражений</span><b>${this.profile.wins || 0} / ${this.profile.losses || 0}</b></div>
            </div>
          </aside>
          <div class="play-main">
            <div class="filter-bar">
              <div class="filter-group">
                <button class="filter-btn ${this.playFilter.attr === 'all' ? 'active' : ''}" data-play-attr="all">Все</button>
                ${['str', 'agi', 'int'].map(a => `<button class="filter-btn ${this.playFilter.attr === a ? 'active' : ''}" data-play-attr="${a}" style="--attr:${ATTR_COLOR[a]}">${ATTR_RU[a]}</button>`).join('')}
              </div>
              <label class="search-field"><span>⌕</span><input data-search="playFilter" placeholder="Поиск героя…" value="${esc(this.playFilter.search)}"></label>
            </div>
            <div class="hero-grid" id="play-hero-grid"></div>
          </div>
        </div>
      </section>
    `;
    this.content.querySelectorAll('[data-play-attr]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.playFilter.attr = btn.dataset.playAttr;
        this.content.querySelectorAll('[data-play-attr]').forEach(b => b.classList.toggle('active', b === btn));
        this.renderPlayGrid();
      });
    });
    this.renderPlayGrid();
    this.content.querySelectorAll('[data-hero-card]').forEach(card => {
      card.addEventListener('dblclick', () => {
        this.selectHero(card.dataset.heroCard, false);
        this.startMatch();
      });
    });
  }

  playHeroes() {
    const f = this.playFilter;
    const q = f.search.trim().toLowerCase();
    return HEROES.filter(h => {
      if (f.attr !== 'all' && h.attr !== f.attr) return false;
      if (q && !(h.name.toLowerCase().includes(q) || h.title.toLowerCase().includes(q) || h.id.includes(q))) return false;
      return true;
    });
  }

  renderPlayGrid() {
    const grid = this.content.querySelector('#play-hero-grid');
    if (!grid) return;
    const list = this.playHeroes();
    if (!list.length) {
      grid.innerHTML = '<div class="empty-state">Герои не найдены. Измените фильтр.</div>';
      return;
    }
    grid.innerHTML = list.map(h => {
      const stats = this.profile.heroStats?.[h.id];
      const wr = winRate(stats);
      const selected = h.id === this.selectedHeroId;
      return `
        <button class="hero-card ${selected ? 'selected' : ''}" data-hero-card="${h.id}" data-action="pickHero" data-hero-id="${h.id}" style="--attr:${ATTR_COLOR[h.attr]}">
          <img src="${heroPortrait(h, paletteForHero(this.cosmetics, h.id), 160)}" alt="${esc(h.name)}" loading="lazy">
          <span class="hero-card-attr">${ATTR_RU[h.attr].slice(0, 3)}</span>
          <span class="hero-card-name">${esc(h.name)}</span>
          <span class="hero-card-meta">${h.roles.slice(0, 2).map(r => ROLE_RU[r] || r).join(' · ')}</span>
          ${wr != null ? `<span class="hero-card-wr">${wr}%</span>` : ''}
        </button>`;
    }).join('');
  }

  selectHero(id, switchTab = false) {
    if (!HERO_BY_ID[id]) return;
    this.selectedHeroId = id;
    this.audio?.play('ui_click');
    if (switchTab) {
      this.setTab('play');
      return;
    }
    this.renderPlay();
  }

  randomHero() {
    const pool = this.playHeroes().length ? this.playHeroes() : HEROES;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    this.selectedHeroId = pick.id;
    this.audio?.play('ui_tab');
    this.renderPlay();
  }

  startMatch() {
    const hero = HERO_BY_ID[this.selectedHeroId];
    if (!hero) return;
    this.audio?.unlock?.();
    this.audio?.play('ui_click');
    this.onStart({
      heroId: hero.id,
      mode: this.settings.game.mode || 'allpick',
      team: this.settings.game.team || 'radiant',
      difficulty: this.settings.game.difficulty || 'normal',
      playerName: this.profile.name || 'Игрок',
      settings: this.settings,
      profile: this.profile,
      cosmetics: this.cosmetics,
    });
  }

  // ────────────────────────────── Герои ──────────────────────────────
  renderHeroes() {
    this.content.innerHTML = `
      <section class="screen heroes-screen">
        <div class="screen-head">
          <div><div class="eyebrow">Бестиарий</div><h1>Все герои</h1></div>
          <div class="screen-head-actions">
            <button class="btn ghost" data-action="randomHero">Случайный герой</button>
          </div>
        </div>
        <div class="filter-bar">
          <div class="filter-group">
            <button class="filter-btn ${this.galleryFilter.attr === 'all' ? 'active' : ''}" data-gal-attr="all">Все</button>
            ${['str', 'agi', 'int'].map(a => `<button class="filter-btn ${this.galleryFilter.attr === a ? 'active' : ''}" data-gal-attr="${a}" style="--attr:${ATTR_COLOR[a]}">${ATTR_RU[a]}</button>`).join('')}
          </div>
          <select class="filter-select" data-gal-role>
            <option value="all">Любая роль</option>
            ${ROLES.map(r => `<option value="${r}" ${this.galleryFilter.role === r ? 'selected' : ''}>${ROLE_RU[r] || r}</option>`).join('')}
          </select>
          <label class="search-field"><span>⌕</span><input data-search="galleryFilter" placeholder="Поиск героя…" value="${esc(this.galleryFilter.search)}"></label>
        </div>
        <div class="hero-grid gallery" id="gallery-grid"></div>
      </section>
    `;
    this.content.querySelectorAll('[data-gal-attr]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.galleryFilter.attr = btn.dataset.galAttr;
        this.content.querySelectorAll('[data-gal-attr]').forEach(b => b.classList.toggle('active', b === btn));
        this.renderGalleryGrid();
      });
    });
    this.content.querySelector('[data-gal-role]')?.addEventListener('change', (e) => {
      this.galleryFilter.role = e.target.value;
      this.renderGalleryGrid();
    });
    this.renderGalleryGrid();
  }

  galleryHeroes() {
    const f = this.galleryFilter;
    const q = f.search.trim().toLowerCase();
    return HEROES.filter(h => {
      if (f.attr !== 'all' && h.attr !== f.attr) return false;
      if (f.role !== 'all' && !h.roles.includes(f.role)) return false;
      if (q && !(h.name.toLowerCase().includes(q) || h.title.toLowerCase().includes(q) || h.id.includes(q))) return false;
      return true;
    });
  }

  renderGalleryGrid() {
    const grid = this.content.querySelector('#gallery-grid');
    if (!grid) return;
    const list = this.galleryHeroes();
    if (!list.length) {
      grid.innerHTML = '<div class="empty-state">Ничего не найдено.</div>';
      return;
    }
    grid.innerHTML = list.map(h => `
      <button class="hero-card gallery-card" data-action="openHero" data-hero-id="${h.id}" style="--attr:${ATTR_COLOR[h.attr]}">
        <img src="${heroPortrait(h, paletteForHero(this.cosmetics, h.id), 160)}" alt="${esc(h.name)}" loading="lazy">
        <span class="hero-card-attr">${ATTR_RU[h.attr].slice(0, 3)}</span>
        <span class="hero-card-name">${esc(h.name)}</span>
        <span class="hero-card-meta">${h.roles.slice(0, 2).map(r => ROLE_RU[r] || r).join(' · ')}</span>
        <span class="gallery-hint">3D-просмотр</span>
      </button>`).join('');
  }

  openHeroModal(id) {
    const hero = HERO_BY_ID[id];
    if (!hero) return;
    this.modalHeroId = id;
    const stats = this.profile.heroStats?.[id];
    const wr = winRate(stats);
    const skin = SKIN_BY_ID[this.cosmetics.equipped?.[id]];
    const ownedSkins = SKINS.filter(s => this.isOwned(s.id));
    const html = `
      <div class="modal-backdrop" data-action="closeModal">
        <div class="modal hero-modal">
          <button class="icon-btn modal-close" data-action="closeModal" title="Закрыть">✕</button>
          <div class="hero-modal-view">
            <div class="viewer-shell">
              <canvas class="hero-viewer-canvas"></canvas>
              <div class="viewer-hint">Зажмите и потяните, чтобы вращать · колесо — зум</div>
              <div class="viewer-badge" style="--attr:${ATTR_COLOR[hero.attr]}">${ATTR_RU[hero.attr]}</div>
            </div>
            <div class="hero-modal-head">
              <div>
                <div class="eyebrow">${esc(hero.title)}</div>
                <h1>${esc(hero.name)}</h1>
                <div class="role-tags">${hero.roles.map(r => `<span>${ROLE_RU[r] || r}</span>`).join('')}</div>
              </div>
              <button class="btn primary" data-action="selectFromModal">Выбрать героя</button>
            </div>
            <p class="hero-lore">${esc(hero.lore)}</p>
            <div class="hero-stat-grid">
              ${heroStatBar('Сила', hero.stats.str, hero.stats.sg, '#ff7a6a', 40, 4)}
              ${heroStatBar('Ловкость', hero.stats.agi, hero.stats.ag, '#8fe08a', 40, 4)}
              ${heroStatBar('Интеллект', hero.stats.int, hero.stats.ig, '#8fc8ff', 40, 4)}
              ${heroStatBar('Урон', hero.stats.dmg, null, '#ffd28a', 80, 0)}
              ${heroStatBar('Броня', hero.stats.armor, null, '#d8c8a0', 15, 0)}
              ${heroStatBar('Скорость', hero.stats.speed, null, '#a8e0ff', 340, 0)}
            </div>
            ${wr != null ? `<div class="hero-modal-record">Ваш винрейт: <b>${wr}%</b> · ${stats.games} матчей</div>` : ''}
          </div>
          <aside class="hero-modal-side">
            <h3>Способности</h3>
            <div class="ability-list">
              ${hero.abilities.map((a, i) => `
                <div class="ability-row">
                  <img src="${abilityIcon(a, 84)}" alt="">
                  <div class="ability-row-info">
                    <div class="ability-row-head"><b>${esc(a.name)}</b><span>${['Q', 'W', 'E', 'R'][i]}</span></div>
                    <small>${esc(ABILITY_KIND_RU[a.kind] || a.kind)}${a.ult ? ' · Ультимейт' : ''}</small>
                    <p>${esc(a.flavor || '')}</p>
                  </div>
                </div>`).join('')}
            </div>
            <h3>Скины</h3>
            <div class="skin-strip">
              <button class="skin-mini ${!skin ? 'equipped' : ''}" data-action="equipSkin" data-skin-id="" data-hero-id="${hero.id}">
                <img src="${heroPortrait(hero, null, 96)}" alt="">
                <span>Базовый</span>
              </button>
              ${ownedSkins.map(s => `
                <button class="skin-mini ${skin?.id === s.id ? 'equipped' : ''}" data-action="equipSkin" data-skin-id="${s.id}" data-hero-id="${hero.id}">
                  <img src="${heroPortrait(hero, s.palette, 96)}" alt="">
                  <span>${esc(s.name)}</span>
                </button>`).join('')}
            </div>
            <p class="muted small">Скины покупаются в магазине косметики и применяются к любому герою.</p>
          </aside>
        </div>
      </div>`;
    this.showModal(html, 'hero-modal-wrap');
    const canvas = this.modalRoot.querySelector('.hero-viewer-canvas');
    if (canvas) {
      this.viewer = new HeroViewer(canvas);
      this.viewer.setHero(hero, skin?.palette || null);
    }
  }

  // ────────────────────────────── Магазин ──────────────────────────────
  renderShop() {
    const p = this.profile;
    const hero = HERO_BY_ID[this.selectedHeroId] || HEROES[0];
    const skins = SKINS.map(s => {
      const owned = this.isOwned(s.id);
      const equipped = this.cosmetics.equipped?.[hero.id] === s.id;
      return `
        <div class="shop-card skin-card ${equipped ? 'equipped' : ''}" style="--accent:${s.palette.secondary}">
          <div class="skin-preview">
            <img src="${heroPortrait(hero, s.palette, 190)}" alt="${esc(s.name)}" loading="lazy">
            <div class="skin-swatches">${Object.values(s.palette).slice(0, 5).map(c => `<i style="background:${c}"></i>`).join('')}</div>
            ${equipped ? '<span class="equipped-badge">Экипирован</span>' : owned ? '<span class="owned-badge">Куплен</span>' : ''}
          </div>
          <div class="shop-card-body">
            <div class="shop-card-title"><b>${esc(s.name)}</b><span>${esc(s.tag)}</span></div>
            <p>${esc(s.desc)}</p>
            <div class="shop-card-foot">
              ${owned
                ? `<button class="btn ${equipped ? 'ghost' : 'primary'} small" data-action="equipSkin" data-skin-id="${s.id}" data-hero-id="${hero.id}">${equipped ? 'Снять' : 'Экипировать'}</button>`
                : `<span class="price"><i>◆</i>${fmtNum(s.cost)}</span><button class="btn primary small" data-action="buySkin" data-skin-id="${s.id}" ${p.shards < s.cost ? 'disabled' : ''}>Купить</button>`}
            </div>
          </div>
        </div>`;
    }).join('');
    const titles = TITLES.map(t => {
      const owned = this.isOwned(t.id) || t.cost === 0;
      const equipped = (this.cosmetics.title || 'title_rookie') === t.id;
      return `
        <div class="shop-card title-card ${equipped ? 'equipped' : ''}">
          <div class="title-preview"><span>${esc(t.name)}</span></div>
          <div class="shop-card-body">
            <p>${esc(t.desc)}</p>
            <div class="shop-card-foot">
              ${owned
                ? `<button class="btn ${equipped ? 'ghost' : 'primary'} small" data-action="equipTitle" data-title-id="${t.id}">${equipped ? 'Снять' : 'Надеть'}</button>`
                : `<span class="price"><i>◆</i>${fmtNum(t.cost)}</span><button class="btn primary small" data-action="buyTitle" data-title-id="${t.id}" ${p.shards < t.cost ? 'disabled' : ''}>Купить</button>`}
            </div>
          </div>
        </div>`;
    }).join('');
    this.content.innerHTML = `
      <section class="screen shop-screen">
        <div class="screen-head">
          <div><div class="eyebrow">Сокровищница</div><h1>Магазин косметики</h1></div>
          <div class="shop-wallet">◆ <b>${fmtNum(p.shards)}</b> осколков</div>
        </div>
        <div class="shop-toolbar">
          <div class="segmented">
            <button class="${this.shopCat === 'skins' ? 'active' : ''}" data-action="shopCat" data-cat="skins">Скины</button>
            <button class="${this.shopCat === 'titles' ? 'active' : ''}" data-action="shopCat" data-cat="titles">Титулы</button>
          </div>
          <div class="shop-preview-hero">Примерка на: <button class="link-btn" data-action="openHero" data-hero-id="${hero.id}">${esc(hero.name)}</button></div>
        </div>
        <div class="shop-grid">${this.shopCat === 'skins' ? skins : titles}</div>
        <p class="shop-note">Осколки зарабатываются в матчах и заданиях PLUS. Косметика не влияет на баланс.</p>
      </section>
    `;
  }

  isOwned(id) {
    if (!id) return false;
    if (id.startsWith('title_')) return (this.cosmetics.unlocked || []).includes(id) || id === (this.cosmetics.title || 'title_rookie') || id === 'title_rookie';
    return (this.cosmetics.unlocked || []).includes(id);
  }

  buySkin(id) {
    const skin = SKIN_BY_ID[id];
    if (!skin) return;
    if (this.isOwned(id)) { this.equipSkin(id, this.selectedHeroId); return; }
    if (this.profile.shards < skin.cost) {
      this.audio?.play('error');
      this.toastMini('Не хватает осколков');
      return;
    }
    this.profile.shards -= skin.cost;
    this.cosmetics.unlocked = [...(this.cosmetics.unlocked || []), id];
    this.cosmetics.equipped = { ...(this.cosmetics.equipped || {}), [this.selectedHeroId]: id };
    this.persistProfile();
    this.persistCosmetics();
    this.audio?.play('coins');
    this.updateHeader();
    this.renderShop();
  }

  equipSkin(id, heroId) {
    if (id && !this.isOwned(id)) return;
    this.cosmetics.equipped = { ...(this.cosmetics.equipped || {}) };
    if (id) this.cosmetics.equipped[heroId] = id;
    else delete this.cosmetics.equipped[heroId];
    this.persistCosmetics();
    this.audio?.play('ui_click');
    this.updateHeader();
    if (this.modalRoot.querySelector('.hero-modal')) {
      const def = HERO_BY_ID[heroId];
      this.closeModal();
      this.openHeroModal(def.id);
    } else this.setTab(this.tab);
  }

  buyTitle(id) {
    const title = TITLE_BY_ID[id];
    if (!title) return;
    if (this.isOwned(id)) { this.equipTitle(id); return; }
    if (this.profile.shards < title.cost) {
      this.audio?.play('error');
      this.toastMini('Не хватает осколков');
      return;
    }
    this.profile.shards -= title.cost;
    this.cosmetics.unlocked = [...(this.cosmetics.unlocked || []), id];
    this.cosmetics.title = id;
    this.persistProfile();
    this.persistCosmetics();
    this.audio?.play('coins');
    this.updateHeader();
    this.renderShop();
  }

  equipTitle(id) {
    if (!this.isOwned(id)) return;
    this.cosmetics.title = this.cosmetics.title === id ? 'title_rookie' : id;
    this.persistCosmetics();
    this.audio?.play('ui_click');
    this.updateHeader();
    this.renderShop();
  }

  // ────────────────────────────── PLUS ──────────────────────────────
  ensurePlus() {
    const day = todayKey();
    if (!this.profile.plus || this.profile.plus.day !== day) {
      this.profile.plus = {
        day,
        claimed: [],
        daily: false,
        levelClaims: this.profile.plus?.levelClaims || [],
      };
      this.persistProfile();
    }
    if (!Array.isArray(this.profile.plus.levelClaims)) this.profile.plus.levelClaims = [];
    return this.profile.plus;
  }

  plusProgress() {
    const day = todayKey();
    const matches = (this.profile.matches || []).filter(m => {
      const d = new Date(m.date || 0);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` === day;
    });
    return {
      wins: matches.filter(m => m.win).length,
      kills: matches.reduce((s, m) => s + (m.kills || 0), 0),
      games: matches.length,
      matches,
    };
  }

  renderPlus() {
    const plus = this.ensurePlus();
    const progress = this.plusProgress();
    const level = this.profile.level || 1;
    const nextLevelXp = level * 400;
    const milestones = [2, 3, 5, 8, 12, 18];
    const rewards = milestones.map(lv => ({ lv, reward: 100 + lv * 30, claimed: plus.levelClaims.includes(lv), unlocked: level >= lv }));
    this.content.innerHTML = `
      <section class="screen plus-screen">
        <div class="plus-banner">
          <div class="plus-glow"></div>
          <div class="plus-banner-text">
            <div class="eyebrow">Программа лояльности</div>
            <h1>BepDota <span>PLUS</span></h1>
            <p>Бесплатный пропуск: играйте, выполняйте задания и получайте осколки для косметики.</p>
            <div class="plus-level">
              <div class="plus-level-badge">${level}</div>
              <div class="plus-level-info"><b>Уровень профиля ${level}</b><div class="xp-bar"><i style="width:${Math.round(((this.profile.xp || 0) / nextLevelXp) * 100)}%"></i></div><small>${this.profile.xp || 0} / ${nextLevelXp} XP</small></div>
            </div>
          </div>
          <div class="plus-badge-art">★</div>
        </div>
        <div class="plus-columns">
          <div class="panel">
            <h3>Ежедневные задания</h3>
            <p class="muted small">Обновляются каждый день. Прогресс считается по матчам за сегодня.</p>
            <div class="quest-list">
              ${PLUS_QUESTS.map(q => {
                const cur = Math.min(q.target, progress[q.field] || 0);
                const done = cur >= q.target;
                const claimed = plus.claimed.includes(q.id);
                return `<div class="quest ${claimed ? 'claimed' : ''}">
                  <div class="quest-top"><b>${esc(q.name)}</b><span class="quest-reward">◆ ${q.reward}</span></div>
                  <div class="quest-bar"><i style="width:${(cur / q.target) * 100}%"></i></div>
                  <div class="quest-foot"><span>${cur} / ${q.target}</span>
                    <button class="btn small ${done && !claimed ? 'primary' : 'ghost'}" data-action="claimQuest" data-quest="${q.id}" ${!done || claimed ? 'disabled' : ''}>${claimed ? 'Получено' : 'Забрать'}</button>
                  </div>
                </div>`;
              }).join('')}
            </div>
            <div class="daily-bonus ${plus.daily ? 'claimed' : ''}">
              <div><b>Ежедневный бонус</b><span>50 осколков за вход</span></div>
              <button class="btn small ${plus.daily ? 'ghost' : 'primary'}" data-action="claimDaily" ${plus.daily ? 'disabled' : ''}>${plus.daily ? 'Получено' : 'Забрать'}</button>
            </div>
          </div>
          <div class="panel">
            <h3>Награды за уровень</h3>
            <p class="muted small">Каждый рубеж можно забрать один раз.</p>
            <div class="milestone-list">
              ${rewards.map(r => `
                <div class="milestone ${r.claimed ? 'claimed' : ''}">
                  <div class="milestone-level">${r.lv}</div>
                  <div class="milestone-info"><b>Уровень ${r.lv}</b><span>◆ ${r.reward} осколков</span></div>
                  <button class="btn small ${r.unlocked && !r.claimed ? 'primary' : 'ghost'}" data-action="claimLevel" data-level="${r.lv}" ${!r.unlocked || r.claimed ? 'disabled' : ''}>${r.claimed ? 'Получено' : r.unlocked ? 'Забрать' : 'Закрыто'}</button>
                </div>`).join('')}
            </div>
            <div class="plus-tip">Совет: Turbo-матчи быстрее наполняют ежедневные задания.</div>
          </div>
        </div>
      </section>
    `;
  }

  claimQuest(id) {
    const quest = PLUS_QUESTS.find(q => q.id === id);
    if (!quest) return;
    const plus = this.ensurePlus();
    const progress = this.plusProgress();
    if ((progress[quest.field] || 0) < quest.target || plus.claimed.includes(id)) return;
    plus.claimed.push(id);
    this.profile.shards += quest.reward;
    this.persistProfile();
    this.audio?.play('coins');
    this.updateHeader();
    this.renderPlus();
  }

  claimDaily() {
    const plus = this.ensurePlus();
    if (plus.daily) return;
    plus.daily = true;
    this.profile.shards += 50;
    this.persistProfile();
    this.audio?.play('coins');
    this.updateHeader();
    this.renderPlus();
  }

  claimLevel(lv) {
    const plus = this.ensurePlus();
    lv = Number(lv);
    if (!Number.isFinite(lv) || (this.profile.level || 1) < lv || plus.levelClaims.includes(lv)) return;
    plus.levelClaims.push(lv);
    const reward = 100 + lv * 30;
    this.profile.shards += reward;
    this.persistProfile();
    this.audio?.play('coins');
    this.updateHeader();
    this.renderPlus();
  }

  // ────────────────────────────── Профиль ──────────────────────────────
  renderProfile() {
    const p = this.profile;
    const color = AVATAR_COLORS[(p.avatarSeed || 0) % AVATAR_COLORS.length];
    const title = TITLE_BY_ID[this.cosmetics.title] || TITLE_BY_ID.title_rookie;
    const totalGames = (p.wins || 0) + (p.losses || 0);
    const wr = totalGames ? Math.round(((p.wins || 0) / totalGames) * 100) : 0;
    const kda = p.deaths ? ((p.kills + p.assists) / p.deaths).toFixed(2) : (p.kills + p.assists).toFixed(2);
    const heroRows = Object.entries(p.heroStats || {})
      .map(([id, st]) => ({ id, ...st, wr: st.games ? Math.round((st.wins / st.games) * 100) : 0 }))
      .sort((a, b) => b.games - a.games)
      .slice(0, 6);
    const matches = (p.matches || []).slice(0, 14);
    this.content.innerHTML = `
      <section class="screen profile-screen">
        <div class="profile-hero panel">
          <div class="big-avatar" style="--accent:${color}">
            <span>${esc((p.name || 'Б').charAt(0).toUpperCase())}</span>
            <button class="avatar-edit" data-action="cycleAvatar" title="Сменить цвет">↻</button>
          </div>
          <div class="profile-identity">
            <div class="eyebrow">${esc(title.name)}</div>
            <h1>${esc(p.name || 'Безымянный')}</h1>
            <div class="profile-tags"><span>Уровень ${p.level || 1}</span><span>${fmtNum(p.shards)} ◆</span><span>${totalGames} матчей</span></div>
            <div class="name-edit">
              <input type="text" maxlength="18" value="${esc(p.name || '')}" data-name-input placeholder="Ваше имя">
              <button class="btn small primary" data-action="saveName">Сохранить</button>
            </div>
          </div>
          <div class="profile-level-box">
            <div class="level-ring">${p.level || 1}</div>
            <div class="xp-bar"><i style="width:${Math.round(((p.xp || 0) / ((p.level || 1) * 400)) * 100)}%"></i></div>
            <small>${p.xp || 0} / ${(p.level || 1) * 400} XP</small>
          </div>
        </div>
        <div class="stat-cards">
          <div class="stat-card"><span>Победы</span><b>${p.wins || 0}</b><small>${wr}% винрейт</small></div>
          <div class="stat-card"><span>Поражения</span><b>${p.losses || 0}</b><small>всего ${totalGames}</small></div>
          <div class="stat-card"><span>Убийства</span><b>${fmtNum(p.kills || 0)}</b><small>смертей ${fmtNum(p.deaths || 0)}</small></div>
          <div class="stat-card"><span>Помощь</span><b>${fmtNum(p.assists || 0)}</b><small>KDA ${kda}</small></div>
        </div>
        <div class="profile-columns">
          <div class="panel">
            <h3>История матчей</h3>
            <div class="history-list">
              ${matches.length ? matches.map(m => {
                const h = HERO_BY_ID[m.heroId];
                return `<div class="history-row ${m.win ? 'win' : 'loss'}">
                  <img src="${h ? heroPortrait(h, paletteForHero(this.cosmetics, h.id), 64) : ''}" alt="">
                  <div class="history-main"><b>${h ? esc(h.name) : 'Неизвестный герой'}</b><span>${MODE_LABELS[m.mode] || m.mode || 'All Pick'} · ${DIFFICULTY_LABELS[m.difficulty] || m.difficulty || ''} · ${fmtClock(m.date)}</span></div>
                  <div class="history-kda">${m.kills || 0}/${m.deaths || 0}/${m.assists || 0}</div>
                  <div class="history-time">${fmtTime(m.duration || 0)}</div>
                  <div class="history-result">${m.win ? 'Победа' : 'Поражение'}</div>
                </div>`;
              }).join('') : '<div class="empty-state">Сыграйте первый матч, чтобы увидеть историю.</div>'}
            </div>
          </div>
          <div class="panel">
            <h3>Лучшие герои</h3>
            <div class="hero-stat-list">
              ${heroRows.length ? heroRows.map(h => {
                const def = HERO_BY_ID[h.id];
                return `<button class="hero-stat-row" data-action="openHero" data-hero-id="${h.id}">
                  <img src="${def ? heroPortrait(def, paletteForHero(this.cosmetics, def.id), 64) : ''}" alt="">
                  <div><b>${def ? esc(def.name) : esc(h.id)}</b><span>${h.games} матчей · ${h.wr}%</span></div>
                  <div class="mini-wr"><i style="width:${h.wr}%"></i></div>
                </button>`;
              }).join('') : '<div class="empty-state">Статистика появится после матчей.</div>'}
            </div>
            <div class="profile-danger">
              <button class="btn ghost danger" data-action="resetProfile">Сбросить прогресс</button>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  cycleAvatar() {
    this.profile.avatarSeed = ((this.profile.avatarSeed || 0) + 1) % AVATAR_COLORS.length;
    this.persistProfile();
    this.audio?.play('ui_tab');
    this.updateHeader();
    this.renderProfile();
  }

  saveName() {
    const input = this.content.querySelector('[data-name-input]');
    if (!input) return;
    const name = input.value.trim().slice(0, 18);
    if (!name) { this.toastMini('Имя не может быть пустым'); return; }
    this.profile.name = name;
    this.persistProfile();
    this.updateHeader();
    this.renderProfile();
    this.audio?.play('ui_click');
  }

  confirmReset() {
    this.showModal(`
      <div class="modal-backdrop" data-action="closeModal">
        <div class="modal confirm-modal">
          <h2>Сбросить прогресс?</h2>
          <p>Будут удалены статистика, история матчей, осколки и разблокированная косметика. Это действие нельзя отменить.</p>
          <div class="modal-actions">
            <button class="btn ghost" data-action="closeModal">Отмена</button>
            <button class="btn danger" data-action="confirmReset">Сбросить всё</button>
          </div>
        </div>
      </div>`, 'confirm-wrap');
  }

  resetProfile() {
    this.profile = structuredClone(DEFAULT_PROFILE);
    this.cosmetics = structuredClone(DEFAULT_COSMETICS);
    this.cosmetics.unlocked = ['title_rookie'];
    this.cosmetics.title = 'title_rookie';
    storage.saveProfile(this.profile).catch(() => {});
    storage.saveCosmetics(this.cosmetics).catch(() => {});
    this.closeModal();
    this.updateHeader();
    this.setTab('profile');
    this.audio?.play('ui_back');
  }

  // ────────────────────────────── Настройки ──────────────────────────────
  renderSettings() {
    this.destroySettingsPanel();
    this.content.innerHTML = `<section class="screen settings-screen"><div class="settings-host"></div></section>`;
    const host = this.content.querySelector('.settings-host');
    this.settingsPanel = new SettingsPanel({
      settings: this.settings,
      audio: this.audio,
      onChange: (settings) => {
        this.persistSettings();
        this.engine?.applyQuality(settings);
      },
    });
    host.appendChild(this.settingsPanel.root);
  }

  openSettingsModal() {
    if (this.settingsPanel) return;
    const wrap = el('div', 'modal-backdrop settings-modal-wrap', '');
    wrap.addEventListener('click', (e) => {
      if (e.target === wrap) {
        this.destroySettingsPanel();
        wrap.remove();
        this.closeModal();
      }
    });
    const modal = el('div', 'modal settings-modal');
    wrap.appendChild(modal);
    this.modalRoot.appendChild(wrap);
    this.settingsPanel = new SettingsPanel({
      settings: this.settings,
      audio: this.audio,
      compact: true,
      onClose: () => { this.destroySettingsPanel(); wrap.remove(); },
      onChange: (settings) => {
        this.persistSettings();
        this.engine?.applyQuality(settings);
      },
    });
    modal.appendChild(this.settingsPanel.root);
    this.modalNode = wrap;
  }

  destroySettingsPanel() {
    if (this.settingsPanel) {
      this.settingsPanel.destroy();
      this.settingsPanel.root?.remove();
      this.settingsPanel = null;
    }
  }

  // ────────────────────────────── Модальные окна ──────────────────────────────
  showModal(html, className = '') {
    this.closeModal();
    const wrap = el('div', `modal-layer ${className}`);
    wrap.innerHTML = html;
    this.modalRoot.appendChild(wrap);
    wrap.addEventListener('click', (e) => {
      e.stopPropagation();
      const backdrop = wrap.querySelector('.modal-backdrop');
      if (e.target === backdrop) { this.closeModal(); return; }
      const action = e.target.closest('[data-action]');
      if (!action) return;
      const name = action.dataset.action;
      if (name === 'closeModal') { this.closeModal(); return; }
      this.handleAction(name, action, e);
    });
    this.modalNode = wrap;
    document.body.classList.add('modal-open');
  }

  closeModal() {
    if (this.viewer) { this.viewer.dispose(); this.viewer = null; }
    if (this.settingsPanel && this.modalRoot?.querySelector('.settings-modal')) this.destroySettingsPanel();
    this.modalRoot?.querySelectorAll('.modal-layer').forEach(n => n.remove());
    this.modalRoot?.replaceChildren();
    this.modalNode = null;
    this.modalHeroId = null;
    document.body.classList.remove('modal-open');
  }

  toastMini(text) {
    let t = this.root.querySelector('.menu-toast');
    if (!t) {
      t = el('div', 'menu-toast');
      this.root.appendChild(t);
    }
    t.textContent = text;
    t.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => t.classList.remove('show'), 1800);
  }

  toggleSound() {
    const off = (this.settings.audio.master || 0) > 0.001;
    this.settings.audio.master = off ? 0 : 0.8;
    this.audio?.setVolumes(this.settings.audio);
    this.audio?.play('ui_click');
    this.persistSettings();
    this.updateHeader();
  }

  async toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch (e) {
      this.toastMini('Полноэкранный режим недоступен');
    }
    this.audio?.play('ui_click');
  }

  persistSettings() {
    this.onSettingsChanged(this.settings);
    storage.set('settings', this.settings).catch(() => {});
  }

  persistProfile() {
    this.onSaveProfile(this.profile);
    storage.saveProfile(this.profile).catch(() => {});
  }

  persistCosmetics() {
    this.onSaveCosmetics(this.cosmetics);
    storage.saveCosmetics(this.cosmetics).catch(() => {});
  }

  dispose() {
    this.closeModal();
    this.destroySettingsPanel();
    this.engine?.stop();
    this.engine?.composer?.dispose?.();
    this.engine?.renderer?.dispose?.();
    this.engine?.scene?.clear?.();
    this.root?.remove();
  }
}

function heroStatBar(label, value, growth, color, max, decimals) {
  const shown = decimals ? Number(value).toFixed(decimals) : Math.round(value);
  const pct = Math.max(4, Math.min(100, (value / max) * 100));
  return `<div class="hero-stat">
    <div class="hero-stat-label"><span>${esc(label)}</span><b>${shown}${growth ? ` <small>+${growth}</small>` : ''}</b></div>
    <div class="hero-stat-bar"><i style="width:${pct}%;background:${color}"></i></div>
  </div>`;
}
