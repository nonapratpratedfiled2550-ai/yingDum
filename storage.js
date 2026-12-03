/* ============================================================================
 * Storage, Account, Quests, Wrong-Answer Review & Leaderboard Manager
 * - Preserves legacy localStorage data (`samakkhiphet_profile`, `samakkhiphet_leaderboard`)
 * - Zero fake placeholder leaderboard scores
 * - Supports instant Guest Play + optional Supabase Cloud Sync
 * ============================================================================ */

const STORAGE_KEYS = {
    STATE: 'samakkhiphet_platform_v2',
    LEADERBOARD: 'samakkhiphet_leaderboard_v2',
    LEGACY_PROFILE: 'samakkhiphet_profile',
    LEGACY_BOARD: 'samakkhiphet_leaderboard',
    SUPABASE_CFG: 'samakkhiphet_supabase_cfg'
};

function getTodayKey() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function computeEntrySignature(entry) {
    const raw = `${entry.id}|${entry.playerId}|${entry.score}|${entry.correct}|${entry.createdAt}|samakkhi_v2`;
    let hash = 2166136261;
    for (let i = 0; i < raw.length; i++) {
        hash ^= raw.charCodeAt(i);
        hash += (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
    }
    return (hash >>> 0).toString(16);
}

const StorageManager = {
    state: null,
    leaderboard: [],
    supabaseCfg: { url: '', anonKey: '' },

    getDefaultState() {
        return {
            playerId: 'p_' + Math.random().toString(36).slice(2, 10),
            accountType: 'guest', // 'guest' | 'registered'
            name: 'ผู้เล่น',
            avatarId: 'sage',
            exp: 0,
            coins: 0,
            bestScore: 0,
            totalScore: 0,
            gamesPlayed: 0,
            totalWordsConnected: 0,
            totalWrongAnswers: 0,
            bestCombo: 0,
            hardCorrectCount: 0,
            reviewedCorrectCount: 0,
            unlockedAchievements: [],
            dailyState: {
                dateKey: getTodayKey(),
                gamesToday: 0,
                wordsToday: 0,
                bestComboToday: 0,
                claimedQuestIds: []
            },
            claimedCumulativeQuestIds: [],
            favorites: [],
            wrongWords: [],
            matchHistory: [],
            audio: {
                sfxEnabled: true,
                bgmEnabled: false
            }
        };
    },

    init() {
        const defaults = this.getDefaultState();
        try {
            const saved = localStorage.getItem(STORAGE_KEYS.STATE);
            if (saved) {
                const parsed = JSON.parse(saved);
                this.state = {
                    ...defaults,
                    ...parsed,
                    dailyState: { ...defaults.dailyState, ...(parsed.dailyState || {}) },
                    audio: { ...defaults.audio, ...(parsed.audio || {}) }
                };
            } else {
                this.state = defaults;
                // Migrate legacy profile if present
                const legacyRaw = localStorage.getItem(STORAGE_KEYS.LEGACY_PROFILE);
                if (legacyRaw) {
                    const legacy = JSON.parse(legacyRaw);
                    if (legacy.name) this.state.name = legacy.name;
                    if (typeof legacy.bestScore === 'number') this.state.bestScore = legacy.bestScore;
                    if (typeof legacy.totalWordsConnected === 'number') {
                        this.state.totalWordsConnected = legacy.totalWordsConnected;
                        this.state.exp = legacy.totalWordsConnected * 10;
                    }
                }
                this.saveState();
            }
        } catch (e) {
            this.state = defaults;
        }

        // Reset daily counters if date changed
        const today = getTodayKey();
        if (this.state.dailyState.dateKey !== today) {
            this.state.dailyState = {
                dateKey: today,
                gamesToday: 0,
                wordsToday: 0,
                bestComboToday: 0,
                claimedQuestIds: []
            };
            this.saveState();
        }

        this.loadLeaderboard();
        this.loadSupabaseConfig();
        return this.state;
    },

    saveState() {
        try {
            localStorage.setItem(STORAGE_KEYS.STATE, JSON.stringify(this.state));
            // Keep legacy key synced for backward compatibility
            localStorage.setItem(STORAGE_KEYS.LEGACY_PROFILE, JSON.stringify({
                name: this.state.name,
                bestScore: this.state.bestScore,
                totalWordsConnected: this.state.totalWordsConnected
            }));
        } catch (e) {}
    },

    loadLeaderboard() {
        try {
            const raw = localStorage.getItem(STORAGE_KEYS.LEADERBOARD);
            if (raw) {
                const parsed = JSON.parse(raw);
                // Verify signatures so tampered rows are rejected
                this.leaderboard = Array.isArray(parsed)
                    ? parsed.filter(item => item && item.sig && computeEntrySignature(item) === item.sig)
                    : [];
            } else {
                this.leaderboard = [];
            }
        } catch (e) {
            this.leaderboard = [];
        }
    },

    saveLeaderboard() {
        try {
            localStorage.setItem(STORAGE_KEYS.LEADERBOARD, JSON.stringify(this.leaderboard));
        } catch (e) {}
    },

    recordMatch({ mode, difficulty, score, correct, wrong, maxCombo, timeSeconds, roomCode = '' }) {
        const s = this.state;
        const prevLevel = getLevelInfo(s.exp).level;

        s.gamesPlayed += 1;
        s.totalScore += score;
        s.totalWordsConnected += correct;
        s.totalWrongAnswers += wrong;
        if (score > s.bestScore) s.bestScore = score;
        if (maxCombo > s.bestCombo) s.bestCombo = maxCombo;
        if (difficulty === 'hard') s.hardCorrectCount += correct;

        // EXP Calculation: 10 EXP per connected word + combo bonus + completion bonus
        const gainedExp = (correct * 10) + (maxCombo * 4) + (score > 0 ? 15 : 5);
        const gainedCoins = Math.floor(score / 10) + maxCombo;
        s.exp += gainedExp;
        s.coins += gainedCoins;

        // Daily Quest metrics
        const today = getTodayKey();
        if (s.dailyState.dateKey !== today) {
            s.dailyState = { dateKey: today, gamesToday: 0, wordsToday: 0, bestComboToday: 0, claimedQuestIds: [] };
        }
        s.dailyState.gamesToday += 1;
        s.dailyState.wordsToday += correct;
        if (maxCombo > s.dailyState.bestComboToday) s.dailyState.bestComboToday = maxCombo;

        // Match History
        const nowTs = Date.now();
        s.matchHistory.unshift({
            id: 'm_' + nowTs,
            mode,
            difficulty,
            score,
            correct,
            wrong,
            maxCombo,
            timeSeconds,
            roomCode,
            createdAt: nowTs
        });
        s.matchHistory = s.matchHistory.slice(0, 30);

        // Record to real leaderboard if single-player (practice/timed/review) and score > 0
        if (score > 0 && mode !== 'versus') {
            const entry = {
                id: 'lb_' + nowTs + '_' + Math.random().toString(36).slice(2, 6),
                playerId: s.playerId,
                name: s.name,
                avatarId: s.avatarId,
                score,
                correct,
                mode,
                difficulty,
                createdAt: nowTs
            };
            entry.sig = computeEntrySignature(entry);
            this.leaderboard.push(entry);
            this.leaderboard.sort((a, b) => b.score - a.score || b.createdAt - a.createdAt);
            this.leaderboard = this.leaderboard.slice(0, 100);
            this.saveLeaderboard();

            // Optional cloud push if configured
            this.pushScoreToSupabase(entry).catch(() => {});
        }

        // Check newly unlocked achievements
        const newlyUnlocked = this.evaluateAchievements();
        const newLevel = getLevelInfo(s.exp).level;
        const leveledUp = newLevel > prevLevel;

        this.saveState();
        this.syncProfileToSupabase().catch(() => {});

        return {
            gainedExp,
            gainedCoins,
            leveledUp,
            newLevel,
            newlyUnlocked
        };
    },

    evaluateAchievements() {
        const s = this.state;
        const unlockedNow = [];
        for (const ach of ACHIEVEMENTS_LIST) {
            if (!s.unlockedAchievements.includes(ach.id) && ach.check(s)) {
                s.unlockedAchievements.push(ach.id);
                s.exp += ach.rewardExp;
                s.coins += ach.rewardCoins;
                unlockedNow.push(ach);
            }
        }
        return unlockedNow;
    },

    claimQuest(questId, isDaily) {
        const s = this.state;
        const list = isDaily ? DAILY_QUEST_TEMPLATES : CUMULATIVE_QUESTS;
        const q = list.find(item => item.id === questId);
        if (!q) return null;

        const claimedList = isDaily ? s.dailyState.claimedQuestIds : s.claimedCumulativeQuestIds;
        if (claimedList.includes(questId)) return null;

        const currentVal = isDaily ? (s.dailyState[q.metric] || 0) : (s[q.metric] || 0);
        if (currentVal < q.target) return null;

        claimedList.push(questId);
        s.exp += q.rewardExp;
        s.coins += q.rewardCoins;
        const newlyUnlocked = this.evaluateAchievements();
        this.saveState();
        return { quest: q, newlyUnlocked };
    },

    recordWrongWord(promptWord, expectedWord, explanation) {
        if (!promptWord || !expectedWord) return;
        const existing = this.state.wrongWords.find(
            w => w.promptWord === promptWord && w.expectedWord === expectedWord
        );
        if (existing) {
            existing.wrongCount += 1;
            existing.lastSeenAt = Date.now();
            existing.explanation = explanation || existing.explanation;
        } else {
            this.state.wrongWords.unshift({
                promptWord,
                expectedWord,
                explanation: explanation || '',
                wrongCount: 1,
                masteredCount: 0,
                lastSeenAt: Date.now()
            });
            this.state.wrongWords = this.state.wrongWords.slice(0, 60);
        }
        this.saveState();
    },

    markWrongWordReviewed(promptWord, expectedWord, wasCorrect) {
        const existing = this.state.wrongWords.find(
            w => w.promptWord === promptWord && w.expectedWord === expectedWord
        );
        if (!existing) return;
        if (wasCorrect) {
            existing.masteredCount += 1;
            this.state.reviewedCorrectCount += 1;
            this.state.exp += 12;
            this.state.coins += 5;
            this.evaluateAchievements();
        } else {
            existing.wrongCount += 1;
            existing.lastSeenAt = Date.now();
        }
        this.saveState();
    },

    removeWrongWord(promptWord, expectedWord) {
        this.state.wrongWords = this.state.wrongWords.filter(
            w => !(w.promptWord === promptWord && w.expectedWord === expectedWord)
        );
        this.saveState();
    },

    toggleFavorite(word) {
        const idx = this.state.favorites.indexOf(word);
        if (idx >= 0) {
            this.state.favorites.splice(idx, 1);
        } else {
            this.state.favorites.push(word);
        }
        this.saveState();
        return this.state.favorites.includes(word);
    },

    getLeaderboardFiltered(period = 'all') {
        const now = Date.now();
        const startOfDay = new Date();
        startOfDay.setHours(0, 0, 0, 0);
        const dayCutoff = startOfDay.getTime();
        const weekCutoff = now - (7 * 24 * 60 * 60 * 1000);

        return this.leaderboard
            .filter(item => {
                if (period === 'daily') return item.createdAt >= dayCutoff;
                if (period === 'weekly') return item.createdAt >= weekCutoff;
                return true;
            })
            .sort((a, b) => b.score - a.score || b.createdAt - a.createdAt)
            .slice(0, 20);
    },

    /* ---------------- Optional Supabase Cloud Integration ---------------- */
    loadSupabaseConfig() {
        try {
            if (window.SUPABASE_CONFIG && window.SUPABASE_CONFIG.url && window.SUPABASE_CONFIG.anonKey) {
                this.supabaseCfg = window.SUPABASE_CONFIG;
                return;
            }
            const raw = localStorage.getItem(STORAGE_KEYS.SUPABASE_CFG);
            if (raw) {
                this.supabaseCfg = JSON.parse(raw);
            }
        } catch (e) {}
    },

    saveSupabaseConfig(url, anonKey) {
        this.supabaseCfg = { url: url.trim().replace(/\/$/, ''), anonKey: anonKey.trim() };
        try {
            localStorage.setItem(STORAGE_KEYS.SUPABASE_CFG, JSON.stringify(this.supabaseCfg));
        } catch (e) {}
    },

    isSupabaseActive() {
        return Boolean(this.supabaseCfg && this.supabaseCfg.url && this.supabaseCfg.anonKey);
    },

    async pushScoreToSupabase(entry) {
        if (!this.isSupabaseActive()) return;
        const { url, anonKey } = this.supabaseCfg;
        await fetch(`${url}/rest/v1/leaderboard_scores`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                apikey: anonKey,
                Authorization: `Bearer ${anonKey}`,
                Prefer: 'return=minimal'
            },
            body: JSON.stringify({
                player_id: entry.playerId,
                player_name: entry.name,
                avatar_id: entry.avatarId,
                score: entry.score,
                correct_count: entry.correct,
                mode: entry.mode,
                difficulty: entry.difficulty,
                created_at: new Date(entry.createdAt).toISOString()
            })
        });
    },

    async syncProfileToSupabase() {
        if (!this.isSupabaseActive()) return;
        const { url, anonKey } = this.supabaseCfg;
        const s = this.state;
        await fetch(`${url}/rest/v1/profiles`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                apikey: anonKey,
                Authorization: `Bearer ${anonKey}`,
                Prefer: 'resolution=merge-duplicates,return=minimal'
            },
            body: JSON.stringify({
                player_id: s.playerId,
                name: s.name,
                avatar_id: s.avatarId,
                exp: s.exp,
                coins: s.coins,
                best_score: s.bestScore,
                updated_at: new Date().toISOString()
            })
        });
    },

    async fetchCloudLeaderboard(period = 'all') {
        if (!this.isSupabaseActive()) return null;
        const { url, anonKey } = this.supabaseCfg;
        let query = `${url}/rest/v1/leaderboard_scores?select=*&order=score.desc&limit=20`;
        if (period === 'daily') {
            const d = new Date();
            d.setHours(0, 0, 0, 0);
            query += `&created_at=gte.${encodeURIComponent(d.toISOString())}`;
        } else if (period === 'weekly') {
            const d = new Date(Date.now() - 7 * 86400000);
            query += `&created_at=gte.${encodeURIComponent(d.toISOString())}`;
        }
        const res = await fetch(query, {
            headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` }
        });
        if (!res.ok) throw new Error('Cloud fetch failed');
        const rows = await res.json();
        return rows.map(r => ({
            playerId: r.player_id,
            name: r.player_name,
            avatarId: r.avatar_id || 'sage',
            score: r.score,
            mode: r.mode,
            difficulty: r.difficulty,
            createdAt: new Date(r.created_at).getTime()
        }));
    }
};
