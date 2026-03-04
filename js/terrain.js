/**
 * terrain.js — Procedural terrain + snow/ice/water layers
 * Three visual layers: ground (dark), ice (medium gray), snow (white)
 * Snow melts when groundTemp > 0, water freezes when groundTemp < 0
 */
class Terrain {
    constructor() {
        this.noise = null;
        this.samples = [];
        this.snowDepth = [];
        this.iceDepth = [];
        this.waterDepth = [];
        this.sampleCount = 0;
        this.canvasWidth = 0;
        this.canvasHeight = 0;
    }

    generate(canvasWidth, canvasHeight) {
        this.canvasWidth = canvasWidth;
        this.canvasHeight = canvasHeight;
        this.noise = new SimplexNoise(Math.floor(Math.random() * 2147483647));
        const interval = CONFIG.TERRAIN_SAMPLE_INTERVAL;
        this.sampleCount = Math.ceil(canvasWidth / interval) + 1;
        this.samples = new Float32Array(this.sampleCount);
        this.snowDepth = new Float32Array(this.sampleCount);
        this.iceDepth = new Float32Array(this.sampleCount);
        this.waterDepth = new Float32Array(this.sampleCount);
        const cfg = CONFIG.terrain;
        const minH = canvasHeight * cfg.minHeightRatio;
        const maxH = canvasHeight * cfg.maxHeightRatio;

        // Pick a random landform type
        const landforms = [
            'coastal', 'canyon', 'mesa', 'wind_eroded', 'mountain', 'rolling_hills'
        ];
        const type = landforms[Math.floor(Math.random() * landforms.length)];
        this.landformName = type;

        switch (type) {
            case 'coastal': this._genCoastal(canvasHeight, minH, maxH); break;
            case 'canyon': this._genCanyon(canvasHeight, minH, maxH); break;
            case 'mesa': this._genMesa(canvasHeight, minH, maxH); break;
            case 'wind_eroded': this._genWindEroded(canvasHeight, minH, maxH); break;
            case 'mountain': this._genMountain(canvasHeight, minH, maxH); break;
            default: this._genRollingHills(canvasHeight, minH, maxH); break;
        }

        // Light smoothing
        const smoothPasses = (type === 'wind_eroded' || type === 'canyon') ? 2 : 3;
        for (let pass = 0; pass < smoothPasses; pass++) {
            const tmp = new Float32Array(this.sampleCount);
            for (let i = 0; i < this.sampleCount; i++) {
                const left = i > 0 ? this.samples[i - 1] : this.samples[i];
                const right = i < this.sampleCount - 1 ? this.samples[i + 1] : this.samples[i];
                tmp[i] = left * 0.25 + this.samples[i] * 0.5 + right * 0.25;
            }
            this.samples.set(tmp);
        }
        // Clamp heights
        for (let i = 0; i < this.sampleCount; i++) {
            this.samples[i] = clamp(this.samples[i], canvasHeight * 0.1, canvasHeight);
        }
        // Taper edges
        const edge = Math.min(12, this.sampleCount);
        for (let i = 0; i < edge; i++) {
            const t = i / edge, s = t * t * (3 - 2 * t);
            this.samples[i] = lerp(canvasHeight, this.samples[i], s);
        }
        for (let i = 0; i < edge; i++) {
            const idx = this.sampleCount - 1 - i;
            const t = i / edge, s = t * t * (3 - 2 * t);
            this.samples[idx] = lerp(canvasHeight, this.samples[idx], s);
        }
        this.snowDepth.fill(0);
        this.iceDepth.fill(0);
        this.waterDepth.fill(0);
    }

    // --- Landform generators ---

