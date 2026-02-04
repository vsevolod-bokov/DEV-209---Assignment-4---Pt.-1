// ── Emoji pool ──────────────────────────────────────────────────────
const EMOJIS = [
  '🐶','🐱','🐭','🐹','🐰','🦊','🐻','🐼','🐨','🐯',
  '🦁','🐮','🐷','🐸','🐵','🐔','🐧','🐦','🦆','🦅',
  '🦉','🦇','🐺','🐗','🐴','🦄','🐝','🐛','🦋','🐌',
  '🐞','🐜','🪲','🐢','🐍','🦎','🦂','🐙','🦑','🦐',
  '🦀','🐡','🐠','🐟','🐬','🐳','🐋','🦈','🐊','🐅',
  '🐆','🦓','🦍','🦧','🐘','🦛','🦏','🐪','🐫','🦒',
  '🦘','🦬','🐃','🐂','🐄','🐎','🐖','🐏','🐑','🦙',
  '🐐','🦌','🐕','🐩','🦮','🐈','🐓','🦃','🦤','🕊️',
  '🐇','🦝','🦨','🦡','🦫','🦦','🦥','🐁','🐀','🦔',
  '🌸','🌺','🌻','🌼','🌷','🍄','🌵','🎄','🌲','🌳',
];

// ── Difficulty config ───────────────────────────────────────────────
// All difficulties use pairs (copies = 2), meaning each emoji has exactly one match.
// decoyRatio = fraction of cards that are unique (no match possible).
// Easy: no decoys, Medium: some decoys, Hard: most decoys.
const DIFFICULTY = {
  easy:   { copies: 2, decoyRatio: 0 },
  medium: { copies: 2, decoyRatio: 0.20 },
  hard:   { copies: 2, decoyRatio: 0.40 },
};

// ── Storage keys ────────────────────────────────────────────────────
const SESSION_KEY = 'emojiMemoryGameState';
const ALL_FLIPS_KEY = 'emojiMemoryAllFlips';
const TAB_COUNT_KEY = 'emojiMemoryTabCount';
const TAB_ID_KEY = 'emojiMemoryTabId'; // stored in sessionStorage

// ── DOM references ──────────────────────────────────────────────────
const gridEl        = document.getElementById('grid');
const scoreEl       = document.getElementById('score');
const flipsEl       = document.getElementById('flips');
const allFlipsEl    = document.getElementById('all-flips');
const timerEl       = document.getElementById('timer');
const gridSizeSel   = document.getElementById('grid-size');
const difficultySel = document.getElementById('difficulty');
const resetBtn      = document.getElementById('reset-btn');
const gameOverEl    = document.getElementById('game-over');
const finalScoreEl  = document.getElementById('final-score');
const finalTimeEl   = document.getElementById('final-time');
const finalFlipsEl  = document.getElementById('final-flips');
const playAgainBtn  = document.getElementById('play-again-btn');

// ── Audio helpers ───────────────────────────────────────────────────
const playSound = (name) => {
  const audio = new Audio(`assets/sounds/${name}`);
  audio.play().catch(() => {});
};

// ── Game state ──────────────────────────────────────────────────────
let cards       = [];
let firstCard   = null;
let secondCard  = null;
let lockBoard   = false;
let score       = 0;
let flipCount   = 0;
let matchedCount = 0;
let totalPairs  = 0;
let timerInterval = null;
let seconds     = 0;
let gameStarted = false;
let cardStates  = []; // Track flipped/matched state for each card

// ── Utility functions ───────────────────────────────────────────────
const shuffle = (array) => {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
};

const formatTime = (totalSeconds) => {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

// ── Storage functions ───────────────────────────────────────────────
const saveGameState = () => {
  const state = {
    cards,
    cardStates,
    score,
    flipCount,
    matchedCount,
    totalPairs,
    seconds,
    gameStarted,
    gridSize: gridSizeSel.value,
    difficulty: difficultySel.value,
  };
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(state));
};

const loadGameState = () => {
  const saved = sessionStorage.getItem(SESSION_KEY);
  return saved ? JSON.parse(saved) : null;
};

const clearGameState = () => {
  sessionStorage.removeItem(SESSION_KEY);
};

const getAllFlips = () => {
  return parseInt(localStorage.getItem(ALL_FLIPS_KEY) || '0', 10);
};

const incrementAllFlips = () => {
  const current = getAllFlips();
  const newValue = current + 1;
  localStorage.setItem(ALL_FLIPS_KEY, newValue.toString());
  allFlipsEl.textContent = newValue;
};

const updateAllFlipsDisplay = () => {
  allFlipsEl.textContent = getAllFlips();
};

// ── Tab tracking (for clearing data when all tabs close) ────────────
const clearAllData = () => {
  localStorage.removeItem(ALL_FLIPS_KEY);
  localStorage.removeItem(TAB_COUNT_KEY);
  sessionStorage.removeItem(SESSION_KEY);
};

