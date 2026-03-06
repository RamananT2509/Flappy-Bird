/* ─────────────────────────────────────────────────────────
   FLAPPY BIRD – NEON EDITION  |  game.js
   Full game engine: physics, rendering, pipes, score, SFX
   ───────────────────────────────────────────────────────── */

(function () {
    "use strict";

    /* ══════════════════════════════════════════════════
       DOM REFERENCES
    ══════════════════════════════════════════════════ */
    const canvas = document.getElementById("gameCanvas");
    const ctx = canvas.getContext("2d");
    const startScreen = document.getElementById("start-screen");
    const gameoverScreen = document.getElementById("gameover-screen");
    const pausedScreen = document.getElementById("paused-screen");
    const hud = document.getElementById("hud");
    const hudScore = document.getElementById("hud-score");
    const finalScore = document.getElementById("final-score");
    const finalBest = document.getElementById("final-best");
    const bestDisplay = document.getElementById("best-score-display");
    const newRecordBadge = document.getElementById("new-record-badge");

    const startBtn = document.getElementById("start-btn");
    const restartBtn = document.getElementById("restart-btn");
    const menuBtn = document.getElementById("menu-btn");
    const pauseBtn = document.getElementById("pause-btn");
    const resumeBtn = document.getElementById("resume-btn");
    const quitBtn = document.getElementById("quit-btn");

    /* ══════════════════════════════════════════════════
       CANVAS SIZING – responsive, capped at 480×640
    ══════════════════════════════════════════════════ */
    const BASE_W = 480;
    const BASE_H = 640;

    function resizeCanvas() {
        const maxW = Math.min(window.innerWidth * 0.96, BASE_W);
        const maxH = Math.min(window.innerHeight * 0.96, BASE_H);
        const ratio = BASE_W / BASE_H;
        let w, h;
        if (maxW / maxH > ratio) { h = maxH; w = h * ratio; }
        else { w = maxW; h = w / ratio; }
        canvas.width = BASE_W;
        canvas.height = BASE_H;
        canvas.style.width = w + "px";
        canvas.style.height = h + "px";
    }
    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);

    /* ══════════════════════════════════════════════════
       CONSTANTS
    ══════════════════════════════════════════════════ */
    const W = BASE_W, H = BASE_H;

    const GRAVITY = 0.45;
    const JUMP_FORCE = -8.5;
    const PIPE_SPEED = 3.2;
    const PIPE_GAP = 165;      // gap between top/bottom pipe
    const PIPE_WIDTH = 70;
    const PIPE_INTERVAL = 1600;     // ms between pipe spawns
    const GROUND_H = 80;

    const BIRD_X = 120;
    const BIRD_RADIUS = 18;

    /* ══════════════════════════════════════════════════
       STATE
    ══════════════════════════════════════════════════ */
    let state = "start";   // start | playing | paused | dead
    let score = 0;
    let bestScore = parseInt(localStorage.getItem("flappy_best") || "0");
    let animId = null;
    let lastTime = 0;
    let pipeTimer = 0;

    let bird = {};
    let pipes = [];
    let particles = [];
    let stars = [];
    let groundOffset = 0;
    let flash = 0;          // white flash on hit

    /* ══════════════════════════════════════════════════
       STAR FIELD (background)
    ══════════════════════════════════════════════════ */
    function initStars() {
        stars = [];
        for (let i = 0; i < 80; i++) {
            stars.push({
                x: Math.random() * W,
                y: Math.random() * (H - GROUND_H),
                r: Math.random() * 1.5 + 0.3,
                alpha: Math.random() * 0.6 + 0.2,
                speed: Math.random() * 0.3 + 0.05,
                twinkle: Math.random() * Math.PI * 2,
            });
        }
    }

    /* ══════════════════════════════════════════════════
       BIRD INIT
    ══════════════════════════════════════════════════ */
    function resetBird() {
        bird = {
            x: BIRD_X,
            y: H / 2 - 50,
            vy: 0,
            angle: 0,
            alive: true,
            wingPhase: 0,
            trail: [],
        };
    }

    /* ══════════════════════════════════════════════════
       PIPE FACTORY
    ══════════════════════════════════════════════════ */
    function spawnPipe() {
        const minTop = 80;
        const maxTop = H - GROUND_H - PIPE_GAP - 80;
        const topH = Math.random() * (maxTop - minTop) + minTop;
        pipes.push({
            x: W + PIPE_WIDTH,
            topH,
            bottomY: topH + PIPE_GAP,
            scored: false,
            hue: Math.random() * 60 + 140,  // cyan-green range
        });
    }

    /* ══════════════════════════════════════════════════
       PARTICLES
    ══════════════════════════════════════════════════ */
    function spawnExplosion(x, y) {
        const colors = ["#00f5ff", "#ff2d78", "#ffe600", "#39ff14", "#bf5af2", "#ffffff"];
        for (let i = 0; i < 28; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = Math.random() * 7 + 2;
            particles.push({
                x, y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 2,
                life: 1,
                decay: Math.random() * 0.025 + 0.015,
                r: Math.random() * 5 + 2,
                color: colors[Math.floor(Math.random() * colors.length)],
            });
        }
    }

    function spawnScoreParticles(x, y) {
        for (let i = 0; i < 12; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = Math.random() * 4 + 1;
            particles.push({
                x, y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 3,
                life: 1,
                decay: Math.random() * 0.03 + 0.02,
                r: Math.random() * 3 + 1.5,
                color: "#00f5ff",
            });
        }
    }

    /* ══════════════════════════════════════════════════
       INPUT – jump / flap
    ══════════════════════════════════════════════════ */
    function jump() {
        if (state === "dead") return;
        if (state === "paused") return;
        if (state === "start") {
            beginGame();
            return;
        }
        if (state === "playing" && bird.alive) {
            bird.vy = JUMP_FORCE;
            bird.wingPhase += Math.PI;  // trigger wing flap visual
        }
    }

    document.addEventListener("keydown", (e) => {
        if (e.code === "Space" || e.code === "ArrowUp") {
            e.preventDefault();
            jump();
        }
        if (e.code === "Escape") {
            if (state === "playing") togglePause();
        }
    });
    canvas.addEventListener("pointerdown", (e) => { e.preventDefault(); jump(); });
    document.addEventListener("touchstart", (e) => {
        // prevent double-fire with pointerdown
        if (e.target === canvas) return;
        jump();
    }, { passive: true });

    /* ══════════════════════════════════════════════════
       PAUSE
    ══════════════════════════════════════════════════ */
    pauseBtn.addEventListener("click", togglePause);
    resumeBtn.addEventListener("click", togglePause);
    quitBtn.addEventListener("click", () => {
        state = "start";
        showScreen("start");
        cancelAnimationFrame(animId);
    });
    function togglePause() {
        if (state === "playing") {
            state = "paused";
            showScreen("paused");
        } else if (state === "paused") {
            state = "playing";
            showScreen("game");
            lastTime = performance.now();
            animId = requestAnimationFrame(loop);
        }
    }

    /* ══════════════════════════════════════════════════
       SCREEN MANAGEMENT
    ══════════════════════════════════════════════════ */
    function showScreen(which) {
        [startScreen, gameoverScreen, pausedScreen, hud].forEach(el => {
            el.classList.remove("active");
            if (el === hud) el.classList.add("hidden");
        });
        if (which === "start") { startScreen.classList.add("active"); }
        if (which === "gameover") { gameoverScreen.classList.add("active"); }
        if (which === "paused") { pausedScreen.classList.add("active"); }
        if (which === "game") { hud.classList.remove("hidden"); }
    }

    /* ══════════════════════════════════════════════════
       GAME FLOW
    ══════════════════════════════════════════════════ */
    function beginGame() {
        score = 0;
        pipes = [];
        particles = [];
        pipeTimer = 0;
        groundOffset = 0;
        flash = 0;
        resetBird();
        initStars();
        state = "playing";
        showScreen("game");
        updateHUD();
        lastTime = performance.now();
        cancelAnimationFrame(animId);
        animId = requestAnimationFrame(loop);
    }

    function gameOver() {
        state = "dead";
        bird.alive = false;
        spawnExplosion(bird.x, bird.y);
        flash = 1;

        const isNew = score > bestScore;
        if (isNew) {
            bestScore = score;
            localStorage.setItem("flappy_best", bestScore);
        }

        // Show game over after short delay for explosion to show
        setTimeout(() => {
            finalScore.textContent = score;
            finalBest.textContent = bestScore;
            newRecordBadge.classList.toggle("hidden", !isNew);
            bestDisplay.textContent = "BEST: " + bestScore;
            showScreen("gameover");
        }, 900);
    }

    function updateHUD() {
        hudScore.textContent = score;
    }

    /* ── BUTTON HANDLERS ──────────────────────────── */
    startBtn.addEventListener("click", () => beginGame());
    restartBtn.addEventListener("click", () => beginGame());
    menuBtn.addEventListener("click", () => {
        cancelAnimationFrame(animId);
        showScreen("start");
        state = "start";
    });

    /* ══════════════════════════════════════════════════
       COLLISION
    ══════════════════════════════════════════════════ */
    function checkCollision() {
        const bx = bird.x, by = bird.y, br = BIRD_RADIUS - 3;

        // Ground / ceiling
        if (by + br >= H - GROUND_H || by - br <= 0) return true;

        // Pipes
        for (const p of pipes) {
            const pLeft = p.x;
            const pRight = p.x + PIPE_WIDTH;
            if (bx + br > pLeft && bx - br < pRight) {
                if (by - br < p.topH || by + br > p.bottomY) return true;
            }
        }
        return false;
    }

    /* ══════════════════════════════════════════════════
       MAIN LOOP
    ══════════════════════════════════════════════════ */
    function loop(ts) {
        const dt = Math.min(ts - lastTime, 50);  // cap dt to avoid spiral
        lastTime = ts;

        update(dt);
        draw();

        if (state === "playing" || state === "dead") {
            animId = requestAnimationFrame(loop);
        }
    }

    /* ══════════════════════════════════════════════════
       UPDATE
    ══════════════════════════════════════════════════ */
    function update(dt) {
        const speed = dt / 16.67;  // normalise to 60fps

        // Flash decay
        if (flash > 0) flash = Math.max(0, flash - 0.04 * speed);

        // Stars parallax
        for (const s of stars) {
            if (state === "playing") s.x -= s.speed * speed;
            if (s.x < -2) s.x = W + 2;
            s.twinkle += 0.03 * speed;
        }

        // Ground scroll
        if (state === "playing") groundOffset = (groundOffset + PIPE_SPEED * speed) % 40;

        // Bird physics
        if (state === "playing" && bird.alive) {
            bird.vy += GRAVITY * speed;
            bird.y += bird.vy * speed;
            bird.angle = Math.max(-28, Math.min(80, bird.vy * 4.5));
            bird.wingPhase += 0.25 * speed;

            // Trail
            bird.trail.push({ x: bird.x, y: bird.y, r: BIRD_RADIUS });
            if (bird.trail.length > 8) bird.trail.shift();

            // Collision
            if (checkCollision()) { gameOver(); return; }
        }

        // Particles
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.x += p.vx * speed;
            p.y += p.vy * speed;
            p.vy += 0.18 * speed;
            p.life -= p.decay * speed;
            if (p.life <= 0) particles.splice(i, 1);
        }

        if (state !== "playing") return;

        // Pipes
        pipeTimer += dt;
        if (pipeTimer >= PIPE_INTERVAL) {
            pipeTimer = 0;
            spawnPipe();
        }

        for (let i = pipes.length - 1; i >= 0; i--) {
            const p = pipes[i];
            p.x -= PIPE_SPEED * speed;

            // Score
            if (!p.scored && p.x + PIPE_WIDTH < bird.x) {
                p.scored = true;
                score++;
                updateHUD();
                spawnScoreParticles(bird.x + 30, bird.y - 20);
            }

            if (p.x + PIPE_WIDTH < -10) pipes.splice(i, 1);
        }
    }

    /* ══════════════════════════════════════════════════
       DRAW
    ══════════════════════════════════════════════════ */
    function draw() {
        ctx.clearRect(0, 0, W, H);

        drawBackground();
        drawStars();
        drawPipes();
        drawGround();
        drawBirdTrail();
        if (bird.y !== undefined && !(state === "dead" && flash === 0 && bird.y > H)) {
            drawBird();
        }
        drawParticles();
        drawFlash();
    }

    /* ── BACKGROUND ───────────────────────────────── */
    function drawBackground() {
        const grad = ctx.createLinearGradient(0, 0, 0, H - GROUND_H);
        grad.addColorStop(0, "#060d25");
        grad.addColorStop(0.4, "#0a1535");
        grad.addColorStop(0.75, "#071830");
        grad.addColorStop(1, "#040e20");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H - GROUND_H);

        // Subtle nebula glows
        const glow1 = ctx.createRadialGradient(W * 0.2, H * 0.25, 0, W * 0.2, H * 0.25, 180);
        glow1.addColorStop(0, "rgba(0,100,255,0.07)");
        glow1.addColorStop(1, "transparent");
        ctx.fillStyle = glow1;
        ctx.fillRect(0, 0, W, H - GROUND_H);

        const glow2 = ctx.createRadialGradient(W * 0.8, H * 0.5, 0, W * 0.8, H * 0.5, 200);
        glow2.addColorStop(0, "rgba(191,90,242,0.06)");
        glow2.addColorStop(1, "transparent");
        ctx.fillStyle = glow2;
        ctx.fillRect(0, 0, W, H - GROUND_H);
    }

    /* ── STARS ────────────────────────────────────── */
    function drawStars() {
        for (const s of stars) {
            const alpha = s.alpha * (0.7 + 0.3 * Math.sin(s.twinkle));
            ctx.beginPath();
            ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255,255,255,${alpha})`;
            ctx.fill();
        }
    }

    /* ── PIPES ────────────────────────────────────── */
    function drawPipes() {
        for (const p of pipes) {
            drawPipe(p.x, 0, PIPE_WIDTH, p.topH, p.hue, true);
            drawPipe(p.x, p.bottomY, PIPE_WIDTH, H - GROUND_H - p.bottomY, p.hue, false);
        }
    }

    function drawPipe(x, y, w, h, hue, isTop) {
        if (h <= 0) return;
        const capH = 22, capW = w + 14, capX = x - 7;

        // Body gradient
        const bodyGrad = ctx.createLinearGradient(x, 0, x + w, 0);
        bodyGrad.addColorStop(0, `hsla(${hue}, 90%, 25%, 1)`);
        bodyGrad.addColorStop(0.3, `hsla(${hue}, 90%, 45%, 1)`);
        bodyGrad.addColorStop(0.65, `hsla(${hue}, 90%, 35%, 1)`);
        bodyGrad.addColorStop(1, `hsla(${hue}, 90%, 20%, 1)`);

        // Glow
        ctx.shadowColor = `hsla(${hue}, 100%, 55%, 0.6)`;
        ctx.shadowBlur = 18;

        // Body
        ctx.fillStyle = bodyGrad;
        roundRect(ctx, x, y, w, h, 4);
        ctx.fill();

        // Cap
        const capGrad = ctx.createLinearGradient(capX, 0, capX + capW, 0);
        capGrad.addColorStop(0, `hsla(${hue}, 90%, 30%, 1)`);
        capGrad.addColorStop(0.4, `hsla(${hue}, 90%, 55%, 1)`);
        capGrad.addColorStop(1, `hsla(${hue}, 90%, 25%, 1)`);

        ctx.fillStyle = capGrad;
        if (isTop) {
            roundRect(ctx, capX, y + h - capH, capW, capH, 6);
        } else {
            roundRect(ctx, capX, y, capW, capH, 6);
        }
        ctx.fill();

        // Shine strip
        ctx.shadowBlur = 0;
        ctx.fillStyle = "rgba(255,255,255,0.12)";
        ctx.fillRect(x + 8, y + (isTop ? 0 : capH), 6, h - capH);

        ctx.shadowBlur = 0;
        ctx.shadowColor = "transparent";
    }

    function roundRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
    }

    /* ── GROUND ───────────────────────────────────── */
    function drawGround() {
        const gy = H - GROUND_H;

        // Ground body
        const groundGrad = ctx.createLinearGradient(0, gy, 0, H);
        groundGrad.addColorStop(0, "#1a3a1a");
        groundGrad.addColorStop(0.2, "#143014");
        groundGrad.addColorStop(1, "#0a1a0a");
        ctx.fillStyle = groundGrad;
        ctx.fillRect(0, gy, W, GROUND_H);

        // Top edge glow line
        ctx.fillStyle = "rgba(57,255,20,0.55)";
        ctx.fillRect(0, gy, W, 2);

        // Moving dashes
        ctx.strokeStyle = "rgba(57,255,20,0.20)";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([20, 20]);
        ctx.lineDashOffset = -groundOffset;
        ctx.beginPath();
        ctx.moveTo(0, gy + 18);
        ctx.lineTo(W, gy + 18);
        ctx.stroke();
        ctx.setLineDash([]);

        // Small grass tufts
        ctx.fillStyle = "rgba(57,255,20,0.3)";
        for (let gx = (-groundOffset % 40); gx < W; gx += 40) {
            ctx.beginPath();
            ctx.ellipse(gx + 5, gy, 6, 4, 0, Math.PI, 0);
            ctx.fill();
        }
    }

    /* ── BIRD TRAIL ───────────────────────────────── */
    function drawBirdTrail() {
        for (let i = 0; i < bird.trail.length; i++) {
            const t = bird.trail[i];
            const alpha = (i / bird.trail.length) * 0.35;
            ctx.beginPath();
            ctx.arc(t.x, t.y, t.r * (i / bird.trail.length), 0, Math.PI * 2);
            ctx.fillStyle = `rgba(0,245,255,${alpha})`;
            ctx.fill();
        }
    }

    /* ── BIRD ─────────────────────────────────────── */
    function drawBird() {
        ctx.save();
        ctx.translate(bird.x, bird.y);
        ctx.rotate((bird.angle * Math.PI) / 180);

        const R = BIRD_RADIUS;

        // Glow aura
        const aura = ctx.createRadialGradient(0, 0, R * 0.3, 0, 0, R * 2.2);
        aura.addColorStop(0, "rgba(0,245,255,0.22)");
        aura.addColorStop(1, "transparent");
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, R * 2.2, 0, Math.PI * 2);
        ctx.fill();

        // Body
        const bodyGrad = ctx.createRadialGradient(-3, -4, 2, 0, 0, R);
        bodyGrad.addColorStop(0, "#ffe066");
        bodyGrad.addColorStop(0.4, "#ffb300");
        bodyGrad.addColorStop(0.75, "#ff7c00");
        bodyGrad.addColorStop(1, "#cc4400");
        ctx.beginPath();
        ctx.arc(0, 0, R, 0, Math.PI * 2);
        ctx.shadowColor = "rgba(255,180,0,0.7)";
        ctx.shadowBlur = 16;
        ctx.fillStyle = bodyGrad;
        ctx.fill();
        ctx.shadowBlur = 0;

        // Wing (animated flap)
        const wingY = 4 + Math.sin(bird.wingPhase) * 5;
        ctx.fillStyle = "#ffcc00";
        ctx.beginPath();
        ctx.ellipse(-4, wingY, R * 0.7, R * 0.38, -0.4, 0, Math.PI * 2);
        ctx.fill();

        // Eye white
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.ellipse(7, -5, 7, 7, 0, 0, Math.PI * 2);
        ctx.fill();

        // Pupil
        ctx.fillStyle = "#1a0a30";
        ctx.beginPath();
        ctx.arc(9, -4, 3.5, 0, Math.PI * 2);
        ctx.fill();

        // Eye shine
        ctx.fillStyle = "rgba(255,255,255,0.9)";
        ctx.beginPath();
        ctx.arc(10, -6, 1.5, 0, Math.PI * 2);
        ctx.fill();

        // Beak
        ctx.fillStyle = "#ff6b00";
        ctx.beginPath();
        ctx.moveTo(R - 2, -2);
        ctx.lineTo(R + 9, 0);
        ctx.lineTo(R - 2, 4);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
    }

    /* ── PARTICLES ────────────────────────────────── */
    function drawParticles() {
        for (const p of particles) {
            ctx.save();
            ctx.globalAlpha = Math.max(0, p.life);
            ctx.shadowColor = p.color;
            ctx.shadowBlur = 8;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r * p.life, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
    }

    /* ── FLASH ────────────────────────────────────── */
    function drawFlash() {
        if (flash <= 0) return;
        ctx.fillStyle = `rgba(255,50,100,${flash * 0.45})`;
        ctx.fillRect(0, 0, W, H);
    }

    /* ══════════════════════════════════════════════════
       INIT
    ══════════════════════════════════════════════════ */
    function init() {
        initStars();
        resetBird();
        bestDisplay.textContent = "BEST: " + bestScore;
        showScreen("start");

        // idle animation on start screen
        function idleLoop(ts) {
            if (state !== "start") return;
            const speed = 1;
            bird.y = H / 2 - 50 + Math.sin(ts * 0.002) * 18;
            bird.angle = Math.sin(ts * 0.002) * 8;
            bird.wingPhase = ts * 0.008;
            bird.trail = [];

            for (const s of stars) {
                s.x -= s.speed * speed;
                if (s.x < -2) s.x = W + 2;
                s.twinkle += 0.03;
            }
            draw();
            requestAnimationFrame(idleLoop);
        }
        requestAnimationFrame(idleLoop);
    }

    init();

})();
