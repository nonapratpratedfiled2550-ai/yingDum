/* ============================================================================
 * คำต้องเชื่อม – ฉบับสามัคคีเภทคำฉันท์
 * Main Application Controller
 * ============================================================================ */

const ALL_SCREENS = [
    'screen-login',
    'screen-home',
    'screen-mode',
    'screen-game',
    'screen-summary',
    'screen-knowledge',
    'screen-review',
    'screen-profile',
    'screen-leaderboard',
    'screen-howto'
];

let gameConfig = {
    mode: 'practice',      // 'practice' | 'timed' | 'versus' | 'review'
    difficulty: 'easy',    // 'easy' | 'medium' | 'hard'
    versusType: 'local',   // 'local' | 'room'
    roomCode: ''
};

let gameState = {
    isPlaying: false,
    isPaused: false,
    isLocked: false,
    currentWord: '',
    currentTargetWord: '',
    wordChain: [],
    score: 0,
    correctCount: 0,
    wrongCount: 0,
    combo: 0,
    maxCombo: 0,
    hearts: 3,
    maxHearts: 3,
    timeLeft: 0,
    elapsedSeconds: 0,
    timerInterval: null,
    hintTier: 0,
    rng: Math.random,
    roundWrongItems: [],
    reviewQueue: [],
    reviewIndex: 0,
    versus: {
        turn: 1,
        p1: { name: 'ผู้เล่น 1', score: 0, hearts: 3 },
        p2: { name: 'ผู้เล่น 2', score: 0, hearts: 3 }
    }
};

let kbSelectedCategory = 'ALL';
let kbCurrentWord = 'สามัคคีเภทคำฉันท์';
let lbCurrentPeriod = 'all';
let profileCurrentTab = 'stats';
let roomChannel = null;
let loginSelectedAvatarId = 'sage';

const LITERARY_PRESET_NAMES = [
    'ปราชญ์เวสาลี',
    'กุนซือวัสสการ',
    'เมธีคำฉันท์',
    'ศิษย์ชิตบุรทัต',
    'ผู้พิทักษ์วัชชี',
    'กวีกรุงราชคฤห์',
    'จอมยุทธ์ครุลหุ',
    'นักปราชญ์มคธ'
];

/* ---------------- Seeded RNG for Room Code Matches ---------------- */
function hashRoomSeed(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) {
        h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
        h = (h << 13) | (h >>> 19);
    }
    return function () {
        h = Math.imul(h ^ (h >>> 16), 2246822507);
        h = Math.imul(h ^ (h >>> 13), 3266489909);
        return ((h ^= h >>> 16) >>> 0) / 4294967296;
    };
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text == null ? '' : String(text);
    return div.innerHTML;
}

function formatThaiDate(ts) {
    try {
        const d = new Date(ts);
        return d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    } catch (e) {
        return '';
    }
}

/* ---------------- Initialization ---------------- */
window.addEventListener('DOMContentLoaded', () => {
    const state = StorageManager.init();
    AudioEngine.setPreferences(state.audio);
    ParticleFX.init();
    initRoomChannel();
    populateKnowledgeControls();
    refreshAllUI();
    initLoginScreen(false);
});

/* ---------------- Login / Onboarding Screen ---------------- */
function openLoginScreen() {
    AudioEngine.playSFX('click');
    if (gameState.timerInterval) {
        clearInterval(gameState.timerInterval);
        gameState.timerInterval = null;
        gameState.isPlaying = false;
    }
    ALL_SCREENS.forEach(id => document.getElementById(id).classList.add('hidden'));
    document.getElementById('screen-login').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'instant' });
    initLoginScreen(true);
}

function initLoginScreen(isManualSwitch = false) {
    const s = StorageManager.state;
    const lv = getLevelInfo(s.exp);
    loginSelectedAvatarId = s.avatarId || 'sage';

    const nameInput = document.getElementById('login-name-input');
    const returningBanner = document.getElementById('login-returning-banner');
    const errMsg = document.getElementById('login-error-msg');
    errMsg.classList.add('hidden');

    const hasExistingProfile = s.accountType === 'registered' || (s.name && s.name !== 'ผู้เล่น');
    if (hasExistingProfile) {
        returningBanner.classList.remove('hidden');
        document.getElementById('login-returning-name').textContent = s.name;
        document.getElementById('login-returning-lv').textContent = lv.level;
        document.getElementById('login-returning-best').textContent = s.bestScore;
        nameInput.value = s.name;
    } else {
        returningBanner.classList.add('hidden');
        nameInput.value = isManualSwitch && s.name !== 'ผู้เล่น' ? s.name : '';
    }

    onLoginNameInput();
    renderLoginAvatarPicker();
    setTimeout(() => nameInput.focus(), 60);
}

function onLoginNameInput() {
    const input = document.getElementById('login-name-input');
    const countEl = document.getElementById('login-char-count');
    const errMsg = document.getElementById('login-error-msg');
    countEl.textContent = `${input.value.length}/16`;
    if (input.value.trim().length > 0) {
        errMsg.classList.add('hidden');
        input.classList.remove('border-rose-500');
    }
}

function renderLoginAvatarPicker() {
    const grid = document.getElementById('login-avatar-grid');
    grid.innerHTML = '';

    PLAYER_AVATARS.forEach(av => {
        const active = av.id === loginSelectedAvatarId;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `p-2 rounded-2xl border-2 flex flex-col items-center justify-center gap-1 cursor-pointer transition-all ${active
                ? 'border-amber-400 bg-purple-900/60 scale-[1.03] shadow-md shadow-amber-500/20'
                : 'border-purple-500/25 bg-[#120724]/80 opacity-75 hover:opacity-100'
            }`;
        btn.innerHTML = `
            <span class="w-9 h-9 rounded-xl bg-gradient-to-br ${av.bg} flex items-center justify-center text-white text-sm">
                <i class="fa-solid ${av.icon}"></i>
            </span>
            <span class="text-[10px] font-semibold text-purple-100 truncate w-full text-center">${escapeHtml(av.label)}</span>
        `;
        btn.addEventListener('click', () => {
            AudioEngine.playSFX('click');
            loginSelectedAvatarId = av.id;
            renderLoginAvatarPicker();
        });
        grid.appendChild(btn);
    });

    const selected = PLAYER_AVATARS.find(a => a.id === loginSelectedAvatarId) || PLAYER_AVATARS[0];
    const preview = document.getElementById('login-avatar-preview');
    preview.className = `w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-gradient-to-br ${selected.bg} flex items-center justify-center text-3xl sm:text-4xl text-white border-2 border-amber-400 shadow-lg shadow-amber-500/20 transition-all duration-200`;
    preview.innerHTML = `<i class="fa-solid ${selected.icon}"></i>`;
    document.getElementById('login-avatar-role-badge').textContent = selected.label;
}

function fillRandomLiteraryName() {
    AudioEngine.playSFX('click');
    const input = document.getElementById('login-name-input');
    const current = input.value.trim();
    const pool = LITERARY_PRESET_NAMES.filter(n => n !== current);
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    input.value = chosen;
    onLoginNameInput();
}

function submitLoginForm(e) {
    e.preventDefault();
    const input = document.getElementById('login-name-input');
    const errMsg = document.getElementById('login-error-msg');
    const rawName = input.value.trim();

    if (!rawName) {
        AudioEngine.playSFX('wrong');
        errMsg.classList.remove('hidden');
        input.classList.add('border-rose-500', 'animate-shake');
        setTimeout(() => input.classList.remove('animate-shake'), 420);
        input.focus();
        return;
    }

    const s = StorageManager.state;
    const isNewName = s.name !== rawName;
    if (isNewName && s.accountType === 'registered') {
        s.playerId = 'p_' + Math.random().toString(36).slice(2, 10);
    }

    s.name = rawName;
    s.avatarId = loginSelectedAvatarId;
    s.accountType = 'registered';
    StorageManager.saveState();
    StorageManager.syncProfileToSupabase().catch(() => { });

    AudioEngine.playSFX('correct');
    ParticleFX.burstCenter(['#FDE047', '#F59E0B', '#A855F7'], 24);
    showScreen('screen-home');
    showToast('ยินดีต้อนรับ!', `พร้อมประลองปัญญาแล้ว คุณ${rawName}`, 'emerald');
}

function continueAsExistingPlayer() {
    AudioEngine.playSFX('click');
    showScreen('screen-home');
    showToast('ยินดีต้อนรับกลับ!', `สวัสดีคุณ${StorageManager.state.name}`, 'emerald');
}

function enterAsGuest() {
    AudioEngine.playSFX('click');
    const s = StorageManager.state;
    if (!s.name) s.name = 'ผู้เล่น';
    s.avatarId = loginSelectedAvatarId;
    StorageManager.saveState();
    showScreen('screen-home');
}

function initRoomChannel() {
    if ('BroadcastChannel' in window) {
        roomChannel = new BroadcastChannel('samakkhiphet_room_sync');
        roomChannel.onmessage = (ev) => {
            const msg = ev.data;
            if (!msg || !gameConfig.roomCode || msg.roomCode !== gameConfig.roomCode) return;
            if (msg.senderId === StorageManager.state.playerId) return;
            if (msg.type === 'score_update' && gameState.isPlaying) {
                showToast(`ห้อง ${msg.roomCode}`, `${msg.playerName} ทำได้ ${msg.score} คะแนน (${msg.correct} คำ)`, 'info');
            }
        };
    }
}

function refreshAllUI() {
    const s = StorageManager.state;
    const lv = getLevelInfo(s.exp);
    const avatar = PLAYER_AVATARS.find(a => a.id === s.avatarId) || PLAYER_AVATARS[0];

    // Home Header & Progress
    document.getElementById('home-player-name').textContent = s.name;
    document.getElementById('home-player-level').textContent = lv.level;
    document.getElementById('home-player-coins').textContent = s.coins;
    document.getElementById('home-rank-title').textContent = lv.rankTitle;
    document.getElementById('home-best-score').textContent = s.bestScore;
    document.getElementById('home-exp-bar').style.width = `${lv.percent}%`;

    const badgeEl = document.getElementById('home-avatar-badge');
    badgeEl.className = `w-7 h-7 rounded-full bg-gradient-to-br ${avatar.bg} flex items-center justify-center text-xs text-white shrink-0 border border-amber-400/50`;
    badgeEl.innerHTML = `<i class="fa-solid ${avatar.icon}"></i>`;

    // Wrong words badge
    const pendingWrong = s.wrongWords.filter(w => w.masteredCount < 2).length;
    const wrongBadge = document.getElementById('home-wrong-badge');
    if (pendingWrong > 0) {
        wrongBadge.textContent = pendingWrong;
        wrongBadge.classList.remove('hidden');
    } else {
        wrongBadge.classList.add('hidden');
    }

    // Unclaimed Quest dot
    const hasClaimable = hasAnyClaimableQuest();
    document.getElementById('home-quest-dot').classList.toggle('hidden', !hasClaimable);

    // Sync Audio UI
    syncAudioButtons();
}