const registerTab = () => {
  const existingTabId = sessionStorage.getItem(TAB_ID_KEY);
  const count = parseInt(localStorage.getItem(TAB_COUNT_KEY) || '0', 10);

  if (existingTabId) {
    // This is a page refresh - unload event decremented count, so increment back
    localStorage.setItem(TAB_COUNT_KEY, (count + 1).toString());
  } else {
    // This is a new tab
    if (count === 0) {
      // First tab after all were closed - clear any stale data
      clearAllData();
    }
    // Generate unique tab ID and increment count
    sessionStorage.setItem(TAB_ID_KEY, Math.random().toString(36).substring(2));
    localStorage.setItem(TAB_COUNT_KEY, (count + 1).toString());
  }
};

const unregisterTab = () => {
  const count = parseInt(localStorage.getItem(TAB_COUNT_KEY) || '0', 10);
  const newCount = Math.max(0, count - 1);
  localStorage.setItem(TAB_COUNT_KEY, newCount.toString());
};

// ── Timer ───────────────────────────────────────────────────────────
const startTimer = () => {
  if (timerInterval) return; // Already running
  gameStarted = true;
  timerInterval = setInterval(() => {
    seconds++;
    timerEl.textContent = formatTime(seconds);
    saveGameState();
  }, 1000);
};

const stopTimer = () => {
  clearInterval(timerInterval);
  timerInterval = null;
};

// ── Build card data ─────────────────────────────────────────────────
const buildCardData = (gridSize, difficulty) => {
  const totalCards = gridSize * gridSize;
  const { copies, decoyRatio } = DIFFICULTY[difficulty];
  const availableEmojis = EMOJIS.length;

  // Calculate decoy count (round down to nearest even for clean grid)
  let decoyCount = Math.floor(totalCards * decoyRatio);
  let pairedCount = totalCards - decoyCount;
  // Ensure paired portion is divisible by copies
  pairedCount = pairedCount - (pairedCount % copies);
  decoyCount = totalCards - pairedCount;

  let uniquePaired = pairedCount / copies;

  // Ensure we have enough unique emojis: uniquePaired + decoyCount <= availableEmojis
  // This simplifies to: uniquePaired >= totalCards - availableEmojis (when copies=2)
  const minUniquePaired = Math.max(0, totalCards - availableEmojis);
  if (uniquePaired < minUniquePaired) {
    uniquePaired = minUniquePaired;
    pairedCount = uniquePaired * copies;
    decoyCount = totalCards - pairedCount;
  }

  const shuffledEmojis = shuffle(EMOJIS);
  const pairedEmojis = shuffledEmojis.slice(0, uniquePaired);
  const decoyEmojis = shuffledEmojis.slice(uniquePaired, uniquePaired + decoyCount);

  const pool = [
    ...pairedEmojis.flatMap((emoji) => Array(copies).fill(emoji)),
    ...decoyEmojis,
  ];

  return { cards: shuffle(pool), pairedCount };
};

// ── Compute card size based on grid ─────────────────────────────────
const getCardSize = (gridSize) => {
  if (gridSize <= 4)  return 80;
  if (gridSize <= 8)  return 60;
  return 44;
};

// ── Create a card element ───────────────────────────────────────────
const createCardElement = (emoji, index, state = null) => {
  const card = document.createElement('div');
  card.classList.add('card');
  card.dataset.index = index;
  card.dataset.emoji = emoji;

  // Restore card state if provided
  if (state === 'matched') {
    card.classList.add('flipped', 'matched');
  } else if (state === 'flipped') {
    card.classList.add('flipped');
  }

  card.innerHTML = `
    <div class="card-inner">
      <div class="card-face card-front"></div>
      <div class="card-face card-back">${emoji}</div>
    </div>`;

  card.addEventListener('click', () => handleCardClick(card));
  return card;
};

// ── Card click handler ──────────────────────────────────────────────
const handleCardClick = (card) => {
  if (lockBoard) return;
  if (card.classList.contains('flipped')) return;
  if (card.classList.contains('matched')) return;

  // Start timer on first interaction
  if (!gameStarted) {
    startTimer();
  }

  card.classList.add('flipped');
  playSound('flip-card.mp3');
  flipCount++;
  flipsEl.textContent = flipCount;
  incrementAllFlips();

  // Update card state tracking
  const index = parseInt(card.dataset.index, 10);
  cardStates[index] = 'flipped';
  saveGameState();

  if (!firstCard) {
    firstCard = card;
    return;
  }

  secondCard = card;
  lockBoard = true;

  // Wait for the flip animation (0.4s) to finish before checking
  setTimeout(checkForMatch, 400);
};

// ── Match checking ──────────────────────────────────────────────────
const checkForMatch = () => {
  const isMatch = firstCard.dataset.emoji === secondCard.dataset.emoji;

  if (isMatch) {
    handleMatch();
  } else {
    handleMismatch();
  }
};

const handleMatch = () => {
  firstCard.classList.add('matched');
  secondCard.classList.add('matched');
  playSound('matched.mp3');

  // Update card states to matched
  const index1 = parseInt(firstCard.dataset.index, 10);
  const index2 = parseInt(secondCard.dataset.index, 10);
  cardStates[index1] = 'matched';
  cardStates[index2] = 'matched';

  score++;
  matchedCount++;
  scoreEl.textContent = score;

  resetTurn();
  saveGameState();

  if (matchedCount === totalPairs) {
    endGame();
  }
};

