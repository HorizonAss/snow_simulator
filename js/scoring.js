/**
 * scoring.js — Real-time scoring with gauge + report card
 */
class ScoringSystem {
    constructor() {
        this.serenity = 50;
        this.magnificence = 50;
        this.realism = 50;
        this.aesthetics = 50;
        this.total = 50;
        this.windHistory = [];
        this.showReport = false;
    }

    update(dt, snowSystem, terrain, windField) {
        const p = CONFIG.params;
        const w = CONFIG.scoring;

        // --- Serenity: low wind variance + moderate snowfall ---
        this.windHistory.push(p.windSpeed);
        if (this.windHistory.length > 120) this.windHistory.shift();
        const avgWind = this.windHistory.reduce((a, b) => a + b, 0) / this.windHistory.length;
        let windVar = 0;
        for (const v of this.windHistory) windVar += (v - avgWind) * (v - avgWind);
        windVar = Math.sqrt(windVar / this.windHistory.length);
        const windStability = 1 - clamp(windVar / 15, 0, 1);
        const rateFactor = 1 - clamp(p.snowfallRate / 10, 0, 1) * 0.5;
        this.serenity = lerp(this.serenity, 100 * windStability * rateFactor, dt * 0.5);

        // --- Magnificence: snow coverage + average depth ---
        if (terrain && terrain.sampleCount > 0) {
            let coveredCount = 0, totalDepth = 0;
            for (let i = 0; i < terrain.sampleCount; i++) {
                if (terrain.snowDepth[i] > 1) coveredCount++;
                totalDepth += terrain.snowDepth[i];
            }
            const coverage = coveredCount / terrain.sampleCount;
            const avgDepth = totalDepth / terrain.sampleCount;
            const depthScore = Math.min(1, avgDepth / 50);
            this.magnificence = lerp(this.magnificence, 100 * coverage * depthScore, dt * 0.3);
        }

        // --- Realism: params close to typical Beijing winter ---
        const typicalTemp = -5, typicalHumid = 70;
        const tempDev = Math.abs(p.temperature - typicalTemp) / 27; // range is 27
        const humidDev = Math.abs(p.humidity - typicalHumid) / 70;
        const humidFactor = p.humidity >= 50 ? 1 : p.humidity / 50;
        this.realism = lerp(this.realism, 100 * (1 - tempDev) * (1 - humidDev) * humidFactor, dt * 0.5);

        // --- Aesthetics: snowflake diversity + terrain smoothness ---
        const activeTypes = new Set();
        if (snowSystem) {
            for (const f of snowSystem.pool) {
                if (f.active) activeTypes.add(f.typeName);
            }
        }
        const diversity = Math.min(1, activeTypes.size / 3);
        // Terrain smoothness: lower variance in height = smoother
        let terrSmooth = 1;
        if (terrain && terrain.sampleCount > 2) {
            let diffs = 0;
            for (let i = 1; i < terrain.sampleCount; i++) {
                diffs += Math.abs(terrain.samples[i] - terrain.samples[i - 1]);
            }
            terrSmooth = 1 - clamp(diffs / (terrain.sampleCount * 20), 0, 1);
        }
        this.aesthetics = lerp(this.aesthetics, 100 * (diversity * 0.6 + terrSmooth * 0.4), dt * 0.5);

        // --- Total ---
        this.total = this.serenity * w.serenity + this.magnificence * w.magnificence
            + this.realism * w.realism + this.aesthetics * w.aesthetics;
    }

    getReport() {
        const s = Math.round(this.total);
        if (s >= 90) return { icon: '[S]', title: '冰雪奇缘', desc: '完美的冬日童话，每一片雪花都在起舞' };
        if (s >= 70) return { icon: '[A]', title: '瑞雪兆丰年', desc: '一场令人心旷神怡的好雪' };
        if (s >= 50) return { icon: '[B]', title: '雨夹雪', desc: '还差一点点就是完美的雪景了' };
        if (s >= 30) return { icon: '[C]', title: '风雪交加', desc: '暴风很猛，但雪景嘛……一般般' };
        return { icon: '[D]', title: '干燥警告', desc: '这真的是在下雪吗？' };
    }

    drawGauge(ctx, x, y, r) {
        const score = Math.round(this.total);
        const startAngle = Math.PI * 0.75;
        const endAngle = Math.PI * 2.25;
        const scoreAngle = startAngle + (endAngle - startAngle) * (score / 100);

        // Background arc
        ctx.beginPath();
        ctx.arc(x, y, r, startAngle, endAngle);
        ctx.strokeStyle = 'rgba(255,255,255,0.15)';
        ctx.lineWidth = 2;
        ctx.lineCap = 'butt';
        ctx.stroke();

        // Score arc — monochrome
        ctx.beginPath();
        ctx.arc(x, y, r, startAngle, scoreAngle);
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.lineCap = 'butt';
        ctx.stroke();

        // Score number
        ctx.fillStyle = '#fff';
        ctx.font = `bold ${Math.round(r * 0.7)}px monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(score, x, y);

        ctx.font = `${Math.round(r * 0.3)}px monospace`;
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.fillText('分', x, y + r * 0.5);
    }

    drawReport(ctx, w, h) {
        if (!this.showReport) return;
        const report = this.getReport();
        const rw = 360, rh = 280;
        const rx = (w - rw) / 2, ry = (h - rh) / 2;

        // Backdrop
        ctx.fillStyle = 'rgba(0,0,0,0.7)';
        ctx.fillRect(0, 0, w, h);

        // Card — monochrome
        ctx.fillStyle = '#111';
        ctx.strokeStyle = '#666';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(rx, ry, rw, rh, 0);
        ctx.fill(); ctx.stroke();

        // Icon
        ctx.font = '48px serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fff';
        ctx.fillText(report.icon, rx + rw / 2, ry + 60);

        // Title
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 24px monospace';
        ctx.fillText(report.title, rx + rw / 2, ry + 110);

        // Score
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 40px monospace';
        ctx.fillText(Math.round(this.total) + ' 分', rx + rw / 2, ry + 165);

        // Description
        ctx.fillStyle = '#aaa';
        ctx.font = '14px monospace';
        ctx.fillText(report.desc, rx + rw / 2, ry + 210);

        // Metrics
        ctx.font = '12px monospace';
        ctx.fillStyle = '#777';
        const metrics = `宁静${Math.round(this.serenity)} | 壮丽${Math.round(this.magnificence)} | 真实${Math.round(this.realism)} | 美观${Math.round(this.aesthetics)}`;
        ctx.fillText(metrics, rx + rw / 2, ry + 245);

        ctx.fillText('按 R 关闭', rx + rw / 2, ry + rh - 10);
    }
}
