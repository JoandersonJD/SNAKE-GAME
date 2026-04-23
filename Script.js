// Snake clássico em JavaScript puro.
// Melhorias incrementais: níveis, velocidade, obstáculos e sons via Web Audio API.

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const scoreEl = document.getElementById('score');
const levelEl = document.getElementById('level');
const highScoreEl = document.getElementById('highScore');
const startScreenEl = document.getElementById('startScreen');
const gameOverEl = document.getElementById('gameOver');
const startBtn = document.getElementById('startBtn');
const restartBtn = document.getElementById('restartBtn');

const gridSize = 21;

// Ajuste de velocidade:
// - baseSpeed: velocidade inicial (ms por tick)
// - speedStep: quanto acelera por nível
// - minSpeed: limite mínimo seguro
const baseSpeed = 140;
const speedStep = 10;
const minSpeed = 70;

// Ajuste da regra de nível:
// - pointsPerLevel: sobe 1 nível a cada X pontos
const pointsPerLevel = 5;

// Ajuste de obstáculos por nível:
// - obstacleGrowthPerLevel: quantidade adicional por nível
//   (com nível 1 = 0 obstáculos)
const obstacleGrowthPerLevel = 1;

let tileSize = canvas.width / gridSize;
let snake = [];
let obstacles = [];
let direction = { x: 1, y: 0 };
let nextDirection = { x: 1, y: 0 };
let food = { x: 0, y: 0 };
let score = 0;
let level = 1;
let highScore = Number(localStorage.getItem('snake_high_score') || 0);
let gameLoop = null;
let isGameOver = false;
let isRunning = false;
let currentSpeed = baseSpeed;

// Ajuste dos sons:
// - frequências, duração e volume nas funções playEatSound/playLoseSound/playLevelUpSound
let audioCtx = null;

highScoreEl.textContent = highScore;

function ensureAudioContext() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }

  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
}

function playTone({ frequency, duration, type = 'sine', volume = 0.04, sweepTo = null }) {
  if (!audioCtx) return;

  const oscillator = audioCtx.createOscillator();
  const gainNode = audioCtx.createGain();
  const now = audioCtx.currentTime;

  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, now);
  if (sweepTo) {
    oscillator.frequency.exponentialRampToValueAtTime(sweepTo, now + duration);
  }

  gainNode.gain.setValueAtTime(0.0001, now);
  gainNode.gain.exponentialRampToValueAtTime(volume, now + 0.01);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  oscillator.connect(gainNode);
  gainNode.connect(audioCtx.destination);
  oscillator.start(now);
  oscillator.stop(now + duration);
}

function playEatSound() {
  playTone({ frequency: 660, sweepTo: 880, duration: 0.08, type: 'triangle', volume: 0.045 });
}

function playLoseSound() {
  playTone({ frequency: 220, sweepTo: 120, duration: 0.22, type: 'sawtooth', volume: 0.05 });
}

function playLevelUpSound() {
  playTone({ frequency: 440, sweepTo: 660, duration: 0.1, type: 'square', volume: 0.04 });
  setTimeout(() => {
    playTone({ frequency: 660, sweepTo: 990, duration: 0.12, type: 'square', volume: 0.04 });
  }, 60);
}

function resizeCanvas() {
  const boardWidth = canvas.clientWidth;
  canvas.width = boardWidth;
  canvas.height = boardWidth;
  tileSize = canvas.width / gridSize;
  draw();
}

function calculateLevel() {
  return Math.floor(score / pointsPerLevel) + 1;
}

function obstacleCountForLevel(currentLevel) {
  return Math.max(0, (currentLevel - 1) * obstacleGrowthPerLevel);
}

function calculateSpeed() {
  // Aumenta a velocidade por nível com limite mínimo seguro.
  return Math.max(minSpeed, baseSpeed - (level - 1) * speedStep);
}

function restartLoop() {
  clearInterval(gameLoop);
  currentSpeed = calculateSpeed();
  gameLoop = setInterval(update, currentSpeed);
}

function updateHighScore() {
  if (score > highScore) {
    highScore = score;
    localStorage.setItem('snake_high_score', String(highScore));
    highScoreEl.textContent = highScore;
  }
}

function pulseScore() {
  scoreEl.classList.remove('score-pop');
  void scoreEl.offsetWidth;
  scoreEl.classList.add('score-pop');
}

function pulseLevel() {
  levelEl.classList.remove('score-pop');
  void levelEl.offsetWidth;
  levelEl.classList.add('score-pop');
}

function isOnSnake(position) {
  return snake.some(segment => segment.x === position.x && segment.y === position.y);
}

function isOnObstacle(position) {
  return obstacles.some(obstacle => obstacle.x === position.x && obstacle.y === position.y);
}

