// Процедурная 2D-графика: портреты героев и иконки. Всё рисуется на canvas,
// поэтому игра не зависит от внешних CDN и корректно работает на GitHub Pages.

import { makeCanvas, mulberry32, clamp, shiftHex, shade } from '../core/utils.js';
import { ATTR_COLOR } from '../data/heroes.js';

const iconCache = new Map();
const portraitCache = new Map();

function canvasURL(c) { return c.toDataURL('image/png'); }

// ────────────────────────── Символы ──────────────────────────
export function drawSymbol(ctx, key, color = '#ffffff') {
  const k = key || 'rune';
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 10;
  const S = (fn) => { ctx.save(); fn(); ctx.restore(); };
  const poly = (pts, fill = true, stroke = false, lw = 4) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
    if (fill) ctx.fill();
    if (stroke) { ctx.lineWidth = lw; ctx.stroke(); }
  };
  const line = (pts, lw = 4) => {
    ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.lineWidth = lw; ctx.stroke();
  };
  const circle = (x, y, r, fill = false, lw = 4) => {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) ctx.fill(); else { ctx.lineWidth = lw; ctx.stroke(); }
  };
  const group = (draw) => { S(draw); };

  switch (k) {
    case 'bolt': case 'lightning': case 'storm': case 'spark':
      poly([[8, -46], [-22, 4], [2, 4], [-12, 46], [28, -8], [4, -8]], true);
      if (k === 'storm') { line([[-36, -34], [-28, -22]], 3); line([[34, 24], [42, 36]], 3); circle(36, -30, 3, true); }
      break;
    case 'shield': case 'barrier': case 'bkb':
      poly([[-34, -38], [0, -48], [34, -38], [30, 6], [0, 42], [-30, 6]], false, true, 5);
      line([[0, -28], [0, 22]], 3);
      if (k === 'bkb') { poly([[-24, -30], [0, -36], [24, -30], [20, 0], [0, 28], [-20, 0]], true); }
      break;
    case 'fist':
      poly([[-26, 22], [-30, -8], [-18, -30], [-4, -34], [2, -20], [12, -32], [24, -24], [24, 2], [16, 28]], true);
      line([[-16, -10], [-12, 14]], 2);
      break;
    case 'stone': case 'rocks': case 'mountain':
      poly([[-40, 32], [-22, -18], [-6, 6], [8, -38], [26, -2], [40, 32]], true);
      if (k === 'mountain') line([[-22, 8], [-8, 20], [8, -8], [22, 14]], 2);
      break;
    case 'quake': case 'shockwave':
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(0, 18, 10 + i * 10, Math.PI * 1.08, Math.PI * 1.92); ctx.lineWidth = 4 - i * 0.5; ctx.stroke(); }
      poly([[-14, -40], [-2, -14], [-18, -10], [0, 22], [10, 0], [-4, 2]], true);
      break;
    case 'golem': case 'titan':
      poly([[-32, -26], [-12, -36], [12, -36], [32, -26], [38, 10], [22, 38], [-22, 38], [-38, 10]], true);
      ctx.fillStyle = 'rgba(0,0,0,0.4)'; circle(-12, -6, 5, true); circle(12, -6, 5, true); ctx.fillStyle = color;
      break;
    case 'claw': case 'clawstorm':
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.arc(-24 + i * 12, 10, 34, -1.1, 0.1 + i * 0.1);
        ctx.lineWidth = 6; ctx.stroke();
      }
      break;
    case 'bite': case 'fang':
      poly([[-34, -20], [0, -8], [34, -20], [22, 26], [0, 38], [-22, 26]], true);
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; poly([[-20, -12], [-10, -4], [-18, 6]], true); poly([[8, -4], [20, -12], [16, 8]], true);
      break;
    case 'moon': case 'bloodmoon': case 'moonarrow':
      ctx.beginPath(); ctx.arc(0, 0, 38, 0.5, Math.PI * 2 - 0.5); ctx.strokeStyle = color; ctx.lineWidth = 7; ctx.stroke();
      ctx.globalCompositeOperation = 'destination-out'; ctx.beginPath(); ctx.arc(14, -6, 30, 0, Math.PI * 2); ctx.fill();
      break;
    case 'moonarrow': case 'arrow': case 'snipe':
      line([[-36, 30], [26, -26]], 5);
      poly([[26, -26], [10, -24], [24, -10]], true);
      if (k === 'snipe') circle(0, 0, 16, false, 2);
      if (k === 'moonarrow') circle(-38, -34, 10, false, 3);
      break;
    case 'volley': case 'bonerain':
      for (let i = -2; i <= 2; i++) line([[i * 14 - 8, 40], [i * 14 + 14, -38]], 3);
      break;
    case 'charge': case 'dash': case 'jump': case 'leap':
      line([[-40, 30], [10, -20]], 6);
      poly([[10, -20], [-2, -18], [8, -4]], true);
      line([[-22, 24], [-8, 26]], 3); line([[-26, 10], [-12, 12]], 3);
      break;
    case 'hoof':
      poly([[-20, -34], [12, -40], [26, -16], [30, 18], [10, 38], [-20, 26]], true);
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; circle(12, -16, 6, true);
      break;
    case 'roar': case 'silence': case 'hex':
      ctx.beginPath(); ctx.ellipse(0, 6, 30, 38, 0, 0, Math.PI * 2); ctx.lineWidth = 5; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, 6, 14, 24, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fill();
      if (k === 'silence') line([[-32, -32], [32, 32]], 6);
      if (k === 'hex') { poly([[-20, -24], [20, -24], [0, 0]], true); circle(0, 16, 12, false, 3); }
      break;
    case 'fireball': case 'flame': case 'firestorm': case 'phoenix':
      ctx.beginPath();
      ctx.moveTo(0, 42);
      ctx.bezierCurveTo(-40, 22, -24, -8, -10, -42);
      ctx.bezierCurveTo(-2, -16, 12, -12, 8, -30);
      ctx.bezierCurveTo(34, 0, 30, 28, 0, 42);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.ellipse(0, 18, 10, 18, 0, 0, Math.PI * 2); ctx.fill();
      break;
    case 'wallfire':
      poly([[-40, 40], [-40, -10], [-22, -30], [-10, 0], [6, -40], [18, -6], [30, -24], [40, 2], [40, 40]], true);
      break;
    case 'heal': case 'blessing': case 'regen':
      poly([[-14, -38], [14, -38], [14, -14], [38, -14], [38, 14], [14, 14], [14, 38], [-14, 38], [-14, 14], [-38, 14], [-38, -14], [-14, -14]], true);
      if (k !== 'regen') { ctx.strokeStyle = 'rgba(255,255,255,0.8)'; circle(0, 0, 26, false, 2); }
      break;
    case 'icehand': case 'ice': case 'prison': case 'freeze':
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; line([[Math.cos(a) * 12, Math.sin(a) * 12], [Math.cos(a) * 44, Math.sin(a) * 44]], 4); line([[Math.cos(a) * 30, Math.sin(a) * 30], [Math.cos(a + 0.5) * 38, Math.sin(a + 0.5) * 38]], 3); }
      circle(0, 0, 10, true);
      if (k === 'prison') poly([[-34, -30], [-20, -46], [20, -46], [34, -30], [28, 30], [0, 44], [-28, 30]], false, true, 3);
      break;
    case 'snowflake': case 'frostnova': case 'winter': case 'blizzard':
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; line([[0, 0], [Math.cos(a) * 42, Math.sin(a) * 42]], 4); line([[Math.cos(a) * 28, Math.sin(a) * 28], [Math.cos(a + 0.35) * 40, Math.sin(a + 0.35) * 40]], 3); }
      circle(0, 0, 7, true);
      break;
    case 'sun': case 'dawn': case 'star':
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; line([[Math.cos(a) * 22, Math.sin(a) * 22], [Math.cos(a) * (i % 2 ? 34 : 45), Math.sin(a) * (i % 2 ? 34 : 45)]], 4); }
      circle(0, 0, 18, true);
      break;
    case 'axe':
      poly([[-6, 42], [-14, -12], [-22, -30], [0, -46], [22, -30], [14, -12], [6, 42]], true);
      line([[14, 20], [36, 32], [28, 40]], 4);
      break;
    case 'rage': case 'strength': case 'poison': case 'venom': case 'plague':
      if (k === 'rage') {
        poly([[-38, -10], [-22, -26], [-10, -16], [-20, 10], [-8, 30], [-30, 24]], true);
        poly([[38, -10], [22, -26], [10, -16], [20, 10], [8, 30], [30, 24]], true);
        circle(0, 4, 14, true);
      } else if (k === 'strength') {
        poly([[-28, -40], [0, -26], [28, -40], [24, 10], [0, 42], [-24, 10]], true);
        line([[0, -20], [0, 28]], 3);
      } else {
        ctx.beginPath(); ctx.moveTo(0, 42); ctx.bezierCurveTo(-40, 20, -24, -20, 0, -42); ctx.bezierCurveTo(24, -20, 40, 20, 0, 42); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.arc(-10, 6, 7, 0, Math.PI * 2); ctx.fill();
      }
      break;
    case 'cleave': case 'slash': case 'blades': case 'mistblade':
      ctx.beginPath(); ctx.arc(-20, 20, 48, -1.5, 0.6); ctx.lineWidth = 6; ctx.stroke();
      ctx.beginPath(); ctx.arc(-36, 4, 52, -0.7, 1.1); ctx.lineWidth = 3; ctx.stroke();
      poly([[22, -38], [30, -26], [12, -8], [4, -20]], true);
      break;
    case 'skull': case 'souls': case 'soul': case 'necromancy':
      ctx.beginPath(); ctx.arc(0, -8, 30, 0, Math.PI * 2); ctx.fill();
      poly([[-18, 14], [-8, 40], [8, 40], [18, 14]], true);
      ctx.fillStyle = 'rgba(0,0,0,0.8)'; circle(-11, -8, 7, true); circle(11, -8, 7, true); poly([[-5, 8], [0, 18], [5, 8]], true);
      break;
    case 'bone': case 'spike': case 'thorn':
      poly([[-6, 44], [-14, 2], [-26, -40], [0, -20], [18, -44], [12, 0], [8, 44]], true);
      break;
    case 'skeleton': case 'army':
      circle(0, -20, 16, false, 4); poly([[-14, -6], [-24, 26], [-10, 32], [0, 6], [10, 32], [24, 26], [14, -6]], false, true, 3);
      if (k === 'army') { circle(-30, -8, 9, false, 2); circle(30, -8, 9, false, 2); }
      break;
    case 'crack': case 'rift': case 'execute':
      poly([[-10, -44], [2, -12], [-12, -4], [4, 14], [-2, 44], [18, 8], [4, 0], [16, -20]], true);
      if (k !== 'execute') { line([[-40, -22], [-18, -18]], 2); line([[26, 24], [44, 28]], 2); }
      break;
    case 'boot': line([[-30, 24], [8, 24], [8, -4], [24, -4], [38, 24], [38, 40], [-30, 40]], 6);
      line([[-20, 34], [24, 34]], 2); break;
    case 'comet': case 'meteor':
      circle(14, -22, 18, true);
      for (let i = 0; i < 4; i++) line([[14 - i * 10, -22 + i * 8], [-28 - i * 4, 12 + i * 8]], 4 - i * 0.6);
      break;
    case 'bear': case 'fox': case 'wolf': case 'beast': case 'paw':
      if (k === 'paw') { circle(0, 8, 18, true); circle(-24, -12, 9, true); circle(0, -22, 9, true); circle(24, -12, 9, true); break; }
      poly([[-32, -30], [-24, -44], [-8, -34], [0, -36], [8, -34], [24, -44], [32, -30], [26, 6], [0, 38], [-26, 6]], true);
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; circle(-12, -10, 4, true); circle(12, -10, 4, true); poly([[0, 2], [-6, 12], [6, 12]], true);
      break;
    case 'leaf': case 'forest': case 'nature': case 'root': case 'bless':
      if (k === 'root' || k === 'bless') {
        line([[0, 40], [0, -30]], 5);
        for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, 10); ctx.quadraticCurveTo(s * 34, -2, s * 30, -26); ctx.quadraticCurveTo(s * 10, -18, 0, 10); ctx.fill(); }
      } else {
        ctx.beginPath(); ctx.moveTo(-36, 28); ctx.bezierCurveTo(-26, -32, 20, -42, 38, -38); ctx.bezierCurveTo(34, 8, 4, 36, -36, 28); ctx.fill();
        line([[-30, 24], [24, -24]], 3);
      }
      break;
    case 'swamp': case 'plague': case 'bubble': case 'mist':
      for (let i = 0; i < 3; i++) { circle(-22 + i * 22, 16 - i * 8, 10 + i * 4, false, 3); }
      line([[-38, 34], [38, 34]], 4);
      break;
    case 'cloak': case 'hood': case 'cowl': case 'invis': case 'shadow':
      ctx.beginPath(); ctx.moveTo(0, -42); ctx.bezierCurveTo(34, -22, 30, 22, 26, 40); ctx.lineTo(-26, 40); ctx.bezierCurveTo(-30, 22, -34, -22, 0, -42); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.beginPath(); ctx.ellipse(0, -10, 17, 22, 0, 0, Math.PI * 2); ctx.fill();
      if (k === 'invis') { ctx.strokeStyle = color; ctx.globalAlpha = 0.6; circle(0, 0, 44, false, 2); }
      break;
    case 'dagger': case 'sword': case 'blade':
      poly([[0, -44], [10, -24], [6, 18], [0, 28], [-6, 18], [-10, -24]], true);
      line([[-22, 20], [22, 20]], 5);
      line([[0, 20], [0, 40]], 4);
      if (k === 'dagger') { ctx.globalAlpha = 0.7; ctx.translate(20, 8); ctx.rotate(0.35); poly([[-2, -26], [5, -14], [2, 10], [-2, 16], [-6, 10], [-7, -14]], true); }
      break;
    case 'wind': case 'haste': case 'cyclone':
      for (let i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.arc(0, -16 + i * 16, 26 - i * 3, 0.4, Math.PI * 1.7); ctx.lineWidth = 4; ctx.stroke();
      }
      if (k === 'cyclone') { ctx.beginPath(); ctx.arc(0, 0, 44, 0, Math.PI * 2); ctx.lineWidth = 2; ctx.stroke(); }
      break;
    case 'evade': case 'dance': case 'mirror': case 'step':
      ctx.beginPath(); ctx.ellipse(0, 0, 20, 42, 0.5, 0, Math.PI * 2); ctx.lineWidth = 4; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, 0, 20, 42, -0.5, 0, Math.PI * 2); ctx.stroke();
      if (k === 'mirror') { ctx.globalAlpha = 0.4; circle(30, 0, 12, false, 2); }
      break;
    case 'eclipse': case 'void': case 'chaos':
      circle(0, 0, 32, true);
      ctx.globalCompositeOperation = 'destination-out'; circle(16, -8, 26, true);
      ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; circle(Math.cos(a) * 44, Math.sin(a) * 44, 2, true); }
      break;
    case 'sand': case 'sandstorm':
      for (let i = 0; i < 4; i++) line([[-38 + i * 4, 24 - i * 12], [36 - i * 6, 12 - i * 10]], 3);
      circle(18, -16, 14, true);
      break;
    case 'gas': case 'smoke':
      for (let i = 0; i < 4; i++) { circle(-24 + i * 15, 4 + (i % 2) * 14, 12 + i * 2, false, 3); }
      break;
    case 'drop': case 'blooddrop':
      ctx.beginPath(); ctx.moveTo(0, -42); ctx.bezierCurveTo(28, -8, 26, 20, 0, 38); ctx.bezierCurveTo(-26, 20, -28, -8, 0, -42); ctx.fill();
      break;
    case 'bloodrage': case 'bloodmoon':
      circle(-12, 0, 24, false, 4); circle(14, 0, 24, false, 4); circle(20, -18, 3, true);
      break;
    case 'eye': case 'fate': case 'divine':
      ctx.beginPath(); ctx.ellipse(0, 0, 44, 24, 0, 0, Math.PI * 2); ctx.lineWidth = 4; ctx.stroke();
      circle(0, 0, 12, true);
      if (k === 'divine') { line([[0, -44], [0, -34]], 3); line([[-30, -32], [-22, -24]], 3); line([[30, -32], [22, -24]], 3); }
      break;
    case 'harpoon': case 'hook':
      line([[-38, 38], [18, -20]], 5);
      poly([[18, -20], [6, -14], [14, 0], [30, -8]], true);
      line([[-30, 26], [-8, 34]], 3);
      break;
    case 'wave': case 'water':
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-42, -14 + i * 16); ctx.bezierCurveTo(-20, -30 + i * 16, 0, 2 + i * 16, 42, -14 + i * 16); ctx.lineWidth = 4; ctx.stroke(); }
      break;
    case 'anchor':
      circle(0, -32, 10, false, 4); line([[0, -22], [0, 34]], 5); line([[-18, -4], [18, -4]], 4);
      ctx.beginPath(); ctx.arc(0, 8, 28, 0.2, Math.PI - 0.2); ctx.lineWidth = 4; ctx.stroke();
      break;
    case 'ship':
      poly([[-40, 6], [40, 6], [24, 30], [-24, 30]], true);
      line([[0, 6], [0, -38]], 4);
      ctx.beginPath(); ctx.moveTo(4, -34); ctx.lineTo(34, -14); ctx.lineTo(4, -6); ctx.fill();
      break;
    case 'web': case 'cocoon':
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; line([[0, 0], [Math.cos(a) * 42, Math.sin(a) * 42]], 2); }
      for (let r = 10; r <= 40; r += 10) circle(0, 0, r, false, 2);
      break;
    case 'spider':
      circle(0, 0, 14, true);
      for (let s = -1; s <= 1; s += 2) for (let i = 0; i < 4; i++) {
        const y = -16 + i * 12;
        line([[0, 0], [s * 28, y - 8], [s * 40, y + 10]], 2);
      }
      break;
    case 'spiritfire': case 'soulfire':
      ctx.beginPath(); ctx.moveTo(0, 36); ctx.bezierCurveTo(-28, 18, -20, -16, 0, -38); ctx.bezierCurveTo(20, -16, 28, 18, 0, 36); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; circle(0, 8, 9, true);
      break;
    case 'tails':
      for (let i = -3; i <= 3; i++) {
        ctx.beginPath(); ctx.moveTo(0, 34); ctx.quadraticCurveTo(i * 12, 0, i * 16, -32); ctx.lineWidth = 5 - Math.abs(i) * 0.5; ctx.globalAlpha = 0.85; ctx.stroke();
      }
      break;
    case 'arcane': case 'book': case 'knowledge': case 'rune': case 'greatrune':
      circle(0, 0, 34, false, 3);
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; line([[Math.cos(a) * 20, Math.sin(a) * 20], [Math.cos(a) * 34, Math.sin(a) * 34]], 2); }
      if (k === 'book') { poly([[-32, -28], [0, -34], [32, -28], [30, 26], [0, 34], [-30, 26]], false, true, 3); line([[0, -32], [0, 30]], 2); }
      else circle(0, 0, 13, true);
      break;
    case 'chain': case 'chains':
      for (let i = 0; i < 4; i++) { circle(-30 + i * 20, -10 + i * 8, 9, false, 3); }
      break;
    case 'wrath': case 'judgment': case 'orbital':
      line([[0, -44], [0, 30]], 5);
      poly([[-26, -18], [0, -6], [26, -18], [0, 18]], true);
      break;
    case 'firestorm': case 'flamewall':
      for (let i = 0; i < 3; i++) poly([[-30 + i * 25, 34], [-20 + i * 25, -20], [-10 + i * 25, 10], [0 + i * 25, -36], [10 + i * 25, 34]], true);
      break;
    case 'ritual': case 'pact': case 'sacrifice':
      circle(0, 0, 32, false, 3);
      line([[0, -42], [0, 42]], 3); line([[-38, 0], [38, 0]], 3);
      ctx.globalCompositeOperation = 'destination-out'; circle(0, 0, 16, true); ctx.globalCompositeOperation = 'source-over';
      circle(0, 0, 10, false, 2);
      break;
    case 'portal':
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(0, 0, 16 + i * 11, 40 - i * 6, 0, 0, Math.PI * 2); ctx.lineWidth = 3; ctx.stroke(); }
      circle(0, 0, 8, true);
      break;
    case 'starbeam': case 'starfall':
      poly([[0, -46], [8, -8], [44, 0], [8, 8], [0, 46], [-8, 8], [-44, 0], [-8, -8]], true);
      break;
    case 'flask': case 'potion':
      poly([[-14, -34], [14, -34], [14, -16], [30, 30], [-30, 30], [-14, -16]], false, true, 4);
      ctx.globalAlpha = 0.8; poly([[-22, 6], [22, 6], [26, 24], [-26, 24]], true);
      break;
    case 'coin':
      circle(0, 0, 32, false, 5); circle(0, 0, 22, false, 2);
      line([[0, -14], [0, 14]], 3);
      break;
    case 'transmute':
      circle(-18, 12, 18, false, 4); circle(18, -12, 18, false, 4);
      poly([[18, -30], [30, -18], [12, -18]], true);
      break;
    case 'darkbeam':
      line([[-38, 38], [30, -36]], 8); circle(30, -36, 10, true);
      break;
    case 'trap':
      circle(0, 0, 30, false, 4);
      line([[-22, 20], [0, -18], [22, 20]], 3);
      circle(0, 4, 4, true);
      break;
    case 'mana':
      poly([[0, -40], [34, -4], [20, 34], [-20, 34], [-34, -4]], false, true, 4);
      circle(0, 0, 10, true);
      break;
    case 'clock': case 'time': case 'hourglass':
      if (k === 'hourglass') {
        poly([[-26, -36], [26, -36], [6, 0], [26, 36], [-26, 36], [-6, 0]], false, true, 4);
        ctx.globalAlpha = 0.7; poly([[-16, 24], [16, 24], [0, 8]], true);
      } else {
        circle(0, 0, 38, false, 4); line([[0, 0], [0, -26]], 4); line([[0, 0], [20, 10]], 3);
        for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2; circle(Math.cos(a) * 32, Math.sin(a) * 32, 2.5, true); }
      }
      break;
    case 'curse':
      circle(0, -8, 26, false, 4);
      for (let i = 0; i < 3; i++) line([[-20 + i * 20, 20], [-8 + i * 12, 38]], 3);
      poly([[-12, -18], [0, -4], [12, -18]], true);
      break;
    case 'turret':
      line([[-24, 34], [24, 34]], 5); poly([[-18, 30], [-14, -16], [14, -16], [18, 30]], true);
      line([[0, -16], [0, -36]], 6); circle(0, -40, 7, true);
      break;
    case 'gear':
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; ctx.save(); ctx.rotate(a); poly([[-7, -42], [7, -42], [9, -30], [-9, -30]], true); ctx.restore(); }
      circle(0, 0, 24, false, 7); circle(0, 0, 9, true);
      break;
    case 'eye': case 'sight':
      ctx.beginPath(); ctx.ellipse(0, 0, 42, 24, 0, 0, Math.PI * 2); ctx.lineWidth = 4; ctx.stroke(); circle(0, 0, 12, true); break;
    case 'ward': case 'sentry':
      line([[0, 40], [0, -26]], 6); circle(0, -34, 10, true);
      line([[-24, -6], [24, -6]], 3);
      if (k === 'sentry') { circle(0, -34, 20, false, 2); }
      break;
    case 'bottle': case 'rum':
      poly([[-10, -38], [10, -38], [14, -18], [22, 12], [16, 34], [-16, 34], [-22, 12], [-14, -18]], false, true, 4);
      line([[-18, 10], [18, 10]], 3);
      break;
    case 'scroll':
      poly([[-30, -32], [30, -32], [24, 32], [-24, 32]], false, true, 4);
      line([[-14, -16], [16, -16]], 2); line([[-14, -4], [16, -4]], 2); line([[-14, 8], [8, 8]], 2);
      break;
    case 'crown':
      poly([[-36, 24], [-32, -20], [-14, 2], [0, -34], [14, 2], [32, -20], [36, 24]], true);
      line([[-32, 30], [32, 30]], 3);
      circle(0, -18, 3.5, true);
      break;
    case 'heart':
      ctx.beginPath(); ctx.moveTo(0, 38); ctx.bezierCurveTo(-40, 10, -36, -24, -16, -28); ctx.bezierCurveTo(-4, -30, 0, -18, 0, -12); ctx.bezierCurveTo(0, -18, 4, -30, 16, -28); ctx.bezierCurveTo(36, -24, 40, 10, 0, 38); ctx.fill();
      break;
    case 'crystal': case 'shard': case 'stone':
      poly([[0, -44], [26, -8], [16, 38], [-16, 38], [-26, -8]], true);
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; line([[0, -34], [0, 30]], 2); line([[-18, -6], [18, -6]], 2);
      break;
    case 'orb':
      circle(0, 0, 30, true);
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.ellipse(0, 0, 42, 12, 0.4, 0, Math.PI * 2); ctx.lineWidth = 2; ctx.stroke();
      break;
    case 'hammer': case 'mace':
      line([[-16, 38], [8, -14]], 6);
      poly([[-24, -40], [24, -40], [30, -14], [-30, -14]], true);
      if (k === 'mace') { poly([[-20, -46], [0, -54], [20, -46], [10, -28], [-10, -28]], true); }
      break;
    case 'staff': case 'rod': case 'scepter':
      line([[-22, 42], [16, -26]], 6);
      circle(22, -36, 12, true); circle(22, -36, 20, false, 2);
      break;
    case 'bow': case 'crossbow':
      ctx.beginPath(); ctx.arc(-10, 0, 40, -1.2, 1.2); ctx.lineWidth = 6; ctx.stroke();
      line([[4, -38], [4, 38]], 2); line([[-30, 0], [38, 0]], 2);
      break;
    case 'scythe': case 'harvest':
      line([[-14, 42], [18, -34]], 6);
      ctx.beginPath(); ctx.arc(34, -30, 30, 1.7, 3.9); ctx.lineWidth = 6; ctx.stroke();
      break;
    case 'spear': case 'trident':
      line([[-18, 40], [16, -32]], 5);
      poly([[16, -32], [8, -24], [26, -10]], true);
      if (k === 'trident') { line([[8, -30], [24, -38]], 3); line([[22, -26], [38, -34]], 3); }
      break;
    case 'feather': case 'wing':
      ctx.beginPath(); ctx.moveTo(-34, 34); ctx.bezierCurveTo(-24, -30, 18, -40, 38, -32); ctx.bezierCurveTo(30, 8, 0, 30, -34, 34); ctx.fill();
      line([[-30, 30], [24, -22]], 2);
      if (k === 'wing') { ctx.globalAlpha = 0.5; ctx.save(); ctx.scale(-1, 1); ctx.beginPath(); ctx.moveTo(-34, 34); ctx.bezierCurveTo(-24, -30, 18, -40, 38, -32); ctx.bezierCurveTo(30, 8, 0, 30, -34, 34); ctx.fill(); ctx.restore(); }
      break;
    case 'scale': case 'armor':
      for (let r = -1; r <= 2; r++) for (let c = -1; c <= 1; c++) {
        ctx.beginPath(); ctx.arc(c * 20, r * 18 + (c % 2) * 8, 12, 0, Math.PI); ctx.lineWidth = 2; ctx.stroke();
      }
      break;
    case 'dragon': case 'dragonfire':
      ctx.beginPath(); ctx.moveTo(-40, 20); ctx.bezierCurveTo(-20, -34, 16, -20, 30, -38); ctx.bezierCurveTo(38, -12, 30, 20, 8, 28); ctx.bezierCurveTo(-8, 34, -24, 30, -40, 20); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; circle(18, -18, 4, true);
      if (k === 'dragonfire') { ctx.fillStyle = color; poly([[30, 4], [46, -10], [40, 12]], true); }
      break;
    case 'lotus': case 'flower':
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 - Math.PI / 2; ctx.save(); ctx.rotate(a); ctx.beginPath(); ctx.ellipse(0, -22, 12, 24, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
      circle(0, 0, 10, true);
      break;
    case 'sheep':
      circle(-16, 0, 18, true); circle(10, -8, 16, true); circle(16, 10, 12, true);
      circle(28, -22, 7, false, 3);
      break;
    case 'disk':
      circle(0, 0, 38, false, 6); circle(0, 0, 26, false, 2); line([[-27, 0], [27, 0]], 3);
      break;
    case 'pipe':
      ctx.beginPath(); ctx.arc(-10, 0, 28, -0.4, Math.PI + 0.6); ctx.lineWidth = 8; ctx.stroke();
      line([[12, 20], [34, 36]], 7);
      break;
    case 'medal': case 'bracelet':
      circle(0, 0, 30, false, 4);
      poly([[0, -20], [8, -2], [28, 6], [10, 14], [0, 32], [-10, 14], [-28, 6], [-8, -2]], true);
      break;
    case 'urn': case 'vessel':
      poly([[-26, -20], [26, -20], [18, 34], [-18, 34]], false, true, 4);
      line([[-30, -20], [30, -20]], 4); line([[-14, 6], [14, 6]], 2);
      break;
    case 'drum':
      poly([[-30, -24], [30, -24], [24, 30], [-24, 30]], false, true, 4);
      ctx.beginPath(); ctx.ellipse(0, -24, 30, 9, 0, 0, Math.PI * 2); ctx.stroke();
      line([[-30, -24], [-36, -40]], 2); line([[30, -24], [36, -40]], 2);
      break;
    case 'mekansm':
      poly([[0, -40], [32, -8], [24, 32], [-24, 32], [-32, -8]], false, true, 4);
      line([[0, -18], [0, 20]], 5); line([[-18, 0], [18, 0]], 5);
      break;
    case 'hand': case 'glove':
      poly([[-28, 34], [-32, -2], [-18, -22], [-20, -38], [-6, -36], [0, -20], [4, -40], [18, -36], [16, -16], [26, -26], [34, -12], [22, 12], [16, 34]], true);
      break;
    case 'broom':
      line([[-26, 38], [14, -28]], 5);
      for (let i = -2; i <= 2; i++) line([[-26 + i * 7, 28], [-44 + i * 8, 44]], 3);
      circle(18, -34, 8, true);
      break;
    case 'mask':
      ctx.beginPath(); ctx.moveTo(0, -40); ctx.bezierCurveTo(34, -30, 30, 16, 0, 40); ctx.bezierCurveTo(-30, 16, -34, -30, 0, -40); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.beginPath(); ctx.ellipse(-11, -8, 7, 3, 0.15, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.ellipse(11, -8, 7, 3, -0.15, 0, Math.PI * 2); ctx.fill();
      break;
    case 'idol': case 'totem':
      poly([[-16, 40], [-22, -20], [0, -42], [22, -20], [16, 40]], true);
      circle(0, -8, 8, false, 3); line([[-20, 20], [20, 20]], 2);
      break;
    case 'aegis':
      poly([[0, -44], [34, -22], [30, 20], [0, 44], [-30, 20], [-34, -22]], false, true, 5);
      poly([[0, -26], [16, -14], [0, 24], [-16, -14]], true);
      break;
    case 'cheese':
      poly([[-34, 24], [-18, -26], [34, -26], [34, 24]], true);
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; circle(-14, 2, 6, true); circle(4, 10, 4, true); circle(18, -6, 5, true);
      break;
    case 'ring':
      circle(0, 0, 30, false, 6); circle(0, 0, 18, false, 2);
      poly([[0, -38], [8, -54], [16, -34]], true);
      break;
    case 'twig':
      line([[-20, 38], [8, -20]], 5); line([[8, -20], [24, -38]], 3); line([[8, -20], [-16, -32]], 3);
      poly([[24, -38], [10, -34], [20, -24]], true);
      break;
    case 'helm': case 'headdress':
      ctx.beginPath(); ctx.moveTo(-30, 26); ctx.bezierCurveTo(-34, -28, 32, -28, 30, 26); ctx.lineTo(18, 38); ctx.lineTo(-18, 38); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; poly([[-24, 4], [-4, 4], [-4, 16], [-24, 16]], true); poly([[4, 4], [24, 4], [24, 16], [4, 16]], true);
      break;
    case 'bkb':
      poly([[-28, -32], [0, -42], [28, -32], [24, 4], [0, 34], [-24, 4]], true);
      break;
    case 'lens':
      circle(0, 0, 26, false, 5); line([[-28, 28], [-44, 44]], 6); line([[-6, -18], [12, 10]], 2);
      break;
    case 'core':
      circle(0, 0, 24, true); circle(0, 0, 38, false, 2); circle(0, 0, 44, false, 1);
      break;
    case 'crest':
      poly([[-30, 22], [-22, -32], [0, -42], [22, -32], [30, 22], [0, 40]], true);
      circle(0, 0, 8, false, 3);
      break;
    case 'soulfire':
      break;
    case 'fate':
      circle(0, 0, 28, false, 3);
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 - Math.PI / 2; line([[0, 0], [Math.cos(a) * 38, Math.sin(a) * 38]], 2); }
      circle(0, 0, 5, true);
      break;
    case 'judgment':
      poly([[0, -44], [10, -10], [34, 0], [10, 10], [0, 44], [-10, 10], [-34, 0], [-10, -10]], true);
      break;
    case 'snipe':
      circle(0, 0, 34, false, 3); circle(0, 0, 18, false, 2); line([[-46, 0], [-10, 0]], 4); line([[10, 0], [46, 0]], 4); line([[0, -46], [0, -10]], 4); line([[0, 10], [0, 46]], 4); circle(0, 0, 4, true);
      break;
    case 'ice':
      break;
    case 'foxfire': case 'trick':
      circle(0, 0, 16, true); circle(0, 0, 30, false, 3);
      for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2; circle(Math.cos(a) * 30, Math.sin(a) * 30, 4, true); }
      break;
    case 'book':
      break;
    default:
      // Универсальная руна
      circle(0, 0, 34, false, 3);
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; line([[Math.cos(a) * 20, Math.sin(a) * 20], [Math.cos(a) * 32, Math.sin(a) * 32]], 2); }
      circle(0, 0, 9, true);
      break;
  }
  ctx.restore();
}

