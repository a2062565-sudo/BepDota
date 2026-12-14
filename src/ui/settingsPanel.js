// Панель настроек: графика, звук, управление и переназначение клавиш.
import { QUALITY_PRESETS } from '../core/engine.js';
import { DEFAULT_SETTINGS } from '../core/storage.js';
import { el, esc, keyLabel } from './dom.js';

const CONTROL_ROWS = [
  ['ability1', 'Способность 1'], ['ability2', 'Способность 2'], ['ability3', 'Способность 3'], ['ability4', 'Способность 4'],
  ['item1', 'Предмет 1'], ['item2', 'Предмет 2'], ['item3', 'Предмет 3'], ['item4', 'Предмет 4'], ['item5', 'Предмет 5'], ['item6', 'Предмет 6'],
  ['attack', 'Атака / атака по площади'], ['stop', 'Стоп'], ['center', 'Центрировать камеру'],
  ['scoreboard', 'Таблица счёта'], ['shop', 'Магазин'], ['chat', 'Чат'], ['quickBuy', 'Быстрая покупка'], ['pause', 'Пауза'],
];

const PRESET_LABELS = {
  verylow: 'Очень низкая', low: 'Низкая', medium: 'Средняя', high: 'Высокая', ultra: 'Ультра',
};

function setPath(obj, path, value) {
  const keys = path.split('.');
  let cur = obj;
  for (let i = 0; i < keys.length - 1; i++) cur = cur[keys[i]];
  cur[keys[keys.length - 1]] = value;
}

function getPath(obj, path) {
  return path.split('.').reduce((cur, k) => cur?.[k], obj);
}

export class SettingsPanel {
  constructor(opts = {}) {
    this.settings = opts.settings;
    this.audio = opts.audio;
    this.onChange = opts.onChange || (() => {});
    this.onClose = opts.onClose || null;
    this.compact = !!opts.compact;
    this.rebinding = null;
    this.root = this.build();
    this._onKey = (e) => this.captureKey(e);
    window.addEventListener('keydown', this._onKey, true);
  }

