'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#4dd0e1', // I - cyan
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#7986cb', // J - indigo
  '#ffb74d', // L - orange
  '#f06292', // 8  + (plus)   - rosa
  '#4db6ac', // 9  U          - teal
  '#a1887f', // 10 Y          - marrón
  '#fff176', // 11 single 1x1 - amarillo brillante (recompensa)
  '#78909c', // 12 3x3 hueco  - gris (reto)
];

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
  [[0,8,0],[8,8,8],[0,8,0]],                     // 8  + (plus), 5 bloques
  [[9,0,9],[9,9,9],[0,0,0]],                     // 9  U, 5 bloques
  [[0,10,0,0],[10,10,0,0],[0,10,0,0],[0,10,0,0]],// 10 Y, 5 bloques
  [[11]],                                        // 11 single 1x1
  [[12,12,12],[12,0,12],[12,12,12]],             // 12 3x3 hueco, 8 bloques
];

const LINE_SCORES = [0, 100, 300, 500, 800];

const PENTOMINOES = [8, 9, 10];   // +, U, Y
const SINGLE = 11;
const HOLLOW = 12;

const PENTO_MIN_LEVEL = 3;
const PENTO_CHANCE = 0.10;
const HOLLOW_MIN_LEVEL = 5;
const HOLLOW_CHANCE = 0.03;

// ---- Skins / temas visuales ----

// Paleta suave/desaturada para el skin "Pastel"
const PASTEL_COLORS = [
  null,
  '#a8dadc', // I
  '#f1e2a1', // O
  '#c9a4d4', // T
  '#b5d8b0', // S
  '#e8a8a3', // Z
  '#a3b0d9', // J
  '#f0c48a', // L
  '#e8a8c4', // 8  +
  '#9fd4c9', // 9  U
  '#c4b0a3', // 10 Y
  '#f5f0b0', // 11 single
  '#b8c2c9', // 12 hollow
];

// Paleta viva/saturada para el skin "Neon" (brilla mejor con el glow)
const NEON_COLORS = [
  null,
  '#00e5ff', // I
  '#ffea00', // O
  '#e040fb', // T
  '#00e676', // S
  '#ff1744', // Z
  '#536dfe', // J
  '#ff9100', // L
  '#ff4081', // 8  +
  '#1de9b6', // 9  U
  '#d500f9', // 10 Y
  '#eeff41', // 11 single
  '#90a4ae', // 12 hollow
];

// Aclara u oscurece un color hex por un porcentaje (-100 a 100)
function shadeColor(hex, percent) {
  const num = parseInt(hex.slice(1), 16);
  let r = (num >> 16) + Math.round(2.55 * percent);
  let g = ((num >> 8) & 0xff) + Math.round(2.55 * percent);
  let b = (num & 0xff) + Math.round(2.55 * percent);
  r = Math.max(0, Math.min(255, r));
  g = Math.max(0, Math.min(255, g));
  b = Math.max(0, Math.min(255, b));
  return `#${(r << 16 | g << 8 | b).toString(16).padStart(6, '0')}`;
}

const SKINS = {
  retro: {
    name: 'Retro',
    colors: COLORS,
    bg: '#1a1a25',
    grid: '#22222e',
    // Comportamiento idéntico al drawBlock original: cuadrado plano + highlight blanco al 12%
    drawBlock(context, x, y, colorIndex, size, alpha) {
      const color = this.colors[colorIndex];
      if (!color) return;
      context.globalAlpha = alpha ?? 1;
      context.fillStyle = color;
      context.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
      context.fillStyle = 'rgba(255,255,255,0.12)';
      context.fillRect(x * size + 1, y * size + 1, size - 2, 4);
      context.globalAlpha = 1;
    },
  },
  neon: {
    name: 'Neon',
    colors: NEON_COLORS,
    bg: '#000000',
    grid: '#151520',
    // Fondo negro + efecto glow vía shadowBlur/shadowColor.
    // Usamos save()/restore() para no contaminar el resto del frame con el glow.
    drawBlock(context, x, y, colorIndex, size, alpha) {
      const color = this.colors[colorIndex];
      if (!color) return;
      context.save();
      context.globalAlpha = alpha ?? 1;
      context.shadowBlur = 14;
      context.shadowColor = color;
      context.fillStyle = color;
      context.fillRect(x * size + 2, y * size + 2, size - 4, size - 4);
      context.restore();
    },
  },
  pastel: {
    name: 'Pastel',
    colors: PASTEL_COLORS,
    bg: '#2b2b38',
    grid: '#3a3a48',
    // Colores suaves + esquinas redondeadas (con fallback si roundRect no existe)
    drawBlock(context, x, y, colorIndex, size, alpha) {
      const color = this.colors[colorIndex];
      if (!color) return;
      context.globalAlpha = alpha ?? 1;
      context.fillStyle = color;
      const px = x * size + 2, py = y * size + 2, s = size - 4;
      if (typeof context.roundRect === 'function') {
        context.beginPath();
        context.roundRect(px, py, s, s, 6);
        context.fill();
      } else {
        context.fillRect(px, py, s, s);
      }
      context.globalAlpha = 1;
    },
  },
  pixel: {
    name: 'Pixel art',
    colors: COLORS,
    bg: '#1a1a25',
    grid: '#22222e',
    // Textura estilo dithering: cuadrícula 3x3 de sub-píxeles alternando tonos
    drawBlock(context, x, y, colorIndex, size, alpha) {
      const color = this.colors[colorIndex];
      if (!color) return;
      context.globalAlpha = alpha ?? 1;
      const px = x * size + 1, py = y * size + 1, s = size - 2;
      context.fillStyle = shadeColor(color, -15);
      context.fillRect(px, py, s, s);
      const cell = s / 3;
      const light = shadeColor(color, 20);
      const dark = shadeColor(color, -35);
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
          context.fillStyle = (i + j) % 2 === 0 ? light : dark;
          context.fillRect(px + i * cell, py + j * cell, cell, cell);
        }
      }
      context.globalAlpha = 1;
    },
  },
};

