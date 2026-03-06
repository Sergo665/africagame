/* ========================================
   SUNSET RUN — Web Audio API Sound Engine
   Африканские звуки, 0 внешних файлов
   ======================================== */

const Sounds = (() => {
    let ctx = null;
    let enabled = true;
    let masterGain = null;

    function getCtx() {
        if (!ctx) {
            try {
                ctx = new (window.AudioContext || window.webkitAudioContext)();
                masterGain = ctx.createGain();
                masterGain.gain.value = 0.3;
                masterGain.connect(ctx.destination);
            } catch (e) { enabled = false; }
        }
        if (ctx && ctx.state === 'suspended') ctx.resume();
        return ctx;
    }

    function playTone(freq, duration, type, gainVal, attack) {
        if (!enabled) return;
        const c = getCtx();
        if (!c) return;
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = type || 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0, c.currentTime);
        gain.gain.linearRampToValueAtTime(gainVal || 0.2, c.currentTime + (attack || 0.01));
        gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);
        osc.connect(gain);
        gain.connect(masterGain);
        osc.start(c.currentTime);
        osc.stop(c.currentTime + duration + 0.05);
    }

    function playNoise(duration, gainVal) {
        if (!enabled) return;
        const c = getCtx();
        if (!c) return;
        const bufferSize = c.sampleRate * duration;
        const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * 0.5;
        const source = c.createBufferSource();
        source.buffer = buffer;
        const gain = c.createGain();
        gain.gain.setValueAtTime(gainVal || 0.1, c.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);
        const filter = c.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.value = 2000;
        source.connect(filter);
        filter.connect(gain);
        gain.connect(masterGain);
        source.start();
    }

    // Простой "барабанный" удар — низкая частота с быстрым затуханием
    function playDrum(freq, duration, gainVal) {
        if (!enabled) return;
        const c = getCtx();
        if (!c) return;
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq || 80, c.currentTime);
        osc.frequency.exponentialRampToValueAtTime(40, c.currentTime + duration);
        gain.gain.setValueAtTime(gainVal || 0.25, c.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);
        osc.connect(gain);
        gain.connect(masterGain);
        osc.start(c.currentTime);
        osc.stop(c.currentTime + duration + 0.05);
    }

    return {
        init() { getCtx(); },

        // Прыжок — короткий свист вверх
        jump() {
            playTone(300, 0.12, 'sine', 0.1, 0.005);
            const c = getCtx();
            if (!c) return;
            const osc = c.createOscillator();
            const gain = c.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(300, c.currentTime);
            osc.frequency.linearRampToValueAtTime(600, c.currentTime + 0.1);
            gain.gain.setValueAtTime(0.08, c.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.15);
            osc.connect(gain);
            gain.connect(masterGain);
            osc.start(c.currentTime);
            osc.stop(c.currentTime + 0.2);
        },

        // Приземление
        land() {
            playDrum(120, 0.1, 0.08);
        },

        // Собрал звезду — мелодичный звон
        star() {
            playTone(880, 0.12, 'sine', 0.15, 0.005);
            playTone(1320, 0.08, 'sine', 0.08, 0.01);
        },

        // Собрал луну — арпеджио
        moon() {
            playTone(660, 0.1, 'sine', 0.12, 0.005);
            setTimeout(() => playTone(880, 0.1, 'sine', 0.12, 0.005), 60);
            setTimeout(() => playTone(1100, 0.15, 'sine', 0.1, 0.005), 120);
        },

        // Собрал солнце — торжественный
        sun() {
            for (let i = 0; i < 5; i++) {
                setTimeout(() => playTone(880 + i * 180, 0.12, 'sine', 0.1, 0.005), i * 50);
            }
            setTimeout(() => playTone(2200, 0.4, 'sine', 0.12, 0.01), 280);
        },

        // Столкновение — удар + шум
        hit() {
            playDrum(60, 0.3, 0.2);
            playNoise(0.2, 0.12);
            playTone(100, 0.15, 'sawtooth', 0.1, 0.005);
        },

        // Смена фазы — барабанная дробь
        phaseChange() {
            for (let i = 0; i < 4; i++) {
                setTimeout(() => playDrum(80 + i * 10, 0.12, 0.15), i * 80);
            }
            setTimeout(() => {
                playDrum(100, 0.25, 0.2);
                playTone(400, 0.2, 'triangle', 0.08, 0.01);
            }, 350);
        },

        // Тик таймера
        tick() {
            playTone(800, 0.05, 'square', 0.06, 0.003);
        },

        // Конец игры
        gameOver() {
            playTone(523, 0.2, 'sine', 0.12, 0.01);
            setTimeout(() => playTone(392, 0.2, 'sine', 0.12, 0.01), 200);
            setTimeout(() => playTone(330, 0.4, 'sine', 0.1, 0.01), 400);
        },

        // Обратный отсчёт
        countdownTick() {
            playTone(600, 0.1, 'sine', 0.1, 0.005);
        },

        countdownGo() {
            playTone(800, 0.08, 'sine', 0.15, 0.005);
            setTimeout(() => playTone(1200, 0.15, 'sine', 0.12, 0.005), 60);
        },

        // Достигнут порог скидки
        threshold() {
            playTone(784, 0.1, 'sine', 0.15, 0.005);
            setTimeout(() => playTone(988, 0.1, 'sine', 0.15, 0.005), 80);
            setTimeout(() => playTone(1175, 0.2, 'sine', 0.12, 0.005), 160);
        },

        vibrate(ms) {
            if (navigator.vibrate) navigator.vibrate(ms || 30);
        },
    };
})();