    /** 海岸地貌: flat beach on one side, rising cliff on the other */
    _genCoastal(ch, minH, maxH) {
        const interval = CONFIG.TERRAIN_SAMPLE_INTERVAL;
        const beachSide = Math.random() > 0.5; // true = beach on left
        for (let i = 0; i < this.sampleCount; i++) {
            const t = i / this.sampleCount;
            const pos = beachSide ? t : (1 - t);
            // Flat beach transitioning to cliff
            let h;
            if (pos < 0.4) {
                // Flat beach area
                h = ch - minH * 0.3;
                h += this.noise.noise2D(i * 0.02, 5.5) * 8;
            } else if (pos < 0.55) {
                // Cliff rise
                const ct = (pos - 0.4) / 0.15;
                const rise = ct * ct;
                h = lerp(ch - minH * 0.3, ch - maxH * 0.9, rise);
            } else {
                // Highland with noise
                h = ch - maxH * 0.9;
                h += this.noise.noise2D(i * interval * 0.003, 1.1) * maxH * 0.3;
            }
            this.samples[i] = h;
        }
    }

    /** 峡谷地貌: deep cuts in elevated terrain */
    _genCanyon(ch, minH, maxH) {
        const interval = CONFIG.TERRAIN_SAMPLE_INTERVAL;
        const midH = (minH + maxH) / 2;
        for (let i = 0; i < this.sampleCount; i++) {
            const x = i * interval;
            // Base elevated terrain
            let h = ch - maxH * 0.7;
            h += this.noise.noise2D(x * 0.003, 2.2) * midH * 0.3;
            this.samples[i] = h;
        }
        // Cut 2-4 canyons
        const canyonCount = 2 + Math.floor(Math.random() * 3);
        for (let c = 0; c < canyonCount; c++) {
            const cx = Math.random() * this.sampleCount;
            const width = 4 + Math.random() * 12;
            const depth = maxH * (0.3 + Math.random() * 0.4);
            for (let i = 0; i < this.sampleCount; i++) {
                const d = Math.abs(i - cx) / width;
                if (d < 1) {
                    // V-shaped cut
                    this.samples[i] += depth * (1 - d);
                }
            }
        }
    }

    /** 台地/mesa: flat plateaus with steep drop-offs */
    _genMesa(ch, minH, maxH) {
        const interval = CONFIG.TERRAIN_SAMPLE_INTERVAL;
        // Start with low base
        for (let i = 0; i < this.sampleCount; i++) {
            this.samples[i] = ch - minH * 0.4;
        }
        // Add 2-4 flat-topped mesas
        const mesaCount = 2 + Math.floor(Math.random() * 3);
        for (let m = 0; m < mesaCount; m++) {
            const cx = Math.floor(Math.random() * this.sampleCount);
            const halfW = 8 + Math.floor(Math.random() * 20);
            const plateauH = maxH * (0.4 + Math.random() * 0.4);
            const steepness = 2 + Math.random() * 3;
            for (let i = 0; i < this.sampleCount; i++) {
                const d = Math.abs(i - cx) / halfW;
                // Sigmoid for steep sides, flat top
                const s = 1 / (1 + Math.exp((d - 1) * steepness * 5));
                this.samples[i] -= plateauH * s;
            }
        }
    }

    /** 风蚀地貌: mushroom-shaped pillars (yardangs) and arches */
    _genWindEroded(ch, minH, maxH) {
        const interval = CONFIG.TERRAIN_SAMPLE_INTERVAL;
        // Low base
        for (let i = 0; i < this.sampleCount; i++) {
            this.samples[i] = ch - minH * 0.3;
            this.samples[i] += this.noise.noise2D(i * 0.015, 7.7) * 10;
        }
        // Add mushroom pillars: wide top, narrow base
        const pillarCount = 3 + Math.floor(Math.random() * 5);
        for (let p = 0; p < pillarCount; p++) {
            const cx = Math.floor(Math.random() * this.sampleCount);
            const topW = 6 + Math.random() * 12;
            const baseW = topW * (0.3 + Math.random() * 0.3);
            const height = maxH * (0.3 + Math.random() * 0.4);
            for (let i = 0; i < this.sampleCount; i++) {
                const d = Math.abs(i - cx);
                // Top cap (wide)
                if (d < topW) {
                    const topH = height;
                    const t = d / topW;
                    const cap = topH * (1 - t * t) * 0.4;
                    this.samples[i] -= cap;
                }
                // Narrow stem
                if (d < baseW) {
                    const t = d / baseW;
                    const stem = height * 0.6 * (1 - t * t);
                    this.samples[i] -= stem;
                }
            }
        }
    }