function hasAnyClaimableQuest() {
    const s = StorageManager.state;
    const dailyReady = DAILY_QUEST_TEMPLATES.some(q =>
        !s.dailyState.claimedQuestIds.includes(q.id) && (s.dailyState[q.metric] || 0) >= q.target
    );
    const cumReady = CUMULATIVE_QUESTS.some(q =>
        !s.claimedCumulativeQuestIds.includes(q.id) && (s[q.metric] || 0) >= q.target
    );
    return dailyReady || cumReady;
}

/* ---------------- Audio Controls ---------------- */
function toggleSFX() {
    AudioEngine.sfxEnabled = !AudioEngine.sfxEnabled;
    StorageManager.state.audio.sfxEnabled = AudioEngine.sfxEnabled;
    StorageManager.saveState();
    syncAudioButtons();
    if (AudioEngine.sfxEnabled) AudioEngine.playSFX('click');
}

function toggleBGM() {
    AudioEngine.bgmEnabled = !AudioEngine.bgmEnabled;
    StorageManager.state.audio.bgmEnabled = AudioEngine.bgmEnabled;
    StorageManager.saveState();
    if (AudioEngine.bgmEnabled) {
        AudioEngine.startBGM();
    } else {
        AudioEngine.stopBGM();
    }
    syncAudioButtons();
    AudioEngine.playSFX('click');
}

function syncAudioButtons() {
    document.querySelectorAll('.sfx-icon-sync').forEach(el => {
        el.className = AudioEngine.sfxEnabled
            ? 'fa-solid fa-volume-high text-amber-400 sfx-icon-sync'
            : 'fa-solid fa-volume-xmark text-rose-400 sfx-icon-sync';
    });
    document.querySelectorAll('.sfx-text-sync').forEach(el => {
        el.textContent = AudioEngine.sfxEnabled ? 'เอฟเฟกต์' : 'ปิดเสียง';
    });
    document.querySelectorAll('.bgm-icon-sync').forEach(el => {
        el.className = AudioEngine.bgmEnabled
            ? 'fa-solid fa-music text-emerald-400 bgm-icon-sync'
            : 'fa-solid fa-music text-purple-300/60 bgm-icon-sync';
    });
    document.querySelectorAll('.bgm-text-sync').forEach(el => {
        el.textContent = AudioEngine.bgmEnabled ? 'เพลง: เปิด' : 'เพลง: ปิด';
    });
}

/* ---------------- Navigation & Modals ---------------- */
function showScreen(screenId) {
    AudioEngine.playSFX('click');
    if (screenId !== 'screen-game' && gameState.timerInterval) {
        clearInterval(gameState.timerInterval);
        gameState.timerInterval = null;
        gameState.isPlaying = false;
    }
    ALL_SCREENS.forEach(id => {
        document.getElementById(id).classList.add('hidden');
    });
    document.getElementById(screenId).classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'instant' });
    refreshAllUI();
}

function openModal(id) {
    AudioEngine.playSFX('click');
    if (id === 'modal-cloud-sync') {
        document.getElementById('sb-url-input').value = StorageManager.supabaseCfg.url || '';
        document.getElementById('sb-key-input').value = StorageManager.supabaseCfg.anonKey || '';
    }
    document.getElementById(id).classList.remove('hidden');
}

function closeModal(id) {
    AudioEngine.playSFX('click');
    document.getElementById(id).classList.add('hidden');
}

function showToast(title, message, variant = 'gold') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    const borderClass = variant === 'gold'
        ? 'border-amber-400/70 bg-[#1B0D35]/95'
        : (variant === 'emerald' ? 'border-emerald-400/70 bg-[#0E2923]/95' : 'border-sky-400/60 bg-[#141A36]/95');

    toast.className = `pointer-events-auto rounded-2xl border ${borderClass} px-4 py-3 shadow-xl animate-pop-in flex items-start gap-3`;
    toast.innerHTML = `
        <i class="fa-solid ${variant === 'gold' ? 'fa-award text-amber-400' : (variant === 'emerald' ? 'fa-circle-check text-emerald-400' : 'fa-circle-info text-sky-400')} text-lg mt-0.5"></i>
        <div class="min-w-0">
            <div class="font-bold text-xs sm:text-sm text-white">${escapeHtml(title)}</div>
            <div class="text-[11px] sm:text-xs text-purple-100/85">${escapeHtml(message)}</div>
        </div>
    `;
    container.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transition = 'opacity 0.25s ease';
        setTimeout(() => toast.remove(), 260);
    }, 3400);
}

/* ---------------- Mode Selection ---------------- */
function goToModeSelection() {
    if (gameConfig.mode === 'review') gameConfig.mode = 'practice';
    document.getElementById('input-p1-name').value = StorageManager.state.name || 'ผู้เล่น 1';
    updateModeSelectionUI();
    showScreen('screen-mode');
}

function selectMode(mode) {
    AudioEngine.playSFX('click');
    gameConfig.mode = mode;
    updateModeSelectionUI();
}

function selectDifficulty(diff) {
    AudioEngine.playSFX('click');
    gameConfig.difficulty = diff;
    updateModeSelectionUI();
}

function setVersusType(type) {
    AudioEngine.playSFX('click');
    gameConfig.versusType = type;
    updateModeSelectionUI();
}

function generateRoomCode() {
    AudioEngine.playSFX('click');
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = 'SMK-';
    for (let i = 0; i < 4; i++) {
        code += chars[Math.floor(Math.random() * chars.length)];
    }
    document.getElementById('input-room-code').value = code;
    gameConfig.roomCode = code;
}

function updateModeSelectionUI() {
    ['practice', 'timed', 'versus'].forEach(m => {
        const el = document.getElementById(`card-mode-${m}`);
        el.classList.toggle('border-amber-400', m === gameConfig.mode);
        el.classList.toggle('border-transparent', m !== gameConfig.mode);
    });

    ['easy', 'medium', 'hard'].forEach(d => {
        const el = document.getElementById(`card-diff-${d}`);
        el.classList.toggle('border-amber-400', d === gameConfig.difficulty);
        el.classList.toggle('border-transparent', d !== gameConfig.difficulty);
    });

    const vsBox = document.getElementById('versus-players-box');
    vsBox.classList.toggle('hidden', gameConfig.mode !== 'versus');

    const btnLocal = document.getElementById('btn-vs-local');
    const btnRoom = document.getElementById('btn-vs-room');
    const localInputs = document.getElementById('vs-local-inputs');
    const roomBox = document.getElementById('vs-room-box');

    if (gameConfig.versusType === 'room') {
        btnRoom.className = 'px-3 py-1 rounded-lg text-xs font-bold bg-amber-400 text-[#160A2B] cursor-pointer';
        btnLocal.className = 'px-3 py-1 rounded-lg text-xs font-bold bg-[#2B1454] text-purple-200 border border-purple-500/30 cursor-pointer';
        localInputs.classList.add('hidden');
        roomBox.classList.remove('hidden');
        if (!document.getElementById('input-room-code').value.trim()) {
            generateRoomCode();
        }
    } else {
        btnLocal.className = 'px-3 py-1 rounded-lg text-xs font-bold bg-amber-400 text-[#160A2B] cursor-pointer';
        btnRoom.className = 'px-3 py-1 rounded-lg text-xs font-bold bg-[#2B1454] text-purple-200 border border-purple-500/30 cursor-pointer';
        localInputs.classList.remove('hidden');
        roomBox.classList.add('hidden');
    }

    const descEl = document.getElementById('summary-mode-desc');
    if (gameConfig.mode === 'timed') {
        descEl.textContent = 'จับเวลา 60 วินาที • ตัวคูณ Combo • 3 หัวใจ';
    } else if (gameConfig.mode === 'versus') {
        descEl.textContent = gameConfig.versusType === 'room'
            ? 'โหมดห้องรหัส • ชุดคำศัพท์ตรงกันทุกข้อ'
            : 'สลับเทิร์น 2 ผู้เล่น • ฝ่ายละ 3 หัวใจ';
    } else {
        descEl.textContent = 'ไม่จำกัดเวลา • หยุดพักได้ • อธิบายทุกข้อ';
    }
}

/* ---------------- Core Game Engine ---------------- */
function getModeLabel(mode) {
    return {
        practice: 'Practice',
        timed: 'Time Attack',
        versus: 'Multiplayer',
        review: 'ทบทวนคำผิด'
    }[mode] || 'Practice';
}

function getDiffLabel(diff) {
    return { easy: 'ง่าย', medium: 'ปานกลาง', hard: 'ยาก' }[diff] || 'ง่าย';
}

