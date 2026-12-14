// Игровой интерфейс: HUD, миникарта, магазин, счёт, чат, пауза, настройки, мобильное управление.
import * as THREE from 'three';
import { HERO_BY_ID, ATTR_RU, ATTR_COLOR, ROLE_RU } from '../data/heroes.js';
import { ITEM_BY_ID } from '../data/items.js';
import { SHOP_ITEMS } from '../data/items.js';
import { SHOP_CATEGORIES, recommendBuild } from '../game/shop.js';
import { abilityIcon, itemIcon, heroPortrait } from './icons.js';
import { SettingsPanel } from './settingsPanel.js';
import { el, esc, fmtTime, fmtNum, keyLabel } from './dom.js';

const MODE_RU = { allpick: 'All Pick', turbo: 'Turbo' };
const TEAM_RU = { radiant: 'Свет', dire: 'Тьма' };
const STAT_LABELS = {
  str: 'Сила', agi: 'Ловкость', int: 'Интеллект', hp: 'Здоровье', mana: 'Мана',
  damage: 'Урон', armor: 'Броня', attackSpeed: 'Скорость атаки', moveSpeed: 'Скорость передвижения',
  hpRegen: 'Регенерация HP', manaRegen: 'Регенерация маны', magicResist: 'Сопротивление магии',
  evasion: 'Уклонение', lifesteal: 'Кража жизни', spellAmp: 'Усиление магии', critChance: 'Шанс крита',
  cdr: 'Сокращение перезарядки', statusResist: 'Сопротивление статусам', thorns: 'Шипы',
  cleave: 'Рассечение', block: 'Блок урона', spellBlock: 'Блок магии', attackRange: 'Дальность атаки',
  vision: 'Обзор', extraGold: 'Доп. золото', spellLifesteal: 'Кража жизни от магии', manaBreak: 'Сжигание маны',
  ultCdr: 'Сокращение перезарядки ультимейта',
};
const PASSIVE_LABELS = {
  critChance: 'Крит', critMult: 'Множитель крита', cleave: 'Рассечение', bashChance: 'Оглушение при ударе',
  bashDur: 'Длительность оглушения', bashDmg: 'Урон оглушения', slowOnHit: 'Замедление при ударе',
  armorBreakOnHit: 'Снижение брони при ударе', chainLightning: 'Цепная молния', trueStrike: 'Точный удар',
  treeChop: 'Срубание деревьев', block: 'Блок', spellBlock: 'Блок магии',
};

export class GameHUD {
  constructor(game, opts = {}) {
    this.game = game;
    this.root = opts.root || document.getElementById('app');
    this.onExit = opts.onExit || (() => {});
    this.onRestart = opts.onRestart || (() => {});
    this.onSettingsChanged = opts.onSettingsChanged || (() => {});
    this.settings = game.settings;
    this.acc = 0;
    this.minimapAcc = 0;
    this.barsAcc = 0;
    this.shopOpen = false;
    this.shopCat = 'consumable';
    this.shopSearch = '';
    this.selectedShopItem = 'tango';
    this.scoreboardOpen = false;
    this.chatOpen = false;
    this.itemPopoverSlot = -1;
    this.killTimers = [];
    this.chatLines = [];
    this.settingsPanel = null;
    this.abilityEls = [];
    this.itemEls = [];
    this.worldBars = [];
    this._cache = {};
    this._vec = new THREE.Vector3();
    this.isTouch = window.matchMedia?.('(pointer: coarse)')?.matches || 'ontouchstart' in window;
    this.build();
    game.attachUI(this);
    this._hudKeys = (e) => this.onGlobalKey(e);
    window.addEventListener('keydown', this._hudKeys, true);
  }