    /** 山脉地貌: sharp peaks with ridges */
    _genMountain(ch, minH, maxH) {
        const interval = CONFIG.TERRAIN_SAMPLE_INTERVAL;
        const midH = (minH + maxH) / 2;
        const ampH = (maxH - minH) / 2;
        // Base noise
        for (let i = 0; i < this.sampleCount; i++) {
            const x = i * interval;
            let val = 0, amp = 1, freq = CONFIG.terrain.baseScale * 1.5, mAmp = 0;
            for (let oct = 0; oct < 5; oct++) {
                val += this.noise.noise2D(x * freq, oct * 41.3) * amp;
                mAmp += amp;
                amp *= 0.6;
                freq *= 2;
            }
            val /= mAmp;
            // Use abs for sharp ridgelines
            this.samples[i] = ch - midH - Math.abs(val) * ampH * 1.3;
        }
        // Add sharp peak spikes
        const peakCount = 2 + Math.floor(Math.random() * 4);
        for (let p = 0; p < peakCount; p++) {
            const cx = Math.random() * this.sampleCount;
            const width = 5 + Math.random() * 15;
            const height = ampH * (0.5 + Math.random() * 0.5);
            for (let i = 0; i < this.sampleCount; i++) {
                const d = Math.abs(i - cx) / width;
                if (d < 1) {
                    // Triangular peak
                    this.samples[i] -= height * (1 - d);
                }
            }
        }
    }

    /** 丘陵地貌: gentle rolling hills */
    _genRollingHills(ch, minH, maxH) {
        const interval = CONFIG.TERRAIN_SAMPLE_INTERVAL;
        const midH = (minH + maxH) / 2;
        const ampH = (maxH - minH) / 2;
        for (let i = 0; i < this.sampleCount; i++) {
            const x = i * interval;
            let val = 0, amplitude = 1, frequency = CONFIG.terrain.baseScale, maxAmp = 0;
            for (let oct = 0; oct < 4; oct++) {
                val += this.noise.noise2D(x * frequency, oct * 31.7) * amplitude;
                maxAmp += amplitude;
                amplitude *= 0.5;
                frequency *= 2;
            }
            val /= maxAmp;
            this.samples[i] = ch - midH - val * ampH;
        }
        // Gaussian bumps
        const bumpCount = 3 + Math.floor(Math.random() * 5);
        for (let b = 0; b < bumpCount; b++) {
            const cx = Math.random() * this.sampleCount;
            const width = 8 + Math.random() * 25;
            const height = (Math.random() - 0.4) * ampH * 0.6;
            for (let i = 0; i < this.sampleCount; i++) {
                const d = (i - cx) / width;
                this.samples[i] -= height * Math.exp(-d * d * 2);
            }
        }
    }

    getHeightAt(x) {
        const interval = CONFIG.TERRAIN_SAMPLE_INTERVAL;
        const idx = x / interval, i = Math.floor(idx), frac = idx - i;
        if (i < 0) return this.samples[0];
        if (i >= this.sampleCount - 1) return this.samples[this.sampleCount - 1];
        return lerp(this.samples[i], this.samples[i + 1], frac);
    }

    getSurfaceAt(x) {
        const interval = CONFIG.TERRAIN_SAMPLE_INTERVAL;
        const idx = x / interval, i = Math.floor(idx), frac = idx - i;
        if (i < 0) {
            return this.samples[0] - this.iceDepth[0] - this.waterDepth[0] - this.snowDepth[0];
        }
        if (i >= this.sampleCount - 1) {
            const l = this.sampleCount - 1;
            return this.samples[l] - this.iceDepth[l] - this.waterDepth[l] - this.snowDepth[l];
        }
        const h = lerp(this.samples[i], this.samples[i + 1], frac);
        const ice = lerp(this.iceDepth[i], this.iceDepth[i + 1], frac);
        const w = lerp(this.waterDepth[i], this.waterDepth[i + 1], frac);
        const s = lerp(this.snowDepth[i], this.snowDepth[i + 1], frac);
        return h - ice - w - s;
    }