function startGame(customReviewQueue = null) {
    AudioEngine.playSFX('click');
    if (gameState.timerInterval) {
        clearInterval(gameState.timerInterval);
        gameState.timerInterval = null;
    }

    const isReview = Array.isArray(customReviewQueue) && customReviewQueue.length > 0;
    if (isReview) {
        gameConfig.mode = 'review';
        gameConfig.difficulty = 'easy';
    } else if (gameConfig.mode === 'review') {
        gameConfig.mode = 'practice';
    }

    // Room Code RNG setup
    let rngFn = Math.random;
    let roomCode = '';
    if (gameConfig.mode === 'versus' && gameConfig.versusType === 'room') {
        roomCode = (document.getElementById('input-room-code').value || 'SMK-1001').trim().toUpperCase();
        rngFn = hashRoomSeed(roomCode + '_' + gameConfig.difficulty);
    }
    gameConfig.roomCode = roomCode;

    // Pick initial word with >= 2 connections
    const candidates = ALL_WORDS.filter(w => WORD_GRAPH[w].size >= 2);
    const startWord = isReview
        ? customReviewQueue[0].promptWord
        : candidates[Math.floor(rngFn() * candidates.length)];

    const p1Name = document.getElementById('input-p1-name').value.trim() || StorageManager.state.name || 'ผู้เล่น 1';
    const p2Name = document.getElementById('input-p2-name').value.trim() || 'ผู้เล่น 2';

    const isLocalVersus = gameConfig.mode === 'versus' && gameConfig.versusType === 'local';

    gameState = {
        isPlaying: true,
        isPaused: false,
        isLocked: false,
        currentWord: startWord,
        currentTargetWord: isReview ? customReviewQueue[0].expectedWord : '',
        wordChain: [startWord],
        score: 0,
        correctCount: 0,
        wrongCount: 0,
        combo: 0,
        maxCombo: 0,
        hearts: 3,
        maxHearts: 3,
        timeLeft: 0,
        elapsedSeconds: 0,
        timerInterval: null,
        hintTier: 0,
        rng: rngFn,
        roundWrongItems: [],
        reviewQueue: isReview ? customReviewQueue : [],
        reviewIndex: 0,
        versus: {
            turn: 1,
            p1: { name: p1Name, score: 0, hearts: 3 },
            p2: { name: p2Name, score: 0, hearts: 3 }
        }
    };

    // Update Mode & Room badges
    document.getElementById('gameplay-mode-badge').textContent = isReview
        ? 'ฝึกทบทวนคำที่ผิด'
        : `${getModeLabel(gameConfig.mode)} • ${getDiffLabel(gameConfig.difficulty)}`;

    const roomBadge = document.getElementById('gameplay-room-badge');
    if (roomCode) {
        roomBadge.textContent = `ห้อง ${roomCode}`;
        roomBadge.classList.remove('hidden');
    } else {
        roomBadge.classList.add('hidden');
    }

    // Pause button visibility
    const pauseBtn = document.getElementById('btn-pause-game');
    pauseBtn.classList.toggle('hidden', isLocalVersus);

    // Toggle Single vs Local Versus HUD
    const hudSingle = document.getElementById('hud-single');
    const hudVersus = document.getElementById('hud-versus');
    if (isLocalVersus) {
        hudSingle.classList.add('hidden');
        hudVersus.classList.remove('hidden');
        hudVersus.classList.add('flex');
        document.getElementById('vp1-name').textContent = p1Name;
        document.getElementById('vp2-name').textContent = p2Name;
    } else {
        hudSingle.classList.remove('hidden');
        hudVersus.classList.add('hidden');
        hudVersus.classList.remove('flex');
        document.getElementById('hud-player-name').textContent = StorageManager.state.name;
    }

    resetFeedbackUI();
    document.getElementById('modal-pause').classList.add('hidden');

    ALL_SCREENS.forEach(id => document.getElementById(id).classList.add('hidden'));
    document.getElementById('screen-game').classList.remove('hidden');

    updateGameplayHUD();
    renderWordChain();
    setupQuestion();
    startTimerSystem();
}

function resetFeedbackUI() {
    const fb = document.getElementById('feedback-message');
    const card = document.getElementById('feedback-detail-card');
    fb.textContent = '';
    fb.className = 'text-xs sm:text-base font-bold transition-all duration-200 opacity-0';
    card.classList.add('hidden');
    card.innerHTML = '';
}

function togglePauseGame() {
    if (!gameState.isPlaying) return;
    AudioEngine.playSFX('click');
    gameState.isPaused = !gameState.isPaused;
    document.getElementById('modal-pause').classList.toggle('hidden', !gameState.isPaused);
}

function startTimerSystem() {
    const isLocalVersus = gameConfig.mode === 'versus' && gameConfig.versusType === 'local';
    const timerBox = document.getElementById('hud-timer-box');
    const timerVal = document.getElementById('hud-timer-val');
    const vsTimerRow = document.getElementById('vs-timer-row');
    const vsTimerVal = document.getElementById('vs-timer-val');

    const perQuestionLimit = gameConfig.difficulty === 'medium' ? 10 : (gameConfig.difficulty === 'hard' ? 8 : 0);

    if (gameConfig.mode === 'timed') {
        gameState.timeLeft = 60;
        timerBox.classList.remove('hidden');
        timerBox.classList.add('flex');
        timerVal.textContent = 60;
        timerVal.className = 'text-xl sm:text-3xl font-extrabold text-amber-400 tabular-nums';
    } else if (perQuestionLimit > 0 && gameConfig.mode !== 'review') {
        gameState.timeLeft = perQuestionLimit;
        if (isLocalVersus) {
            vsTimerRow.classList.remove('hidden');
            vsTimerVal.textContent = perQuestionLimit;
        } else {
            timerBox.classList.remove('hidden');
            timerBox.classList.add('flex');
            timerVal.textContent = perQuestionLimit;
            timerVal.className = 'text-xl sm:text-3xl font-extrabold text-amber-400 tabular-nums';
        }
    } else {
        timerBox.classList.add('hidden');
        timerBox.classList.remove('flex');
        vsTimerRow.classList.add('hidden');
    }

    gameState.timerInterval = setInterval(() => {
        if (!gameState.isPlaying || gameState.isPaused || gameState.isLocked) return;
        gameState.elapsedSeconds += 1;

        if (gameConfig.mode === 'timed' || (perQuestionLimit > 0 && gameConfig.mode !== 'review')) {
            gameState.timeLeft -= 1;
            const displayTime = Math.max(0, gameState.timeLeft);

            if (isLocalVersus) {
                vsTimerVal.textContent = displayTime;
                vsTimerVal.className = displayTime <= 3 ? 'text-sm tabular-nums text-rose-400 animate-pulse' : 'text-sm tabular-nums';
            } else {
                timerVal.textContent = displayTime;
                timerVal.className = displayTime <= 3
                    ? 'text-xl sm:text-3xl font-extrabold text-rose-500 animate-pulse tabular-nums'
                    : 'text-xl sm:text-3xl font-extrabold text-amber-400 tabular-nums';
            }

            if (gameState.timeLeft <= 0) {
                if (gameConfig.mode === 'timed') {
                    endGame();
                } else {
                    handleWrongOutcome(null, 'หมดเวลา!');
                }
            }
        }
    }, 1000);
}

function updateGameplayHUD() {
    const isLocalVersus = gameConfig.mode === 'versus' && gameConfig.versusType === 'local';
    if (isLocalVersus) {
        const v = gameState.versus;
        document.getElementById('vp1-score').textContent = v.p1.score;
        document.getElementById('vp2-score').textContent = v.p2.score;
        document.getElementById('vp1-hearts').innerHTML = renderHeartsHTML(v.p1.hearts, 3);
        document.getElementById('vp2-hearts').innerHTML = renderHeartsHTML(v.p2.hearts, 3);

        const p1Card = document.getElementById('versus-p1-card');
        const p2Card = document.getElementById('versus-p2-card');
        const p1Badge = document.getElementById('vp1-turn-badge');
        const p2Badge = document.getElementById('vp2-turn-badge');

        if (v.turn === 1) {
            p1Card.className = 'p-2.5 sm:p-3 rounded-xl border-2 border-amber-400 bg-purple-900/50 transition-all min-w-0';
            p2Card.className = 'p-2.5 sm:p-3 rounded-xl border-2 border-transparent bg-[#0B0614]/60 opacity-75 transition-all min-w-0';
            p1Badge.classList.remove('hidden');
            p2Badge.classList.add('hidden');
        } else {
            p2Card.className = 'p-2.5 sm:p-3 rounded-xl border-2 border-pink-400 bg-purple-900/50 transition-all min-w-0';
            p1Card.className = 'p-2.5 sm:p-3 rounded-xl border-2 border-transparent bg-[#0B0614]/60 opacity-75 transition-all min-w-0';
            p2Badge.classList.remove('hidden');
            p1Badge.classList.add('hidden');
        }
    } else {
        document.getElementById('hud-score').textContent = gameState.score;
        document.getElementById('hud-correct').textContent = gameState.correctCount;
        document.getElementById('hud-wrong').textContent = gameState.wrongCount;
        document.getElementById('hud-hearts').innerHTML = renderHeartsHTML(gameState.hearts, gameState.maxHearts);

        const comboEl = document.getElementById('hud-combo-badge');
        if (gameState.combo >= 2) {
            comboEl.textContent = `Combo x${gameState.combo}`;
            comboEl.classList.remove('hidden');
            comboEl.classList.remove('animate-combo-pulse');
            void comboEl.offsetWidth;
            comboEl.classList.add('animate-combo-pulse');
        } else {
            comboEl.classList.add('hidden');
        }
    }
}

function renderHeartsHTML(current, max) {
    let html = '';
    for (let i = 0; i < max; i++) {
        html += i < current
            ? '<i class="fa-solid fa-heart text-rose-500"></i>'
            : '<i class="fa-regular fa-heart text-purple-400/35"></i>';
    }
    return html;
}

function renderWordChain() {
    const container = document.getElementById('word-chain-container');
    container.innerHTML = '';
    const recent = gameState.wordChain.slice(-8);

    recent.forEach((word, idx) => {
        const isLast = idx === recent.length - 1;
        const badge = document.createElement('span');
        badge.className = isLast
            ? 'shrink-0 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-400/70 text-amber-200 text-xs sm:text-sm font-bold'
            : 'shrink-0 px-2.5 py-1 rounded-full bg-[#1D0E36] border border-purple-500/30 text-purple-200 text-xs font-medium';
        badge.textContent = word;
        container.appendChild(badge);

        if (!isLast) {
            const arrow = document.createElement('i');
            arrow.className = 'fa-solid fa-arrow-right text-purple-400/50 text-[10px] shrink-0';
            container.appendChild(arrow);
        }
    });
    container.scrollLeft = container.scrollWidth;
}