  build() {
    const root = el('div', `hud ${this.isTouch ? 'touch' : 'desktop'}`);
    root.style.setProperty('--ui-scale', this.settings.graphics?.uiScale || 1);
    root.innerHTML = `
      <div class="hud-vignette"></div>
      <header class="hud-top">
        <div class="hud-score radiant">
          <span class="team-label">Свет</span>
          <b data-score="radiant">0</b>
          <span class="objective-count" data-towers="radiant"></span>
        </div>
        <div class="hud-clock">
          <b data-field="clock">00:00</b>
          <span data-field="mode">All Pick</span>
          <span class="fps" data-field="fps"></span>
        </div>
        <div class="hud-score dire">
          <span class="objective-count" data-towers="dire"></span>
          <b data-score="dire">0</b>
          <span class="team-label">Тьма</span>
        </div>
        <div class="hud-top-actions">
          <button class="hud-icon-btn" data-hud="shop" title="Магазин (B)">🛒</button>
          <button class="hud-icon-btn" data-hud="score" title="Таблица счёта (Tab)">☰</button>
          <button class="hud-icon-btn" data-hud="pause" title="Пауза (Esc)">⏸</button>
        </div>
      </header>

      <div class="kill-feed"></div>
      <div class="announce-stack"></div>
      <div class="toast-stack"></div>
      <div class="cast-hint hidden"></div>
      <div class="channel-wrap hidden"><div class="channel-label">Телепортация</div><div class="channel-track"><i></i></div></div>
      <div class="world-bars"></div>

      <div class="hud-minimap">
        <div class="minimap-frame">
          <canvas class="minimap-canvas" width="440" height="440"></canvas>
          <div class="minimap-label">Карта</div>
        </div>
        <div class="minimap-buttons">
          <button class="hud-icon-btn small" data-hud="chat" title="Чат (Enter)">💬</button>
          <button class="hud-icon-btn small" data-hud="fullscreen" title="Полный экран">⛶</button>
        </div>
      </div>

      <footer class="hud-bottom">
        <div class="hero-panel">
          <div class="hero-portrait-wrap">
            <img class="hero-portrait" src="" alt="">
            <div class="hero-level"><b data-field="level">1</b></div>
            <div class="respawn-overlay hidden"><b data-field="respawn">0</b><span>возрождение</span></div>
          </div>
          <div class="hero-bars">
            <div class="hero-name-row"><b data-field="heroName">Герой</b><span data-field="heroTitle"></span></div>
            <div class="bar hp-bar"><i data-bar="hp"></i><span data-field="hpText">0 / 0</span></div>
            <div class="bar mana-bar"><i data-bar="mana"></i><span data-field="manaText">0 / 0</span></div>
            <div class="bar xp-bar"><i data-bar="xp"></i><span data-field="xpText">Уровень 1</span></div>
            <div class="hero-mini-stats">
              <span title="Урон">⚔ <b data-field="damage">0</b></span>
              <span title="Броня">🛡 <b data-field="armor">0</b></span>
              <span title="Скорость">👟 <b data-field="speed">0</b></span>
            </div>
          </div>
          <div class="hero-gold">
            <div class="gold-line">◆ <b data-field="gold">0</b></div>
            <div class="gold-sub"><span data-field="gpm">GPM 0</span><span data-field="lasthits">LH 0</span></div>
            <button class="buy-btn" data-hud="shop">Магазин <kbd>B</kbd></button>
          </div>
        </div>

        <div class="ability-inventory">
          <div class="ability-bar"></div>
          <div class="inventory-bar">
            <div class="inventory-slots"></div>
            <div class="quick-actions">
              <button class="hud-icon-btn small" data-hud="quickbuy" title="Быстрая покупка (G)">$</button>
              <button class="hud-icon-btn small" data-hud="attack" title="Атака по площади (A)">⚔</button>
              <button class="hud-icon-btn small" data-hud="stop" title="Стоп (S)">■</button>
            </div>
          </div>
        </div>
      </footer>

      <div class="item-popover hidden"></div>

      <div class="hud-shop hidden">
        <div class="shop-head">
          <div><div class="eyebrow">Торговец</div><h2>Магазин</h2></div>
          <div class="shop-head-right"><div class="shop-wallet">◆ <b data-shop="gold">0</b></div><button class="icon-btn" data-hud="closeShop">✕</button></div>
        </div>
        <div class="shop-near hidden" data-shop="near">Вы далеко от магазина. Подойдите к базе или тайному магазину.</div>
        <div class="shop-layout">
          <div class="shop-cats">
            ${SHOP_CATEGORIES.filter(c => c.id !== 'neutral').map(c => `<button class="shop-cat ${c.id === this.shopCat ? 'active' : ''}" data-shop-cat="${c.id}">${c.name}</button>`).join('')}
            <div class="shop-recommend">
              <h4>Рекомендации</h4>
              <div class="recommend-list" data-shop="recommend"></div>
              <button class="btn small ghost full" data-hud="quickbuy">Купить следующее</button>
            </div>
          </div>
          <div class="shop-main">
            <label class="search-field shop-search"><span>⌕</span><input data-shop-search placeholder="Поиск предмета…" value=""></label>
            <div class="shop-grid-hud" data-shop="grid"></div>
          </div>
          <aside class="shop-detail" data-shop="detail"></aside>
        </div>
      </div>

      <div class="hud-scoreboard hidden">
        <div class="scoreboard-card">
          <div class="scoreboard-head"><div><div class="eyebrow">Ход матча</div><h2>Таблица счёта</h2></div><button class="icon-btn" data-hud="score">✕</button></div>
          <div class="scoreboard-body" data-scoreboard></div>
        </div>
      </div>

      <div class="chat-wrap">
        <div class="chat-log"></div>
        <form class="chat-form hidden">
          <input type="text" maxlength="140" placeholder="Сообщение команде…" autocomplete="off">
          <button type="submit" class="btn small primary">➤</button>
        </form>
      </div>

      <div class="hud-pause hidden">
        <div class="pause-card">
          <div class="eyebrow">Передышка</div>
          <h2>Пауза</h2>
          <div class="pause-buttons">
            <button class="btn primary" data-hud="resume">Продолжить</button>
            <button class="btn ghost" data-hud="settings">Настройки</button>
            <button class="btn ghost danger" data-hud="forfeit">Сдаться</button>
            <button class="btn ghost" data-hud="leave">Выйти в меню</button>
          </div>
          <div class="pause-hint">Матч приостановлен. Боты и таймеры ждут вашего возвращения.</div>
        </div>
      </div>

      <div class="hud-settings hidden"><div class="hud-settings-card"></div></div>

      <div class="hud-end hidden">
        <div class="end-card" data-end="card"></div>
      </div>

      <div class="mobile-controls">
        <div class="joystick"><div class="joystick-stick"></div></div>
        <div class="mobile-buttons">
          <button class="mbtn attack" data-hud="attack">⚔</button>
          ${[0, 1, 2, 3].map(i => `<button class="mbtn ability" data-mobile-ability="${i}"><span>${['Q', 'W', 'E', 'R'][i]}</span><i class="mcd"></i></button>`).join('')}
          <button class="mbtn item" data-mobile-item="0"><span>1</span><i class="mcd"></i></button>
          <button class="mbtn item" data-mobile-item="1"><span>2</span><i class="mcd"></i></button>
          <button class="mbtn shop" data-hud="shop">🛒</button>
          <button class="mbtn chat" data-hud="chat">💬</button>
        </div>
      </div>

      <div class="confirm-layer hidden"><div class="confirm-card"><h3 data-confirm="title"></h3><p data-confirm="text"></p><div class="confirm-actions"><button class="btn ghost" data-confirm="no">Отмена</button><button class="btn danger" data-confirm="yes">Подтвердить</button></div></div></div>
    `;
    this.root.appendChild(root);
    this.node = root;
    this.minimap = root.querySelector('.minimap-canvas');
    this.minimapCtx = this.minimap.getContext('2d');
    this.minimapSize = this.minimap.width;
    this.worldBarsRoot = root.querySelector('.world-bars');

    root.addEventListener('click', (e) => this.onClick(e));
    root.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    this.bindMinimap();
    this.bindMobile();
    this.bindChat();
    this.bindConfirm();
  }

  // ───────────────────────────── Bindings ─────────────────────────────
  onClick(e) {
    const hud = e.target.closest('[data-hud]');
    if (hud) {
      const action = hud.dataset.hud;
      if (action === 'shop') this.toggleShop();
      else if (action === 'closeShop') this.toggleShop(false);
      else if (action === 'score') this.setScoreboard(!this.scoreboardOpen);
      else if (action === 'pause') this.togglePauseMenu();
      else if (action === 'resume') this.togglePauseMenu(false);
      else if (action === 'settings') this.openHudSettings();
      else if (action === 'forfeit') this.confirmAction('Сдаться?', 'Древний вашей команды будет разрушен, матч завершится поражением.', () => {
        this.togglePauseMenu(false);
        this.game.endMatch(this.game.enemyTeam, 'forfeit');
      });
      else if (action === 'leave') this.confirmAction('Выйти в меню?', 'Текущий матч не будет сохранён в статистику.', () => this.onExit());
      else if (action === 'chat') this.openChat();
      else if (action === 'fullscreen') this.toggleFullscreen();
      else if (action === 'quickbuy') this.quickBuyNext();
      else if (action === 'attack') this.game.input?.setAttackMode(true);
      else if (action === 'stop') { this.game.playerHero?.stop(); this.game.input?.clearMode(); }
      return;
    }
    const cat = e.target.closest('[data-shop-cat]');
    if (cat) {
      this.shopCat = cat.dataset.shopCat;
      this.node.querySelectorAll('[data-shop-cat]').forEach(b => b.classList.toggle('active', b === cat));
      this.renderShopGrid();
      this.audio('ui_tab');
      return;
    }
    const shopItem = e.target.closest('[data-shop-item]');
    if (shopItem) {
      this.selectedShopItem = shopItem.dataset.shopItem;
      this.renderShopDetails();
      this.renderShopGrid();
      this.audio('ui_click');
      return;
    }
    const rec = e.target.closest('[data-rec-item]');
    if (rec) {
      this.game.shop.toggleQuickBuy(rec.dataset.recItem);
      this.renderRecommend();
      return;
    }
    const itemSlot = e.target.closest('[data-item-slot]');
    if (itemSlot) {
      this.openItemPopover(Number(itemSlot.dataset.itemSlot), itemSlot);
      return;
    }
    const abilitySlot = e.target.closest('[data-ability-cast]');
    if (abilitySlot) {
      this.game.input?.castAbilityIndex(Number(abilitySlot.dataset.abilityCast));
      return;
    }
    const plus = e.target.closest('[data-ability-learn]');
    if (plus) {
      const i = Number(plus.dataset.abilityLearn);
      const h = this.game.playerHero;
      if (h?.learnAbility(i)) {
        this.game.audio?.play('ui_tab');
        this.toast(`Изучено: ${h.def.abilities[i].name}`, 'info');
        this.refreshHud();
      }
      return;
    }
    const mobileAbility = e.target.closest('[data-mobile-ability]');
    if (mobileAbility) { this.game.input?.castAbilityIndex(Number(mobileAbility.dataset.mobileAbility)); return; }
    const mobileItem = e.target.closest('[data-mobile-item]');
    if (mobileItem) { this.game.input?.useItemSlot(Number(mobileItem.dataset.mobileItem)); return; }
  }

