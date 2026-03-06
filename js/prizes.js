/* ========================================
   SUNSET RUN — Система скидок и промокодов
   5 уровней: 10%, 20%, 30%, 40%, 50%
   ======================================== */

const Prizes = (() => {
    const THRESHOLDS = [
        { min: 40, max: 999, prize: 'Скидка 50% на поздравление!',  tier: 'diamond',  codePrefix: 'AFRICA50' },
        { min: 30, max: 39,  prize: 'Скидка 40% на поздравление!',  tier: 'platinum', codePrefix: 'AFRICA40' },
        { min: 20, max: 29,  prize: 'Скидка 30% на поздравление',   tier: 'gold',     codePrefix: 'AFRICA30' },
        { min: 10, max: 19,  prize: 'Скидка 20% на поздравление',   tier: 'silver',   codePrefix: 'AFRICA20' },
        { min: 0,  max: 9,   prize: 'Скидка 10% на поздравление',   tier: 'bronze',   codePrefix: 'AFRICA10' },
    ];

    const MAX_ATTEMPTS = 3;
    const STORAGE_KEY = 'sunset_run_game';

    let state = loadState();

    function loadState() {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved) return JSON.parse(saved);
        } catch (e) { /* ignore */ }
        return {
            attemptsUsed: 0,
            bestScore: 0,
            promoCode: null,
            lastSentAttempt: 0,
        };
    }

    function saveState() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch (e) { /* ignore */ }
    }

    function generateCode(prefix) {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        let code = '';
        for (let i = 0; i < 5; i++) {
            code += chars[Math.floor(Math.random() * chars.length)];
        }
        return `${prefix}-${code}`;
    }

    function getPrize(score) {
        for (const t of THRESHOLDS) {
            if (score >= t.min && score <= t.max) return { ...t };
        }
        return { ...THRESHOLDS[THRESHOLDS.length - 1] };
    }

    return {
        get MAX_ATTEMPTS() { return MAX_ATTEMPTS; },
        get THRESHOLDS() { return THRESHOLDS; },

        getAttemptsUsed() { return state.attemptsUsed; },
        getAttemptsLeft() { return MAX_ATTEMPTS - state.attemptsUsed; },
        getBestScore() { return state.bestScore; },
        getPromoCode() { return state.promoCode; },

        recordAttempt(score) {
            state.attemptsUsed++;
            if (score > state.bestScore) {
                state.bestScore = score;
                const prize = getPrize(score);
                state.promoCode = generateCode(prize.codePrefix);
            }
            saveState();
            return this.getResult();
        },

        getResult() {
            const prize = getPrize(state.bestScore);
            return {
                score: state.bestScore,
                prize: prize.prize,
                tier: prize.tier,
                promoCode: state.promoCode || generateCode(prize.codePrefix),
                attemptsLeft: MAX_ATTEMPTS - state.attemptsUsed,
            };
        },

        getSubmitData() {
            const result = this.getResult();
            return {
                score: result.score,
                prize: result.prize,
                promoCode: result.promoCode,
                date: new Date().toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' }),
            };
        },

        getLastSentAttempt() { return state.lastSentAttempt || 0; },

        markAttemptSent(num) {
            state.lastSentAttempt = num;
            saveState();
        },

        isGameOver() { return state.attemptsUsed >= MAX_ATTEMPTS; },

        reset() {
            state = { attemptsUsed: 0, bestScore: 0, promoCode: null, lastSentAttempt: 0 };
            saveState();
        },
    };
})();