function setupQuestion() {
    const word = gameState.currentWord;
    const info = WORD_DATA[word];
    const catMeta = LITERARY_CATEGORIES[info.category];

    document.getElementById('current-word-category-pill').innerHTML =
        `<i class="fa-solid ${catMeta.icon} mr-1"></i>${escapeHtml(info.category)}`;

    const wordEl = document.getElementById('current-word-display');
    wordEl.classList.remove('animate-word-slide');
    void wordEl.offsetWidth;
    wordEl.textContent = word;
    wordEl.className = word.length >= 16
        ? 'text-2xl min-[400px]:text-3xl sm:text-4xl md:text-5xl font-extrabold text-white tracking-wide drop-shadow-md animate-word-slide break-words leading-snug'
        : 'text-3xl min-[400px]:text-4xl sm:text-5xl font-extrabold text-white tracking-wide drop-shadow-md animate-word-slide break-words leading-snug';

    gameState.hintTier = 0;
    const hintBtn = document.getElementById('btn-progressive-hint');
    hintBtn.disabled = false;
    hintBtn.classList.remove('opacity-40', 'pointer-events-none');
    document.getElementById('hint-btn-label').textContent = 'ขอคำใบ้ (ระดับ 1/3)';
    const hintBox = document.getElementById('progressive-hint-box');
    hintBox.classList.add('hidden');
    hintBox.innerHTML = '';

    const counterEl = document.getElementById('game-progress-counter');
    counterEl.textContent = gameConfig.mode === 'review'
        ? `ข้อที่ ${gameState.reviewIndex + 1} / ${gameState.reviewQueue.length}`
        : `เชื่อมแล้ว ${gameState.correctCount} คำ`;

    const neighbors = Array.from(WORD_GRAPH[word] || []);
    if (gameConfig.mode === 'review') {
        gameState.currentTargetWord = gameState.reviewQueue[gameState.reviewIndex].expectedWord;
    } else {
        let validCandidates = neighbors.filter(w => !gameState.wordChain.includes(w));
        if (validCandidates.length === 0) validCandidates = neighbors;
        gameState.currentTargetWord = validCandidates[Math.floor(gameState.rng() * validCandidates.length)];
    }

    const choicesGrid = document.getElementById('choices-grid');
    const hardArea = document.getElementById('hard-input-area');

    if (gameConfig.difficulty === 'hard' && gameConfig.mode !== 'review') {
        choicesGrid.classList.add('hidden');
        hardArea.classList.remove('hidden');
        hardArea.classList.add('flex');
        const input = document.getElementById('typed-word-input');
        input.value = '';
        setTimeout(() => input.focus(), 40);
    } else {
        hardArea.classList.add('hidden');
        hardArea.classList.remove('flex');
        choicesGrid.classList.remove('hidden');
        generateFourChoices(word, gameState.currentTargetWord);
    }
}

function generateFourChoices(currentWord, correctChoice) {
    const distractors = [];
    const pool = [...ALL_WORDS].sort(() => gameState.rng() - 0.5);

    for (const candidate of pool) {
        if (distractors.length >= 3) break;
        if (
            candidate !== currentWord &&
            candidate !== correctChoice &&
            !WORD_GRAPH[currentWord].has(candidate)
        ) {
            distractors.push(candidate);
        }
    }

    const options = [correctChoice, ...distractors].sort(() => gameState.rng() - 0.5);
    const grid = document.getElementById('choices-grid');
    grid.innerHTML = '';

    options.forEach(opt => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.word = opt;
        btn.className = 'btn-royal min-h-[3.75rem] sm:min-h-[4.5rem] py-3 sm:py-4 px-2.5 sm:px-4 rounded-2xl font-bold text-sm sm:text-base md:text-lg text-white text-center cursor-pointer shadow-md leading-snug flex items-center justify-center break-words';
        btn.textContent = opt;
        btn.addEventListener('click', () => handleChoiceClick(opt, btn));
        grid.appendChild(btn);
    });
}

function handleChoiceClick(selectedWord, btnEl) {
    if (!gameState.isPlaying || gameState.isPaused || gameState.isLocked) return;

    const isCorrect = gameConfig.mode === 'review'
        ? selectedWord === gameState.currentTargetWord
        : (selectedWord === gameState.currentTargetWord || WORD_GRAPH[gameState.currentWord].has(selectedWord));

    if (isCorrect) {
        handleCorrectOutcome(selectedWord, btnEl);
    } else {
        handleWrongOutcome(btnEl, `ยังไม่เชื่อมโยงกับ "${gameState.currentWord}"`);
    }
}

function submitTypedWord(e) {
    e.preventDefault();
    if (!gameState.isPlaying || gameState.isPaused || gameState.isLocked) return;

    const input = document.getElementById('typed-word-input');
    const raw = input.value.trim();
    if (!raw) return;

    const resolved = resolveVerifiedWord(raw);
    if (!resolved) {
        input.classList.add('border-rose-500', 'animate-shake');
        setTimeout(() => input.classList.remove('border-rose-500', 'animate-shake'), 420);
        handleWrongOutcome(null, `"${raw}" ไม่ใช่คำที่เชื่อมโยงตามเนื้อเรื่อง`);
        return;
    }

    if (resolved === gameState.currentWord) {
        AudioEngine.playSFX('wrong');
        showSimpleFeedback('ห้ามพิมพ์คำซ้ำกับคำโจทย์!', false);
        return;
    }

    if (gameState.wordChain.includes(resolved)) {
        AudioEngine.playSFX('wrong');
        showSimpleFeedback(`คำว่า "${resolved}" ถูกเชื่อมไปแล้วในรอบนี้`, false);
        return;
    }

    if (WORD_GRAPH[gameState.currentWord].has(resolved)) {
        handleCorrectOutcome(resolved, null);
    } else {
        input.classList.add('border-rose-500', 'animate-shake');
        setTimeout(() => input.classList.remove('border-rose-500', 'animate-shake'), 420);
        handleWrongOutcome(null, `"${resolved}" ยังไม่มีความเชื่อมโยงโดยตรงกับ "${gameState.currentWord}"`);
    }
}

function resolveVerifiedWord(typed) {
    const clean = typed.trim();
    if (WORD_DATA[clean]) return clean;

    const lower = clean.toLowerCase();
    for (const word of ALL_WORDS) {
        const aliases = WORD_DATA[word].aliases || [];
        if (aliases.some(a => a.toLowerCase() === lower)) {
            return word;
        }
    }
    return null;
}

/* ---------------- 3-Tier Progressive Hints ---------------- */
function requestProgressiveHint() {
    if (!gameState.isPlaying || gameState.isPaused || gameState.isLocked) return;
    if (gameState.hintTier >= 3) return;

    AudioEngine.playSFX('click');
    gameState.hintTier += 1;
    const target = gameState.currentTargetWord;
    const targetData = WORD_DATA[target];
    const hintBox = document.getElementById('progressive-hint-box');
    hintBox.classList.remove('hidden');

    const lines = [];
    if (gameState.hintTier >= 1) {
        lines.push(`<div><strong class="text-amber-300">คำใบ้ระดับ 1 (หมวดหมู่):</strong> เกี่ยวข้องกับหมวด <span class="underline">${escapeHtml(targetData.category)}</span></div>`);
    }
    if (gameState.hintTier >= 2) {
        lines.push(`<div><strong class="text-sky-300">คำใบ้ระดับ 2 (บริบท):</strong> ${escapeHtml(targetData.shortDesc)}</div>`);
    }
    if (gameState.hintTier >= 3) {
        if (gameConfig.difficulty === 'hard' && gameConfig.mode !== 'review') {
            lines.push(`<div><strong class="text-emerald-300">คำใบ้ระดับ 3 (ตัวอักษร):</strong> ขึ้นต้นด้วย “${escapeHtml(target.slice(0, 3))}...” (ความยาว ${target.length} ตัวอักษร)</div>`);
        } else {
            const btns = Array.from(document.querySelectorAll('#choices-grid button'));
            let removed = 0;
            for (const b of btns) {
                const w = b.dataset.word;
                if (w !== target && !WORD_GRAPH[gameState.currentWord].has(w) && removed < 2) {
                    b.disabled = true;
                    b.classList.add('opacity-25', 'pointer-events-none');
                    removed++;
                }
            }
            lines.push(`<div><strong class="text-emerald-300">คำใบ้ระดับ 3 (ตัดตัวเลือก):</strong> ตัดตัวเลือกที่ผิดออกให้แล้ว 2 ข้อ!</div>`);
        }
    }

    hintBox.innerHTML = lines.join('');

    const hintBtn = document.getElementById('btn-progressive-hint');
    if (gameState.hintTier >= 3) {
        document.getElementById('hint-btn-label').textContent = 'ใช้คำใบ้ครบ 3 ระดับแล้ว';
        hintBtn.disabled = true;
        hintBtn.classList.add('opacity-40', 'pointer-events-none');
    } else {
        document.getElementById('hint-btn-label').textContent = `ขอคำใบ้ (ระดับ ${gameState.hintTier + 1}/3)`;
    }
}

/* ---------------- Outcomes (Correct & Wrong) ---------------- */
function handleCorrectOutcome(chosenWord, btnEl) {
    gameState.isLocked = true;
    const prevWord = gameState.currentWord;
    const explanation = PAIR_EXPLANATIONS[getPairKey(prevWord, chosenWord)] || WORD_DATA[chosenWord].shortDesc;

    if (btnEl) {
        btnEl.classList.remove('btn-royal');
        btnEl.classList.add('bg-emerald-600', 'border-2', 'border-emerald-300');
    }

    gameState.correctCount += 1;
    gameState.combo += 1;
    if (gameState.combo > gameState.maxCombo) gameState.maxCombo = gameState.combo;

    const comboBonus = Math.min(25, Math.max(0, (gameState.combo - 1) * 5));
    const points = 10 + comboBonus;
    gameState.score += points;

    if (gameState.combo >= 3) {
        AudioEngine.playSFX('combo', gameState.combo);
        ParticleFX.burstCenter(['#FDE047', '#F59E0B', '#34D399', '#A855F7'], 24);
    } else {
        AudioEngine.playSFX('correct');
    }

    spawnFloatingScore(`+${points}${gameState.combo >= 2 ? ` (Combo ${gameState.combo}x)` : ''}`);

    if (gameConfig.mode === 'review') {
        StorageManager.markWrongWordReviewed(prevWord, chosenWord, true);
    }

    if (roomChannel && gameConfig.roomCode) {
        roomChannel.postMessage({
            type: 'score_update',
            roomCode: gameConfig.roomCode,
            senderId: StorageManager.state.playerId,
            playerName: StorageManager.state.name,
            score: gameState.score,
            correct: gameState.correctCount
        });
    }

    const isLocalVersus = gameConfig.mode === 'versus' && gameConfig.versusType === 'local';
    if (isLocalVersus) {
        if (gameState.versus.turn === 1) {
            gameState.versus.p1.score += points;
            gameState.versus.turn = 2;
        } else {
            gameState.versus.p2.score += points;
            gameState.versus.turn = 1;
        }
    }

    showRichFeedback(
        `ถูกต้อง! +${points} คะแนน`,
        `<strong>ความเชื่อมโยง:</strong> ${escapeHtml(explanation)}`,
        true
    );

    updateGameplayHUD();

    const delayMs = gameConfig.mode === 'timed' ? 550 : 950;
    setTimeout(() => {
        if (!gameState.isPlaying) return;
        gameState.isLocked = false;

        if (gameConfig.mode === 'review') {
            gameState.reviewIndex += 1;
            if (gameState.reviewIndex >= gameState.reviewQueue.length) {
                endGame();
                return;
            }
            gameState.currentWord = gameState.reviewQueue[gameState.reviewIndex].promptWord;
            gameState.wordChain.push(gameState.currentWord);
        } else {
            gameState.currentWord = chosenWord;
            gameState.wordChain.push(chosenWord);
        }

        if (gameConfig.mode !== 'timed' && gameConfig.mode !== 'review') {
            if (gameConfig.difficulty === 'medium') gameState.timeLeft = 10;
            if (gameConfig.difficulty === 'hard') gameState.timeLeft = 8;
            if (gameConfig.difficulty !== 'easy') {
                document.getElementById('hud-timer-val').textContent = gameState.timeLeft;
                document.getElementById('vs-timer-val').textContent = gameState.timeLeft;
            }
        }

        renderWordChain();
        setupQuestion();
    }, delayMs);
}