// ────────────────────────── Иконки способностей ──────────────────────────
export function abilityIcon(ability, size = 112) {
  const key = `ab:${ability.id || ability.name}:${ability.color}:${size}`;
  if (iconCache.has(key)) return iconCache.get(key);
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const rnd = mulberry32(hashCode(ability.name + ability.kind));
  const col = ability.color || '#e3c06a';
  const bg = ctx.createRadialGradient(size * 0.5, size * 0.35, 2, size * 0.5, size * 0.55, size * 0.72);
  bg.addColorStop(0, shiftHex(col, 0, 8, -18));
  bg.addColorStop(0.55, '#1a1b20');
  bg.addColorStop(1, '#08090c');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, size, size);
  // декоративные дуги
  ctx.save(); ctx.translate(size / 2, size / 2); ctx.rotate(rnd() * Math.PI);
  ctx.strokeStyle = hexA(col, 0.14); ctx.lineWidth = 1;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(0, 0, size * (0.32 + i * 0.09), rnd() * 2, rnd() * 4 + 2); ctx.stroke(); }
  ctx.restore();
  // частицы
  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = hexA(col, 0.15 + rnd() * 0.5);
    ctx.beginPath(); ctx.arc(size * (0.12 + rnd() * 0.76), size * (0.1 + rnd() * 0.8), 0.6 + rnd() * 1.8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.save();
  ctx.translate(size / 2, size / 2);
  const sc = (size / 112) * (ability.ult ? 0.78 : 0.74);
  ctx.scale(sc, sc);
  drawSymbol(ctx, ability.icon, col);
  ctx.restore();
  // рамка
  ctx.strokeStyle = ability.ult ? 'rgba(235,196,110,0.95)' : hexA(col, 0.55);
  ctx.lineWidth = ability.ult ? 2.5 : 1.5;
  ctx.strokeRect(2, 2, size - 4, size - 4);
  ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 1;
  ctx.strokeRect(5, 5, size - 10, size - 10);
  const url = canvasURL(c);
  iconCache.set(key, url);
  return url;
}