  onPointerDown(e) {
    if (this.itemPopoverSlot >= 0) {
      const pop = this.node.querySelector('.item-popover');
      if (pop && !pop.contains(e.target) && !e.target.closest('[data-item-slot]')) this.closeItemPopover();
    }
  }

  onGlobalKey(e) {
    if (e.code !== 'Escape') return;
    if (this.node.querySelector('.hud-settings:not(.hidden)')) {
      e.stopPropagation();
      e.preventDefault();
      this.closeHudSettings();
      return;
    }
    if (this.chatOpen) {
      e.stopPropagation();
      this.closeChat();
    }
    if (this.scoreboardOpen) {
      e.stopPropagation();
      this.setScoreboard(false);
    }
  }

  bindMinimap() {
    const toWorld = (e) => {
      const r = this.minimap.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      return { x: x * 170 - 85, z: y * 170 - 85 };
    };
    this.minimap.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const p = toWorld(e);
      this.game.camera?.jumpTo(p.x, p.z);
      this.game.effects?.ring({ x: p.x, y: this.game.map.heightAt(p.x, p.z) + 0.1, z: p.z }, '#ffd28a', { r0: 0.4, r1: 2.6, life: 0.7 });
      this.audio('ui_click');
    });
    this.minimap.addEventListener('contextmenu', e => e.preventDefault());
  }

  bindMobile() {
    const joy = this.node.querySelector('.joystick');
    const stick = this.node.querySelector('.joystick-stick');
    if (!joy) return;
    let active = null;
    const reset = () => {
      active = null;
      stick.style.transform = 'translate(-50%, -50%)';
      if (this.game.playerHero) this.game.playerHero.directMove = null;
    };
    joy.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      active = e.pointerId;
      joy.setPointerCapture?.(e.pointerId);
      move(e);
    });
    const move = (e) => {
      if (active == null) return;
      const r = joy.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const max = r.width * 0.34;
      const len = Math.hypot(dx, dy);
      if (len > max) { dx = (dx / len) * max; dy = (dy / len) * max; }
      stick.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      const h = this.game.playerHero;
      if (h?.alive) {
        h.directMove = { x: dx / max, z: dy / max };
        if (h.channel) this.game.cancelChannel(h, true);
        h.path = null;
      }
    };
    joy.addEventListener('pointermove', (e) => { if (e.pointerId === active) move(e); });
    joy.addEventListener('pointerup', reset);
    joy.addEventListener('pointercancel', reset);
    joy.addEventListener('pointerleave', (e) => { if (e.pointerId === active) reset(); });
  }

  bindChat() {
    const form = this.node.querySelector('.chat-form');
    const input = form.querySelector('input');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = input.value.trim();
      input.value = '';
      this.closeChat();
      if (text) this.game.sendChat(text);
    });
    input.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') { e.preventDefault(); this.closeChat(); }
      e.stopPropagation();
    });
    input.addEventListener('pointerdown', e => e.stopPropagation());
  }

  bindConfirm() {
    const layer = this.node.querySelector('.confirm-layer');
    layer.querySelector('[data-confirm="no"]').addEventListener('click', () => layer.classList.add('hidden'));
    layer.querySelector('[data-confirm="yes"]').addEventListener('click', () => {
      layer.classList.add('hidden');
      const fn = this._confirmFn;
      this._confirmFn = null;
      if (fn) fn();
    });
  }

  audio(name) { this.game.audio?.play(name); }

  // ───────────────────────────── Match lifecycle ─────────────────────────────
  onMatchStart(game) {
    const h = game.playerHero;
    if (!h) return;
    this.buildHeroHud(h);
    this.buildMinimapBase();
    this.node.querySelector('[data-field="heroName"]').textContent = h.def.name;
    this.node.querySelector('[data-field="heroTitle"]').textContent = h.def.title;
    const portrait = this.node.querySelector('.hero-portrait');
    portrait.src = heroPortrait(h.def, h.cosmeticPalette, 256);
    this.renderMinimap();
    this.refreshHud();
    this.toast('Совет: правый клик — движение, A — атака по площади', 'info');
    if (this.isTouch) this.toast('Используйте джойстик слева и кнопки справа', 'info');
  }

  buildHeroHud(h) {
    const abilityBar = this.node.querySelector('.ability-bar');
    const controls = this.settings.controls || {};
    const keys = [controls.ability1, controls.ability2, controls.ability3, controls.ability4];
    abilityBar.innerHTML = h.def.abilities.map((a, i) => `
      <div class="ability-slot ${a.ult ? 'ult' : ''}" data-slot="${i}" style="--ab:${a.color || '#e8c47a'}">
        <button class="ability-cast" data-ability-cast="${i}" title="${esc(a.name)}">
          <img src="${abilityIcon(a, 96)}" alt="${esc(a.name)}">
          <span class="ability-key">${esc(keyLabel(keys[i]))}</span>
          <span class="ability-cd hidden"></span>
          <span class="ability-lvl"><i></i><i></i><i></i><i></i></span>
          <span class="ability-mana"></span>
        </button>
        <button class="ability-plus hidden" data-ability-learn="${i}" title="Изучить способность">+</button>
      </div>`).join('');
    this.abilityEls = [...abilityBar.querySelectorAll('.ability-slot')];

    const inv = this.node.querySelector('.inventory-slots');
    inv.innerHTML = Array.from({ length: 6 }).map((_, i) => `
      <button class="inv-slot" data-item-slot="${i}" title="Слот предмета ${i + 1}">
        <span class="inv-empty">+</span>
        <img class="inv-img hidden" alt="">
        <span class="inv-cd hidden"></span>
        <span class="inv-charges hidden"></span>
        <span class="inv-key">${i + 1}</span>
      </button>`).join('');
    this.itemEls = [...inv.querySelectorAll('.inv-slot')];
    this.refreshHud();
  }

  refreshHud() {
    const h = this.game.playerHero;
    if (!h) return;
    for (let i = 0; i < 4; i++) {
      const slot = this.abilityEls[i];
      if (!slot) continue;
      const ab = h.def.abilities[i];
      const lvl = h.abilityLevels[i];
      const cd = h.abilityCooldowns[i];
      slot.classList.toggle('locked', lvl <= 0);
      const cdEl = slot.querySelector('.ability-cd');
      if (cd > 0.05) {
        cdEl.classList.remove('hidden');
        cdEl.textContent = cd >= 1 ? Math.ceil(cd) : cd.toFixed(1);
      } else cdEl.classList.add('hidden');
      const pips = slot.querySelectorAll('.ability-lvl i');
      pips.forEach((p, n) => p.classList.toggle('on', n < lvl));
      const mana = Array.isArray(ab.mana) ? ab.mana[Math.max(0, lvl - 1)] : ab.mana;
      const manaEl = slot.querySelector('.ability-mana');
      manaEl.textContent = Number.isFinite(mana) ? mana : '';
      manaEl.classList.toggle('low', Number.isFinite(mana) && h.mana < mana);
      const canLearn = h.skillPoints > 0 && lvl < ab.maxLevel && (!ab.ult || h.level >= ([6, 12, 18][lvl] || 99));
      slot.querySelector('.ability-plus').classList.toggle('hidden', !canLearn);
      slot.classList.toggle('ready', lvl > 0 && cd <= 0.05 && (!Number.isFinite(mana) || h.mana >= mana));
    }
    for (let i = 0; i < 6; i++) {
      const btn = this.itemEls[i];
      if (!btn) continue;
      const inst = h.inventory[i];
      const img = btn.querySelector('.inv-img');
      const cdEl = btn.querySelector('.inv-cd');
      const chEl = btn.querySelector('.inv-charges');
      if (!inst) {
        btn.classList.add('empty');
        img.classList.add('hidden');
        cdEl.classList.add('hidden');
        chEl.classList.add('hidden');
        btn.title = `Слот ${i + 1}: пусто`;
        continue;
      }
      const def = ITEM_BY_ID[inst.id];
      btn.classList.remove('empty');
      img.classList.remove('hidden');
      img.src = itemIcon(def, 72);
      img.alt = def.name;
      const cd = inst.cooldown || 0;
      if (cd > 0.05) { cdEl.classList.remove('hidden'); cdEl.textContent = cd >= 1 ? Math.ceil(cd) : cd.toFixed(1); }
      else cdEl.classList.add('hidden');
      if (inst.charges > 0 && def.maxCharges) { chEl.classList.remove('hidden'); chEl.textContent = inst.charges; }
      else chEl.classList.add('hidden');
      btn.title = `${def.name}\nСлот ${i + 1}${def.active ? ' · ' + def.active.name : ''}`;
    }
  }

  // ───────────────────────────── Update loop ─────────────────────────────
  update(dt) {
    this.acc += dt;
    this.minimapAcc += dt;
    this.barsAcc += dt;
    if (this.acc < 0.1) return;
    this.acc = 0;
    const g = this.game;
    const h = g.playerHero;
    if (!h) return;
    this.updateTopBar();
    this.updateHero(h);
    this.refreshHud();
    this.updateMobileCd();
    this.updateChannel();
    if (this.scoreboardOpen) this.updateScoreboard();
    if (this.barsAcc >= 0.11) {
      this.barsAcc = 0;
      this.updateWorldBars();
    }
    if (this.minimapAcc >= 0.1) {
      this.minimapAcc = 0;
      this.renderMinimap();
    }
    this.cleanupKillFeed();
    if (this.shopOpen && this._shopNear !== g.shop.isNearShop(h)) {
      this._shopNear = g.shop.isNearShop(h);
      this.renderShopNear();
    }
  }

  updateTopBar() {
    const g = this.game;
    const radiantScore = g.heroes.filter(x => x.team === 'radiant').reduce((s, x) => s + x.kills, 0);
    const direScore = g.heroes.filter(x => x.team === 'dire').reduce((s, x) => s + x.kills, 0);
    this.setScoreField('radiant', radiantScore);
    this.setScoreField('dire', direScore);
    const clock = this.node.querySelector('[data-field="clock"]');
    const text = fmtTime(g.time);
    if (clock.textContent !== text) clock.textContent = text;
    const mode = this.node.querySelector('[data-field="mode"]');
    if (mode) mode.textContent = MODE_RU[g.mode] || g.mode;
    const fps = this.node.querySelector('[data-field="fps"]');
    if (fps) {
      if (this.settings.game?.showFps === false) fps.textContent = '';
      else {
        const t = `${Math.round(g.engine.avgFps || 60)} FPS`;
        if (fps.textContent !== t) fps.textContent = t;
      }
    }
    for (const team of ['radiant', 'dire']) {
      const towers = g.spawner.buildings.filter(b => b.isTower && b.team === team && b.alive).length;
      const barracks = g.spawner.buildings.filter(b => b.isBarracks && b.team === team && b.alive).length;
      const node = this.node.querySelector(`[data-towers="${team}"]`);
      const t = `🗼 ${towers} · 🏰 ${barracks}`;
      if (node && node.textContent !== t) node.textContent = t;
    }
  }

  setScoreField(team, value) {
    const key = 'score_' + team;
    if (this._cache[key] === value) return;
    this._cache[key] = value;
    for (const n of this.node.querySelectorAll(`[data-score="${team}"]`)) n.textContent = value;
  }

  updateHero(h) {
    const setText = (field, value) => {
      const node = this.node.querySelector(`[data-field="${field}"]`);
      if (node && node.textContent !== String(value)) node.textContent = value;
    };
    const setBar = (key, pct) => {
      const el = this.node.querySelector(`[data-bar="${key}"]`);
      if (el) el.style.width = `${Math.max(0, Math.min(100, pct * 100))}%`;
    };
    setText('level', h.level);
    setBar('hp', h.hp / Math.max(1, h.maxHp));
    setBar('mana', h.mana / Math.max(1, h.maxMana));
    setBar('xp', h.xpProgress());
    setText('hpText', `${Math.ceil(h.hp)} / ${Math.round(h.maxHp)}`);
    setText('manaText', `${Math.ceil(h.mana)} / ${Math.round(h.maxMana)}`);
    setText('xpText', h.level >= 25 ? 'Максимальный уровень' : `XP ${Math.floor(h.xp)} / ${h.xpToNext()}`);
    setText('damage', Math.round(h.currentDamage));
    setText('armor', h.currentArmor.toFixed(1));
    setText('speed', Math.round(h.currentMoveSpeed * 10));
    setText('gold', fmtNum(h.gold));
    setText('lasthits', `LH ${h.lastHits}`);
    setText('gpm', `GPM ${Math.round((h.gold + h.netWorth() - 600) / Math.max(1, this.game.time / 60))}`);
    const respawn = this.node.querySelector('.respawn-overlay');
    respawn.classList.toggle('hidden', h.alive);
    if (!h.alive) setText('respawn', Math.ceil(h.respawnTimer));
    this.node.classList.toggle('dead', !h.alive);
  }

  updateMobileCd() {
    const h = this.game.playerHero;
    if (!h || !this.isTouch) return;
    this.node.querySelectorAll('[data-mobile-ability]').forEach((btn, i) => {
      const cd = h.abilityCooldowns[i] || 0;
      const el = btn.querySelector('.mcd');
      if (el) el.textContent = cd > 0.1 ? Math.ceil(cd) : '';
      btn.classList.toggle('off', h.abilityLevels[i] <= 0);
    });
    this.node.querySelectorAll('[data-mobile-item]').forEach((btn) => {
      const inst = h.inventory[Number(btn.dataset.mobileItem)];
      const el = btn.querySelector('.mcd');
      if (el) el.textContent = inst?.cooldown > 0.1 ? Math.ceil(inst.cooldown) : '';
      btn.classList.toggle('off', !inst);
    });
  }

  updateChannel() {
    const h = this.game.playerHero;
    const wrap = this.node.querySelector('.channel-wrap');
    if (!h?.channel) { wrap.classList.add('hidden'); return; }
    wrap.classList.remove('hidden');
    const total = h.channel.until - h.channel.startedAt;
    const left = Math.max(0, h.channel.until - this.game.time);
    wrap.querySelector('i').style.width = `${Math.max(0, Math.min(100, (1 - left / total) * 100))}%`;
  }

  // ───────────────────────────── Minimap ─────────────────────────────
  buildMinimapBase() {
    const map = this.game.map;
    if (!map?.minimap) return;
    const c = document.createElement('canvas');
    c.width = c.height = this.minimapSize;
    const ctx = c.getContext('2d');
    ctx.drawImage(map.minimap, 0, 0, this.minimapSize, this.minimapSize);
    ctx.fillStyle = 'rgba(5,9,14,0.58)';
    ctx.fillRect(0, 0, this.minimapSize, this.minimapSize);
    this.minimapDark = c;
    this.minimapBase = map.minimap;
  }

  renderMinimap() {
    if (!this.minimapCtx || !this.minimapBase) return;
    const ctx = this.minimapCtx;
    const S = this.minimapSize;
    const g = this.game;
    ctx.clearRect(0, 0, S, S);
    ctx.drawImage(this.minimapDark || this.minimapBase, 0, 0, S, S);
    // видимые области союзников
    const sources = g.units.filter(u => u.alive && u.team === g.playerTeam && (u.currentVision || u.vision));
    ctx.save();
    ctx.beginPath();
    for (const s of sources) {
      const p = g.map.worldToMinimap(s.x, s.z, S);
      const r = (s.currentVision || s.vision) / 170 * S;
      ctx.moveTo(p.x + r, p.y);
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    }
    ctx.clip();
    ctx.globalAlpha = 0.98;
    ctx.drawImage(this.minimapBase, 0, 0, S, S);
    ctx.restore();
    ctx.globalAlpha = 1;

    // строения
    for (const b of g.spawner.buildings) {
      if (!b.alive) continue;
      const p = g.map.worldToMinimap(b.x, b.z, S);
      ctx.fillStyle = b.team === 'radiant' ? '#9fffd0' : '#ff9a8a';
      if (b.isAncient) {
        ctx.fillRect(p.x - 6, p.y - 6, 12, 12);
        ctx.strokeStyle = '#ffe9a0'; ctx.lineWidth = 2; ctx.strokeRect(p.x - 7, p.y - 7, 14, 14);
      } else if (b.isBarracks) {
        ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
      } else if (b.isTower) {
        ctx.fillRect(p.x - 2.5, p.y - 2.5, 5, 5);
      }
    }
    // нейтралы
    for (const u of g.units) {
      if (!u.alive || u.team !== 'neutral') continue;
      if (u.isRoshan) continue;
      if (!g.canSee(u, g.playerTeam)) continue;
      const p = g.map.worldToMinimap(u.x, u.z, S);
      ctx.fillStyle = '#e8d08a';
      ctx.beginPath(); ctx.arc(p.x, p.y, 1.8, 0, Math.PI * 2); ctx.fill();
    }
    if (g.spawner.roshan?.alive && g.canSee(g.spawner.roshan, g.playerTeam)) {
      const r = g.spawner.roshan;
      const p = g.map.worldToMinimap(r.x, r.z, S);
      ctx.fillStyle = '#ff9a4a';
      ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffd28a'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    // юниты
    for (const u of g.units) {
      if (!u.alive || u.isBuilding) continue;
      const ally = u.team === g.playerTeam;
      if (!ally && !g.canSee(u, g.playerTeam)) continue;
      if (u.team === 'neutral' && !ally) { /* нейтралы уже нарисованы */ }
      const p = g.map.worldToMinimap(u.x, u.z, S);
      if (u.isHero) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, u === g.playerHero ? 5 : 4, 0, Math.PI * 2);
        ctx.fillStyle = ally ? (u === g.playerHero ? '#ffffff' : '#8fe0a0') : '#ff6a5a';
        ctx.fill();
        ctx.strokeStyle = u === g.playerHero ? '#ffd28a' : 'rgba(0,0,0,0.6)';
        ctx.lineWidth = u === g.playerHero ? 2 : 1;
        ctx.stroke();
      } else if (u.isSummon || u.isCreep) {
        if (!ally) continue;
        ctx.fillStyle = 'rgba(160,220,180,0.75)';
        ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
      }
    }
    // камера
    const cam = g.camera;
    if (cam) {
      const c = g.map.worldToMinimap(cam.x, cam.z, S);
      const hw = (cam.distance * 0.95) / 170 * S;
      const hh = (cam.distance * 0.7) / 170 * S;
      ctx.strokeStyle = 'rgba(255,235,190,0.75)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(c.x - hw, c.y - hh, hw * 2, hh * 2);
    }
  }

  // ───────────────────────────── Shop ─────────────────────────────
  toggleShop(open = null) {
    this.shopOpen = open == null ? !this.shopOpen : open;
    this.node.querySelector('.hud-shop').classList.toggle('hidden', !this.shopOpen);
    this.game.audio?.play(this.shopOpen ? 'ui_tab' : 'ui_back');
    if (this.shopOpen) {
      this.shopSearch = '';
      const input = this.node.querySelector('[data-shop-search]');
      if (input) { input.value = ''; }
      this.renderShopGrid();
      this.renderShopDetails();
      this.renderRecommend();
      this.renderShopNear();
    }
  }

  renderShopNear() {
    const h = this.game.playerHero;
    const near = this.game.shop.isNearShop(h);
    this._shopNear = near;
    this.node.querySelector('[data-shop="near"]')?.classList.toggle('hidden', near);
  }

  shopItems() {
    const q = this.shopSearch.trim().toLowerCase();
    return SHOP_ITEMS.filter(it => {
      if (it.cat !== this.shopCat) return false;
      if (q && !(it.name.toLowerCase().includes(q) || (it.flavor || '').toLowerCase().includes(q))) return false;
      return true;
    });
  }

  renderShopGrid() {
    const grid = this.node.querySelector('[data-shop="grid"]');
    if (!grid) return;
    const list = this.shopItems();
    if (!list.length) { grid.innerHTML = '<div class="empty-state">Ничего не найдено.</div>'; return; }
    grid.innerHTML = list.map(it => `
      <button class="shop-item ${this.selectedShopItem === it.id ? 'selected' : ''} ${it.secret ? 'secret' : ''}" data-shop-item="${it.id}" style="--item:${it.color || '#c8b070'}">
        <img src="${itemIcon(it, 80)}" alt="">
        <span class="shop-item-name">${esc(it.name)}</span>
        <span class="shop-item-cost">◆ ${fmtNum(it.cost)}</span>
        ${it.secret ? '<span class="shop-item-tag">Тайный</span>' : ''}
        ${it.active ? '<span class="shop-item-tag active-tag">Актив</span>' : ''}
      </button>`).join('');
    const wallet = this.node.querySelector('[data-shop="gold"]');
    if (wallet) wallet.textContent = fmtNum(this.game.playerHero?.gold || 0);
  }

  renderShopDetails() {
    const box = this.node.querySelector('[data-shop="detail"]');
    if (!box) return;
    const it = ITEM_BY_ID[this.selectedShopItem];
    if (!it) { box.innerHTML = '<div class="empty-state">Выберите предмет.</div>'; return; }
    const h = this.game.playerHero;
    const near = this.game.shop.isNearShop(h);
    const can = h && near && h.gold >= it.cost && h.inventory.length < 6 && !it.special;
    const stats = Object.entries(it.stats || {}).map(([k, v]) => {
      let val = v;
      if (['moveSpeed', 'magicResist', 'evasion', 'lifesteal', 'spellAmp', 'critChance', 'cdr'].includes(k)) val = `${Math.round(v * 100)}%`;
      else if (['attackSpeed', 'damage', 'hp', 'mana'].includes(k)) val = `+${Math.round(v)}`;
      else val = `+${v}`;
      return `<div class="detail-stat"><span>${STAT_LABELS[k] || k}</span><b>${val}</b></div>`;
    }).join('');
    const passive = it.passive ? Object.entries(it.passive).map(([k, v]) => {
      if (k === 'chainLightning') return `<div class="detail-passive">Цепная молния: ${v.jumps || 4} целей, ${v.damage || 100} урона</div>`;
      if (typeof v === 'object') return '';
      const label = PASSIVE_LABELS[k] || k;
      const val = typeof v === 'number' && v < 1 && v > 0 && ['critChance', 'cleave', 'slowOnHit', 'bashChance', 'armorBreakOnHit', 'block', 'spellBlock'].includes(k) ? `${Math.round(v * 100)}%` : v;
      return `<div class="detail-passive">${label}: ${val}</div>`;
    }).join('') : '';
    const owned = h?.inventory.some(x => x.id === it.id);
    box.innerHTML = `
      <div class="detail-head" style="--item:${it.color || '#c8b070'}">
        <img src="${itemIcon(it, 128)}" alt="">
        <div><h3>${esc(it.name)}</h3><span class="detail-cat">${SHOP_CATEGORIES.find(c => c.id === it.cat)?.name || it.cat}</span></div>
      </div>
      <div class="detail-flavor">${esc(it.flavor || '')}</div>
      ${stats ? `<div class="detail-stats">${stats}</div>` : ''}
      ${passive ? `<div class="detail-passives">${passive}</div>` : ''}
      ${it.active ? `<div class="detail-active"><b>${esc(it.active.name)}</b><p>${esc(it.active.desc || '')}</p><div class="detail-active-meta"><span>Перезарядка: ${it.active.cd || 0}с</span>${it.active.range ? `<span>Дальность: ${it.active.range}</span>` : ''}</div></div>` : ''}
      <div class="detail-buy">
        <div class="detail-cost">◆ ${fmtNum(it.cost)}</div>
        <button class="btn primary full" data-shop-buy="${it.id}" ${can ? '' : 'disabled'}>${owned ? 'Уже куплено' : near ? (h.gold < it.cost ? 'Не хватает золота' : h.inventory.length >= 6 ? 'Инвентарь полон' : 'Купить') : 'Нужно быть в магазине'}</button>
      </div>
    `;
    box.querySelector('[data-shop-buy]')?.addEventListener('click', () => {
      const inst = this.game.shop.buy(h, it.id);
      if (inst) {
        this.renderShopGrid();
        this.renderShopDetails();
        this.renderRecommend();
        this.refreshHud();
        this.game.ui?.refreshShop?.();
      }
    });
  }

  renderRecommend() {
    const box = this.node.querySelector('[data-shop="recommend"]');
    if (!box) return;
    const h = this.game.playerHero;
    const build = recommendBuild(h);
    const quick = this.game.shop.quickBuy || [];
    const list = quick.length ? [...new Set([...quick, ...build])] : build;
    box.innerHTML = list.slice(0, 8).map(id => {
      const it = ITEM_BY_ID[id];
      if (!it) return '';
      const owned = h?.inventory.some(x => x.id === id);
      return `<button class="rec-item ${owned ? 'owned' : ''} ${quick.includes(id) ? 'quick' : ''}" data-rec-item="${id}" title="${esc(it.name)} · ${fmtNum(it.cost)} ◆">
        <img src="${itemIcon(it, 56)}" alt=""><span>${fmtNum(it.cost)}</span>
      </button>`;
    }).join('');
  }

  quickBuyNext() {
    const g = this.game;
    const h = g.playerHero;
    if (!h) return;
    if (!g.shop.isNearShop(h)) { this.toast('Подойдите к магазину, чтобы купить предмет', 'warn'); return; }
    const build = g.shop.quickBuy.length ? g.shop.quickBuy : recommendBuild(h);
    let id = build.find(x => !h.inventory.some(i => i.id === x));
    if (!id) {
      const next = recommendBuild(h).find(x => !h.inventory.some(i => i.id === x));
      id = next;
    }
    if (!id) { this.toast('Все рекомендованные предметы уже куплены', 'info'); return; }
    const def = ITEM_BY_ID[id];
    if (!def) return;
    if (h.inventory.length >= 6) { this.toast('Инвентарь полон — продайте предмет', 'warn'); return; }
    if (h.gold < def.cost) { this.toast(`Не хватает ${fmtNum(def.cost - h.gold)} золота`, 'warn'); return; }
    const inst = g.shop.buy(h, id);
    if (inst) {
      this.toast(`Куплено: ${def.name}`, 'shop');
      this.renderShopGrid();
      this.renderShopDetails();
      this.renderRecommend();
    }
  }

  refreshShop() {
    if (!this.shopOpen) return;
    this.renderShopGrid();
    this.renderShopDetails();
    this.renderRecommend();
    this.renderShopNear();
  }

  // ───────────────────────────── Item popover ─────────────────────────────
  openItemPopover(slot, anchor) {
    const h = this.game.playerHero;
    const inst = h?.inventory[slot];
    const pop = this.node.querySelector('.item-popover');
    if (!inst) { this.toast('Пустой слот', 'info'); return; }
    this.closeItemPopover();
    const def = ITEM_BY_ID[inst.id];
    if (!def) return;
    this.itemPopoverSlot = slot;
    const near = this.game.shop.isNearShop(h);
    const sell = Math.floor(def.cost * 0.6);
    pop.innerHTML = `
      <div class="pop-head"><img src="${itemIcon(def, 64)}" alt=""><div><b>${esc(def.name)}</b><span>${esc(def.active?.name || 'Пассивный предмет')}</span></div></div>
      <p>${esc(def.active?.desc || def.flavor || '')}</p>
      <div class="pop-actions">
        ${def.active ? `<button class="btn small primary" data-pop-use>Использовать</button>` : ''}
        <button class="btn small ghost" data-pop-sell ${near ? '' : 'disabled'}>Продать +${fmtNum(sell)}${near ? '' : ' (нужен магазин)'}</button>
      </div>`;
    const r = anchor.getBoundingClientRect();
    pop.classList.remove('hidden');
    const w = 280;
    let left = Math.min(window.innerWidth - w - 10, Math.max(10, r.left + r.width / 2 - w / 2));
    let top = r.top - pop.offsetHeight - 10;
    if (top < 60) top = r.bottom + 10;
    pop.style.left = `${left}px`;
    pop.style.top = `${Math.max(60, top)}px`;
    pop.querySelector('[data-pop-use]')?.addEventListener('click', () => {
      this.closeItemPopover();
      this.game.input?.useItemSlot(slot);
    });
    pop.querySelector('[data-pop-sell]')?.addEventListener('click', () => {
      if (!this.game.shop.isNearShop(h)) { this.toast('Продавать можно только в магазине', 'warn'); return; }
      const value = this.game.shop.sell(h, inst);
      this.closeItemPopover();
      if (value) {
        this.toast(`Продано за ${fmtNum(value)} золота`, 'shop');
        this.refreshHud();
        this.refreshShop();
      }
    });
  }

  closeItemPopover() {
    this.itemPopoverSlot = -1;
    this.node.querySelector('.item-popover')?.classList.add('hidden');
  }

  // ───────────────────────────── Scoreboard ─────────────────────────────
  setScoreboard(open) {
    this.scoreboardOpen = open;
    this.node.querySelector('.hud-scoreboard').classList.toggle('hidden', !open);
    if (open) this.updateScoreboard();
  }

  updateScoreboard() {
    const g = this.game;
    const box = this.node.querySelector('[data-scoreboard]');
    if (!box) return;
    const teamTable = (team) => {
      const list = g.heroes.filter(h => h.team === team).sort((a, b) => b.netWorth() - a.netWorth());
      return list.map(h => `
        <tr class="${h === g.playerHero ? 'me' : ''}">
          <td class="sb-hero"><img src="${heroPortrait(h.def, h.cosmeticPalette, 48)}" alt=""><span>${esc(h.def.name)}</span></td>
          <td>${h.level}</td>
          <td><b>${h.kills}</b> / <span>${h.deaths}</span> / <b>${h.assists}</b></td>
          <td>${h.lastHits} / ${h.denies}</td>
          <td>${fmtNum(h.netWorth())}</td>
          <td class="sb-items">${h.inventory.map(it => `<img src="${itemIcon(ITEM_BY_ID[it.id], 32)}" alt="" title="${esc(ITEM_BY_ID[it.id]?.name || '')}">`).join('')}</td>
        </tr>`).join('');
    };
    box.innerHTML = `
      <div class="sb-team radiant">
        <div class="sb-team-head"><span>Свет</span><b>${g.heroes.filter(x => x.team === 'radiant').reduce((s, x) => s + x.kills, 0)}</b></div>
        <table><thead><tr><th>Герой</th><th>Ур.</th><th>У / С / П</th><th>ЛХ / Д</th><th>Нетто</th><th>Предметы</th></tr></thead>
        <tbody>${teamTable('radiant')}</tbody></table>
      </div>
      <div class="sb-team dire">
        <div class="sb-team-head"><span>Тьма</span><b>${g.heroes.filter(x => x.team === 'dire').reduce((s, x) => s + x.kills, 0)}</b></div>
        <table><thead><tr><th>Герой</th><th>Ур.</th><th>У / С / П</th><th>ЛХ / Д</th><th>Нетто</th><th>Предметы</th></tr></thead>
        <tbody>${teamTable('dire')}</tbody></table>
      </div>`;
  }

  // ───────────────────────────── Chat / feed / notifications ─────────────────────────────
  openChat() {
    this.chatOpen = true;
    const form = this.node.querySelector('.chat-form');
    form.classList.remove('hidden');
    form.querySelector('input').focus();
  }

  closeChat() {
    this.chatOpen = false;
    const form = this.node.querySelector('.chat-form');
    form.classList.add('hidden');
    form.querySelector('input').blur();
  }

  pushChat(msg) {
    this.chatLines.push(msg);
    this.chatLines = this.chatLines.slice(-7);
    const log = this.node.querySelector('.chat-log');
    log.innerHTML = this.chatLines.map(m => {
      const color = m.team === 'radiant' ? '#9fe0b0' : m.team === 'dire' ? '#ff9a8a' : '#e8d8b0';
      return `<div class="chat-line"><b style="color:${color}">${esc(m.from)}:</b> <span>${esc(m.text)}</span></div>`;
    }).join('');
    log.classList.add('visible');
    clearTimeout(this._chatTimer);
    this._chatTimer = setTimeout(() => { if (!this.chatOpen) log.classList.remove('visible'); }, 9000);
  }

  pushKill(feed) {
    const box = this.node.querySelector('.kill-feed');
    if (!box) return;
    const item = el('div', `kill-feed-item ${feed.heroKill ? 'hero' : 'building'}`);
    const kColor = feed.killerTeam === 'radiant' ? '#9fe0b0' : feed.killerTeam === 'dire' ? '#ff9a8a' : '#d8c8a0';
    const vColor = feed.victimTeam === 'radiant' ? '#9fe0b0' : '#ff9a8a';
    item.innerHTML = feed.building
      ? `<span style="color:${kColor}">${esc(feed.killer)}</span><em>разрушил</em><span style="color:${vColor}">${esc(feed.victim)}</span>`
      : `<span style="color:${kColor}">${esc(feed.killer)}</span><em>убил</em><span style="color:${vColor}">${esc(feed.victim)}</span>`;
    box.prepend(item);
    while (box.children.length > 6) box.lastElementChild.remove();
    const timer = setTimeout(() => { item.classList.add('out'); setTimeout(() => item.remove(), 350); }, 7200);
    this.killTimers.push(timer);
  }

  cleanupKillFeed() {
    if (this.killTimers.length > 30) this.killTimers.splice(0, this.killTimers.length - 30);
  }

  announce(text, type = 'info') {
    const stack = this.node.querySelector('.announce-stack');
    if (!stack) return;
    const node = el('div', `announce ${type}`, esc(text));
    stack.appendChild(node);
    while (stack.children.length > 2) stack.firstElementChild.remove();
    setTimeout(() => {
      node.classList.add('out');
      setTimeout(() => node.remove(), 500);
    }, 3400);
  }

  toast(text, type = 'info') {
    const stack = this.node.querySelector('.toast-stack');
    if (!stack) return;
    const node = el('div', `hud-toast ${type}`);
    node.textContent = text;
    stack.appendChild(node);
    while (stack.children.length > 4) stack.firstElementChild.remove();
    setTimeout(() => {
      node.classList.add('out');
      setTimeout(() => node.remove(), 300);
    }, 2600);
  }

  setCasting(info) {
    const hint = this.node.querySelector('.cast-hint');
    if (!info) { hint.classList.add('hidden'); return; }
    const label = info.type === 'ability' ? info.ability?.name : info.item?.name;
    hint.textContent = `${label || 'Способность'}: выберите цель или точку. ПКМ — отмена.`;
    hint.classList.remove('hidden');
  }

  setAttackCursor(v) {
    this.node.classList.toggle('attack-cursor', v);
  }

  // ───────────────────────────── Pause / settings ─────────────────────────────
  togglePauseMenu(force = null) {
    if (this.game.state === 'ended') return;
    const open = this.node.querySelector('.hud-pause');
    const next = force == null ? open.classList.contains('hidden') : force;
    open.classList.toggle('hidden', !next);
    this.game.togglePause(next);
    this.game.audio?.play(next ? 'ui_tab' : 'ui_back');
  }

  openHudSettings() {
    const layer = this.node.querySelector('.hud-settings');
    const card = layer.querySelector('.hud-settings-card');
    if (this.settingsPanel) return;
    layer.classList.remove('hidden');
    this.settingsPanel = new SettingsPanel({
      settings: this.settings,
      audio: this.game.audio,
      compact: true,
      onClose: () => this.closeHudSettings(),
      onChange: (settings) => {
        this.game.engine.applyQuality(settings);
        this.game.input?.refreshBindings();
        this.node.style.setProperty('--ui-scale', settings.graphics?.uiScale || 1);
        this.onSettingsChanged(settings);
      },
    });
    card.replaceChildren(this.settingsPanel.root);
  }

  closeHudSettings() {
    if (this.settingsPanel) {
      this.settingsPanel.destroy();
      this.settingsPanel = null;
    }
    this.node.querySelector('.hud-settings')?.classList.add('hidden');
    this.node.querySelector('.hud-settings-card')?.replaceChildren();
  }

  onChannelStart(hero, duration) {
    if (hero?.playerControlled) {
      this.node.querySelector('.channel-wrap')?.classList.remove('hidden');
    }
  }

  onChannelEnd() {
    this.node.querySelector('.channel-wrap')?.classList.add('hidden');
  }

  setPaused(paused) {
    this.node.classList.toggle('paused', paused);
  }

  // ───────────────────────────── World health bars ─────────────────────────────
  updateWorldBars() {
    if (this.settings.game?.healthbars === false) {
      for (const b of this.worldBars) b.node.style.display = 'none';
      return;
    }
    const g = this.game;
    const cam = g.engine.camera;
    const W = window.innerWidth;
    const H = window.innerHeight;
    let idx = 0;
    for (const u of g.units) {
      if (!u.alive) continue;
      if (!(u.isHero || u.isBuilding || u.isRoshan || u.isSummon || (u.isCreep && u.hp < u.maxHp))) continue;
      if (u.isBuilding && u.hp >= u.maxHp) continue;
      if (!u.visibleToPlayer && !u.isBuilding) continue;
      if (u === g.playerHero) continue;
      const v = this._vec.set(u.x, (u.y || 0) + (u.headY || 2) + 1.0, u.z).project(cam);
      if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 1.25 || Math.abs(v.y) > 1.25) continue;
      const x = (v.x * 0.5 + 0.5) * W;
      const y = (-v.y * 0.5 + 0.5) * H;
      let bar = this.worldBars[idx];
      if (!bar) {
        const node = el('div', 'world-bar');
        node.innerHTML = '<div class="wb-name"></div><div class="wb-track"><i></i></div>';
        this.worldBarsRoot.appendChild(node);
        bar = { node, fill: node.querySelector('.wb-track i'), name: node.querySelector('.wb-name'), cache: {} };
        this.worldBars[idx] = bar;
      }
      idx++;
      bar.node.style.display = '';
      bar.node.style.transform = `translate(-50%, -100%) translate(${x}px, ${y}px)`;
      if (bar.cache.team !== u.team || bar.cache.kind !== u.kind) {
        bar.cache.team = u.team;
        bar.cache.kind = u.kind;
        bar.node.className = `world-bar ${u.team} ${u.isHero ? 'hero' : u.isBuilding ? 'building' : 'unit'} ${u === g.playerHero ? 'self' : ''}`;
        bar.name.textContent = u.isHero ? `${u.level} ${u.def.name}` : (u.isBuilding || u.isRoshan ? u.name : '');
      }
      const pct = Math.max(0, u.hp / Math.max(1, u.maxHp));
      bar.fill.style.width = `${pct * 100}%`;
      bar.fill.style.background = u.team === 'radiant' ? 'linear-gradient(90deg,#4ad07a,#9fffb0)' : u.team === 'dire' ? 'linear-gradient(90deg,#e05a4a,#ffa090)' : 'linear-gradient(90deg,#d0b060,#ffe9a0)';
    }
    for (let i = idx; i < this.worldBars.length; i++) this.worldBars[i].node.style.display = 'none';
  }

  // ───────────────────────────── End screen ─────────────────────────────
  showEndScreen(result) {
    const layer = this.node.querySelector('.hud-end');
    const card = layer.querySelector('[data-end="card"]');
    const win = result.win;
    const hero = HERO_BY_ID[result.heroId];
    card.innerHTML = `
      <div class="end-glow ${win ? 'win' : 'loss'}"></div>
      <div class="eyebrow">${win ? 'Триумф' : 'Поражение'}</div>
      <h1>${win ? 'Победа!' : 'Древний пал'}</h1>
      <p class="end-reason">${win ? 'Древний противника разрушен. Арена ликует.' : 'Ваш Древний разрушен. В следующий раз — иначе.'}</p>
      <div class="end-hero">
        ${hero ? `<img src="${heroPortrait(hero, null, 128)}" alt="">` : ''}
        <div><b>${esc(result.heroName)}</b><span>${MODE_RU[result.mode] || result.mode} · ${fmtTime(result.duration)}</span></div>
      </div>
      <div class="end-stats">
        <div><span>Убийства</span><b>${result.kills}</b></div>
        <div><span>Смерти</span><b>${result.deaths}</b></div>
        <div><span>Помощь</span><b>${result.assists}</b></div>
        <div><span>Последние удары</span><b>${result.lastHits}</b></div>
        <div><span>Урон героям</span><b>${fmtNum(result.heroDamage)}</b></div>
        <div><span>Нетто</span><b>${fmtNum(result.netWorth)}</b></div>
      </div>
      <div class="end-reward">Награда: <b>◆ ${fmtNum(result.shardsEarned)}</b> осколков</div>
      <div class="end-actions">
        <button class="btn primary" data-end-restart>Играть снова</button>
        <button class="btn ghost" data-end-exit>В главное меню</button>
      </div>
    `;
    layer.classList.remove('hidden');
    card.querySelector('[data-end-exit]').addEventListener('click', () => this.onExit());
    card.querySelector('[data-end-restart]').addEventListener('click', () => this.onRestart());
  }

  confirmAction(title, text, fn) {
    const layer = this.node.querySelector('.confirm-layer');
    layer.querySelector('[data-confirm="title"]').textContent = title;
    layer.querySelector('[data-confirm="text"]').textContent = text;
    this._confirmFn = fn;
    layer.classList.remove('hidden');
  }

  toggleFullscreen() {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen();
    } catch { /* noop */ }
  }

  dispose() {
    window.removeEventListener('keydown', this._hudKeys, true);
    this.closeHudSettings();
    this.root.querySelector('.hud')?.remove();
  }
}
