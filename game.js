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

// Tabla de récords locales
const HIGHSCORES_KEY = 'tetris.highscores';
const MAX_HIGHSCORES = 5;
const MAX_NAME_LEN = 12;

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
const overlayStats = document.getElementById('overlay-stats');
const restartBtn = document.getElementById('restart-btn');

const startScreen = document.getElementById('start-screen');
const gameContainer = document.getElementById('game-container');
const startScoresTable = document.getElementById('start-scores-table');
const playBtn = document.getElementById('play-btn');
const startResetBtn = document.getElementById('start-reset-btn');

const nameEntry = document.getElementById('name-entry');
const nameInput = document.getElementById('name-input');
const saveNameBtn = document.getElementById('save-name-btn');
const overlayScoresTable = document.getElementById('overlay-scores-table');
const overlayResetBtn = document.getElementById('overlay-reset-btn');

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId, rewardPending;
let combo, maxCombo, maxLines; // racha de líneas consecutivas y máximos de la partida
let pendingEntry; // registro de récord pendiente de nombre, o null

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
    combo++;
    if (combo > maxCombo) maxCombo = combo;
    if (cleared > maxLines) maxLines = cleared;
    updateHUD();
  }
  return cleared;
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
  const cleared = clearLines();
  if (cleared === 0) combo = 0; // se rompe la racha si esta pieza no limpió líneas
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

// ---- Tabla de récords (localStorage) ----
// Todas las lecturas/escrituras van envueltas en try/catch: localStorage puede
// fallar en file:// o en modo privado, y el juego debe seguir funcionando igual.

function loadHighscores() {
  try {
    const raw = localStorage.getItem(HIGHSCORES_KEY);
    if (!raw) return [];
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch (e) {
    return [];
  }
}

function saveHighscores(list) {
  try {
    localStorage.setItem(HIGHSCORES_KEY, JSON.stringify(list));
  } catch (e) {
    // sin persistencia disponible: se ignora silenciosamente
  }
}

function resetHighscores() {
  try {
    localStorage.removeItem(HIGHSCORES_KEY);
  } catch (e) {
    // sin persistencia disponible: se ignora silenciosamente
  }
}

// ¿La puntuación entraría en el top 5 actual?
function qualifiesForHighscore(points) {
  const list = loadHighscores();
  if (list.length < MAX_HIGHSCORES) return true;
  return points > list[list.length - 1].score;
}

// Inserta un nuevo récord, reordena por puntuación y recorta al top 5.
// Devuelve el índice (0-based) donde quedó insertado, o -1 si no entró.
function addHighscore(entry) {
  const list = loadHighscores();
  list.push(entry);
  list.sort((a, b) => b.score - a.score);
  const trimmed = list.slice(0, MAX_HIGHSCORES);
  saveHighscores(trimmed);
  return trimmed.indexOf(entry);
}

// Renderiza la tabla de récords en el <table> dado usando siempre textContent
// (nunca innerHTML con datos de usuario) para evitar cualquier riesgo de XSS
// con nombres arbitrarios. `highlightIndex` resalta la fila recién insertada.
function renderHighscoresTable(tableEl, highlightIndex) {
  const list = loadHighscores();
  tableEl.innerHTML = '';

  if (list.length === 0) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 4;
    cell.className = 'scores-empty';
    cell.textContent = 'Sin récords todavía';
    row.appendChild(cell);
    tableEl.appendChild(row);
    return;
  }

  list.forEach((entry, i) => {
    const row = document.createElement('tr');
    if (i === highlightIndex) row.classList.add('highlight-row');

    const values = [
      String(i + 1),
      entry.name,
      Number(entry.score).toLocaleString(),
      `Nivel ${entry.level} · ${entry.lines} líneas`,
    ];
    values.forEach(text => {
      const td = document.createElement('td');
      td.textContent = text;
      row.appendChild(td);
    });
    tableEl.appendChild(row);
  });
}

// Sanea el nombre introducido por el jugador: recorta espacios y longitud,
// y usa un valor por defecto si queda vacío.
function sanitizeName(raw) {
  const trimmed = (raw || '').trim().slice(0, MAX_NAME_LEN);
  return trimmed || 'Jugador';
}

function saveHighscoreName() {
  if (!pendingEntry) return;
  pendingEntry.name = sanitizeName(nameInput.value);
  const idx = addHighscore(pendingEntry);
  pendingEntry = null;
  nameEntry.classList.add('hidden');
  renderHighscoresTable(overlayScoresTable, idx);
  renderHighscoresTable(startScoresTable, -1);
}

function handleResetHighscores() {
  if (!confirm('¿Seguro que quieres borrar todos los récords?')) return;
  resetHighscores();
  renderHighscoresTable(startScoresTable, -1);
  renderHighscoresTable(overlayScoresTable, -1);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  overlayStats.textContent = `Combo máximo: ${maxCombo} · Líneas máximas en un clear: ${maxLines}`;
  overlayScoresTable.classList.remove('hidden');
  overlayResetBtn.classList.remove('hidden');
  overlay.classList.remove('hidden');

  if (qualifiesForHighscore(score)) {
    pendingEntry = {
      name: '',
      score,
      lines,
      level,
      maxCombo,
      maxLines,
      date: new Date().toISOString(),
    };
    nameInput.value = '';
    nameEntry.classList.remove('hidden');
    renderHighscoresTable(overlayScoresTable, -1);
    nameInput.focus();
  } else {
    pendingEntry = null;
    nameEntry.classList.add('hidden');
    renderHighscoresTable(overlayScoresTable, -1);
  }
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
    overlayStats.textContent = '';
    nameEntry.classList.add('hidden');
    overlayScoresTable.innerHTML = '';
    overlayScoresTable.classList.add('hidden');
    overlayResetBtn.classList.add('hidden');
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
  combo = 0;
  maxCombo = 0;
  maxLines = 0;
  pendingEntry = null;
  dropInterval = 1000;
  dropAccum = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  overlayStats.textContent = '';
  nameEntry.classList.add('hidden');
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

restartBtn.addEventListener('click', () => {
  // Si hay un récord recién calificado pendiente de guardar (input de nombre
  // visible), confirmar antes de reiniciar para no perderlo en silencio.
  if (pendingEntry && !confirm('Tienes un récord sin guardar. ¿Reiniciar de todas formas y perderlo?')) {
    return;
  }
  init();
});

playBtn.addEventListener('click', () => {
  startScreen.classList.add('hidden');
  gameContainer.classList.remove('hidden');
  init();
});

saveNameBtn.addEventListener('click', saveHighscoreName);
nameInput.addEventListener('keydown', e => {
  if (e.code === 'Enter') {
    e.preventDefault();
    saveHighscoreName();
  }
});

startResetBtn.addEventListener('click', handleResetHighscores);
overlayResetBtn.addEventListener('click', handleResetHighscores);

// Pantalla de inicio: se muestra el top 5 de récords; el juego arranca
// únicamente al pulsar "Jugar" (antes se llamaba a init() automáticamente aquí).
renderHighscoresTable(startScoresTable, -1);