const SKIN_STORAGE_KEY = 'tetris.skin';
let activeSkin = SKINS.retro;

function loadSkinPreference() {
  try {
    const saved = localStorage.getItem(SKIN_STORAGE_KEY);
    if (saved && SKINS[saved]) return saved;
  } catch (e) {
    // localStorage no disponible (file://, modo privado, etc.) -> usar default
  }
  return 'retro';
}

function saveSkinPreference(key) {
  try {
    localStorage.setItem(SKIN_STORAGE_KEY, key);
  } catch (e) {
    // ignorar si localStorage no está disponible
  }
}

function setSkin(key) {
  if (!SKINS[key]) return;
  activeSkin = SKINS[key];
  saveSkinPreference(key);
  if (skinSelect) skinSelect.value = key;
  if (typeof draw === 'function' && current) draw();
  if (typeof drawNext === 'function' && next) drawNext();
}

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');
const skinSelect = document.getElementById('skin-select');

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId, rewardPending;

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function makePiece(type) {
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function randomPiece() {
  let type;
  if (level >= HOLLOW_MIN_LEVEL && Math.random() < HOLLOW_CHANCE) {
    type = HOLLOW;
  } else if (level >= PENTO_MIN_LEVEL && Math.random() < PENTO_CHANCE) {
    type = PENTOMINOES[Math.floor(Math.random() * PENTOMINOES.length)];
  } else {
    type = Math.floor(Math.random() * 7) + 1;
  }
  return makePiece(type);
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  if (cleared) {
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    level = Math.floor(lines / 10) + 1;
    dropInterval = Math.max(100, 1000 - (level - 1) * 90);
    if (cleared === 4) rewardPending = true;
    updateHUD();
  }
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  merge();
  clearLines();
  spawn();
}

function spawn() {
  current = next;
  next = randomPiece();
  if (rewardPending) {
    next = makePiece(SINGLE);
    rewardPending = false;
  }
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  activeSkin.drawBlock(context, x, y, colorIndex, size, alpha);
}

function drawGrid() {
  ctx.strokeStyle = activeSkin.grid;
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = activeSkin.bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);
}

function drawNext() {
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  nextCtx.fillStyle = activeSkin.bg;
  nextCtx.fillRect(0, 0, nextCanvas.width, nextCanvas.height);
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  overlay.classList.remove('hidden');
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    overlayTitle.textContent = 'PAUSA';
    overlayScore.textContent = '';
    overlay.classList.remove('hidden');
  }
}

function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  dropAccum += dt;
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
    }
  }
  draw();
  animId = requestAnimationFrame(loop);
}

function init() {
  board = createBoard();
  score = 0;
  lines = 0;
  level = 1;
  paused = false;
  gameOver = false;
  rewardPending = false;
  dropInterval = 1000;
  dropAccum = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  if (e.code === 'KeyP') { togglePause(); return; }
  if (paused || gameOver) return;
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

restartBtn.addEventListener('click', init);

if (skinSelect) {
  skinSelect.addEventListener('change', e => setSkin(e.target.value));
}

// Aplica la skin guardada (o "Retro" por defecto) antes de arrancar el juego
setSkin(loadSkinPreference());

init();