  build() {
    const s = this.settings;
    const presetOptions = Object.keys(QUALITY_PRESETS)
      .map(id => `<button class="quality-btn ${s.graphics.preset === id ? 'active' : ''}" data-preset="${id}">${PRESET_LABELS[id] || id}</button>`)
      .join('');
    const root = el('div', 'settings-panel');
    root.innerHTML = `
      <div class="settings-head">
        <div>
          <div class="eyebrow">Параметры</div>
          <h2>Настройки</h2>
        </div>
        ${this.onClose ? '<button class="icon-btn settings-close" title="Закрыть">✕</button>' : ''}
      </div>
      <div class="settings-scroll">
        <section class="settings-section">
          <h3>Графика</h3>
          <div class="settings-presets">${presetOptions}</div>
          <div class="settings-grid">
            <label class="field">Качество теней
              <select data-set="graphics.shadows">
                ${['off', 'low', 'medium', 'high', 'ultra'].map(v => `<option value="${v}" ${s.graphics.shadows === v ? 'selected' : ''}>${PRESET_LABELS[v] || v}</option>`).join('')}
              </select>
            </label>
            <label class="field">Лимит FPS
              <select data-set="graphics.fpsLimit">
                ${[0, 30, 60, 90, 120, 144].map(v => `<option value="${v}" ${Number(s.graphics.fpsLimit) === v ? 'selected' : ''}>${v === 0 ? 'Без лимита' : v + ' FPS'}</option>`).join('')}
              </select>
            </label>
            <label class="field">Масштаб рендера <output>${Math.round((s.graphics.renderScale ?? 1) * 100)}%</output>
              <input type="range" min="0.5" max="1.5" step="0.05" value="${s.graphics.renderScale ?? 1}" data-set="graphics.renderScale">
            </label>
            <label class="field">Частицы <output>${Math.round((s.graphics.particles ?? 1) * 100)}%</output>
              <input type="range" min="0.2" max="1.6" step="0.1" value="${s.graphics.particles ?? 1}" data-set="graphics.particles">
            </label>
            <label class="field">Масштаб интерфейса <output>${Math.round((s.graphics.uiScale ?? 1) * 100)}%</output>
              <input type="range" min="0.8" max="1.35" step="0.05" value="${s.graphics.uiScale ?? 1}" data-set="graphics.uiScale">
            </label>
            <label class="field">Дальность обзора <output>${Math.round((s.graphics.viewDistance ?? 1) * 100)}%</output>
              <input type="range" min="0.5" max="1.4" step="0.05" value="${s.graphics.viewDistance ?? 1}" data-set="graphics.viewDistance">
            </label>
          </div>
          <div class="toggle-grid">
            ${toggle('graphics.postfx', 'Постобработка', s.graphics.postfx)}
            ${toggle('graphics.antialias', 'Сглаживание', s.graphics.antialias)}
            ${toggle('graphics.dynamicQuality', 'Адаптивное качество', s.graphics.dynamicQuality)}
            ${toggle('game.showFps', 'Счётчик FPS', s.game.showFps)}
          </div>
        </section>

        <section class="settings-section">
          <h3>Звук</h3>
          <div class="settings-grid">
            ${slider('audio.master', 'Общая громкость', s.audio.master)}
            ${slider('audio.music', 'Музыка', s.audio.music)}
            ${slider('audio.sfx', 'Эффекты', s.audio.sfx)}
            ${slider('audio.ui', 'Интерфейс', s.audio.ui)}
            ${slider('audio.ambience', 'Окружение', s.audio.ambience)}
          </div>
        </section>

        <section class="settings-section">
          <h3>Игра</h3>
          <div class="toggle-grid">
            ${toggle('game.quickCast', 'Быстрое применение (Quick Cast)', s.game.quickCast)}
            ${toggle('game.autoAttack', 'Автоатака по умолчанию', s.game.autoAttack)}
            ${toggle('game.edgePan', 'Прокрутка камеры у края экрана', s.game.edgePan)}
            ${toggle('game.healthbars', 'Полоски здоровья над юнитами', s.game.healthbars)}
          </div>
          <label class="field">Скорость камеры <output>${Math.round((s.game.cameraSpeed ?? 1) * 100)}%</output>
            <input type="range" min="0.5" max="1.8" step="0.1" value="${s.game.cameraSpeed ?? 1}" data-set="game.cameraSpeed">
          </label>
        </section>

        <section class="settings-section">
          <h3>Клавиши</h3>
          <p class="muted">Нажмите на клавишу, затем любую кнопку клавиатуры, чтобы переназначить.</p>
          <div class="keybind-grid">
            ${CONTROL_ROWS.map(([key, label]) => `
              <div class="keybind-row">
                <span>${esc(label)}</span>
                <button class="keybind-btn" data-bind="${key}">${esc(keyLabel(this.settings.controls[key]))}</button>
              </div>`).join('')}
          </div>
        </section>
      </div>
      <div class="settings-foot">
        <button class="btn ghost reset-settings">Сбросить</button>
        <div class="settings-saved">Изменения сохраняются автоматически</div>
        ${this.onClose ? '<button class="btn primary settings-done">Готово</button>' : ''}
      </div>
    `;
    root.addEventListener('click', (e) => this.onClick(e));
    root.addEventListener('input', (e) => this.onInput(e));
    root.addEventListener('change', (e) => this.onInput(e));
    return root;
  }

