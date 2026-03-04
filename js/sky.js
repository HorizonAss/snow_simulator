/**
 * sky.js — Gradient sky with time-of-day transitions
 */
class Sky {
    constructor() {
        this.current = null; // { skyTop, skyBottom, ambientLight, snowTint }
        this.target = null;
        this.transitionTime = 0;
        this.transitionDuration = 2.0;
        this.transitioning = false;
        this.setTimeOfDay(CONFIG.params.timeOfDay, true);
    }

    setTimeOfDay(tod, instant) {
        const preset = CONFIG.timePresets[tod];
        if (!preset) return;
        CONFIG.params.timeOfDay = tod;

        if (instant || !this.current) {
            this.current = {
                skyTop: [...preset.skyTop],
                skyBottom: [...preset.skyBottom],
                ambientLight: preset.ambientLight,
                snowTint: [...preset.snowTint]
            };
            this.transitioning = false;
        } else {
            this.target = {
                skyTop: [...preset.skyTop],
                skyBottom: [...preset.skyBottom],
                ambientLight: preset.ambientLight,
                snowTint: [...preset.snowTint]
            };
            this.transitionTime = 0;
            this.transitioning = true;
        }
    }

    update(dt) {
        if (!this.transitioning || !this.target) return;
        this.transitionTime += dt;
        const t = Math.min(this.transitionTime / this.transitionDuration, 1);
        const s = t * t * (3 - 2 * t); // smoothstep
        this.current.skyTop = lerpColor(this.current.skyTop, this.target.skyTop, s < 1 ? dt * 1.5 : 1);
        this.current.skyBottom = lerpColor(this.current.skyBottom, this.target.skyBottom, s < 1 ? dt * 1.5 : 1);
        this.current.ambientLight = lerp(this.current.ambientLight, this.target.ambientLight, s < 1 ? dt * 1.5 : 1);
        this.current.snowTint = lerpColor(this.current.snowTint, this.target.snowTint, s < 1 ? dt * 1.5 : 1);
        if (t >= 1) {
            this.current = { ...this.target };
            this.transitioning = false;
        }
    }

    getSnowTint() {
        return this.current ? this.current.snowTint : [255, 255, 255];
    }

    draw(ctx, w, h) {
        if (!this.current) return;
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, rgbStr(this.current.skyTop));
        grad.addColorStop(1, rgbStr(this.current.skyBottom));
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        // Pixel stars at night
        if (this.current.ambientLight < 0.35) {
            const starAlpha = (0.35 - this.current.ambientLight) / 0.35;
            ctx.fillStyle = `rgba(255,255,255,${starAlpha * 0.8})`;
            const seed = 12345;
            for (let i = 0; i < 40; i++) {
                const sx = Math.round((seed * (i + 1) * 7) % w);
                const sy = Math.round((seed * (i + 1) * 13) % (h * 0.5));
                ctx.fillRect(sx, sy, 1, 1);
            }
        }
    }
}