function generateObstacles() {
  const totalObstacles = obstacleCountForLevel(level);
  obstacles = [];

  while (obstacles.length < totalObstacles) {
    const candidate = {
      x: Math.floor(Math.random() * gridSize),
      y: Math.floor(Math.random() * gridSize)
    };

    const overlapsSnake = isOnSnake(candidate);
    const overlapsFood = candidate.x === food.x && candidate.y === food.y;
    const duplicate = isOnObstacle(candidate);

    if (!overlapsSnake && !overlapsFood && !duplicate) {
      obstacles.push(candidate);
    }
  }
}

function resetState() {
  snake = [
    { x: 10, y: 10 },
    { x: 9, y: 10 },
    { x: 8, y: 10 }
  ];

  obstacles = [];
  direction = { x: 1, y: 0 };
  nextDirection = { x: 1, y: 0 };
  score = 0;
  level = 1;

  scoreEl.textContent = '0';
  levelEl.textContent = '1';
  isGameOver = false;

  placeFood();
  generateObstacles();
  draw();
}

function startGame() {
  ensureAudioContext();
  resetState();
  isRunning = true;
  startScreenEl.classList.add('hidden');
  gameOverEl.classList.add('hidden');
  restartLoop();
}

function placeFood() {
  do {
    food = {
      x: Math.floor(Math.random() * gridSize),
      y: Math.floor(Math.random() * gridSize)
    };
  } while (isOnSnake(food) || isOnObstacle(food));
}

function endGame() {
  isGameOver = true;
  isRunning = false;
  clearInterval(gameLoop);
  updateHighScore();
  playLoseSound();
  gameOverEl.classList.remove('hidden');
}

function updateLevelAndDifficulty() {
  const newLevel = calculateLevel();
  if (newLevel !== level) {
    level = newLevel;
    levelEl.textContent = String(level);
    pulseLevel();
    playLevelUpSound();

    generateObstacles();
    placeFood();

    const newSpeed = calculateSpeed();
    if (newSpeed !== currentSpeed) {
      restartLoop();
    }
  }
}

function update() {
  if (!isRunning || isGameOver) return;

  direction = nextDirection;
  const head = {
    x: snake[0].x + direction.x,
    y: snake[0].y + direction.y
  };

  const hitWall = head.x < 0 || head.x >= gridSize || head.y < 0 || head.y >= gridSize;
  const hitSelf = snake.some(segment => segment.x === head.x && segment.y === head.y);
  const hitObstacle = isOnObstacle(head);

  if (hitWall || hitSelf || hitObstacle) {
    endGame();
    return;
  }

  snake.unshift(head);

  if (head.x === food.x && head.y === food.y) {
    score += 1;
    scoreEl.textContent = String(score);
    pulseScore();
    playEatSound();

    updateLevelAndDifficulty();
    placeFood();
  } else {
    snake.pop();
  }

  draw();
}

function drawCell(x, y, color, glow = false) {
  const px = x * tileSize;
  const py = y * tileSize;

  if (glow) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
  }

  ctx.fillStyle = color;
  ctx.fillRect(px + 1, py + 1, tileSize - 2, tileSize - 2);
  ctx.shadowBlur = 0;
}

function draw() {
  ctx.fillStyle = '#0b1220';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.10)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= gridSize; i++) {
    const p = i * tileSize;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, canvas.height);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(canvas.width, p);
    ctx.stroke();
  }

  // Obstáculos
  obstacles.forEach((obstacle) => {
    drawCell(obstacle.x, obstacle.y, '#64748b');
  });

  // Comida
  drawCell(food.x, food.y, '#ef4444', true);

  // Cobra
  snake.forEach((segment, index) => {
    const color = index === 0 ? '#4ade80' : '#22c55e';
    drawCell(segment.x, segment.y, color, index === 0);
  });
}

function handleDirection(key) {
  if ((key === 'ArrowUp' || key === 'w' || key === 'W') && direction.y !== 1) {
    nextDirection = { x: 0, y: -1 };
  } else if ((key === 'ArrowDown' || key === 's' || key === 'S') && direction.y !== -1) {
    nextDirection = { x: 0, y: 1 };
  } else if ((key === 'ArrowLeft' || key === 'a' || key === 'A') && direction.x !== 1) {
    nextDirection = { x: -1, y: 0 };
  } else if ((key === 'ArrowRight' || key === 'd' || key === 'D') && direction.x !== -1) {
    nextDirection = { x: 1, y: 0 };
  }
}

window.addEventListener('keydown', (event) => {
  const key = event.key;

  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd', 'W', 'A', 'S', 'D'].includes(key)) {
    event.preventDefault();
  }

  handleDirection(key);
});

window.addEventListener('resize', resizeCanvas);

startBtn.addEventListener('click', startGame);
restartBtn.addEventListener('click', startGame);

resetState();
resizeCanvas();