function handleWrongOutcome(btnEl, headlineMsg) {
    gameState.isLocked = true;
    AudioEngine.playSFX('wrong');

    gameState.wrongCount += 1;
    gameState.combo = 0;

    const promptWord = gameState.currentWord;
    const correctAnswer = gameState.currentTargetWord;
    const explanation = PAIR_EXPLANATIONS[getPairKey(promptWord, correctAnswer)] || WORD_DATA[correctAnswer].shortDesc;
    const trivia = WORD_DATA[correctAnswer].contextDetail;

    if (btnEl) {
        btnEl.classList.remove('btn-royal');
        btnEl.classList.add('bg-rose-600', 'animate-shake');
    }
    document.querySelectorAll('#choices-grid button').forEach(b => {
        if (b.dataset.word === correctAnswer) {
            b.classList.remove('btn-royal');
            b.classList.add('bg-emerald-600', 'border-2', 'border-emerald-300');
        }
    });

    const promptCard = document.getElementById('prompt-card');
    promptCard.classList.add('animate-shake');
    setTimeout(() => promptCard.classList.remove('animate-shake'), 420);

    StorageManager.recordWrongWord(promptWord, correctAnswer, explanation);
    gameState.roundWrongItems.push({ promptWord, expectedWord: correctAnswer, explanation });

    if (gameConfig.mode === 'review') {
        StorageManager.markWrongWordReviewed(promptWord, correctAnswer, false);
    }

    showRichFeedback(
        headlineMsg,
        `<div class="space-y-1">
            <div><strong class="text-emerald-300">เฉลยที่ถูกต้อง:</strong> <span class="font-bold text-white">${escapeHtml(correctAnswer)}</span></div>
            <div><strong class="text-amber-300">ความเกี่ยวข้อง:</strong> ${escapeHtml(explanation)}</div>
            <div class="text-purple-200/80"><strong class="text-sky-300">เกร็ดความรู้:</strong> ${escapeHtml(trivia)}</div>
        </div>`,
        false
    );

    const isLocalVersus = gameConfig.mode === 'versus' && gameConfig.versusType === 'local';
    let gameOverNow = false;

    if (isLocalVersus) {
        const v = gameState.versus;
        if (v.turn === 1) {
            v.p1.hearts -= 1;
            if (v.p1.hearts <= 0) gameOverNow = true;
            else v.turn = 2;
        } else {
            v.p2.hearts -= 1;
            if (v.p2.hearts <= 0) gameOverNow = true;
            else v.turn = 1;
        }
    } else {
        gameState.hearts -= 1;
        if (gameState.hearts <= 0) gameOverNow = true;
    }

    updateGameplayHUD();

    const waitMs = gameConfig.mode === 'timed' ? 1250 : 1850;
    setTimeout(() => {
        if (!gameState.isPlaying) return;
        gameState.isLocked = false;

        if (gameOverNow) {
            endGame();
            return;
        }

        if (gameConfig.mode === 'review') {
            gameState.reviewIndex += 1;
            if (gameState.reviewIndex >= gameState.reviewQueue.length) {
                endGame();
                return;
            }
            gameState.currentWord = gameState.reviewQueue[gameState.reviewIndex].promptWord;
            resetFeedbackUI();
            setupQuestion();
        } else {
            if (gameConfig.mode !== 'timed') {
                if (gameConfig.difficulty === 'medium') gameState.timeLeft = 10;
                if (gameConfig.difficulty === 'hard') gameState.timeLeft = 8;
                if (gameConfig.difficulty !== 'easy') {
                    document.getElementById('hud-timer-val').textContent = gameState.timeLeft;
                    document.getElementById('vs-timer-val').textContent = gameState.timeLeft;
                }
            }
            setupQuestion();
        }
    }, waitMs);
}

function showSimpleFeedback(text, isSuccess) {
    const fb = document.getElementById('feedback-message');
    fb.textContent = text;
    fb.className = isSuccess
        ? 'text-xs sm:text-base font-bold text-emerald-400 transition-all duration-200 opacity-100'
        : 'text-xs sm:text-base font-bold text-rose-400 transition-all duration-200 opacity-100';
}

function showRichFeedback(headline, htmlBody, isSuccess) {
    showSimpleFeedback(headline, isSuccess);
    const card = document.getElementById('feedback-detail-card');
    card.className = isSuccess
        ? 'w-full mt-1.5 rounded-xl p-2.5 sm:p-3 text-left text-xs sm:text-sm border bg-emerald-500/12 border-emerald-400/35 text-emerald-100'
        : 'w-full mt-1.5 rounded-xl p-2.5 sm:p-3 text-left text-xs sm:text-sm border bg-rose-500/12 border-rose-400/40 text-rose-100';
    card.innerHTML = htmlBody;
    card.classList.remove('hidden');
}

function spawnFloatingScore(text) {
    const anchor = document.getElementById('floating-score-anchor');
    const el = document.createElement('div');
    el.className = 'absolute left-0 whitespace-nowrap font-extrabold text-sm sm:text-lg text-amber-300 drop-shadow animate-score-float';
    el.textContent = text;
    anchor.appendChild(el);
    setTimeout(() => el.remove(), 920);
}

function confirmExitToHome() {
    gameState.isPlaying = false;
    gameState.isPaused = false;
    showScreen('screen-home');
}

/* ---------------- End Game & Summary ---------------- */
function endGame() {
    if (!gameState.isPlaying && !document.getElementById('screen-summary').classList.contains('hidden')) return;
    gameState.isPlaying = false;
    gameState.isLocked = false;
    if (gameState.timerInterval) {
        clearInterval(gameState.timerInterval);
        gameState.timerInterval = null;
    }

    const isLocalVersus = gameConfig.mode === 'versus' && gameConfig.versusType === 'local';
    const finalScore = isLocalVersus
        ? Math.max(gameState.versus.p1.score, gameState.versus.p2.score)
        : gameState.score;

    const rewards = StorageManager.recordMatch({
        mode: gameConfig.mode,
        difficulty: gameConfig.difficulty,
        score: finalScore,
        correct: gameState.correctCount,
        wrong: gameState.wrongCount,
        maxCombo: gameState.maxCombo,
        timeSeconds: gameState.elapsedSeconds,
        roomCode: gameConfig.roomCode
    });

    if (rewards.leveledUp) {
        AudioEngine.playSFX('levelup');
        ParticleFX.burstCenter(['#FDE047', '#F59E0B', '#34D399', '#EC4899'], 40);
        showToast('เลื่อนระดับ!', `ยินดีด้วย คุณขึ้นสู่ Level ${rewards.newLevel} แล้ว!`, 'emerald');
    } else if (rewards.newlyUnlocked.length > 0) {
        AudioEngine.playSFX('achievement');
        ParticleFX.burstCenter(['#FDE047', '#F59E0B', '#A855F7'], 34);
    } else {
        AudioEngine.playSFX('gameover');
    }

    rewards.newlyUnlocked.forEach(ach => {
        showToast(`ปลดล็อก: ${ach.title}`, `+${ach.rewardExp} EXP • +${ach.rewardCoins} เหรียญ`, 'gold');
    });

    document.getElementById('summary-subtitle').textContent =
        `${getModeLabel(gameConfig.mode)} • ระดับ${getDiffLabel(gameConfig.difficulty)}${gameConfig.roomCode ? ` (ห้อง ${gameConfig.roomCode})` : ''}`;

    document.getElementById('summary-total-score').textContent = finalScore;
    document.getElementById('summary-exp-gained').textContent = rewards.gainedExp;
    document.getElementById('summary-coins-gained').textContent = rewards.gainedCoins;
    document.getElementById('summary-correct').textContent = gameState.correctCount;
    document.getElementById('summary-wrong').textContent = gameState.wrongCount;
    document.getElementById('summary-max-combo').textContent = `${gameState.maxCombo}x`;
    document.getElementById('summary-time').textContent = `${gameState.elapsedSeconds}s`;

    const lvBadge = document.getElementById('summary-levelup-badge');
    if (rewards.leveledUp) {
        document.getElementById('summary-new-level').textContent = rewards.newLevel;
        lvBadge.classList.remove('hidden');
    } else {
        lvBadge.classList.add('hidden');
    }

    const vsWinner = document.getElementById('summary-versus-winner');
    if (isLocalVersus) {
        const v = gameState.versus;
        vsWinner.classList.remove('hidden');
        document.getElementById('sum-vp1-name').textContent = v.p1.name;
        document.getElementById('sum-vp1-score').textContent = v.p1.score;
        document.getElementById('sum-vp2-name').textContent = v.p2.name;
        document.getElementById('sum-vp2-score').textContent = v.p2.score;

        let winMsg = '🤝 เสมอกันอย่างสมศักดิ์ศรี!';
        if (v.p1.hearts <= 0) winMsg = `🏆 ${v.p2.name} เป็นฝ่ายชนะ!`;
        else if (v.p2.hearts <= 0) winMsg = `🏆 ${v.p1.name} เป็นฝ่ายชนะ!`;
        else if (v.p1.score > v.p2.score) winMsg = `🏆 ${v.p1.name} ชนะด้วยคะแนนสูงสุด!`;
        else if (v.p2.score > v.p1.score) winMsg = `🏆 ${v.p2.name} ชนะด้วยคะแนนสูงสุด!`;
        document.getElementById('versus-winner-text').textContent = winMsg;
    } else {
        vsWinner.classList.add('hidden');
    }

    const achBox = document.getElementById('summary-achievements-box');
    const achList = document.getElementById('summary-achievements-list');
    if (rewards.newlyUnlocked.length > 0) {
        achBox.classList.remove('hidden');
        achList.innerHTML = rewards.newlyUnlocked.map(a => `
            <div class="px-3 py-1.5 rounded-xl bg-amber-400/15 border border-amber-400/45 text-xs text-amber-200 flex items-center gap-2">
                <i class="fa-solid ${a.icon} text-amber-400"></i>
                <span><strong>${escapeHtml(a.title)}</strong> (+${a.rewardExp} EXP)</span>
            </div>
        `).join('');
    } else {
        achBox.classList.add('hidden');
    }

    document.getElementById('summary-chain-count').textContent = gameState.wordChain.length;
    const chainList = document.getElementById('summary-chain-list');
    chainList.innerHTML = '';
    gameState.wordChain.forEach((w, idx) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'px-2.5 py-1 rounded-lg bg-[#241145] hover:bg-amber-400/20 border border-purple-500/35 text-xs text-purple-100 cursor-pointer';
        chip.textContent = `${idx > 0 ? '➔ ' : ''}${w}`;
        chip.addEventListener('click', () => {
            openKnowledgeScreen('bank', w);
        });
        chainList.appendChild(chip);
    });

    document.getElementById('btn-summary-review').classList.toggle('hidden', gameState.roundWrongItems.length === 0);

    ALL_SCREENS.forEach(id => document.getElementById(id).classList.add('hidden'));
    document.getElementById('screen-summary').classList.remove('hidden');
    refreshAllUI();
}

