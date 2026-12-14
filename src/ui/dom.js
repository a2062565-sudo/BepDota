// DOM-утилиты интерфейса BepDota.
export function el(tag, className = '', html = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (html !== '') node.innerHTML = html;
  return node;
}

export function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

export function fmtTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function fmtNum(value) {
  return Math.round(value || 0).toLocaleString('ru-RU');
}

export function fmtClock(ts) {
  try {
    return new Date(ts).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit' });
  } catch { return '—'; }
}

export function qs(root, selector) { return root.querySelector(selector); }
export function qsa(root, selector) { return [...root.querySelectorAll(selector)]; }

export function debounce(fn, ms = 120) {
  let timer = 0;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

export function keyLabel(code) {
  if (!code) return '—';
  const map = {
    Escape: 'Esc', Space: 'Пробел', Enter: 'Enter', Tab: 'Tab', ShiftLeft: 'Левый Shift', ShiftRight: 'Правый Shift',
    ControlLeft: 'Левый Ctrl', ControlRight: 'Правый Ctrl', AltLeft: 'Левый Alt', AltRight: 'Правый Alt',
    ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
    MouseLeft: 'ЛКМ', MouseRight: 'ПКМ', MouseMiddle: 'СКМ',
  };
  if (map[code]) return map[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num' + code.slice(6);
  return code;
}

export function statLine(label, value) {
  return `<div class="stat-line"><span>${esc(label)}</span><b>${esc(value)}</b></div>`;
}