  onClick(e) {
    const preset = e.target.closest('[data-preset]');
    if (preset) {
      this.settings.graphics.preset = preset.dataset.preset;
      for (const b of this.root.querySelectorAll('.quality-btn')) b.classList.toggle('active', b === preset);
      this.audio?.play('ui_tab');
      this.changed();
      return;
    }
    const bind = e.target.closest('[data-bind]');
    if (bind) {
      if (this.rebinding) this.rebinding.classList.remove('listening');
      this.rebinding = bind;
      bind.classList.add('listening');
      bind.textContent = 'Нажмите клавишу…';
      this.audio?.play('ui_click');
      return;
    }
    if (e.target.closest('.settings-close') || e.target.closest('.settings-done')) {
      this.close();
      return;
    }
    if (e.target.closest('.reset-settings')) {
      const fresh = structuredClone(DEFAULT_SETTINGS);
      Object.assign(this.settings.graphics, fresh.graphics);
      Object.assign(this.settings.audio, fresh.audio);
      Object.assign(this.settings.game, fresh.game);
      Object.assign(this.settings.controls, fresh.controls);
      this.rebuild();
      this.changed();
      this.audio?.play('ui_back');
    }
  }

  onInput(e) {
    const target = e.target.closest('[data-set]');
    if (!target) return;
    const key = target.dataset.set;
    let value;
    if (target.type === 'checkbox') value = target.checked;
    else if (target.type === 'range') value = Number(target.value);
    else if (target.tagName === 'SELECT' && !Number.isNaN(Number(target.value)) && target.value !== '') value = Number(target.value);
    else value = target.value;
    setPath(this.settings, key, value);
    const output = target.parentElement?.querySelector('output');
    if (output) {
      if (key === 'graphics.renderScale' || key === 'graphics.particles' || key === 'graphics.uiScale' ||
          key === 'graphics.viewDistance' || key === 'game.cameraSpeed') {
        output.textContent = Math.round(value * 100) + '%';
      } else if (key.startsWith('audio.')) {
        output.textContent = Math.round(value * 100) + '%';
      }
    }
    this.changed();
  }

  changed() {
    if (this.audio) this.audio.setVolumes(this.settings.audio);
    this.onChange(this.settings);
  }

  captureKey(e) {
    if (!this.rebinding) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.code === 'Escape') {
      const btn = this.rebinding;
      this.rebinding = null;
      btn.classList.remove('listening');
      btn.textContent = keyLabel(this.settings.controls[btn.dataset.bind]);
      return;
    }
    const key = e.code;
    const used = Object.entries(this.settings.controls).find(([k, v]) => v === key && k !== this.rebinding.dataset.bind);
    if (used) {
      this.flash('Эта клавиша уже занята');
      return;
    }
    this.settings.controls[this.rebinding.dataset.bind] = key;
    this.rebinding.textContent = keyLabel(key);
    this.rebinding.classList.remove('listening');
    this.rebinding = null;
    this.changed();
    this.audio?.play('ui_tab');
  }

  flash(text) {
    let node = this.root.querySelector('.settings-flash');
    if (!node) {
      node = el('div', 'settings-flash');
      this.root.appendChild(node);
    }
    node.textContent = text;
    node.classList.add('show');
    clearTimeout(this._flashTimer);
    this._flashTimer = setTimeout(() => node.classList.remove('show'), 1600);
  }

  rebuild() {
    const fresh = this.build();
    this.root.replaceWith(fresh);
    this.root = fresh;
  }

  close() {
    if (this.onClose) this.onClose();
    else this.root.dispatchEvent(new CustomEvent('settings-close'));
  }

  destroy() {
    window.removeEventListener('keydown', this._onKey, true);
    clearTimeout(this._flashTimer);
  }
}

function toggle(path, label, checked) {
  return `<label class="toggle-row"><span>${esc(label)}</span><input type="checkbox" data-set="${path}" ${checked ? 'checked' : ''}><i></i></label>`;
}

function slider(path, label, value) {
  return `<label class="field">${esc(label)} <output>${Math.round((value ?? 0) * 100)}%</output>
    <input type="range" min="0" max="1" step="0.01" value="${value ?? 0}" data-set="${path}">
  </label>`;
}
