/**
 * snowflake.js — Snowflake particle system with physics & object pool
 */
class Snowflake {
    constructor() { this.active = false; }

    spawn(x, canvasWidth, canvasHeight) {
        this.active = true;
        this.x = x;
        this.y = -randRange(5, 40);
        const type = getSnowflakeType(CONFIG.params.temperature);
        this.typeName = type.name;
        this.shape = type.shape;
        this.size = randRange(type.sizeMin, type.sizeMax);
        this.terminalVel = randRange(type.termVelMin, type.termVelMax);
        this.mass = this.size * this.size * 0.01;
        this.rotation = Math.random() * Math.PI * 2;
        this.rotSpeed = (Math.random() - 0.5) * 2;
        this.alpha = 0.5 + Math.random() * 0.5;
        this.vx = 0;
        this.vy = 0;
        this.landed = false;
        this.landTimer = 0;
        this.squashY = 1;
        this.squashX = 1;
        this.glowPhase = Math.random() * Math.PI * 2;
    }

    update(dt, windField, terrain) {
        if (!this.active) return;

        // Squash-on-land animation
        if (this.landed) {
            this.landTimer += dt;
            const t = this.landTimer / 0.15;
            this.squashY = 1 - 0.6 * Math.sin(t * Math.PI);
            this.squashX = 1 + 0.4 * Math.sin(t * Math.PI);
            this.alpha -= dt * 6;
            if (this.landTimer > 0.15 || this.alpha <= 0) {
                this.active = false;
                terrain.addSnowAt(this.x, this.mass * 0.3);
            }
            return;
        }

        // Physics forces
        const gravity = CONFIG.physics.gravity;
        const wind = windField.getWind(this.x, this.y, terrain);
        const dragK = CONFIG.physics.dragCoefficient * this.size * 0.005;

        // Gravity
        let fy = gravity * this.mass;
        // Wind
        let fx = wind.vx * this.mass * 0.15;
        fy += wind.vy * this.mass * 0.1;
        // Drag (opposes velocity)
        fx -= this.vx * dragK;
        fy -= this.vy * dragK;
        // Buoyancy
        fy -= CONFIG.physics.buoyancyFactor * this.size * gravity * 0.1;

        // Pressure effect on drag
        const pressureFactor = CONFIG.params.pressure / 1013;
        fx *= pressureFactor;
        fy *= pressureFactor;

        // Update velocity
        this.vx += fx * dt;
        this.vy += fy * dt;

        // Clamp to terminal velocity
        if (this.vy > this.terminalVel) this.vy = this.terminalVel;

        // Humidity effect: higher humidity → slightly faster accumulation (stickier)
        // This affects landing, not velocity

        // Update position
        this.x += this.vx * dt;
        this.y += this.vy * dt;

        // Rotation
        this.rotation += this.rotSpeed * dt;
        this.glowPhase += dt * 2;

        // Check terrain collision
        const surfaceY = terrain.getSurfaceAt(this.x);
        if (this.y >= surfaceY) {
            this.y = surfaceY;
            this.landed = true;
            this.landTimer = 0;
        }

        // Out of bounds (left/right wrap)
        if (this.x < -20) this.x += terrain.canvasWidth + 40;
        if (this.x > terrain.canvasWidth + 20) this.x -= terrain.canvasWidth + 40;
    }

    draw(ctx, snowTint) {
        if (!this.active) return;
        ctx.globalAlpha = this.alpha;
        // Pixel art: simple white square
        const s = Math.max(1, Math.round(this.size / 3));
        const px = Math.round(this.x);
        const py = Math.round(this.y);
        ctx.fillStyle = '#fff';
        if (this.landed) {
            ctx.fillRect(px - 1, py, s + 2, Math.max(1, s - 1));
        } else {
            ctx.fillRect(px, py, s, s);
        }
        ctx.globalAlpha = 1;
    }
}

class SnowflakeSystem {
    constructor() {
        this.pool = [];
        for (let i = 0; i < CONFIG.MAX_SNOWFLAKES; i++) {
            this.pool.push(new Snowflake());
        }
        this.spawnTimer = 0;
        this.nextSlot = 0;
    }

    update(dt, windField, terrain) {
        const rate = CONFIG.params.snowfallRate * 20; // flakes per second
        // Humidity affects spawn rate
        const humidityFactor = clamp(CONFIG.params.humidity / 100, 0.3, 1);
        const effectiveRate = rate * humidityFactor;

        this.spawnTimer += dt;
        const spawnInterval = 1 / effectiveRate;

        while (this.spawnTimer >= spawnInterval) {
            this.spawnTimer -= spawnInterval;
            this._spawnOne(terrain.canvasWidth, terrain.canvasHeight);
        }

        // Update all active flakes
        for (const f of this.pool) {
            if (f.active) f.update(dt, windField, terrain);
        }

        // Avalanche spread each frame
        terrain.avalancheSpread();
    }

    _spawnOne(cw, ch) {
        // Find an inactive slot (round-robin)
        for (let tries = 0; tries < CONFIG.MAX_SNOWFLAKES; tries++) {
            const idx = this.nextSlot;
            this.nextSlot = (this.nextSlot + 1) % CONFIG.MAX_SNOWFLAKES;
            if (!this.pool[idx].active) {
                this.pool[idx].spawn(randRange(0, cw), cw, ch);
                return;
            }
        }
        // All active — force recycle oldest (nextSlot)
        this.pool[this.nextSlot].spawn(randRange(0, cw), cw, ch);
        this.nextSlot = (this.nextSlot + 1) % CONFIG.MAX_SNOWFLAKES;
    }

    draw(ctx, snowTint) {
        for (const f of this.pool) {
            f.draw(ctx, snowTint);
        }
    }

    getActiveCount() {
        let c = 0;
        for (const f of this.pool) if (f.active) c++;
        return c;
    }
}
