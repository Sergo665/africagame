/* ========================================
   SUNSET RUN — Контроллер приложения
   Управление экранами, результаты, CTA
   Без формы — сразу в игру
   ======================================== */

const App = (() => {
    const screens = {
        landing: document.getElementById('screen-landing'),
        rules: document.getElementById('screen-rules'),
        game: document.getElementById('screen-game'),
        result: document.getElementById('screen-result'),
    };

    function showScreen(name) {
        for (const [key, el] of Object.entries(screens)) {
            el.classList.toggle('active', key === name);
        }
    }

    // --- Попытки ---
    function updateAttemptsDisplay() {
        const container = document.getElementById('attempts-display');
        if (!container) return;
        const used = Prizes.getAttemptsUsed();
        container.innerHTML = '';
        for (let i = 0; i < Prizes.MAX_ATTEMPTS; i++) {
            const dot = document.createElement('span');
            dot.className = 'attempt-dot ' + (i < used ? 'used' : 'full');
            container.appendChild(dot);
        }
    }

    // --- Показ результата ---
    function showResult(result) {
        showScreen('result');

        // Заголовок по уровню
        const titles = {
            diamond: 'Невероятный забег!',
            platinum: 'Потрясающий результат!',
            gold: 'Отличный забег!',
            silver: 'Хорошая скорость!',
            bronze: 'Неплохая попытка!',
        };
        document.getElementById('result-title').textContent = titles[result.tier] || 'Результат';
        document.getElementById('result-score-value').textContent = result.score;
        document.getElementById('result-prize-name').textContent = result.prize;
        document.getElementById('result-promo').textContent = result.promoCode;

        // Стиль карточки
        const card = document.getElementById('result-prize-card');
        card.className = 'result-prize-card tier-' + result.tier;

        // Попытки
        const attemptsSection = document.getElementById('result-attempts');
        const attemptsLeftEl = document.getElementById('result-attempts-left');
        if (result.attemptsLeft > 0) {
            attemptsSection.classList.remove('hidden');
            attemptsLeftEl.textContent = result.attemptsLeft;
        } else {
            attemptsSection.classList.add('hidden');
        }

        // Отправка в Google Sheets
        const currentAttempt = Prizes.getAttemptsUsed();
        if (currentAttempt > Prizes.getLastSentAttempt()) {
            const data = Prizes.getSubmitData();
            Prizes.markAttemptSent(currentAttempt);
            Sheets.submit(data);
        }
    }

    // --- Копирование промокода ---
    function setupCopyButton() {
        document.getElementById('btn-copy-promo').addEventListener('click', () => {
            const code = document.getElementById('result-promo').textContent;
            if (navigator.clipboard) {
                navigator.clipboard.writeText(code).then(() => {
                    const btn = document.getElementById('btn-copy-promo');
                    btn.classList.add('copied');
                    setTimeout(() => btn.classList.remove('copied'), 1500);
                });
            } else {
                const textarea = document.createElement('textarea');
                textarea.value = code;
                document.body.appendChild(textarea);
                textarea.select();
                document.execCommand('copy');
                document.body.removeChild(textarea);
            }
        });
    }

    // --- Запуск игры ---
    function startGame() {
        showScreen('game');
        setTimeout(() => {
            Game.start((result) => {
                showResult(result);
            });
        }, 100);
    }

    // --- Инициализация ---
    function init() {
        Game.init(document.getElementById('game-canvas'));
        setupCopyButton();

        // Лендинг → Правила
        document.getElementById('btn-start').addEventListener('click', () => {
            Sounds.init();
            updateAttemptsDisplay();
            showScreen('rules');
        });

        // Правила → Назад
        document.getElementById('btn-back-rules').addEventListener('click', () => {
            showScreen('landing');
        });

        // Правила → Игра
        document.getElementById('btn-play').addEventListener('click', () => {
            startGame();
        });

        // Результат → Повтор
        document.getElementById('btn-retry').addEventListener('click', () => {
            if (Prizes.isGameOver()) return; // защита от превышения попыток
            updateAttemptsDisplay();
            showScreen('rules');
        });

        // Восстановление сессии
        if (Prizes.isGameOver()) {
            const result = Prizes.getResult();
            showResult(result);
        } else if (Prizes.getAttemptsUsed() > 0) {
            updateAttemptsDisplay();
            showScreen('rules');
        }

        console.log('[Sunset Run] Game initialized');
        console.log('[Sunset Run] Для сброса: Prizes.reset() в консоли');
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    return { showScreen };
})();