/* ---------------- Knowledge Bank & Graph Screen ---------------- */
function populateKnowledgeControls() {
    const filtersEl = document.getElementById('kb-category-filters');
    filtersEl.innerHTML = '';

    const cats = [
        { key: 'ALL', label: `ทั้งหมด (${ALL_WORDS.length})`, icon: 'fa-border-all' },
        { key: 'FAV', label: 'รายการโปรด', icon: 'fa-star' },
        ...Object.keys(LITERARY_CATEGORIES).map(k => ({
            key: k,
            label: k,
            icon: LITERARY_CATEGORIES[k].icon
        }))
    ];

    cats.forEach(c => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.cat = c.key;
        btn.className = 'kb-cat-chip shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer border border-purple-500/30 bg-[#1D0E36] text-purple-200';
        btn.innerHTML = `<i class="fa-solid ${c.icon}"></i><span>${escapeHtml(c.label)}</span>`;
        btn.addEventListener('click', () => {
            AudioEngine.playSFX('click');
            kbSelectedCategory = c.key;
            renderKnowledgeBank();
        });
        filtersEl.appendChild(btn);
    });

    const selectEl = document.getElementById('kg-category-select');
    Object.keys(LITERARY_CATEGORIES).forEach(cat => {
        const opt = document.createElement('option');
        opt.value = cat;
        opt.textContent = cat;
        selectEl.appendChild(opt);
    });
}

function openKnowledgeScreen(tab = 'bank', focusWord = null) {
    showScreen('screen-knowledge');
    if (focusWord && WORD_DATA[focusWord]) {
        kbCurrentWord = focusWord;
    }
    switchKnowledgeTab(tab);
    renderKnowledgeBank();
    if (focusWord && WORD_DATA[focusWord]) {
        inspectWordInKB(focusWord);
    }
}

function switchKnowledgeTab(tab) {
    AudioEngine.playSFX('click');
    const isBank = tab === 'bank';
    document.getElementById('panel-kb-bank').classList.toggle('hidden', !isBank);
    document.getElementById('panel-kb-graph').classList.toggle('hidden', isBank);

    document.getElementById('tab-kb-bank').className = isBank
        ? 'py-2.5 rounded-xl font-bold text-xs sm:text-sm bg-amber-400 text-[#160A2B] cursor-pointer flex items-center justify-center gap-1.5'
        : 'py-2.5 rounded-xl font-bold text-xs sm:text-sm btn-surface cursor-pointer flex items-center justify-center gap-1.5';

    document.getElementById('tab-kb-graph').className = !isBank
        ? 'py-2.5 rounded-xl font-bold text-xs sm:text-sm bg-amber-400 text-[#160A2B] cursor-pointer flex items-center justify-center gap-1.5'
        : 'py-2.5 rounded-xl font-bold text-xs sm:text-sm btn-surface cursor-pointer flex items-center justify-center gap-1.5';

    if (!isBank) {
        setTimeout(() => {
            KnowledgeGraph.init('kg-canvas', (word) => updateGraphInspector(word));
            KnowledgeGraph.selectWord(kbCurrentWord, true);
        }, 30);
    }
}

function renderKnowledgeBank() {
    const query = (document.getElementById('kb-search-input').value || '').trim().toLowerCase();
    const favs = StorageManager.state.favorites;

    document.querySelectorAll('.kb-cat-chip').forEach(btn => {
        const active = btn.dataset.cat === kbSelectedCategory;
        btn.className = active
            ? 'kb-cat-chip shrink-0 px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer bg-amber-400 text-[#160A2B]'
            : 'kb-cat-chip shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer border border-purple-500/30 bg-[#1D0E36] text-purple-200';
    });

    const listEl = document.getElementById('kb-words-list');
    listEl.innerHTML = '';

    const categoriesToShow = (kbSelectedCategory === 'ALL' || kbSelectedCategory === 'FAV')
        ? Object.keys(LITERARY_CATEGORIES)
        : [kbSelectedCategory];

    let totalRendered = 0;

    categoriesToShow.forEach(cat => {
        const words = ALL_WORDS.filter(w => {
            const d = WORD_DATA[w];
            if (d.category !== cat) return false;
            if (kbSelectedCategory === 'FAV' && !favs.includes(w)) return false;
            if (query) {
                const hay = `${w} ${d.shortDesc} ${d.contextDetail} ${(d.aliases || []).join(' ')}`.toLowerCase();
                return hay.includes(query);
            }
            return true;
        });

        if (words.length === 0) return;
        totalRendered += words.length;

        const meta = LITERARY_CATEGORIES[cat];
        const card = document.createElement('div');
        card.className = 'thai-frame rounded-2xl p-3.5 sm:p-4';
        card.innerHTML = `
            <div class="flex items-center justify-between mb-2.5">
                <h4 class="font-bold text-sm sm:text-base flex items-center gap-2 text-white">
                    <span class="w-2.5 h-2.5 rounded-full" style="background:${meta.color}"></span>
                    <span>${escapeHtml(cat)}</span>
                </h4>
                <span class="text-xs text-purple-300/75">${words.length} คำ</span>
            </div>
        `;

        const wrap = document.createElement('div');
        wrap.className = 'flex flex-wrap gap-1.5 sm:gap-2';
        words.forEach(w => {
            const isFav = favs.includes(w);
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = w === kbCurrentWord
                ? 'px-3 py-1.5 rounded-xl text-xs sm:text-sm font-bold bg-amber-400/25 border border-amber-400 text-amber-200 flex items-center gap-1.5 cursor-pointer'
                : 'px-3 py-1.5 rounded-xl text-xs sm:text-sm font-medium bg-[#120724] hover:bg-purple-800/60 border border-purple-500/30 text-purple-100 flex items-center gap-1.5 cursor-pointer';
            btn.innerHTML = `${isFav ? '<i class="fa-solid fa-star text-amber-400 text-[10px]"></i>' : ''}<span>${escapeHtml(w)}</span>`;
            btn.addEventListener('click', () => {
                AudioEngine.playSFX('click');
                inspectWordInKB(w);
                renderKnowledgeBank();
            });
            wrap.appendChild(btn);
        });
        card.appendChild(wrap);
        listEl.appendChild(card);
    });

    if (totalRendered === 0) {
        listEl.innerHTML = `
            <div class="thai-frame rounded-2xl p-8 text-center text-purple-200/75 text-sm">
                ไม่พบคำศัพท์ที่ตรงกับเงื่อนไขการค้นหา
            </div>
        `;
    }
}

function inspectWordInKB(word) {
    const d = WORD_DATA[word];
    if (!d) return;
    kbCurrentWord = word;

    const meta = LITERARY_CATEGORIES[d.category];
    const card = document.getElementById('kb-detail-card');
    card.classList.remove('hidden');

    const catEl = document.getElementById('kbd-category');
    catEl.className = `inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border mb-1 ${meta.badgeClass}`;
    catEl.innerHTML = `<i class="fa-solid ${meta.icon}"></i> ${escapeHtml(d.category)}`;

    document.getElementById('kbd-word').textContent = word;
    document.getElementById('kbd-short').textContent = d.shortDesc;
    document.getElementById('kbd-context').textContent = d.contextDetail;
    document.getElementById('kbd-example').textContent = d.exampleUsage;

    const isFav = StorageManager.state.favorites.includes(word);
    document.getElementById('kbd-fav-btn').innerHTML = isFav
        ? '<i class="fa-solid fa-star text-amber-400"></i>'
        : '<i class="fa-regular fa-star text-amber-400"></i>';

    const links = Array.from(WORD_GRAPH[word] || []);
    document.getElementById('kbd-links-count').textContent = links.length;
    const linksEl = document.getElementById('kbd-links');
    linksEl.innerHTML = '';

    links.forEach(l => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'px-2.5 py-1 rounded-lg bg-[#241145] hover:bg-amber-400/20 border border-purple-500/35 text-xs text-purple-100 cursor-pointer';
        chip.textContent = l;
        chip.addEventListener('click', () => {
            AudioEngine.playSFX('click');
            inspectWordInKB(l);
            renderKnowledgeBank();
        });
        linksEl.appendChild(chip);
    });
}

function toggleFavoriteCurrentKB() {
    AudioEngine.playSFX('click');
    const active = StorageManager.toggleFavorite(kbCurrentWord);
    document.getElementById('kbd-fav-btn').innerHTML = active
        ? '<i class="fa-solid fa-star text-amber-400"></i>'
        : '<i class="fa-regular fa-star text-amber-400"></i>';
    renderKnowledgeBank();
}

function jumpToGraphWord() {
    switchKnowledgeTab('graph');
}

