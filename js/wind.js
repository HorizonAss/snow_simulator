/**
 * wind.js — Wind field with terrain deflection and particle visualization
 * Implements basic fluid dynamics: wind accelerates over ridges (Bernoulli),
 * deflects upward near terrain surfaces, and creates lee-side eddies.
 */
class WindField {
    constructor() {
        this.noise = new SimplexNoise(42);
        this.time = 0;
        this.gustTimer = 0;
        this.gustStrength = 0;
        this.nextGust = this._randGustInterval();
        this.gustDir = 1;

        // Wind visualization particles
        this.particles = [];
        this.maxParticles = 500;
    }

    _randGustInterval() {
        return randRange(CONFIG.wind.gustIntervalMin, CONFIG.wind.gustIntervalMax);
    }

    update(dt, terrain) {
        this.time += dt;
        this.gustTimer += dt;

        // Gust pulse logic
        if (this.gustTimer >= this.nextGust) {
            this.gustStrength = CONFIG.params.windSpeed * CONFIG.wind.gustMultiplier;
            this.gustDir = Math.random() > 0.3 ? 1 : -1;
            this.gustTimer = 0;
            this.nextGust = this._randGustInterval();
        }
        if (this.gustStrength > 0) {
            this.gustStrength -= dt * (CONFIG.params.windSpeed * CONFIG.wind.gustMultiplier / CONFIG.wind.gustDuration);
            if (this.gustStrength < 0) this.gustStrength = 0;
        }

        // Update wind particles
        this._updateParticles(dt, terrain);
    }

    /**
     * Get wind vector at position (x, y) with terrain deflection.
     * terrain can be null if not available yet.
     */
    getWind(x, y, terrain) {
        const cfg = CONFIG.wind;
        const ws = CONFIG.params.windSpeed;
        const angle = CONFIG.params.windDirection * Math.PI / 180;

        // Base wind
        let vx = Math.cos(angle) * ws * 8;
        let vy = Math.sin(angle) * ws * 0.5;

        // Perlin turbulence
        const nx = this.noise.noise3D(x / cfg.noiseScale, y / cfg.noiseScale, this.time * cfg.noiseSpeed);
        const ny = this.noise.noise3D(x / cfg.noiseScale + 100, y / cfg.noiseScale + 100, this.time * cfg.noiseSpeed);
        vx += nx * ws * 4;
        vy += ny * ws * 1.5;

        // Gust
        vx += this.gustStrength * this.gustDir * 6;

        // Terrain deflection (fluid dynamics)
        if (terrain && terrain.sampleCount > 0) {
            const surfaceY = terrain.getSurfaceAt(x);
            const distToSurface = surfaceY - y;

            if (distToSurface > 0 && distToSurface < 40) {
                const proximity = 1 - (distToSurface / 40);
                const dx = 2;
                const slopeLeft = terrain.getSurfaceAt(x - dx);
                const slopeRight = terrain.getSurfaceAt(x + dx);
                const slope = (slopeLeft - slopeRight) / (2 * dx);

                vy -= Math.abs(vx) * proximity * 0.8;
                vx += slope * Math.abs(vx) * proximity * 0.5;

                const curvature = slopeLeft + slopeRight - 2 * surfaceY;
                if (curvature > 0) {
                    vx *= (1 + proximity * 0.4);
                }

                if ((vx > 0 && slope > 0.3) || (vx < 0 && slope < -0.3)) {
                    vy += this.noise.noise3D(x / 30, y / 30, this.time * 2) * ws * proximity * 3;
                    vx += this.noise.noise3D(x / 30 + 50, y / 30 + 50, this.time * 2) * ws * proximity * 2;
                }
            }

            if (distToSurface < 0) {
                vx = 0;
                vy = 0;
            }
        }

        return { vx, vy };
    }

    // --- Wind particle visualization ---