// ────────────────────────── Иконки предметов ──────────────────────────
export function itemIcon(item, size = 96) {
  const key = `it:${item.id}:${size}`;
  if (iconCache.has(key)) return iconCache.get(key);
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const rnd = mulberry32(hashCode(item.id));
  const col = item.color || '#c8b070';
  const bg = ctx.createRadialGradient(size * 0.5, size * 0.4, 2, size * 0.5, size * 0.55, size * 0.72);
  bg.addColorStop(0, shiftHex(col, 0, -8, -24));
  bg.addColorStop(0.65, '#15161a');
  bg.addColorStop(1, '#07080a');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, size, size);
  // ромбовидная грань
  ctx.save(); ctx.translate(size / 2, size / 2); ctx.rotate(rnd() * Math.PI);
  ctx.strokeStyle = hexA(col, 0.18); ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, -size * 0.36); ctx.lineTo(size * 0.36, 0); ctx.lineTo(0, size * 0.36); ctx.lineTo(-size * 0.36, 0); ctx.closePath(); ctx.stroke();
  ctx.restore();
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = hexA(col, 0.12 + rnd() * 0.35);
    ctx.beginPath(); ctx.arc(size * (0.12 + rnd() * 0.76), size * (0.1 + rnd() * 0.8), 0.7 + rnd() * 1.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.save();
  ctx.translate(size / 2, size / 2);
  const sc = size / 112 * 0.72;
  ctx.scale(sc, sc);
  drawSymbol(ctx, item.icon, col);
  ctx.restore();
  const isNeutral = item.neutral;
  ctx.strokeStyle = isNeutral ? 'rgba(214,180,105,0.9)' : hexA(col, 0.45);
  ctx.lineWidth = isNeutral ? 2.2 : 1.2;
  ctx.strokeRect(2, 2, size - 4, size - 4);
  if (item.secret) { ctx.strokeStyle = 'rgba(190,120,255,0.65)'; ctx.lineWidth = 2; ctx.strokeRect(6, 6, size - 12, size - 12); }
  const url = canvasURL(c);
  iconCache.set(key, url);
  return url;
}