function toggleGraphNeighborsOnly() {
    AudioEngine.playSFX('click');
    const next = !KnowledgeGraph.focusNeighborsOnly;
    KnowledgeGraph.setFocusNeighborsOnly(next);
    const btn = document.getElementById('btn-kg-focus');
    btn.className = next
        ? 'px-2.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer bg-amber-400 text-[#160A2B]'
        : 'btn-surface px-2.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer';
}

function updateGraphInspector(word) {
    const d = WORD_DATA[word];
    if (!d) return;
    kbCurrentWord = word;
    const meta = LITERARY_CATEGORIES[d.category];

    const catEl = document.getElementById('kg-sel-cat');
    catEl.className = `px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${meta.badgeClass}`;
    catEl.textContent = d.category;

    document.getElementById('kg-sel-word').textContent = word;
    document.getElementById('kg-sel-desc').textContent = `${d.shortDesc} — ${d.contextDetail}`;

    const neighborsEl = document.getElementById('kg-sel-neighbors');
    neighborsEl.innerHTML = '';
    Array.from(WORD_GRAPH[word] || []).forEach(nb => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'px-2.5 py-1 rounded-lg bg-[#1D0E36] hover:bg-amber-400/20 border border-purple-500/35 text-xs text-purple-100 cursor-pointer';
        chip.textContent = `➔ ${nb}`;
        chip.addEventListener('click', () => {
            AudioEngine.playSFX('click');
            KnowledgeGraph.selectWord(nb, true);
        });
        neighborsEl.appendChild(chip);
    });
}

/* ---------------- Wrong Answer Review Screen ---------------- */
function openReviewScreen() {
    showScreen('screen-review');
    renderReviewList();
}

function renderReviewList() {
    const items = StorageManager.state.wrongWords;
    const pending = items.filter(w => w.masteredCount < 2).length;
    const mastered = items.filter(w => w.masteredCount >= 2).length;

    document.getElementById('review-pending-count').textContent = pending;
    document.getElementById('review-mastered-count').textContent = mastered;

    const btnPractice = document.getElementById('btn-start-review-practice');
    btnPractice.disabled = items.length === 0;
    btnPractice.classList.toggle('opacity-40', items.length === 0);

    const listEl = document.getElementById('review-list');
    listEl.innerHTML = '';

    if (items.length === 0) {
        listEl.innerHTML = `
            <div class="thai-frame rounded-2xl p-8 text-center space-y-2">
                <i class="fa-solid fa-circle-check text-3xl text-emerald-400"></i>
                <div class="font-bold text-white">ยังไม่มีประวัติคำที่ตอบผิด</div>
                <p class="text-xs text-purple-200/75">เมื่อคุณตอบผิดในเกม ระบบจะบันทึกคำศัพท์และคำอธิบายไว้ให้ทบทวนที่นี่</p>
            </div>
        `;
        return;
    }

    items.forEach(item => {
        const isMastered = item.masteredCount >= 2;
        const row = document.createElement('div');
        row.className = 'thai-frame rounded-2xl p-3.5 sm:p-4 flex flex-col gap-2';
        row.innerHTML = `
            <div class="flex items-start justify-between gap-2">
                <div class="flex flex-wrap items-center gap-1.5 text-sm sm:text-base font-bold">
                    <span class="text-white">${escapeHtml(item.promptWord)}</span>
                    <i class="fa-solid fa-arrow-right text-amber-400 text-xs"></i>
                    <span class="text-emerald-300">${escapeHtml(item.expectedWord)}</span>
                </div>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${isMastered ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40' : 'bg-rose-500/20 text-rose-300 border border-rose-400/40'}">
                    ${isMastered ? 'ทบทวนผ่านแล้ว' : `ผิด ${item.wrongCount} ครั้ง`}
                </span>
            </div>
            <p class="text-xs text-purple-200/85">${escapeHtml(item.explanation || (WORD_DATA[item.expectedWord] && WORD_DATA[item.expectedWord].shortDesc) || '')}</p>
            <div class="flex items-center justify-between pt-1 text-[11px] text-purple-300/70">
                <span>ฝึกผ่านแล้ว ${item.masteredCount}/2 ครั้ง</span>
                <button type="button" class="btn-del-wrong text-rose-300 hover:underline cursor-pointer">ลบรายการนี้</button>
            </div>
        `;
        row.querySelector('.btn-del-wrong').addEventListener('click', () => {
            AudioEngine.playSFX('click');
            StorageManager.removeWrongWord(item.promptWord, item.expectedWord);
            renderReviewList();
            refreshAllUI();
        });
        listEl.appendChild(row);
    });
}

function startReviewPractice() {
    const items = StorageManager.state.wrongWords;
    if (items.length === 0) return;
    const sorted = [...items].sort((a, b) => a.masteredCount - b.masteredCount).slice(0, 12);
    startGame(sorted);
}

/* ---------------- Profile, Quests, Achievements & History ---------------- */
function openProfileScreen(tab = 'stats') {
    showScreen('screen-profile');
    renderProfileHeader();
    switchProfileTab(tab);
}

function renderProfileHeader() {
    const s = StorageManager.state;
    const lv = getLevelInfo(s.exp);
    const avatar = PLAYER_AVATARS.find(a => a.id === s.avatarId) || PLAYER_AVATARS[0];

    document.getElementById('profile-name-input').value = s.name;
    document.getElementById('profile-rank-label').textContent = `Lv.${lv.level} • ${lv.rankTitle}`;
    document.getElementById('profile-exp-bar').style.width = `${lv.percent}%`;
    document.getElementById('profile-exp-text').textContent = `${lv.currentExp} / ${lv.nextLevelExp} EXP`;
    document.getElementById('profile-coins-text').textContent = `${s.coins} เหรียญ`;
    document.getElementById('cloud-status-label').textContent = StorageManager.isSupabaseActive()
        ? 'ซิงก์ Supabase เปิดอยู่'
        : 'บันทึกในเครื่อง (Guest)';

    const disp = document.getElementById('profile-avatar-display');
    disp.className = `w-14 h-14 rounded-2xl bg-gradient-to-br ${avatar.bg} flex items-center justify-center text-2xl text-white border-2 border-amber-400 shrink-0`;
    disp.innerHTML = `<i class="fa-solid ${avatar.icon}"></i>`;

    const picker = document.getElementById('avatar-picker-grid');
    picker.innerHTML = '';
    PLAYER_AVATARS.forEach(av => {
        const active = av.id === s.avatarId;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `w-10 h-10 rounded-xl bg-gradient-to-br ${av.bg} flex items-center justify-center text-white cursor-pointer border-2 ${active ? 'border-amber-300 scale-105' : 'border-transparent opacity-70'}`;
        btn.title = av.label;
        btn.innerHTML = `<i class="fa-solid ${av.icon} text-sm"></i>`;
        btn.addEventListener('click', () => {
            AudioEngine.playSFX('click');
            StorageManager.state.avatarId = av.id;
            StorageManager.saveState();
            renderProfileHeader();
            refreshAllUI();
        });
        picker.appendChild(btn);
    });
}

function saveProfileDetails() {
    AudioEngine.playSFX('click');
    const name = document.getElementById('profile-name-input').value.trim();
    if (!name) return;
    StorageManager.state.name = name;
    StorageManager.state.accountType = 'registered';
    StorageManager.saveState();
    StorageManager.syncProfileToSupabase().catch(() => { });
    renderProfileHeader();
    refreshAllUI();
    showToast('บันทึกโปรไฟล์แล้ว', `ยินดีต้อนรับ ${name}`, 'emerald');
}

function switchProfileTab(tab) {
    AudioEngine.playSFX('click');
    profileCurrentTab = tab;
    ['stats', 'quests', 'achievements', 'history'].forEach(t => {
        const active = t === tab;
        document.getElementById(`ptab-${t}`).className = active
            ? 'py-2 rounded-xl text-xs font-bold bg-amber-400 text-[#160A2B] cursor-pointer'
            : 'py-2 rounded-xl text-xs font-bold btn-surface cursor-pointer';
        document.getElementById(`ppanel-${t}`).classList.toggle('hidden', !active);
    });

    if (tab === 'stats') renderProfileStats();
    if (tab === 'quests') renderProfileQuests();
    if (tab === 'achievements') renderProfileAchievements();
    if (tab === 'history') renderProfileHistory();
}

function renderProfileStats() {
    const s = StorageManager.state;
    const totalAttempts = s.totalWordsConnected + s.totalWrongAnswers;
    const accuracy = totalAttempts > 0 ? Math.round((s.totalWordsConnected / totalAttempts) * 100) : 0;

    const cards = [
        { label: 'คะแนนสูงสุด', val: s.bestScore, icon: 'fa-trophy', color: 'text-amber-400' },
        { label: 'คะแนนสะสมรวม', val: s.totalScore, icon: 'fa-coins', color: 'text-yellow-300' },
        { label: 'จำนวนเกมที่เล่น', val: s.gamesPlayed, icon: 'fa-gamepad', color: 'text-sky-400' },
        { label: 'อัตราการตอบถูก', val: `${accuracy}%`, icon: 'fa-bullseye', color: 'text-emerald-400' },
        { label: 'คำที่เชื่อมได้', val: s.totalWordsConnected, icon: 'fa-link', color: 'text-purple-300' },
        { label: 'Combo สูงสุด', val: `${s.bestCombo}x`, icon: 'fa-bolt', color: 'text-pink-400' }
    ];

    document.getElementById('ppanel-stats').innerHTML = cards.map(c => `
        <div class="thai-frame rounded-2xl p-3.5 text-center">
            <i class="fa-solid ${c.icon} ${c.color} text-lg mb-1"></i>
            <div class="text-xl sm:text-2xl font-extrabold text-white">${c.val}</div>
            <div class="text-[11px] text-purple-200/75">${c.label}</div>
        </div>
    `).join('');
}