    _updateParticles(dt, terrain) {
        const ws = CONFIG.params.windSpeed;
        if (ws < 0.5) {
            this.particles.length = 0;
            return;
        }

        const canvasW = terrain ? terrain.canvasWidth : 300;
        const canvasH = terrain ? terrain.canvasHeight : 200;

        // Pre-fill on first call or when pool is very low
        if (this.particles.length < this.maxParticles * 0.5) {
            const needed = this.maxParticles - this.particles.length;
            for (let s = 0; s < needed; s++) {
                const px = Math.random() * canvasW;
                const py = Math.random() * canvasH * 0.85;
                this.particles.push({
                    x: px, y: py,
                    trail: [{ x: px, y: py }],
                    age: Math.random() * 8,
                    maxAge: 8 + Math.random() * 10
                });
            }
        }

        // Update existing particles
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.age += dt;

            // Age-out: reset instead of remove (keeps pool full)
            if (p.age > p.maxAge) {
                p.x = Math.random() * canvasW;
                p.y = Math.random() * canvasH * 0.85;
                p.trail = [{ x: p.x, y: p.y }];
                p.age = 0;
                p.maxAge = 8 + Math.random() * 10;
                continue;
            }

            // Use base wind WITHOUT gust for smooth viz (gusts cause pulsing)
            const wind = this._getWindSmooth(p.x, p.y, terrain);
            p.x += wind.vx * dt * 0.3;
            p.y += wind.vy * dt * 0.3;

            // Wrap around screen edges instead of dying
            if (p.x > canvasW + 5) { p.x = -3; p.trail = [{ x: p.x, y: p.y }]; }
            if (p.x < -5) { p.x = canvasW + 3; p.trail = [{ x: p.x, y: p.y }]; }
            if (p.y > canvasH + 5) { p.y = -3; p.trail = [{ x: p.x, y: p.y }]; }
            if (p.y < -5) { p.y = canvasH * 0.5; p.trail = [{ x: p.x, y: p.y }]; }

            // Store trail (keep last 12 positions)
            p.trail.push({ x: p.x, y: p.y });
            if (p.trail.length > 12) p.trail.shift();

            // Bounce off terrain surface (instead of dying)
            if (terrain && terrain.sampleCount > 0) {
                const surfY = terrain.getSurfaceAt(p.x);
                if (p.y > surfY - 1) {
                    p.y = surfY - 2 - Math.random() * 5;
                    p.trail = [{ x: p.x, y: p.y }];
                }
            }
        }
    }

    /** Smooth wind for visualization — no gust spikes */
    _getWindSmooth(x, y, terrain) {
        const cfg = CONFIG.wind;
        const ws = CONFIG.params.windSpeed;
        const angle = CONFIG.params.windDirection * Math.PI / 180;

        let vx = Math.cos(angle) * ws * 8;
        let vy = Math.sin(angle) * ws * 0.5;

        // Perlin turbulence only (no gust)
        const nx = this.noise.noise3D(x / cfg.noiseScale, y / cfg.noiseScale, this.time * cfg.noiseSpeed);
        const ny = this.noise.noise3D(x / cfg.noiseScale + 100, y / cfg.noiseScale + 100, this.time * cfg.noiseSpeed);
        vx += nx * ws * 4;
        vy += ny * ws * 1.5;

        // Terrain deflection
        if (terrain && terrain.sampleCount > 0) {
            const surfaceY = terrain.getSurfaceAt(x);
            const dist = surfaceY - y;
            if (dist > 0 && dist < 40) {
                const prox = 1 - (dist / 40);
                const dx = 2;
                const sL = terrain.getSurfaceAt(x - dx);
                const sR = terrain.getSurfaceAt(x + dx);
                const slope = (sL - sR) / (2 * dx);
                vy -= Math.abs(vx) * prox * 0.8;
                vx += slope * Math.abs(vx) * prox * 0.5;
                const curv = sL + sR - 2 * surfaceY;
                if (curv > 0) vx *= (1 + prox * 0.4);
            }
            if (dist < 0) { vx = 0; vy = 0; }
        }
        return { vx, vy };
    }

    /** Draw wind streaks on offscreen canvas */
    draw(ctx) {
        if (this.particles.length === 0) return;

        for (const p of this.particles) {
            if (p.trail.length < 2) continue;

            const fadeIn = Math.min(p.age * 3, 1);
            const fadeOut = Math.max(1 - (p.age / p.maxAge), 0);
            const alpha = fadeIn * fadeOut * 0.6;
            if (alpha < 0.03) continue;

            // Draw trail as connected line segments
            ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(Math.round(p.trail[0].x), Math.round(p.trail[0].y));
            for (let t = 1; t < p.trail.length; t++) {
                ctx.lineTo(Math.round(p.trail[t].x), Math.round(p.trail[t].y));
            }
            ctx.stroke();

            // Bright dot at head
            const last = p.trail[p.trail.length - 1];
            ctx.fillStyle = `rgba(255,255,255,${Math.min(alpha * 2, 0.9)})`;
            ctx.fillRect(Math.round(last.x), Math.round(last.y), 1, 1);
        }
    }
}