    addSnowAt(x, amount) {
        const i = Math.round(x / CONFIG.TERRAIN_SAMPLE_INTERVAL);
        if (i >= 0 && i < this.sampleCount) {
            const relH = 1 - (this.samples[i] / this.canvasHeight);
            this.snowDepth[i] += amount * (1 + relH * 0.5);
        }
    }

    /**
     * Melt/freeze cycle per frame
     * groundTemp > 0: snow melts into water
     * groundTemp < 0: water freezes into ice
     */
    meltFreezeCycle(dt) {
        const gTemp = CONFIG.params.groundTemp;
        const meltRate = CONFIG.terrain.meltRate;
        const freezeRate = CONFIG.terrain.freezeRate;

        for (let i = 0; i < this.sampleCount; i++) {
            if (gTemp > 0) {
                // Snow melts → water
                const snowMelt = Math.min(this.snowDepth[i], gTemp * meltRate * dt);
                this.snowDepth[i] -= snowMelt;
                this.waterDepth[i] += snowMelt;

                // Ice also melts → water (slower than snow, ice is denser)
                const iceMelt = Math.min(this.iceDepth[i], gTemp * meltRate * 0.5 * dt);
                this.iceDepth[i] -= iceMelt;
                this.waterDepth[i] += iceMelt;
            }

            if (gTemp < 0) {
                const freeze = Math.min(this.waterDepth[i], -gTemp * freezeRate * dt);
                this.waterDepth[i] -= freeze;
                this.iceDepth[i] += freeze * 0.9;
            }

            if (gTemp > 2 && this.waterDepth[i] > 0) {
                this.waterDepth[i] -= 0.2 * dt;
                if (this.waterDepth[i] < 0) this.waterDepth[i] = 0;
            }
        }

        // Water flows downhill to low terrain areas
        this._waterFlow();
    }

    /**
     * Wind picks up accumulated snow and redeposits it downwind.
     * Stronger wind = more erosion. Snow moves in wind direction.
     */
    windDrift(dt, windField) {
        const ws = CONFIG.params.windSpeed;
        if (ws < 5 || !windField) return; // only at moderate+ wind

        const interval = CONFIG.TERRAIN_SAMPLE_INTERVAL;
        const erosionRate = (ws - 4) * (ws - 4) * 0.02; // quadratic above threshold

        for (let i = 1; i < this.sampleCount - 1; i++) {
            if (this.snowDepth[i] < 0.3) continue;

            // Get wind at this terrain point
            const x = i * interval;
            const surfY = this.samples[i] - this.iceDepth[i] - this.snowDepth[i];
            const wind = windField.getWind(x, surfY, null); // raw wind, no terrain recursion

            const windMag = Math.sqrt(wind.vx * wind.vx + wind.vy * wind.vy);
            if (windMag < 20) continue; // need decent surface wind

            // Amount of snow to erode
            const erode = Math.min(this.snowDepth[i] * 0.3, erosionRate * dt);
            if (erode < 0.01) continue;

            this.snowDepth[i] -= erode;

            // Deposit downwind (offset by wind direction)
            const windDir = wind.vx > 0 ? 1 : -1;
            const depositDist = 2 + Math.floor(Math.random() * 5);
            const di = i + windDir * depositDist;

            if (di >= 0 && di < this.sampleCount) {
                this.snowDepth[di] += erode * 0.8; // some snow lost to air
            }
        }
    }

