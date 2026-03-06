/* ========================================
   SUNSET RUN — Игровой движок Canvas
   Раннер по африканской саванне
   Параллакс-фон, персонаж, препятствия,
   бонусы, фазы сложности
   ======================================== */

const Game = (() => {
    // =====================
    //  НАСТРОЙКИ
    // =====================
    const GAME_DURATION = 30;
    const MAX_SCORE_BAR = 50;
    const GRAVITY = 0.6;
    const JUMP_FORCE = -11;
    const HIGH_JUMP_FORCE = -14.5;
    const DOUBLE_TAP_TIME = 250; // ms для двойного тапа
    const GROUND_RATIO = 0.78; // земля на 78% высоты экрана
    const PLAYER_X_RATIO = 0.18; // персонаж на 18% ширины

    // Фазы сложности
    const PHASES = [
        {
            name: 'sunset',
            startTime: 0,
            baseSpeed: 3.5,
            speedRamp: 0.08,
            obstacleInterval: 2200,
            collectibleInterval: 900,
            obstacleChance: 0.4,  // шанс спавна препятствия вместо пустоты
            moonChance: 0,
            sunChance: 0,
        },
        {
            name: 'twilight',
            startTime: 10,
            baseSpeed: 5,
            speedRamp: 0.1,
            obstacleInterval: 1600,
            collectibleInterval: 800,
            obstacleChance: 0.6,
            moonChance: 0.15,
            sunChance: 0,
        },
        {
            name: 'night',
            startTime: 20,
            baseSpeed: 6.5,
            speedRamp: 0.12,
            obstacleInterval: 1200,
            collectibleInterval: 750,
            obstacleChance: 0.75,
            moonChance: 0.1,
            sunChance: 0.05,
        },
    ];

    // Палитры для каждой фазы
    const SKY_PALETTES = [
        // Закат
        { top: '#ff6b35', mid: '#ffa726', low: '#ffe0b2', ground: '#8b6914', groundDark: '#654321', horizon: '#cc4400' },
        // Сумерки
        { top: '#2c1654', mid: '#7b1fa2', low: '#ce93d8', ground: '#4e342e', groundDark: '#3e2723', horizon: '#4a148c' },
        // Ночь
        { top: '#0a0e1a', mid: '#0d1b2a', low: '#1b2838', ground: '#1a1a2e', groundDark: '#0f0f1e', horizon: '#16213e' },
    ];

    // =====================
    //  СОСТОЯНИЕ
    // =====================
    let canvas, ctx;
    let width, height, dpr;
    let running = false;
    let score = 0;
    let timeLeft = GAME_DURATION;
    let lastTime = 0;
    let elapsed = 0;
    let animFrameId = null;
    let timerInterval = null;
    let onGameEnd = null;
    let currentPhaseIdx = 0;
    let currentPhase = PHASES[0];
    let shakeAmount = 0;
    let groundY = 0;
    let gameSpeed = 0;
    let lastThresholdReached = 0;

    // Скролл расстояние (для параллакса)
    let scrollX = 0;

    // Последний тап (для двойного)
    let lastTapTime = 0;

    // Player
    let player = null;

    // Объекты
    let obstacles = [];
    let collectibles = [];
    let particles = [];
    let effects = [];

    // Спавн таймеры
    let lastObstacleSpawn = 0;
    let lastCollectibleSpawn = 0;

    // Фон
    let bgStars = [];
    let bgClouds = [];
    let bgTrees = []; // силуэты деревьев (средний план)
    let bgFarTrees = []; // далёкие деревья
    let bgBirds = [];
    let bgSunMoon = { x: 0, y: 0 }; // небесное тело
    let skyLerp = 0; // для плавного перехода неба

    // Палитра текущая (интерполированная)
    let currentSky = null;

    // =====================
    //  ИНИЦИАЛИЗАЦИЯ
    // =====================
    function init(canvasEl) {
        canvas = canvasEl;
        ctx = canvas.getContext('2d');
        resize();
        window.addEventListener('resize', resize);
    }

    function resize() {
        dpr = window.devicePixelRatio || 1;
        width = canvas.parentElement.clientWidth;
        height = canvas.parentElement.clientHeight;
        canvas.width = width * dpr;
        canvas.height = height * dpr;
        canvas.style.width = width + 'px';
        canvas.style.height = height + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        groundY = height * GROUND_RATIO;
    }

    // =====================
    //  ИГРОК
    // =====================
    function createPlayer() {
        return {
            x: width * PLAYER_X_RATIO,
            y: groundY,
            w: 22,
            h: 40,
            vy: 0,
            onGround: true,
            jumping: false,
            // Анимация бега
            runFrame: 0,
            runTimer: 0,
            // Неуязвимость после удара
            invincible: 0,
        };
    }

    function updatePlayer(dt) {
        const p = player;

        // Гравитация
        p.vy += GRAVITY;
        p.y += p.vy;

        // Земля
        if (p.y >= groundY) {
            if (p.jumping && !p.onGround) {
                Sounds.land();
            }
            p.y = groundY;
            p.vy = 0;
            p.onGround = true;
            p.jumping = false;
        } else {
            p.onGround = false;
        }

        // Анимация бега
        if (p.onGround) {
            p.runTimer += dt;
            if (p.runTimer > 80) {
                p.runFrame = (p.runFrame + 1) % 6;
                p.runTimer = 0;
            }
        }

        // Неуязвимость
        if (p.invincible > 0) {
            p.invincible -= dt;
        }
    }

    function drawPlayer() {
        const p = player;
        ctx.save();
        ctx.translate(p.x, p.y);

        // Мерцание при неуязвимости
        if (p.invincible > 0 && Math.floor(p.invincible / 80) % 2 === 0) {
            ctx.globalAlpha = 0.4;
        }

        // Тело (силуэт бегуна)
        const bodyH = p.h;
        const bodyW = p.w;
        const headR = 7;

        // Голова
        ctx.fillStyle = '#1a1a1a';
        ctx.beginPath();
        ctx.arc(0, -bodyH + headR, headR, 0, Math.PI * 2);
        ctx.fill();

        // Торс
        ctx.strokeStyle = '#1a1a1a';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, -bodyH + headR * 2);
        ctx.lineTo(0, -bodyH * 0.4);
        ctx.stroke();

        // Руки (анимация)
        const armSwing = Math.sin((p.runFrame / 6) * Math.PI * 2) * 0.4;
        ctx.lineWidth = 3;

        // Левая рука
        ctx.beginPath();
        ctx.moveTo(0, -bodyH * 0.7);
        ctx.lineTo(-8 + armSwing * 6, -bodyH * 0.5 + armSwing * 4);
        ctx.stroke();

        // Правая рука
        ctx.beginPath();
        ctx.moveTo(0, -bodyH * 0.7);
        ctx.lineTo(8 - armSwing * 6, -bodyH * 0.5 - armSwing * 4);
        ctx.stroke();

        // Ноги (анимация бега)
        if (p.onGround) {
            const legSwing = Math.sin((p.runFrame / 6) * Math.PI * 2) * 0.5;
            ctx.lineWidth = 3.5;

            // Левая нога
            ctx.beginPath();
            ctx.moveTo(0, -bodyH * 0.4);
            const lKneeX = -3 + legSwing * 8;
            const lKneeY = -bodyH * 0.2;
            ctx.lineTo(lKneeX, lKneeY);
            ctx.lineTo(lKneeX + legSwing * 4, 0);
            ctx.stroke();

            // Правая нога
            ctx.beginPath();
            ctx.moveTo(0, -bodyH * 0.4);
            const rKneeX = 3 - legSwing * 8;
            const rKneeY = -bodyH * 0.2;
            ctx.lineTo(rKneeX, rKneeY);
            ctx.lineTo(rKneeX - legSwing * 4, 0);
            ctx.stroke();
        } else {
            // В воздухе — поджатые ноги
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.moveTo(0, -bodyH * 0.4);
            ctx.lineTo(-6, -bodyH * 0.15);
            ctx.lineTo(-2, -bodyH * 0.05);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(0, -bodyH * 0.4);
            ctx.lineTo(6, -bodyH * 0.2);
            ctx.lineTo(10, -bodyH * 0.1);
            ctx.stroke();
        }

        ctx.restore();
    }

    // =====================
    //  ПРЕПЯТСТВИЯ
    // =====================
    function createObstacle() {
        const types = ['rock', 'log'];
        const type = types[Math.floor(Math.random() * types.length)];

        let w, h;
        if (type === 'rock') {
            w = 20 + Math.random() * 18;
            h = 22 + Math.random() * 16;
        } else { // log
            w = 40 + Math.random() * 25;
            h = 14 + Math.random() * 6;
        }

        return {
            type,
            x: width + w,
            y: groundY,
            w, h,
            passed: false,
            seed: Math.floor(Math.random() * 10000),
        };
    }

    function drawObstacle(obs) {
        ctx.save();
        ctx.translate(obs.x, obs.y);

        if (obs.type === 'rock') {
            // Камень — неправильная форма
            const rng = mulberry32(obs.seed);
            ctx.fillStyle = '#3d2b1f';
            ctx.beginPath();
            const points = 7;
            for (let i = 0; i < points; i++) {
                const angle = (i / points) * Math.PI * 2;
                const r = (obs.w / 2) * (0.7 + rng() * 0.6);
                const px = Math.cos(angle) * r;
                const py = Math.sin(angle) * r * 0.7 - obs.h / 2;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fill();

            // Блик
            ctx.fillStyle = 'rgba(255,255,255,0.08)';
            ctx.beginPath();
            ctx.ellipse(-obs.w * 0.15, -obs.h * 0.6, obs.w * 0.2, obs.h * 0.15, -0.3, 0, Math.PI * 2);
            ctx.fill();
        } else {
            // Бревно
            ctx.fillStyle = '#5c3a1e';
            const logH = obs.h;
            ctx.beginPath();
            ctx.ellipse(0, -logH / 2, obs.w / 2, logH / 2, 0, 0, Math.PI * 2);
            ctx.fill();

            // Кора — линии
            ctx.strokeStyle = 'rgba(0,0,0,0.2)';
            ctx.lineWidth = 1;
            for (let i = -obs.w / 2 + 5; i < obs.w / 2 - 5; i += 6) {
                ctx.beginPath();
                ctx.moveTo(i, -logH);
                ctx.lineTo(i + 2, 0);
                ctx.stroke();
            }

            // Торец
            ctx.fillStyle = '#8b6914';
            ctx.beginPath();
            ctx.ellipse(obs.w / 2 - 2, -logH / 2, 4, logH / 2, 0, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.restore();
    }

    // =====================
    //  СОБИРАЕМЫЕ ОБЪЕКТЫ
    // =====================
    function createCollectible() {
        const roll = Math.random();
        let type, value, yOffset;

        if (roll < currentPhase.sunChance) {
            type = 'sun';
            value = 5;
            yOffset = -(100 + Math.random() * 40); // высоко
        } else if (roll < currentPhase.sunChance + currentPhase.moonChance) {
            type = 'moon';
            value = 3;
            yOffset = -(70 + Math.random() * 50); // средне-высоко
        } else {
            type = 'star';
            value = 1;
            // Звёзды — разная высота: чуть над землёй, невысоко, в прыжке
            const heights = [-12, -(20 + Math.random() * 20), -(50 + Math.random() * 30)];
            yOffset = heights[Math.floor(Math.random() * heights.length)];
        }

        return {
            type,
            x: width + 30,
            y: groundY + yOffset,
            value,
            size: type === 'sun' ? 16 : type === 'moon' ? 14 : 10,
            collected: false,
            pulsePhase: Math.random() * Math.PI * 2,
            rotation: 0,
        };
    }

    function drawCollectible(c) {
        ctx.save();
        ctx.translate(c.x, c.y);

        const pulse = 1 + Math.sin(elapsed * 0.004 + c.pulsePhase) * 0.1;
        const s = c.size * pulse;

        if (c.type === 'star') {
            // Золотая звезда
            c.rotation += 0.02;
            ctx.rotate(c.rotation);

            ctx.fillStyle = '#ffd700';
            ctx.shadowColor = '#ffd700';
            ctx.shadowBlur = 8;
            drawStarShape(ctx, 0, 0, s * 0.4, s, 5);
            ctx.fill();
            ctx.shadowBlur = 0;

            // Белый центр
            ctx.fillStyle = 'rgba(255,255,255,0.5)';
            ctx.beginPath();
            ctx.arc(0, 0, s * 0.25, 0, Math.PI * 2);
            ctx.fill();
        } else if (c.type === 'moon') {
            // Серебряный полумесяц
            ctx.fillStyle = '#e0e8f0';
            ctx.shadowColor = '#a0d0ff';
            ctx.shadowBlur = 12;
            ctx.beginPath();
            ctx.arc(0, 0, s, 0, Math.PI * 2);
            ctx.fill();
            // Вырез
            ctx.fillStyle = currentSky ? currentSky.mid : '#1b2838';
            ctx.beginPath();
            ctx.arc(s * 0.35, -s * 0.15, s * 0.75, 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowBlur = 0;
        } else if (c.type === 'sun') {
            // Яркое оранжевое солнце
            ctx.fillStyle = '#ff8c00';
            ctx.shadowColor = '#ff6b35';
            ctx.shadowBlur = 16;
            ctx.beginPath();
            ctx.arc(0, 0, s, 0, Math.PI * 2);
            ctx.fill();

            // Лучи
            ctx.strokeStyle = 'rgba(255,167,38,0.6)';
            ctx.lineWidth = 2;
            for (let i = 0; i < 8; i++) {
                const a = (i / 8) * Math.PI * 2 + elapsed * 0.002;
                ctx.beginPath();
                ctx.moveTo(Math.cos(a) * s * 1.1, Math.sin(a) * s * 1.1);
                ctx.lineTo(Math.cos(a) * s * 1.5, Math.sin(a) * s * 1.5);
                ctx.stroke();
            }
            ctx.shadowBlur = 0;

            // Белый центр
            ctx.fillStyle = 'rgba(255,255,200,0.6)';
            ctx.beginPath();
            ctx.arc(0, 0, s * 0.5, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.restore();
    }

    function drawStarShape(c, cx, cy, innerR, outerR, points) {
        c.beginPath();
        for (let i = 0; i < points * 2; i++) {
            const angle = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
            const r = i % 2 === 0 ? outerR : innerR;
            const x = cx + Math.cos(angle) * r;
            const y = cy + Math.sin(angle) * r;
            if (i === 0) c.moveTo(x, y);
            else c.lineTo(x, y);
        }
        c.closePath();
    }

    // =====================
    //  ЧАСТИЦЫ И ЭФФЕКТЫ
    // =====================
    function spawnParticles(x, y, color, count) {
        for (let i = 0; i < count; i++) {
            const angle = (Math.PI * 2 / count) * i + Math.random() * 0.5;
            const speed = 1.5 + Math.random() * 3;
            particles.push({
                x, y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 1.5,
                size: 1.5 + Math.random() * 2.5,
                color,
                life: 1,
                decay: 0.025 + Math.random() * 0.02,
                gravity: 0.06,
            });
        }
    }

    function spawnScoreText(x, y, text, isPositive) {
        effects.push({
            type: 'text',
            x, y: y - 15,
            text,
            isPositive,
            opacity: 1,
            vy: -2.5,
            scale: 1,
        });
    }

    // Пыль при беге
    function spawnRunDust() {
        if (!player.onGround || Math.random() > 0.3) return;
        particles.push({
            x: player.x - 5 + Math.random() * 4,
            y: groundY - Math.random() * 3,
            vx: -1 - Math.random() * 1.5,
            vy: -Math.random() * 1.2,
            size: 2 + Math.random() * 2,
            color: currentSky ? currentSky.ground : '#8b6914',
            life: 0.6,
            decay: 0.03,
            gravity: 0.02,
        });
    }

    function updateParticles(dt) {
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.x += p.vx;
            p.y += p.vy;
            p.vy += p.gravity;
            p.vx *= 0.98;
            p.life -= p.decay;
            p.size *= 0.98;
            if (p.life <= 0 || p.size < 0.2) particles.splice(i, 1);
        }
    }

    function updateEffects(dt) {
        for (let i = effects.length - 1; i >= 0; i--) {
            const e = effects[i];
            if (e.type === 'text') {
                e.y += e.vy;
                e.opacity -= 0.025;
                e.scale = Math.min(1.3, e.scale + 0.04);
            }
            if (e.opacity <= 0) effects.splice(i, 1);
        }
    }

    function drawParticles() {
        for (const p of particles) {
            ctx.save();
            ctx.globalAlpha = Math.max(0, p.life);
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
    }

    function drawEffects() {
        for (const e of effects) {
            ctx.save();
            ctx.globalAlpha = Math.max(0, e.opacity);
            if (e.type === 'text') {
                ctx.font = `bold ${16 * e.scale}px Comfortaa, sans-serif`;
                ctx.textAlign = 'center';
                ctx.fillStyle = e.isPositive ? '#ffd700' : '#ff5555';
                ctx.strokeStyle = 'rgba(0,0,0,0.6)';
                ctx.lineWidth = 2;
                ctx.strokeText(e.text, e.x, e.y);
                ctx.fillText(e.text, e.x, e.y);
            }
            ctx.restore();
        }
    }

    // =====================
    //  ФОН — ПАРАЛЛАКС
    // =====================
    function initBackground() {
        // Звёзды (видны на фазах 2-3)
        bgStars = [];
        for (let i = 0; i < 80; i++) {
            bgStars.push({
                x: Math.random() * width,
                y: Math.random() * groundY * 0.7,
                size: Math.random() * 2 + 0.3,
                twinkle: Math.random() * Math.PI * 2,
                brightness: 0.2 + Math.random() * 0.6,
            });
        }

        // Облака
        bgClouds = [];
        for (let i = 0; i < 5; i++) {
            bgClouds.push({
                x: Math.random() * width * 2,
                y: 20 + Math.random() * groundY * 0.3,
                w: 60 + Math.random() * 80,
                h: 15 + Math.random() * 15,
                speed: 0.2 + Math.random() * 0.2,
            });
        }

        // Далёкие деревья (силуэты)
        bgFarTrees = [];
        for (let i = 0; i < 12; i++) {
            bgFarTrees.push({
                x: i * (width / 5) + Math.random() * (width / 5),
                type: Math.random() < 0.4 ? 'baobab' : 'acacia',
                h: 30 + Math.random() * 30,
                seed: Math.floor(Math.random() * 10000),
            });
        }

        // Ближние деревья (средний план)
        bgTrees = [];
        for (let i = 0; i < 8; i++) {
            bgTrees.push({
                x: i * (width / 3) + Math.random() * (width / 3),
                type: Math.random() < 0.3 ? 'baobab' : 'acacia',
                h: 50 + Math.random() * 40,
                seed: Math.floor(Math.random() * 10000),
            });
        }

        // Птицы
        bgBirds = [];
        for (let i = 0; i < 4; i++) {
            bgBirds.push({
                x: Math.random() * width,
                y: 30 + Math.random() * groundY * 0.3,
                speed: 0.5 + Math.random() * 0.5,
                wingPhase: Math.random() * Math.PI * 2,
            });
        }

        // Солнце/луна
        bgSunMoon = {
            x: width * 0.75,
            y: groundY * 0.25,
        };

        currentSky = { ...SKY_PALETTES[0] };
    }

    function parseColor(c) {
        if (c.startsWith('#')) {
            return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
        }
        const m = c.match(/(\d+)/g);
        if (m && m.length >= 3) return [+m[0], +m[1], +m[2]];
        return [0, 0, 0];
    }

    function lerpColor(a, b, t) {
        const [ar, ag, ab] = parseColor(a);
        const [br, bg2, bb] = parseColor(b);
        const r = Math.round(ar + (br - ar) * t);
        const g = Math.round(ag + (bg2 - ag) * t);
        const bl = Math.round(ab + (bb - ab) * t);
        return `rgb(${r},${g},${bl})`;
    }

    function updateSkyPalette() {
        const gameTime = GAME_DURATION - timeLeft;
        let fromIdx = 0;
        let toIdx = 0;
        let t = 0;

        if (gameTime < 10) {
            fromIdx = 0; toIdx = 1; t = gameTime / 10;
        } else if (gameTime < 20) {
            fromIdx = 1; toIdx = 2; t = (gameTime - 10) / 10;
        } else {
            fromIdx = 2; toIdx = 2; t = 0;
        }

        const from = SKY_PALETTES[fromIdx];
        const to = SKY_PALETTES[toIdx];

        currentSky = {
            top: lerpColor(from.top, to.top, t),
            mid: lerpColor(from.mid, to.mid, t),
            low: lerpColor(from.low, to.low, t),
            ground: lerpColor(from.ground, to.ground, t),
            groundDark: lerpColor(from.groundDark, to.groundDark, t),
            horizon: lerpColor(from.horizon, to.horizon, t),
        };
    }

    function drawBackground() {
        const sky = currentSky;
        const t = elapsed * 0.001;

        // Небо — градиент
        const skyGrad = ctx.createLinearGradient(0, 0, 0, groundY);
        skyGrad.addColorStop(0, sky.top);
        skyGrad.addColorStop(0.5, sky.mid);
        skyGrad.addColorStop(0.85, sky.low);
        skyGrad.addColorStop(1, sky.horizon);
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, width, groundY);

        // Солнце/Луна (в небе)
        const gameTime = GAME_DURATION - timeLeft;
        const celestialY = bgSunMoon.y + Math.sin(t * 0.3) * 5;

        if (gameTime < 15) {
            // Солнце (закат)
            const sunOpacity = Math.max(0, 1 - gameTime / 15);
            ctx.save();
            ctx.globalAlpha = sunOpacity;
            const sunR = 30;
            const sunGrad = ctx.createRadialGradient(bgSunMoon.x, celestialY, sunR * 0.3, bgSunMoon.x, celestialY, sunR * 2.5);
            sunGrad.addColorStop(0, '#fff5cc');
            sunGrad.addColorStop(0.2, '#ffd700');
            sunGrad.addColorStop(0.5, 'rgba(255,107,53,0.4)');
            sunGrad.addColorStop(1, 'rgba(255,107,53,0)');
            ctx.fillStyle = sunGrad;
            ctx.beginPath();
            ctx.arc(bgSunMoon.x, celestialY, sunR * 2.5, 0, Math.PI * 2);
            ctx.fill();
            // Ядро
            ctx.fillStyle = '#fff5e0';
            ctx.beginPath();
            ctx.arc(bgSunMoon.x, celestialY, sunR, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        if (gameTime > 10) {
            // Луна (ночь)
            const moonOpacity = Math.min(1, (gameTime - 10) / 10);
            ctx.save();
            ctx.globalAlpha = moonOpacity;
            const moonR = 20;
            const moonX = width * 0.3;
            const moonY = groundY * 0.2 + Math.sin(t * 0.2) * 3;
            ctx.fillStyle = '#e8e4d8';
            ctx.shadowColor = '#a0d0ff';
            ctx.shadowBlur = 20;
            ctx.beginPath();
            ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
            ctx.fill();
            // Кратеры
            ctx.shadowBlur = 0;
            ctx.fillStyle = 'rgba(0,0,0,0.05)';
            ctx.beginPath();
            ctx.arc(moonX - 5, moonY - 3, 4, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(moonX + 6, moonY + 4, 3, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        // Звёзды (видны от фазы 2)
        if (gameTime > 8) {
            const starOpacity = Math.min(1, (gameTime - 8) / 8);
            for (const s of bgStars) {
                const tw = s.brightness * (0.5 + Math.sin(t * 2 + s.twinkle) * 0.5);
                ctx.save();
                ctx.globalAlpha = tw * starOpacity;
                ctx.fillStyle = '#e8e0d0';
                ctx.beginPath();
                ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
        }

        // Облака (слой 0.15x)
        const cloudAlpha = gameTime < 20 ? Math.max(0.05, 0.3 - gameTime * 0.012) : 0.05;
        for (const c of bgClouds) {
            c.x -= c.speed * (gameSpeed * 0.15);
            if (c.x + c.w < -20) c.x = width + c.w + Math.random() * 100;
            ctx.save();
            ctx.globalAlpha = cloudAlpha;
            ctx.fillStyle = gameTime < 15 ? 'rgba(255,200,150,0.6)' : 'rgba(200,200,220,0.3)';
            ctx.beginPath();
            ctx.ellipse(c.x, c.y, c.w / 2, c.h / 2, 0, 0, Math.PI * 2);
            ctx.fill();
            // Второй шарик
            ctx.beginPath();
            ctx.ellipse(c.x + c.w * 0.3, c.y - c.h * 0.2, c.w * 0.35, c.h * 0.4, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        // Далёкие деревья (силуэты, слой 0.3x)
        const farTreeColor = lerpColor(sky.horizon, '#000000', 0.5);
        const farSpan = width * 1.5 + 100;
        for (const tree of bgFarTrees) {
            const raw = tree.x - scrollX * 0.3;
            const tx = ((raw % farSpan) + farSpan) % farSpan - 50;
            drawTreeSilhouette(tx, groundY, tree.h, tree.type, farTreeColor, 0.25);
        }

        // Ближние деревья (слой 0.6x)
        const nearTreeColor = lerpColor(sky.horizon, '#000000', 0.7);
        const nearSpan = width * 1.2 + 100;
        for (const tree of bgTrees) {
            const raw = tree.x - scrollX * 0.6;
            const tx = ((raw % nearSpan) + nearSpan) % nearSpan - 50;
            drawTreeSilhouette(tx, groundY, tree.h, tree.type, nearTreeColor, 0.4);
        }

        // Птицы
        for (const b of bgBirds) {
            b.x -= b.speed * gameSpeed * 0.3;
            if (b.x < -20) { b.x = width + 20 + Math.random() * 100; b.y = 30 + Math.random() * groundY * 0.3; }
            b.wingPhase += 0.08;
            const wingY = Math.sin(b.wingPhase) * 4;
            ctx.save();
            ctx.strokeStyle = nearTreeColor;
            ctx.lineWidth = 1.5;
            ctx.globalAlpha = 0.4;
            ctx.beginPath();
            ctx.moveTo(b.x - 6, b.y + wingY);
            ctx.quadraticCurveTo(b.x, b.y - 2, b.x + 6, b.y + wingY);
            ctx.stroke();
            ctx.restore();
        }

        // Линия горизонта (горы)
        ctx.fillStyle = sky.groundDark;
        ctx.beginPath();
        ctx.moveTo(0, groundY);
        for (let x = 0; x <= width; x += 40) {
            const hillY = groundY - 8 - Math.sin((x + scrollX * 0.4) * 0.008) * 12 - Math.sin((x + scrollX * 0.4) * 0.02) * 4;
            ctx.lineTo(x, hillY);
        }
        ctx.lineTo(width, height);
        ctx.lineTo(0, height);
        ctx.closePath();
        ctx.fill();

        // Земля
        const grdGrad = ctx.createLinearGradient(0, groundY, 0, height);
        grdGrad.addColorStop(0, sky.ground);
        grdGrad.addColorStop(1, sky.groundDark);
        ctx.fillStyle = grdGrad;
        ctx.fillRect(0, groundY, width, height - groundY);

        // Травинки (на земле)
        ctx.strokeStyle = lerpColor(sky.ground, '#558844', 0.3);
        ctx.lineWidth = 1;
        for (let x = 0; x < width; x += 12) {
            const gx = (x + scrollX * 1) % width;
            const grassH = 4 + Math.sin(gx * 0.3 + t) * 2;
            ctx.beginPath();
            ctx.moveTo(gx, groundY);
            ctx.lineTo(gx + Math.sin(t + gx * 0.1) * 2, groundY - grassH);
            ctx.stroke();
        }
    }

    function drawTreeSilhouette(x, baseY, h, type, color, alpha) {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = color;

        if (type === 'baobab') {
            // Толстый ствол
            const trunkW = h * 0.25;
            ctx.fillRect(x - trunkW / 2, baseY - h * 0.7, trunkW, h * 0.7);
            // Крона — плоская сверху
            ctx.beginPath();
            ctx.ellipse(x, baseY - h * 0.75, h * 0.4, h * 0.3, 0, 0, Math.PI * 2);
            ctx.fill();
        } else {
            // Акация — тонкий ствол, плоская крона
            ctx.fillRect(x - 2, baseY - h * 0.6, 4, h * 0.6);
            // Плоская крона
            ctx.beginPath();
            ctx.ellipse(x, baseY - h * 0.7, h * 0.5, h * 0.15, 0, 0, Math.PI * 2);
            ctx.fill();
            // Вторая часть кроны
            ctx.beginPath();
            ctx.ellipse(x + h * 0.15, baseY - h * 0.78, h * 0.35, h * 0.12, 0.2, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.restore();
    }

    // =====================
    //  КОЛЛИЗИИ
    // =====================
    function checkCollisions() {
        const p = player;
        const px = p.x - p.w / 2;
        const py = p.y - p.h;
        const pw = p.w;
        const ph = p.h;

        // Препятствия
        if (p.invincible <= 0) {
            for (const obs of obstacles) {
                if (obs.passed) continue;
                const ox = obs.x - obs.w / 2;
                const oy = obs.y - obs.h;
                const ow = obs.w;
                const oh = obs.h;

                // AABB
                if (px < ox + ow && px + pw > ox && py < oy + oh && py + ph > oy) {
                    // Столкновение!
                    const penalty = obs.type === 'rock' ? 2 : 2;
                    score = Math.max(0, score - penalty);
                    obs.passed = true;
                    p.invincible = 1500; // 1.5 сек неуязвимости

                    spawnParticles(obs.x, obs.y - obs.h / 2, '#ff4444', 12);
                    spawnScoreText(obs.x, obs.y - obs.h, '-' + penalty, false);
                    Sounds.hit();
                    Sounds.vibrate(150);
                    shakeAmount = 10;

                    updateHUD();
                    break;
                }
            }
        }

        // Собираемые объекты
        for (const c of collectibles) {
            if (c.collected) continue;
            const dx = p.x - c.x;
            const dy = (p.y - p.h / 2) - c.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            const hitRadius = c.size + p.w / 2;

            if (dist < hitRadius) {
                c.collected = true;
                score += c.value;

                spawnScoreText(c.x, c.y, '+' + c.value, true);

                if (c.type === 'sun') {
                    spawnParticles(c.x, c.y, '#ff8c00', 16);
                    Sounds.sun();
                    Sounds.vibrate(80);
                } else if (c.type === 'moon') {
                    spawnParticles(c.x, c.y, '#a0d0ff', 12);
                    Sounds.moon();
                    Sounds.vibrate(50);
                } else {
                    spawnParticles(c.x, c.y, '#ffd700', 8);
                    Sounds.star();
                    Sounds.vibrate(20);
                }

                updateHUD();

                // Проверка порога скидки
                checkThreshold();
            }
        }
    }

    function checkThreshold() {
        const tiers = [
            { score: 40, level: 5 },
            { score: 30, level: 4 },
            { score: 20, level: 3 },
            { score: 10, level: 2 },
        ];
        let currentTier = 1;
        for (const t of tiers) {
            if (score >= t.score) { currentTier = t.level; break; }
        }
        if (currentTier > lastThresholdReached) {
            lastThresholdReached = currentTier;
            if (currentTier > 1) {
                Sounds.threshold();
            }
        }
    }

    // =====================
    //  ОБНОВЛЕНИЕ ФАЗЫ
    // =====================
    function updatePhase() {
        const gameTime = GAME_DURATION - timeLeft;
        let newIdx = 0;
        for (let i = PHASES.length - 1; i >= 0; i--) {
            if (gameTime >= PHASES[i].startTime) { newIdx = i; break; }
        }
        if (newIdx !== currentPhaseIdx) {
            const oldIdx = currentPhaseIdx;
            currentPhaseIdx = newIdx;
            currentPhase = PHASES[newIdx];
            if (newIdx > oldIdx) Sounds.phaseChange();
        }

        // Скорость нарастает внутри фазы
        const phaseTime = gameTime - currentPhase.startTime;
        gameSpeed = currentPhase.baseSpeed + phaseTime * currentPhase.speedRamp;
    }

    // =====================
    //  ОБРАБОТКА ВВОДА
    // =====================
    function handleJump() {
        if (!running) return;

        const now = Date.now();
        const isDoubleTap = (now - lastTapTime) < DOUBLE_TAP_TIME;
        lastTapTime = now;

        if (player.onGround) {
            player.vy = isDoubleTap ? HIGH_JUMP_FORCE : JUMP_FORCE;
            player.jumping = true;
            Sounds.jump();
        }
    }

    function onTouchStart(e) {
        e.preventDefault();
        handleJump();
    }

    function onClick(e) {
        handleJump();
    }

    function onKeyDown(e) {
        if (e.code === 'Space' || e.code === 'ArrowUp') {
            e.preventDefault();
            handleJump();
        }
    }

    // =====================
    //  GAME LOOP
    // =====================
    function gameLoop(timestamp) {
        if (!running) return;

        if (!lastTime) lastTime = timestamp;
        const delta = Math.min(timestamp - lastTime, 50); // cap delta
        lastTime = timestamp;
        elapsed += delta;

        updatePhase();
        updateSkyPalette();

        // Обновление скролла
        scrollX += gameSpeed;

        // Спавн объектов
        if (elapsed - lastObstacleSpawn > currentPhase.obstacleInterval) {
            if (Math.random() < currentPhase.obstacleChance) {
                obstacles.push(createObstacle());
            }
            lastObstacleSpawn = elapsed;
        }

        if (elapsed - lastCollectibleSpawn > currentPhase.collectibleInterval) {
            collectibles.push(createCollectible());
            lastCollectibleSpawn = elapsed;
        }

        // Обновление игрока
        updatePlayer(delta);
        spawnRunDust();

        // Обновление объектов
        for (let i = obstacles.length - 1; i >= 0; i--) {
            obstacles[i].x -= gameSpeed;
            if (obstacles[i].x < -60) obstacles.splice(i, 1);
        }

        for (let i = collectibles.length - 1; i >= 0; i--) {
            collectibles[i].x -= gameSpeed;
            if (collectibles[i].collected) {
                collectibles[i].size *= 0.85;
                if (collectibles[i].size < 1) collectibles.splice(i, 1);
                continue;
            }
            if (collectibles[i].x < -40) collectibles.splice(i, 1);
        }

        // Коллизии
        checkCollisions();

        // Частицы и эффекты
        updateParticles(delta);
        updateEffects(delta);

        // Screen shake decay
        if (shakeAmount > 0) shakeAmount *= 0.88;
        if (shakeAmount < 0.1) shakeAmount = 0;

        render();

        animFrameId = requestAnimationFrame(gameLoop);
    }

    function render() {
        ctx.save();

        // Screen shake
        if (shakeAmount > 0) {
            const sx = (Math.random() - 0.5) * shakeAmount * 2;
            const sy = (Math.random() - 0.5) * shakeAmount * 2;
            ctx.translate(sx, sy);
        }

        ctx.clearRect(-10, -10, width + 20, height + 20);

        // Фон
        drawBackground();

        // Препятствия
        for (const obs of obstacles) {
            if (!obs.passed) drawObstacle(obs);
        }

        // Собираемые объекты
        for (const c of collectibles) {
            if (!c.collected || c.size > 1) drawCollectible(c);
        }

        // Игрок
        drawPlayer();

        // Частицы
        drawParticles();

        // Эффекты
        drawEffects();

        ctx.restore();
    }

    // =====================
    //  HUD
    // =====================
    function updateHUD() {
        const scoreEl = document.getElementById('hud-score');
        const timerEl = document.getElementById('hud-timer');
        const bestEl = document.getElementById('hud-best');
        const fillEl = document.getElementById('progress-fill');

        if (scoreEl) scoreEl.textContent = score;
        if (timerEl) {
            timerEl.textContent = Math.ceil(timeLeft);
            if (timeLeft <= 10) timerEl.classList.add('warning');
            else timerEl.classList.remove('warning');
        }
        if (bestEl) bestEl.textContent = Prizes.getBestScore();
        if (fillEl) {
            const pct = Math.min(100, (score / MAX_SCORE_BAR) * 100);
            fillEl.style.height = pct + '%';
        }
        updateProgressMarks();
    }

    function updateProgressMarks() {
        const marks = { 'mark-silver': 10, 'mark-gold': 20, 'mark-platinum': 30, 'mark-diamond': 40 };
        for (const [id, threshold] of Object.entries(marks)) {
            const el = document.getElementById(id);
            if (el) el.classList.toggle('reached', score >= threshold);
        }
    }

    function positionProgressMarks() {
        const container = document.querySelector('.game-progress');
        if (!container) return;
        const progressBar = container.querySelector('.progress-bar-vertical');
        if (!progressBar) return;
        const barRect = progressBar.getBoundingClientRect();
        const containerRect = container.getBoundingClientRect();
        const barHeight = barRect.height;
        const barTop = barRect.top - containerRect.top;
        const marks = { 'mark-silver': 10, 'mark-gold': 20, 'mark-platinum': 30, 'mark-diamond': 40 };
        for (const [id, threshold] of Object.entries(marks)) {
            const el = document.getElementById(id);
            if (el) {
                const pct = Math.min(1, threshold / MAX_SCORE_BAR);
                el.style.top = (barTop + barHeight * (1 - pct)) + 'px';
            }
        }
    }

    // =====================
    //  ТАЙМЕР
    // =====================
    function startTimer() {
        let timerTicks = 0;
        timerInterval = setInterval(() => {
            timerTicks++;
            timeLeft = GAME_DURATION - timerTicks * 0.1;
            if (timeLeft <= 0) {
                timeLeft = 0;
                endGame();
            }
            // Тик каждую целую секунду в последние 5 сек
            if (timeLeft <= 5 && timeLeft > 0) {
                const rounded = Math.round(timeLeft * 10) / 10;
                if (rounded === Math.ceil(rounded)) Sounds.tick();
            }
            updateHUD();
        }, 100);
    }

    // =====================
    //  СТАРТ / СТОП
    // =====================
    function start(callback) {
        onGameEnd = callback;
        score = 0;
        timeLeft = GAME_DURATION;
        lastTime = 0;
        elapsed = 0;
        lastObstacleSpawn = 0;
        lastCollectibleSpawn = 0;
        obstacles = [];
        collectibles = [];
        particles = [];
        effects = [];
        currentPhaseIdx = 0;
        currentPhase = PHASES[0];
        shakeAmount = 0;
        lastThresholdReached = 0;
        scrollX = 0;
        gameSpeed = PHASES[0].baseSpeed;
        lastTapTime = 0;
        running = false;

        resize();
        groundY = height * GROUND_RATIO;
        player = createPlayer();
        initBackground();
        updateHUD();
        positionProgressMarks();

        canvas.addEventListener('touchstart', onTouchStart, { passive: false });
        canvas.addEventListener('click', onClick);
        document.addEventListener('keydown', onKeyDown);

        Sounds.init();

        countdown(() => {
            running = true;
            startTimer();
            animFrameId = requestAnimationFrame(gameLoop);
        });
    }

    function countdown(onDone) {
        const overlay = document.createElement('div');
        overlay.className = 'countdown-overlay';
        document.getElementById('screen-game').appendChild(overlay);

        let count = 3;
        function tick() {
            if (count === 0) {
                overlay.innerHTML = '<span class="countdown-number go">Беги!</span>';
                Sounds.countdownGo();
                setTimeout(() => { overlay.remove(); onDone(); }, 600);
                return;
            }
            overlay.innerHTML = `<span class="countdown-number">${count}</span>`;
            Sounds.countdownTick();
            count--;
            setTimeout(tick, 800);
        }
        tick();
    }

    function endGame() {
        running = false;
        if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
        if (animFrameId) { cancelAnimationFrame(animFrameId); animFrameId = null; }
        canvas.removeEventListener('touchstart', onTouchStart, { passive: false });
        canvas.removeEventListener('click', onClick);
        document.removeEventListener('keydown', onKeyDown);

        Sounds.gameOver();

        const result = Prizes.recordAttempt(score);

        setTimeout(() => {
            if (onGameEnd) onGameEnd(result);
        }, 600);
    }

    function destroy() {
        running = false;
        if (timerInterval) clearInterval(timerInterval);
        if (animFrameId) cancelAnimationFrame(animFrameId);
        canvas.removeEventListener('touchstart', onTouchStart, { passive: false });
        canvas.removeEventListener('click', onClick);
        document.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('resize', resize);
    }

    // PRNG
    function mulberry32(a) {
        return function() {
            let t = a += 0x6D2B79F5;
            t = Math.imul(t ^ t >>> 15, t | 1);
            t ^= t + Math.imul(t ^ t >>> 7, t | 61);
            return ((t ^ t >>> 14) >>> 0) / 4294967296;
        };
    }

    return {
        init,
        start,
        destroy,
        getScore() { return score; },
    };
})();