const handleMismatch = () => {
  playSound('not-matched.mp3');

  const card1 = firstCard;
  const card2 = secondCard;
  const index1 = parseInt(card1.dataset.index, 10);
  const index2 = parseInt(card2.dataset.index, 10);

  setTimeout(() => {
    card1.classList.remove('flipped');
    card2.classList.remove('flipped');

    // Update card states back to face-down
    cardStates[index1] = 'facedown';
    cardStates[index2] = 'facedown';

    playSound('flip-card-back.mp3');
    resetTurn();
    saveGameState();
  }, 500);
};

const resetTurn = () => {
  firstCard = null;
  secondCard = null;
  lockBoard = false;
};

// ── End game ────────────────────────────────────────────────────────
const endGame = () => {
  stopTimer();
  finalScoreEl.textContent = score;
  finalTimeEl.textContent = formatTime(seconds);
  finalFlipsEl.textContent = flipCount;
  gameOverEl.classList.remove('hidden');
  clearGameState(); // Clear saved state when game is complete
};

// ── Restore game from saved state ───────────────────────────────────
const restoreGame = (state) => {
  // Restore settings
  gridSizeSel.value = state.gridSize;
  difficultySel.value = state.difficulty;

  // Restore game variables
  cards = state.cards;
  cardStates = state.cardStates;
  score = state.score;
  flipCount = state.flipCount;
  matchedCount = state.matchedCount;
  totalPairs = state.totalPairs;
  seconds = state.seconds;
  gameStarted = state.gameStarted;
  firstCard = null;
  secondCard = null;
  lockBoard = false;

  // Update UI counters
  scoreEl.textContent = score;
  flipsEl.textContent = flipCount;
  timerEl.textContent = formatTime(seconds);

  // Configure grid CSS
  const gridSize = parseInt(state.gridSize, 10);
  const cardSize = getCardSize(gridSize);
  gridEl.style.gridTemplateColumns = `repeat(${gridSize}, ${cardSize}px)`;
  gridEl.style.gridTemplateRows    = `repeat(${gridSize}, ${cardSize}px)`;

  // Render cards with their saved states
  gridEl.innerHTML = '';
  cards.forEach((emoji, i) => {
    const cardEl = createCardElement(emoji, i, cardStates[i]);
    gridEl.appendChild(cardEl);

    // Restore firstCard reference if this card was flipped (waiting for match)
    if (cardStates[i] === 'flipped') {
      firstCard = cardEl;
    }
  });

  // Resume timer if game was in progress
  if (gameStarted && matchedCount < totalPairs) {
    startTimer();
  }
};

// ── Initialize / Reset game ─────────────────────────────────────────
const initGame = (forceNew = false) => {
  // Stop any running timer
  stopTimer();
  gameStarted = false;

  // Hide game-over overlay
  gameOverEl.classList.add('hidden');

  // Check for saved state (only on initial load, not on reset)
  if (!forceNew) {
    const savedState = loadGameState();
    if (savedState) {
      restoreGame(savedState);
      updateAllFlipsDisplay();
      return;
    }
  }

  // Clear any existing saved state when starting fresh
  clearGameState();

  // Reset state
  score = 0;
  flipCount = 0;
  matchedCount = 0;
  seconds = 0;
  firstCard = null;
  secondCard = null;
  lockBoard = false;

  // Update UI counters
  scoreEl.textContent = '0';
  flipsEl.textContent = '0';
  timerEl.textContent = '0:00';

  // Read settings
  const gridSize = parseInt(gridSizeSel.value, 10);
  const difficulty = difficultySel.value;
  const cardSize = getCardSize(gridSize);

  // Build cards
  const { cards: cardData, pairedCount } = buildCardData(gridSize, difficulty);
  cards = cardData;
  totalPairs = pairedCount / 2;

  // Initialize card states (all face-down)
  cardStates = new Array(cards.length).fill('facedown');

  // Configure grid CSS
  gridEl.style.gridTemplateColumns = `repeat(${gridSize}, ${cardSize}px)`;
  gridEl.style.gridTemplateRows    = `repeat(${gridSize}, ${cardSize}px)`;

  // Render cards
  gridEl.innerHTML = '';
  cardData.forEach((emoji, i) => {
    gridEl.appendChild(createCardElement(emoji, i));
  });

  // Save initial state
  saveGameState();
};

// ── Event listeners ─────────────────────────────────────────────────
resetBtn.addEventListener('click', () => initGame(true));
playAgainBtn.addEventListener('click', () => initGame(true));
gridSizeSel.addEventListener('change', () => initGame(true));
difficultySel.addEventListener('change', () => initGame(true));

// Listen for localStorage changes from other tabs
window.addEventListener('storage', (e) => {
  if (e.key === ALL_FLIPS_KEY) {
    updateAllFlipsDisplay();
  }
});

// Unregister tab when page is closed/navigated away
window.addEventListener('pagehide', unregisterTab);

// ── Start on load ───────────────────────────────────────────────────
registerTab();
updateAllFlipsDisplay();
initGame();