    /**
     * Simulate water flowing downhill.
     * Water surface = terrain height - iceDepth + waterDepth (water sits on top)
     * Flows from higher water surface to lower water surface.
     */
    _waterFlow() {
        // Drain water at edges (flows off-screen)
        const last = this.sampleCount - 1;
        if (this.waterDepth[0] > 0.01) {
            this.waterDepth[0] *= 0.95; // 5% drain per frame
            if (this.waterDepth[0] < 0.01) this.waterDepth[0] = 0;
        }
        if (this.waterDepth[last] > 0.01) {
            this.waterDepth[last] *= 0.95;
            if (this.waterDepth[last] < 0.01) this.waterDepth[last] = 0;
        }

        for (let pass = 0; pass < 3; pass++) {
            for (let i = 1; i < this.sampleCount - 1; i++) {
                if (this.waterDepth[i] < 0.01) continue;
                const baseC = this.samples[i] - this.iceDepth[i];
                const baseL = this.samples[i - 1] - this.iceDepth[i - 1];
                const baseR = this.samples[i + 1] - this.iceDepth[i + 1];

                const levelC = -baseC + this.waterDepth[i];
                const levelL = -baseL + this.waterDepth[i - 1];
                const levelR = -baseR + this.waterDepth[i + 1];

                if (levelC > levelL) {
                    const flow = Math.min(this.waterDepth[i], (levelC - levelL) * 0.4);
                    this.waterDepth[i] -= flow;
                    this.waterDepth[i - 1] += flow;
                }
                if (levelC > levelR) {
                    const flow = Math.min(this.waterDepth[i], (levelC - levelR) * 0.4);
                    this.waterDepth[i] -= flow;
                    this.waterDepth[i + 1] += flow;
                }
            }
        }
    }

    avalancheSpread() {
        const maxDiff = CONFIG.terrain.angleOfRepose;
        for (let pass = 0; pass < 2; pass++) {
            for (let i = 1; i < this.sampleCount - 1; i++) {
                const c = this.snowDepth[i];
                if (c - this.snowDepth[i - 1] > maxDiff) {
                    const e = (c - this.snowDepth[i - 1] - maxDiff) * 0.3;
                    this.snowDepth[i] -= e; this.snowDepth[i - 1] += e;
                }
                if (this.snowDepth[i] - this.snowDepth[i + 1] > maxDiff) {
                    const e = (this.snowDepth[i] - this.snowDepth[i + 1] - maxDiff) * 0.3;
                    this.snowDepth[i] -= e; this.snowDepth[i + 1] += e;
                }
            }
        }
    }

    _drawCurve(ctx, getY) {
        const interval = CONFIG.TERRAIN_SAMPLE_INTERVAL;
        for (let i = 0; i < this.sampleCount; i++) {
            const x = i * interval, y = getY(i);
            if (i === 0) { ctx.lineTo(x, y); }
            else {
                const px = (i - 1) * interval, py = getY(i - 1);
                ctx.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
            }
        }
    }