// ────────────────────────── Портреты героев ──────────────────────────
export function heroPortrait(hero, paletteOverride = null, size = 256) {
  const palette = { ...hero.palette, ...(paletteOverride || {}) };
  const key = `h:${hero.id}:${paletteOverride ? JSON.stringify(paletteOverride) : 'base'}:${size}`;
  if (portraitCache.has(key)) return portraitCache.get(key);
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const rnd = mulberry32(hashCode(hero.id));
  const attr = ATTR_COLOR[hero.attr] || '#c8a05a';
  const skin = palette.skin || '#c8a080';
  const primary = palette.primary || '#3a4a5a';
  const secondary = palette.secondary || '#c8a05a';
  const metal = palette.metal || '#9aa8b0';
  const cloth = palette.cloth || '#1a2028';
  const glow = palette.glow || '#e0c080';
  const eye = palette.eye || glow;

  // Фон
  let bg = ctx.createRadialGradient(size * 0.5, size * 0.36, 4, size * 0.5, size * 0.5, size * 0.76);
  bg.addColorStop(0, shiftHex(attr, 0, -10, -26));
  bg.addColorStop(0.5, '#141820');
  bg.addColorStop(1, '#06080b');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, size, size);
  // Диагональный свет
  const light = ctx.createLinearGradient(0, 0, size, size);
  light.addColorStop(0, hexA(glow, 0.18));
  light.addColorStop(0.4, 'rgba(0,0,0,0)');
  light.addColorStop(1, hexA(primary, 0.15));
  ctx.fillStyle = light; ctx.fillRect(0, 0, size, size);
  // Рунный круг
  ctx.save(); ctx.translate(size / 2, size * 0.52); ctx.rotate(rnd() * 0.8);
  ctx.strokeStyle = hexA(glow, 0.13); ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(0, 0, size * 0.35, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, size * 0.29, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * size * 0.31, Math.sin(a) * size * 0.31); ctx.lineTo(Math.cos(a) * size * 0.345, Math.sin(a) * size * 0.345); ctx.stroke();
  }
  ctx.restore();
  // частицы
  for (let i = 0; i < 26; i++) {
    const x = size * (0.1 + rnd() * 0.8), y = size * (0.08 + rnd() * 0.8);
    ctx.fillStyle = hexA(glow, 0.08 + rnd() * 0.45);
    ctx.beginPath(); ctx.arc(x, y, 0.5 + rnd() * 1.8, 0, Math.PI * 2); ctx.fill();
  }

  // Weapon silhouette (behind body)
  ctx.save();
  ctx.translate(size * 0.5, size * 0.54);
  ctx.globalAlpha = 0.42;
  ctx.scale(size / 240, size / 240);
  drawWeaponSilhouette(ctx, hero.model.weapon, metal, secondary, glow);
  ctx.restore();

  // Cape / wings behind shoulders
  if (hero.model.cape) {
    ctx.save();
    ctx.translate(size * 0.5, size * 0.56);
    const g = ctx.createLinearGradient(0, -size * 0.1, 0, size * 0.42);
    g.addColorStop(0, hexA(secondary, 0.55));
    g.addColorStop(1, hexA(cloth, 0.85));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-size * 0.05, -size * 0.16);
    ctx.bezierCurveTo(-size * 0.3, size * 0.05, -size * 0.32, size * 0.3, -size * 0.42, size * 0.42);
    ctx.lineTo(size * 0.42, size * 0.42);
    ctx.bezierCurveTo(size * 0.32, size * 0.3, size * 0.3, size * 0.05, size * 0.05, -size * 0.16);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = hexA(secondary, 0.25); ctx.lineWidth = 1; ctx.stroke();
    ctx.restore();
  }

  const cx = size / 2, cy = size * 0.5;
  // Плечи / торс
  const torso = ctx.createLinearGradient(0, cy, 0, size);
  torso.addColorStop(0, shade(primary, 8));
  torso.addColorStop(0.5, primary);
  torso.addColorStop(1, shade(cloth, -4));
  ctx.fillStyle = torso;
  ctx.beginPath();
  ctx.moveTo(cx - size * 0.26, size);
  ctx.bezierCurveTo(cx - size * 0.27, cy + size * 0.18, cx - size * 0.18, cy + size * 0.1, cx - size * 0.075, cy + size * 0.075);
  ctx.lineTo(cx + size * 0.075, cy + size * 0.075);
  ctx.bezierCurveTo(cx + size * 0.18, cy + size * 0.1, cx + size * 0.27, cy + size * 0.18, cx + size * 0.26, size);
  ctx.closePath(); ctx.fill();
  // Наплечники
  for (const s of [-1, 1]) {
    ctx.save(); ctx.translate(cx + s * size * 0.215, cy + size * 0.17);
    ctx.fillStyle = metal;
    ctx.beginPath(); ctx.ellipse(0, 0, size * 0.11, size * 0.085, s * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = hexA('#000000', 0.4); ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = hexA(secondary, 0.7);
    ctx.beginPath(); ctx.ellipse(0, -size * 0.02, size * 0.06, size * 0.035, 0, 0, Math.PI * 2); ctx.fill();
    if (hero.model.shoulders === 'spikes' || hero.model.shoulders === 'crystal') {
      ctx.fillStyle = hexA(glow, 0.8);
      for (let i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.moveTo(-size * 0.04 + i * size * 0.04, -size * 0.065);
        ctx.lineTo(-size * 0.005 + i * size * 0.04, -size * 0.12); ctx.lineTo(size * 0.02 + i * size * 0.04, -size * 0.06); ctx.fill();
      }
    }
    ctx.restore();
  }
  // Шея
  ctx.fillStyle = shade(skin, -16);
  ctx.beginPath(); ctx.ellipse(cx, cy + size * 0.08, size * 0.06, size * 0.055, 0, 0, Math.PI * 2); ctx.fill();

  // Голова
  drawPortraitHead(ctx, hero, { cx, cy, size, skin, primary, secondary, metal, cloth, glow, eye, rnd });

  // Нагрудная руна
  ctx.save(); ctx.translate(cx, cy + size * 0.28);
  ctx.strokeStyle = hexA(glow, 0.55); ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(0, 0, size * 0.035, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 - Math.PI / 2; const x = Math.cos(a) * size * 0.025, y = Math.sin(a) * size * 0.025; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
  ctx.closePath(); ctx.stroke();
  ctx.restore();

  // Аура у ног / свечение
  const auraG = ctx.createRadialGradient(cx, size * 0.94, 0, cx, size * 0.94, size * 0.4);
  auraG.addColorStop(0, hexA(glow, 0.22));
  auraG.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = auraG; ctx.fillRect(0, size * 0.7, size, size * 0.3);

  // Виньетка
  const vig = ctx.createRadialGradient(cx, cy, size * 0.2, cx, cy, size * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = vig; ctx.fillRect(0, 0, size, size);

  const url = canvasURL(c);
  portraitCache.set(key, url);
  return url;
}

function drawPortraitHead(ctx, hero, P) {
  const { cx, cy, size, skin, primary, secondary, metal, cloth, glow, eye, rnd } = P;
  const head = hero.model.head || 'hood';
  const hy = cy - size * 0.075;
  const r = size * 0.105;
  const horns = hero.model.horns;
  const isAnimal = ['wolf', 'bear', 'fox', 'beast', 'spider', 'skull', 'mech', 'stone'].includes(head);

  // Задние детали (капюшон, волосы)
  if (head === 'hood' || head === 'mask') {
    const hg = ctx.createLinearGradient(cx, hy - r * 1.8, cx, hy + r * 1.8);
    hg.addColorStop(0, shade(primary, 12));
    hg.addColorStop(1, shade(primary, -28));
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.moveTo(cx, hy - r * 2.3);
    ctx.bezierCurveTo(cx + r * 2.1, hy - r * 1.2, cx + r * 1.7, hy + r * 1.3, cx + r * 1.55, hy + r * 2.1);
    ctx.lineTo(cx - r * 1.55, hy + r * 2.1);
    ctx.bezierCurveTo(cx - r * 1.7, hy + r * 1.3, cx - r * 2.1, hy - r * 1.2, cx, hy - r * 2.3);
    ctx.fill();
    ctx.strokeStyle = hexA(secondary, 0.4); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(cx - r * 1.5, hy + r * 1.8); ctx.quadraticCurveTo(cx, hy + r * 1.2, cx + r * 1.5, hy + r * 1.8); ctx.stroke();
  } else if (head === 'circlet' || head === 'topknot' || head === 'antler' || head === 'crown') {
    // волосы
    ctx.fillStyle = shiftHex(cloth, 20, 5, 8);
    ctx.beginPath(); ctx.ellipse(cx, hy - r * 0.15, r * 1.12, r * 1.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx - r * 0.75, hy + r * 0.6, r * 0.45, r * 0.95, -0.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + r * 0.75, hy + r * 0.6, r * 0.45, r * 0.95, 0.2, 0, Math.PI * 2); ctx.fill();
  }

  // Лицо
  if (!['mech', 'stone'].includes(head)) {
    const faceG = ctx.createLinearGradient(cx, hy - r, cx, hy + r);
    faceG.addColorStop(0, shade(skin, 10));
    faceG.addColorStop(1, shade(skin, -16));
    ctx.fillStyle = faceG;
    if (isAnimal) {
      ctx.beginPath();
      if (head === 'wolf' || head === 'fox') {
        ctx.moveTo(cx, hy - r * 0.9);
        ctx.bezierCurveTo(cx + r * 1.0, hy - r * 1.0, cx + r * 1.15, hy + r * 0.1, cx + r * 0.5, hy + r * 0.3);
        ctx.lineTo(cx + r * 0.85, hy + r * 1.3);
        ctx.bezierCurveTo(cx + r * 0.2, hy + r * 1.1, cx, hy + r * 0.9, cx, hy + r * 0.75);
        ctx.bezierCurveTo(cx, hy + r * 0.9, cx - r * 0.2, hy + r * 1.1, cx - r * 0.85, hy + r * 1.3);
        ctx.lineTo(cx - r * 0.5, hy + r * 0.3);
        ctx.bezierCurveTo(cx - r * 1.15, hy + r * 0.1, cx - r * 1.0, hy - r * 1.0, cx, hy - r * 0.9);
      } else {
        ctx.ellipse(cx, hy, r * 1.0, r * 1.05, 0, 0, Math.PI * 2);
      }
      ctx.fill();
      // уши
      ctx.fillStyle = shade(skin, -8);
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(cx + s * r * 0.7, hy - r * 0.7); ctx.lineTo(cx + s * r * 1.15, hy - r * 1.75); ctx.lineTo(cx + s * r * 0.28, hy - r * 1.0); ctx.fill();
      }
      // морда
      ctx.fillStyle = shade(skin, 14);
      ctx.beginPath(); ctx.ellipse(cx, hy + r * 0.55, r * 0.5, r * 0.35, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#101014';
      ctx.beginPath(); ctx.ellipse(cx, hy + r * 0.68, r * 0.17, r * 0.12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = hexA(glow, 0.6); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx - r * 0.24, hy + r * 0.84); ctx.lineTo(cx + r * 0.24, hy + r * 0.84); ctx.stroke();
    } else if (head === 'skull') {
      ctx.fillStyle = '#d8d0b8';
      ctx.beginPath(); ctx.ellipse(cx, hy, r * 0.95, r * 1.05, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(cx - r * 0.45, hy + r * 0.45, r * 0.9, r * 0.8);
      ctx.fillStyle = '#1a1712';
      ctx.beginPath(); ctx.ellipse(cx - r * 0.38, hy - r * 0.08, r * 0.22, r * 0.28, 0.15, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + r * 0.38, hy - r * 0.08, r * 0.22, r * 0.28, -0.15, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx, hy + r * 0.15); ctx.lineTo(cx - r * 0.1, hy + r * 0.4); ctx.lineTo(cx + r * 0.1, hy + r * 0.4); ctx.fill();
      ctx.fillStyle = hexA(glow, 0.95);
      ctx.beginPath(); ctx.arc(cx - r * 0.38, hy - r * 0.08, r * 0.08, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + r * 0.38, hy - r * 0.08, r * 0.08, 0, Math.PI * 2); ctx.fill();
    } else if (head === 'beast') {
      ctx.beginPath(); ctx.ellipse(cx, hy, r * 1.02, r * 1.0, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = shade(skin, 18); ctx.beginPath(); ctx.ellipse(cx, hy + r * 0.45, r * 0.6, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#16100c'; ctx.beginPath(); ctx.ellipse(cx - r * 0.18, hy + r * 0.4, r * 0.07, r * 0.1, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + r * 0.18, hy + r * 0.4, r * 0.07, r * 0.1, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e8dcc0';
      ctx.beginPath(); ctx.moveTo(cx - r * 0.28, hy + r * 0.68); ctx.lineTo(cx - r * 0.18, hy + r * 0.95); ctx.lineTo(cx - r * 0.08, hy + r * 0.68); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx + r * 0.08, hy + r * 0.68); ctx.lineTo(cx + r * 0.18, hy + r * 0.95); ctx.lineTo(cx + r * 0.28, hy + r * 0.68); ctx.fill();
    } else if (head === 'spider') {
      ctx.beginPath(); ctx.ellipse(cx, hy, r * 0.95, r * 0.9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#18121c';
      for (const [ex, ey, er] of [[-0.4, -0.15, 0.13], [0.4, -0.15, 0.13], [-0.55, 0.22, 0.09], [0.55, 0.22, 0.09], [-0.2, 0.3, 0.07], [0.2, 0.3, 0.07]]) {
        ctx.beginPath(); ctx.arc(cx + ex * r, hy + ey * r, r * er, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = hexA(glow, 0.9);
      ctx.beginPath(); ctx.arc(cx - r * 0.4, hy - r * 0.15, r * 0.045, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + r * 0.4, hy - r * 0.15, r * 0.045, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.beginPath(); ctx.ellipse(cx, hy, r * 0.9, r * 1.05, 0, 0, Math.PI * 2); ctx.fill();
      // скулы/глаза
      ctx.fillStyle = hexA(shiftHex(skin, 0, 0, -24), 0.35);
      ctx.beginPath(); ctx.ellipse(cx, hy + r * 0.45, r * 0.6, r * 0.35, 0, 0, Math.PI); ctx.fill();
      // глаза
      const eyeY = hy - r * 0.08;
      ctx.save();
      ctx.shadowColor = glow; ctx.shadowBlur = size * 0.025;
      ctx.fillStyle = eye;
      ctx.beginPath(); ctx.ellipse(cx - r * 0.33, eyeY, r * 0.16, r * 0.07, 0.12, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + r * 0.33, eyeY, r * 0.16, r * 0.07, -0.12, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      // брови
      ctx.strokeStyle = hexA('#1a120c', 0.65); ctx.lineWidth = r * 0.09;
      ctx.beginPath(); ctx.moveTo(cx - r * 0.54, hy - r * 0.26); ctx.lineTo(cx - r * 0.16, hy - r * 0.2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + r * 0.54, hy - r * 0.26); ctx.lineTo(cx + r * 0.16, hy - r * 0.2); ctx.stroke();
      // рот
      ctx.strokeStyle = 'rgba(40,20,18,0.55)'; ctx.lineWidth = r * 0.06;
      ctx.beginPath(); ctx.moveTo(cx - r * 0.22, hy + r * 0.62); ctx.quadraticCurveTo(cx, hy + r * 0.7, cx + r * 0.22, hy + r * 0.62); ctx.stroke();
      // татуировки
      ctx.strokeStyle = hexA(glow, 0.4); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx - r * 0.62, hy + r * 0.1); ctx.lineTo(cx - r * 0.45, hy + r * 0.45); ctx.stroke();
      if (hero.attr === 'str') { ctx.beginPath(); ctx.moveTo(cx + r * 0.62, hy + r * 0.15); ctx.lineTo(cx + r * 0.48, hy + r * 0.5); ctx.stroke(); }
    }
  }

  // Шлем / маска / корона
  if (head === 'helm') {
    const g = ctx.createLinearGradient(cx, hy - r * 1.4, cx, hy + r);
    g.addColorStop(0, shade(metal, 14)); g.addColorStop(1, shade(metal, -27));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx - r * 1.02, hy + r * 0.5);
    ctx.quadraticCurveTo(cx - r * 1.1, hy - r * 1.0, cx, hy - r * 1.25);
    ctx.quadraticCurveTo(cx + r * 1.1, hy - r * 1.0, cx + r * 1.02, hy + r * 0.5);
    ctx.lineTo(cx + r * 0.55, hy + r * 0.65); ctx.lineTo(cx + r * 0.5, hy + r * 0.05);
    ctx.lineTo(cx - r * 0.5, hy + r * 0.05); ctx.lineTo(cx - r * 0.55, hy + r * 0.65);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = hexA(secondary, 0.85); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - r * 0.55, hy + r * 0.02); ctx.lineTo(cx + r * 0.55, hy + r * 0.02); ctx.stroke();
    ctx.fillStyle = '#0a0c10';
    ctx.beginPath(); ctx.ellipse(cx - r * 0.33, hy + r * 0.02, r * 0.16, r * 0.07, 0.1, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + r * 0.33, hy + r * 0.02, r * 0.16, r * 0.07, -0.1, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.shadowColor = glow; ctx.shadowBlur = 10; ctx.fillStyle = eye;
    ctx.beginPath(); ctx.ellipse(cx - r * 0.33, hy + r * 0.02, r * 0.07, r * 0.035, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + r * 0.33, hy + r * 0.02, r * 0.07, r * 0.035, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    // гребень
    ctx.fillStyle = hexA(secondary, 0.85);
    ctx.beginPath(); ctx.moveTo(cx, hy - r * 1.18); ctx.lineTo(cx + r * 0.12, hy - r * 1.9); ctx.lineTo(cx - r * 0.06, hy - r * 1.25); ctx.fill();
  } else if (head === 'mask') {
    ctx.fillStyle = shade(metal, -18);
    ctx.beginPath(); ctx.ellipse(cx, hy + r * 0.1, r * 0.72, r * 0.9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = hexA(glow, 0.9); ctx.lineWidth = 2;
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(cx + s * r * 0.35, hy - r * 0.25); ctx.lineTo(cx + s * r * 0.12, hy + r * 0.18); ctx.stroke();
    }
    ctx.fillStyle = hexA('#000000', 0.5);
    ctx.beginPath(); ctx.ellipse(cx, hy + r * 0.45, r * 0.35, r * 0.18, 0, 0, Math.PI); ctx.fill();
  } else if (head === 'crown' || head === 'circlet') {
    const baseY = hy - r * 1.05;
    ctx.fillStyle = secondary;
    ctx.beginPath();
    if (head === 'crown') {
      ctx.moveTo(cx - r * 0.85, baseY + r * 0.2);
      ctx.lineTo(cx - r * 0.9, baseY - r * 0.45);
      ctx.lineTo(cx - r * 0.45, baseY - r * 0.05);
      ctx.lineTo(cx, baseY - r * 0.65);
      ctx.lineTo(cx + r * 0.45, baseY - r * 0.05);
      ctx.lineTo(cx + r * 0.9, baseY - r * 0.45);
      ctx.lineTo(cx + r * 0.85, baseY + r * 0.2);
    } else {
      ctx.moveTo(cx - r * 0.9, baseY + r * 0.2); ctx.lineTo(cx - r * 0.75, baseY - r * 0.1); ctx.lineTo(cx + r * 0.75, baseY - r * 0.1); ctx.lineTo(cx + r * 0.9, baseY + r * 0.2);
    }
    ctx.closePath(); ctx.fill();
    ctx.save(); ctx.shadowColor = glow; ctx.shadowBlur = 8; ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, baseY - (head === 'crown' ? r * 0.45 : r * 0.0), r * 0.1, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  } else if (head === 'hat') {
    ctx.fillStyle = shade(primary, -14);
    ctx.beginPath(); ctx.ellipse(cx, hy - r * 0.65, r * 1.8, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx - r * 0.9, hy - r * 0.7); ctx.quadraticCurveTo(cx - r * 0.2, hy - r * 1.8, cx + r * 0.2, hy - r * 1.55); ctx.quadraticCurveTo(cx + r * 0.8, hy - r * 1.25, cx + r * 0.9, hy - r * 0.7); ctx.fill();
    ctx.strokeStyle = hexA(secondary, 0.7); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(cx, hy - r * 0.68, r * 1.5, r * 0.28, 0, 0, Math.PI * 2); ctx.stroke();
  } else if (head === 'mech') {
    ctx.fillStyle = shade(metal, 5);
    ctx.beginPath(); ctx.moveTo(cx - r, hy - r); ctx.lineTo(cx + r, hy - r); ctx.lineTo(cx + r * 0.8, hy + r * 0.9); ctx.lineTo(cx - r * 0.8, hy + r * 0.9); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#0b0d12';
    ctx.beginPath(); ctx.roundRect(cx - r * 0.7, hy - r * 0.2, r * 1.4, r * 0.35, r * 0.08); ctx.fill();
    ctx.save(); ctx.shadowColor = glow; ctx.shadowBlur = 12; ctx.fillStyle = glow;
    ctx.beginPath(); ctx.roundRect(cx - r * 0.55, hy - r * 0.12, r * 1.1, r * 0.1, r * 0.04); ctx.fill(); ctx.restore();
    ctx.fillStyle = hexA(secondary, 0.8);
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cx + s * r * 0.6, hy - r); ctx.lineTo(cx + s * r * 0.85, hy - r * 1.45); ctx.lineTo(cx + s * r * 0.4, hy - r * 1.1); ctx.fill(); }
  } else if (head === 'stone') {
    const g = ctx.createLinearGradient(cx, hy - r, cx, hy + r);
    g.addColorStop(0, shade(metal, 10)); g.addColorStop(1, shade(metal, -28));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx - r, hy - r * 0.4); ctx.lineTo(cx - r * 0.6, hy - r); ctx.lineTo(cx + r * 0.5, hy - r * 0.9); ctx.lineTo(cx + r, hy - r * 0.1);
    ctx.lineTo(cx + r * 0.7, hy + r * 0.9); ctx.lineTo(cx - r * 0.2, hy + r * 1.05); ctx.lineTo(cx - r * 0.9, hy + r * 0.5); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = hexA(glow, 0.6); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(cx - r * 0.4, hy - r * 0.5); ctx.lineTo(cx - r * 0.1, hy + r * 0.2); ctx.lineTo(cx + r * 0.4, hy + r * 0.4); ctx.stroke();
    ctx.save(); ctx.shadowColor = glow; ctx.shadowBlur = 12; ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx - r * 0.3, hy, r * 0.09, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + r * 0.3, hy, r * 0.09, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  } else if (head === 'native') {
    ctx.fillStyle = shade(skin, -18);
    ctx.beginPath(); ctx.ellipse(cx, hy, r * 0.95, r * 1.05, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = secondary;
    ctx.beginPath(); ctx.ellipse(cx, hy - r * 0.8, r * 1.0, r * 0.3, 0, 0, Math.PI); ctx.fill();
    ctx.save(); ctx.shadowColor = glow; ctx.shadowBlur = 10; ctx.fillStyle = eye;
    ctx.beginPath(); ctx.ellipse(cx - r * 0.35, hy - r * 0.05, r * 0.13, r * 0.06, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + r * 0.35, hy - r * 0.05, r * 0.13, r * 0.06, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    ctx.strokeStyle = hexA(glow, 0.6); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx, hy + r * 0.15); ctx.lineTo(cx, hy + r * 0.5); ctx.stroke();
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(cx - r * 0.35, hy + r * (0.3 + i * 0.14)); ctx.lineTo(cx + r * 0.35, hy + r * (0.3 + i * 0.14)); ctx.stroke(); }
  } else if (head === 'topknot') {
    ctx.fillStyle = shade(secondary, -8);
    ctx.beginPath(); ctx.ellipse(cx, hy - r * 1.1, r * 0.35, r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = hexA(glow, 0.7); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - r * 0.9, hy + r * 0.6); ctx.quadraticCurveTo(cx, hy + r * 0.3, cx + r * 0.9, hy + r * 0.6); ctx.stroke();
  } else if (head === 'antler') {
    ctx.strokeStyle = '#c8b28a'; ctx.lineWidth = r * 0.13; ctx.lineCap = 'round';
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(cx + s * r * 0.55, hy - r * 0.7); ctx.quadraticCurveTo(cx + s * r * 1.35, hy - r * 1.5, cx + s * r * 1.1, hy - r * 2.0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + s * r * 0.95, hy - r * 1.2); ctx.lineTo(cx + s * r * 1.35, hy - r * 1.5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + s * r * 1.12, hy - r * 1.65); ctx.lineTo(cx + s * r * 0.85, hy - r * 1.85); ctx.stroke();
    }
    ctx.strokeStyle = hexA(glow, 0.7); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - r * 0.55, hy + r * 0.6); ctx.quadraticCurveTo(cx, hy + r * 0.9, cx + r * 0.55, hy + r * 0.6); ctx.stroke();
  }

  // Рога поверх
  if (horns && horns !== 'none') {
    const hornColor = horns === 'stone' ? '#8a8474' : horns === 'dragon' ? shade(secondary, -8) : '#d8cdb4';
    ctx.strokeStyle = hornColor; ctx.fillStyle = hornColor;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      if (horns === 'bull') {
        ctx.moveTo(cx + s * r * 0.75, hy - r * 0.55);
        ctx.quadraticCurveTo(cx + s * r * 1.75, hy - r * 0.95, cx + s * r * 1.65, hy - r * 0.15);
        ctx.quadraticCurveTo(cx + s * r * 1.35, hy - r * 0.5, cx + s * r * 1.05, hy - r * 0.55);
      } else if (horns === 'ram') {
        ctx.moveTo(cx + s * r * 0.8, hy - r * 0.55);
        ctx.bezierCurveTo(cx + s * r * 1.8, hy - r * 0.4, cx + s * r * 1.7, hy + r * 0.7, cx + s * r * 1.0, hy + r * 0.5);
        ctx.bezierCurveTo(cx + s * r * 1.55, hy + r * 0.2, cx + s * r * 1.25, hy - r * 0.25, cx + s * r * 1.0, hy - r * 0.4);
      } else if (horns === 'dragon') {
        ctx.moveTo(cx + s * r * 0.7, hy - r * 0.75);
        ctx.quadraticCurveTo(cx + s * r * 1.6, hy - r * 1.8, cx + s * r * 1.0, hy - r * 2.05);
        ctx.quadraticCurveTo(cx + s * r * 1.05, hy - r * 1.3, cx + s * r * 0.85, hy - r * 0.8);
      } else if (horns === 'demon') {
        ctx.moveTo(cx + s * r * 0.65, hy - r * 0.8);
        ctx.quadraticCurveTo(cx + s * r * 1.4, hy - r * 1.4, cx + s * r * 1.25, hy - r * 2.1);
        ctx.quadraticCurveTo(cx + s * r * 0.95, hy - r * 1.45, cx + s * r * 0.8, hy - r * 0.95);
      } else if (horns === 'antler') {
        // уже нарисовано
      } else {
        ctx.moveTo(cx + s * r * 0.5, hy - r * 0.85);
        ctx.quadraticCurveTo(cx + s * r * 0.9, hy - r * 1.7, cx + s * r * 0.55, hy - r * 1.9);
      }
      ctx.closePath(); ctx.fill();
    }
  }

  // Свечение глаз спереди
  if (!['skull', 'spider', 'mech', 'animal'].includes(head)) {
    ctx.save(); ctx.shadowColor = glow; ctx.shadowBlur = 16; ctx.fillStyle = eye; ctx.globalAlpha = 0.8;
    ctx.beginPath(); ctx.ellipse(cx - r * 0.33, hy - r * 0.08, r * 0.06, r * 0.035, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + r * 0.33, hy - r * 0.08, r * 0.06, r * 0.035, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function drawWeaponSilhouette(ctx, weapon, metal, secondary, glow) {
  ctx.save();
  ctx.translate(70, 30);
  ctx.rotate(-0.3);
  ctx.strokeStyle = metal; ctx.fillStyle = metal; ctx.lineWidth = 8; ctx.lineCap = 'round';
  switch (weapon) {
    case 'staff': case 'wand': case 'totem':
      ctx.beginPath(); ctx.moveTo(0, 80); ctx.lineTo(0, -100); ctx.lineWidth = 7; ctx.stroke();
      if (weapon !== 'totem') { ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, -105, 16, 0, Math.PI * 2); ctx.fill(); }
      break;
    case 'bow': case 'crossbow':
      ctx.strokeStyle = 'rgba(220,220,220,0.7)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(-30, 0, 100, -1.2, 1.2); ctx.lineWidth = 5; ctx.strokeStyle = metal; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-30 + Math.cos(-1.2) * 100, Math.sin(-1.2) * 100); ctx.lineTo(-30 + Math.cos(1.2) * 100, Math.sin(1.2) * 100); ctx.lineWidth = 2; ctx.stroke();
      break;
    case 'axe': case 'scythe':
      ctx.beginPath(); ctx.moveTo(0, 100); ctx.lineTo(0, -90); ctx.stroke();
      ctx.fillStyle = metal; ctx.beginPath(); ctx.moveTo(0, -90); ctx.quadraticCurveTo(60, -80, 70, -20); ctx.quadraticCurveTo(20, -40, 0, -30); ctx.fill();
      break;
    case 'hammer': case 'mace':
      ctx.beginPath(); ctx.moveTo(0, 100); ctx.lineTo(0, -80); ctx.stroke();
      ctx.fillStyle = metal; ctx.fillRect(-30, -110, 60, 50);
      break;
    case 'sword': case 'blade':
      ctx.fillStyle = shade(metal, 12);
      ctx.beginPath(); ctx.moveTo(0, 100); ctx.lineTo(10, 70); ctx.lineTo(10, -80); ctx.lineTo(0, -110); ctx.lineTo(-10, -80); ctx.lineTo(-10, 70); ctx.fill();
      ctx.fillStyle = secondary; ctx.fillRect(-28, 68, 56, 10);
      break;
    case 'spear': case 'trident':
      ctx.beginPath(); ctx.moveTo(0, 100); ctx.lineTo(0, -80); ctx.stroke();
      ctx.fillStyle = metal; ctx.beginPath(); ctx.moveTo(0, -120); ctx.lineTo(16, -80); ctx.lineTo(-16, -80); ctx.fill();
      break;
    case 'gun':
      ctx.fillStyle = shade(metal, -10); ctx.fillRect(-8, -85, 16, 130);
      ctx.fillRect(-8, -85, 60, 18);
      break;
    case 'flask':
      ctx.fillStyle = hexA(glow, 0.7); ctx.beginPath(); ctx.arc(0, -40, 25, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = metal; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, -40, 32, 0, Math.PI * 2); ctx.stroke();
      break;
    case 'orb':
      ctx.fillStyle = hexA(glow, 0.8); ctx.beginPath(); ctx.arc(0, -60, 25, 0, Math.PI * 2); ctx.fill();
      break;
    default:
      ctx.beginPath(); ctx.moveTo(0, 90); ctx.lineTo(0, -80); ctx.stroke();
      ctx.fillStyle = metal; ctx.beginPath(); ctx.moveTo(0, -110); ctx.lineTo(20, -70); ctx.lineTo(-20, -70); ctx.fill();
  }
  ctx.restore();
}

function hashCode(str) { let h = 0; for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0; return Math.abs(h) + 1; }
function hexA(hex, a) {
  if (!hex) return `rgba(255,255,255,${a})`;
  if (hex.startsWith('hsl')) return hex.replace('hsl', 'hsla').replace(')', `,${a})`).replace(',,', ',');
  if (!hex.startsWith('#')) return `rgba(255,255,255,${a})`;
  let h = hex.slice(1);
  if (h.length === 3) h = h.split('').map(x => x + x).join('');
  const n = parseInt(h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export function heroAspectColor(hero) { return ATTR_COLOR[hero.attr] || '#c8a05a'; }

export function clearIconCache() { iconCache.clear(); portraitCache.clear(); }
