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

// Menú de pausa
const pauseMenu = document.getElementById('pause-menu');
const pauseMenuOptions = document.getElementById('pause-menu-options');
const resumeBtn = document.getElementById('resume-btn');
const restartMenuBtn = document.getElementById('restart-menu-btn');
const controlsBtn = document.getElementById('controls-btn');
const levelOption = document.getElementById('level-option');
const startLevelSelect = document.getElementById('start-level-select');
const controlsPanel = document.getElementById('controls-panel');
const closeControlsBtn = document.getElementById('close-controls-btn');
const pauseControlsList = document.getElementById('pause-controls-list');

// La lista de controles del menú de pausa reutiliza el contenido de la del
// panel lateral, para no duplicar los atajos en dos sitios del HTML.
pauseControlsList.innerHTML = document.getElementById('controls-list').innerHTML;

const START_LEVEL_KEY = 'tetris.startLevel';
// Ítems navegables del menú de pausa (orden de navegación con flechas)
const menuItems = [resumeBtn, restartMenuBtn, controlsBtn, levelOption];
let menuIndex = 0;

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
  const color = COLORS[colorIndex];
  context.globalAlpha = alpha ?? 1;
  context.fillStyle = color;
  context.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
  // highlight
  context.fillStyle = 'rgba(255,255,255,0.12)';
  context.fillRect(x * size + 1, y * size + 1, size - 2, 4);
  context.globalAlpha = 1;
}

function drawGrid() {
  ctx.strokeStyle = '#22222e';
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
    closePauseMenu();
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    openPauseMenu();
  }
}

// --- Nivel inicial persistido en localStorage ---

function getStartLevel() {
  try {
    const v = parseInt(localStorage.getItem(START_LEVEL_KEY), 10);
    if (Number.isInteger(v) && v >= 1 && v <= 10) return v;
  } catch (e) {
    // localStorage no disponible (file:// o modo privado): usar valor por defecto
  }
  return 1;
}

function setStartLevel(v) {
  try {
    localStorage.setItem(START_LEVEL_KEY, String(v));
  } catch (e) {
    // localStorage no disponible: ignorar, no persiste entre partidas
  }
}

// --- Menú de pausa ---

function openPauseMenu() {
  hideControlsPanel();
  startLevelSelect.value = String(getStartLevel());
  menuIndex = 0;
  highlightMenuSelection();
  pauseMenu.classList.remove('hidden');
}

function closePauseMenu() {
  pauseMenu.classList.add('hidden');
  hideControlsPanel();
}

function highlightMenuSelection() {
  menuItems.forEach((item, i) => item.classList.toggle('selected', i === menuIndex));
}

function moveMenuSelection(delta) {
  menuIndex = (menuIndex + delta + menuItems.length) % menuItems.length;
  highlightMenuSelection();
}

function activateMenuSelection() {
  const item = menuItems[menuIndex];
  if (item === resumeBtn) togglePause();
  else if (item === restartMenuBtn) init();
  else if (item === controlsBtn) showControlsPanel();
  else if (item === levelOption) startLevelSelect.focus();
}

function showControlsPanel() {
  controlsPanel.classList.remove('hidden');
  pauseMenuOptions.classList.add('hidden');
}

function hideControlsPanel() {
  controlsPanel.classList.add('hidden');
  pauseMenuOptions.classList.remove('hidden');
}

function handlePauseKeydown(e) {
  // Si el <select> de nivel tiene el foco, dejamos que maneje sus propias
  // flechas/Enter de forma nativa; solo interceptamos Escape para cerrar.
  if (document.activeElement === startLevelSelect) {
    if (e.code === 'Escape') {
      startLevelSelect.blur();
      togglePause();
    }
    return;
  }
  const controlsOpen = !controlsPanel.classList.contains('hidden');
  if (controlsOpen) {
    if (e.code === 'Escape' || e.code === 'Enter' || e.code === 'KeyP') {
      hideControlsPanel();
    }
    return;
  }
  switch (e.code) {
    case 'ArrowUp':
      e.preventDefault();
      moveMenuSelection(-1);
      break;
    case 'ArrowDown':
      e.preventDefault();
      moveMenuSelection(1);
      break;
    case 'Enter':
      activateMenuSelection();
      break;
    case 'KeyP':
    case 'Escape':
      togglePause();
      break;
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
  level = getStartLevel();
  paused = false;
  gameOver = false;
  rewardPending = false;
  dropInterval = Math.max(100, 1000 - (level - 1) * 90);
  dropAccum = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  closePauseMenu();
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  if (paused) { handlePauseKeydown(e); return; }
  if (gameOver) return;
  if (e.code === 'KeyP' || e.code === 'Escape') { togglePause(); return; }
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

resumeBtn.addEventListener('click', () => togglePause());
restartMenuBtn.addEventListener('click', () => init());
controlsBtn.addEventListener('click', () => showControlsPanel());
closeControlsBtn.addEventListener('click', () => hideControlsPanel());
startLevelSelect.addEventListener('change', () => {
  setStartLevel(parseInt(startLevelSelect.value, 10));
});

init();