    draw(ctx) {
        const w = this.canvasWidth, h = this.canvasHeight;
        const last = this.sampleCount - 1;
        const interval = CONFIG.TERRAIN_SAMPLE_INTERVAL;

        // Helper Y functions
        const groundY = i => this.samples[i];
        const iceTopY = i => this.samples[i] - this.iceDepth[i];
        // Water sits on top of ice/ground (whichever is higher)
        const waterTopY = i => iceTopY(i) - this.waterDepth[i];
        const snowTopY = i => iceTopY(i) - this.waterDepth[i] - this.snowDepth[i];

        // === Layer 1: Ground (very dark #222) ===
        ctx.beginPath(); ctx.moveTo(0, h);
        this._drawCurve(ctx, groundY);
        ctx.lineTo(w, groundY(last));
        ctx.lineTo(w, h); ctx.closePath();
        ctx.fillStyle = '#222';
        ctx.fill();
        // Ground surface line
        ctx.beginPath(); ctx.moveTo(0, groundY(0));
        this._drawCurve(ctx, groundY);
        ctx.strokeStyle = '#555'; ctx.lineWidth = 1; ctx.stroke();

        // === Layer 2: Ice strip (#888 + dither) ===
        const hasIce = this.iceDepth.some(d => d > 0.3);
        if (hasIce) {
            ctx.beginPath();
            ctx.moveTo(0, iceTopY(0));
            this._drawCurve(ctx, iceTopY);
            ctx.lineTo(w, iceTopY(last));
            ctx.lineTo(w, groundY(last));
            for (let i = last; i >= 0; i--) ctx.lineTo(i * interval, groundY(i));
            ctx.closePath();
            ctx.fillStyle = '#888';
            ctx.fill();
            // Dithered pattern
            ctx.save(); ctx.clip();
            ctx.fillStyle = '#aaa';
            for (let i = 0; i < this.sampleCount; i += 2) {
                const x = i * interval;
                for (let py = Math.round(iceTopY(i)); py < groundY(i); py += 2) {
                    ctx.fillRect(x, py, 1, 1);
                }
            }
            ctx.restore();
            // Ice surface line
            ctx.beginPath(); ctx.moveTo(0, iceTopY(0));
            this._drawCurve(ctx, iceTopY);
            ctx.strokeStyle = '#ccc'; ctx.lineWidth = 1; ctx.stroke();
        }

        // === Layer 3: Water strip (#555 dark, between ice-top and water-top) ===
        const hasWater = this.waterDepth.some(d => d > 0.3);
        if (hasWater) {
            const waterBase = i => iceTopY(i);
            ctx.beginPath();
            ctx.moveTo(0, waterTopY(0));
            this._drawCurve(ctx, waterTopY);
            ctx.lineTo(w, waterTopY(last));
            ctx.lineTo(w, waterBase(last));
            for (let i = last; i >= 0; i--) ctx.lineTo(i * interval, waterBase(i));
            ctx.closePath();
            ctx.fillStyle = '#555';
            ctx.fill();
            // Water surface shimmer line
            ctx.beginPath(); ctx.moveTo(0, waterTopY(0));
            this._drawCurve(ctx, waterTopY);
            ctx.strokeStyle = '#777'; ctx.lineWidth = 1; ctx.stroke();
        }

        // === Layer 4: Snow strip (#eee white) ===
        const hasSnow = this.snowDepth.some(d => d > 0.3);
        if (hasSnow) {
            const snowBase = i => iceTopY(i) - this.waterDepth[i];
            ctx.beginPath();
            ctx.moveTo(0, snowTopY(0));
            this._drawCurve(ctx, snowTopY);
            ctx.lineTo(w, snowTopY(last));
            ctx.lineTo(w, snowBase(last));
            for (let i = last; i >= 0; i--) ctx.lineTo(i * interval, snowBase(i));
            ctx.closePath();
            ctx.fillStyle = '#eee';
            ctx.fill();
            // Snow surface bright line
            ctx.beginPath(); ctx.moveTo(0, snowTopY(0));
            this._drawCurve(ctx, snowTopY);
            ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke();
        }
    }

    /** Draw pixel-art legend in top-left corner */
    drawLegend(ctx) {
        const x = 4, y = 4;
        const boxW = 6, boxH = 4, gap = 2, rowH = boxH + gap;
        const items = [
            { label: 'GROUND', color: '#222', border: '#555' },
            { label: 'ICE', color: '#888', border: '#ccc' },
            { label: 'WATER', color: '#555', border: '#777' },
            { label: 'SNOW', color: '#eee', border: '#fff' }
        ];

        // Landform name mapping
        const nameMap = {
            coastal: 'COASTAL', canyon: 'CANYON',
            mesa: 'MESA', wind_eroded: 'YARDANG',
            mountain: 'MOUNTAIN', rolling_hills: 'HILLS'
        };
        const typeName = nameMap[this.landformName] || 'TERRAIN';

        // Background
        const titleH = 7;
        const bgW = 42, bgH = titleH + items.length * rowH + gap * 2;
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(x - 1, y - 1, bgW, bgH);
        ctx.strokeStyle = '#555';
        ctx.lineWidth = 1;
        ctx.strokeRect(x - 1, y - 1, bgW, bgH);

        // Landform type title
        ctx.font = '4px monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fff';
        ctx.fillText(typeName, x + 1, y + 3);

        // Separator line
        ctx.strokeStyle = '#555';
        ctx.beginPath();
        ctx.moveTo(x, y + titleH - 1);
        ctx.lineTo(x + bgW - 2, y + titleH - 1);
        ctx.stroke();

        for (let i = 0; i < items.length; i++) {
            const iy = y + titleH + gap + i * rowH;
            ctx.fillStyle = items[i].color;
            ctx.fillRect(x + 1, iy, boxW, boxH);
            ctx.strokeStyle = items[i].border;
            ctx.lineWidth = 0.5;
            ctx.strokeRect(x + 1, iy, boxW, boxH);
            ctx.fillStyle = '#ccc';
            ctx.fillText(items[i].label, x + boxW + 3, iy + boxH / 2 + 1);
        }
    }
}