function renderProfileQuests() {
    const s = StorageManager.state;
    const container = document.getElementById('ppanel-quests');
    container.innerHTML = '';

    const buildSection = (title, list, isDaily) => {
        const sec = document.createElement('div');
        sec.className = 'space-y-2';
        sec.innerHTML = `<h4 class="text-xs font-bold text-amber-300 uppercase tracking-wider">${title}</h4>`;

        list.forEach(q => {
            const current = isDaily ? (s.dailyState[q.metric] || 0) : (s[q.metric] || 0);
            const claimed = isDaily
                ? s.dailyState.claimedQuestIds.includes(q.id)
                : s.claimedCumulativeQuestIds.includes(q.id);
            const pct = Math.min(100, Math.round((current / q.target) * 100));
            const canClaim = current >= q.target && !claimed;

            const row = document.createElement('div');
            row.className = 'thai-frame rounded-2xl p-3.5 flex items-center justify-between gap-3';
            row.innerHTML = `
                <div class="min-w-0 flex-1">
                    <div class="font-bold text-sm text-white">${escapeHtml(q.title)}</div>
                    <div class="text-xs text-purple-200/80">${escapeHtml(q.desc)} (${Math.min(current, q.target)}/${q.target})</div>
                    <div class="w-full h-1.5 rounded-full bg-[#0B0614] mt-2 overflow-hidden">
                        <div class="h-full bg-gradient-to-r from-violet-500 to-amber-400" style="width:${pct}%"></div>
                    </div>
                    <div class="text-[10px] text-amber-300 mt-1">รางวัล: +${q.rewardExp} EXP • +${q.rewardCoins} เหรียญ</div>
                </div>
                <div class="shrink-0">
                    ${claimed
                    ? '<span class="px-3 py-1.5 rounded-xl bg-emerald-500/20 text-emerald-300 text-xs font-bold border border-emerald-400/35">รับแล้ว</span>'
                    : (canClaim
                        ? '<button type="button" class="btn-claim-quest btn-gold px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer">รับรางวัล</button>'
                        : `<span class="text-xs font-bold text-purple-300/70">${pct}%</span>`)}
                </div>
            `;
            const claimBtn = row.querySelector('.btn-claim-quest');
            if (claimBtn) {
                claimBtn.addEventListener('click', () => {
                    const res = StorageManager.claimQuest(q.id, isDaily);
                    if (res) {
                        AudioEngine.playSFX('achievement');
                        ParticleFX.burstCenter(['#FDE047', '#34D399'], 22);
                        showToast('สำเร็จภารกิจ!', `รับ +${res.quest.rewardExp} EXP และ +${res.quest.rewardCoins} เหรียญ`, 'emerald');
                        renderProfileHeader();
                        renderProfileQuests();
                        refreshAllUI();
                    }
                });
            }
            sec.appendChild(row);
        });
        container.appendChild(sec);
    };

    buildSection('ภารกิจรายวัน', DAILY_QUEST_TEMPLATES, true);
    buildSection('ภารกิจสะสม', CUMULATIVE_QUESTS, false);
}

function renderProfileAchievements() {
    const unlocked = StorageManager.state.unlockedAchievements;
    document.getElementById('ppanel-achievements').innerHTML = ACHIEVEMENTS_LIST.map(a => {
        const isDone = unlocked.includes(a.id);
        return `
            <div class="${isDone ? 'thai-frame-gold' : 'thai-frame opacity-65'} rounded-2xl p-3.5 flex items-center gap-3">
                <div class="w-11 h-11 rounded-xl flex items-center justify-center text-lg shrink-0 ${isDone ? 'bg-amber-400 text-[#160A2B]' : 'bg-[#0B0614] text-purple-400'}">
                    <i class="fa-solid ${a.icon}"></i>
                </div>
                <div class="min-w-0 flex-1">
                    <div class="font-bold text-sm text-white flex items-center gap-1.5">
                        <span class="truncate">${escapeHtml(a.title)}</span>
                        ${isDone ? '<i class="fa-solid fa-circle-check text-emerald-400 text-xs"></i>' : ''}
                    </div>
                    <div class="text-xs text-purple-200/80">${escapeHtml(a.desc)}</div>
                    <div class="text-[10px] text-amber-300 mt-0.5">+${a.rewardExp} EXP • +${a.rewardCoins} เหรียญ</div>
                </div>
            </div>
        `;
    }).join('');
}

function renderProfileHistory() {
    const history = StorageManager.state.matchHistory;
    const el = document.getElementById('ppanel-history');
    if (history.length === 0) {
        el.innerHTML = '<div class="thai-frame rounded-2xl p-6 text-center text-xs sm:text-sm text-purple-200/75">ยังไม่มีประวัติการเล่น</div>';
        return;
    }

    el.innerHTML = history.map(m => `
        <div class="thai-frame rounded-2xl px-4 py-3 flex items-center justify-between gap-2">
            <div>
                <div class="font-bold text-xs sm:text-sm text-white">${escapeHtml(getModeLabel(m.mode))} • ${escapeHtml(getDiffLabel(m.difficulty))}${m.roomCode ? ` (${escapeHtml(m.roomCode)})` : ''}</div>
                <div class="text-[11px] text-purple-300/75">ถูก ${m.correct} • ผิด ${m.wrong} • Combo ${m.maxCombo}x • ${formatThaiDate(m.createdAt)}</div>
            </div>
            <div class="text-right shrink-0">
                <span class="text-base sm:text-lg font-extrabold text-amber-400">${m.score}</span>
                <span class="block text-[10px] text-purple-200/70 -mt-1">คะแนน</span>
            </div>
        </div>
    `).join('');
}

/* ---------------- Leaderboard Screen ---------------- */
function openLeaderboardScreen() {
    showScreen('screen-leaderboard');
    switchLeaderboardPeriod(lbCurrentPeriod);
}

async function switchLeaderboardPeriod(period) {
    AudioEngine.playSFX('click');
    lbCurrentPeriod = period;
    ['daily', 'weekly', 'all'].forEach(p => {
        document.getElementById(`lb-tab-${p}`).className = p === period
            ? 'py-2 rounded-xl text-xs sm:text-sm font-bold bg-amber-400 text-[#160A2B] cursor-pointer'
            : 'py-2 rounded-xl text-xs sm:text-sm font-bold btn-surface cursor-pointer';
    });

    const listEl = document.getElementById('leaderboard-list');
    let rows = StorageManager.getLeaderboardFiltered(period);
    let sourceText = 'ข้อมูลจริงจากการเล่นบนอุปกรณ์นี้';

    if (StorageManager.isSupabaseActive()) {
        listEl.innerHTML = '<div class="thai-frame rounded-2xl p-6 text-center text-xs text-sky-300"><i class="fa-solid fa-spinner fa-spin mr-1"></i> กำลังโหลดข้อมูลจาก Supabase...</div>';
        try {
            const cloudRows = await StorageManager.fetchCloudLeaderboard(period);
            if (cloudRows) {
                rows = cloudRows;
                sourceText = 'ตารางจัดอันดับรวม (Supabase Cloud)';
            }
        } catch (e) {
            sourceText = 'เชื่อมต่อ Cloud ไม่สำเร็จ — แสดงผลในเครื่อง';
        }
    }

    document.getElementById('lb-source-caption').textContent = sourceText;

    if (rows.length === 0) {
        listEl.innerHTML = `
            <div class="thai-frame rounded-2xl p-8 text-center space-y-3">
                <i class="fa-solid fa-trophy text-3xl text-amber-400/50"></i>
                <div class="font-bold text-white text-sm sm:text-base">ยังไม่มีสถิติคะแนนในช่วงเวลานี้</div>
                <p class="text-xs text-purple-200/75">เล่นโหมด Practice หรือ Time Attack เพื่อบันทึกสถิติจริงของคุณเป็นคนแรก!</p>
                <button onclick="goToModeSelection()" class="btn-gold px-5 py-2.5 rounded-xl text-xs font-bold cursor-pointer">ไปเล่นเกมเลย</button>
            </div>
        `;
        return;
    }

    listEl.innerHTML = rows.map((item, idx) => {
        const av = PLAYER_AVATARS.find(a => a.id === item.avatarId) || PLAYER_AVATARS[0];
        const isMe = item.playerId === StorageManager.state.playerId;
        const rankStyle = idx === 0
            ? 'bg-amber-400 text-[#160A2B]'
            : (idx === 1 ? 'bg-slate-200 text-slate-900' : (idx === 2 ? 'bg-amber-700 text-amber-100' : 'bg-[#241145] text-purple-200'));

        return `
            <div class="${isMe ? 'thai-frame-gold' : 'thai-frame'} rounded-2xl px-3.5 py-3 flex items-center justify-between gap-2">
                <div class="flex items-center gap-2.5 min-w-0">
                    <span class="w-7 h-7 rounded-full font-extrabold text-xs flex items-center justify-center shrink-0 ${rankStyle}">${idx + 1}</span>
                    <div class="w-8 h-8 rounded-xl bg-gradient-to-br ${av.bg} flex items-center justify-center text-white text-xs shrink-0">
                        <i class="fa-solid ${av.icon}"></i>
                    </div>
                    <div class="min-w-0">
                        <div class="font-bold text-xs sm:text-sm text-white truncate">${escapeHtml(item.name)} ${isMe ? '<span class="text-[10px] text-amber-300">(คุณ)</span>' : ''}</div>
                        <div class="text-[10px] sm:text-[11px] text-purple-300/75">${escapeHtml(getModeLabel(item.mode))} • ${escapeHtml(getDiffLabel(item.difficulty))} • ${formatThaiDate(item.createdAt)}</div>
                    </div>
                </div>
                <div class="text-right shrink-0">
                    <span class="text-base sm:text-lg font-extrabold text-amber-400">${item.score}</span>
                    <span class="block text-[10px] text-purple-200/70 -mt-1">คะแนน</span>
                </div>
            </div>
        `;
    }).join('');
}

/* ---------------- How-To & Cloud Sync Settings ---------------- */
function openHowToScreen() {
    showScreen('screen-howto');
}

function saveCloudConfig() {
    const url = document.getElementById('sb-url-input').value.trim();
    const key = document.getElementById('sb-key-input').value.trim();
    if (!url || !key) {
        showToast('ข้อมูลไม่ครบ', 'กรุณาระบุทั้ง Supabase URL และ Anon Key', 'info');
        return;
    }
    StorageManager.saveSupabaseConfig(url, key);
    closeModal('modal-cloud-sync');
    renderProfileHeader();
    showToast('บันทึกการเชื่อมต่อแล้ว', 'ระบบพร้อมซิงก์คะแนนกับ Supabase', 'emerald');
}

function clearCloudConfig() {
    StorageManager.saveSupabaseConfig('', '');
    closeModal('modal-cloud-sync');
    renderProfileHeader();
    showToast('เปลี่ยนเป็นโหมดในเครื่อง', 'ข้อมูลจะถูกบันทึกบนอุปกรณ์นี้', 'info');
}