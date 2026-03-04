/**
 * main.js — Entry point with pixelation post-processing for pixel art look
 */
(function () {
    const canvas = document.getElementById('snowCanvas');
    const ctx = canvas.getContext('2d');

    // Offscreen canvas for pixelation
    const offCanvas = document.createElement('canvas');
    const offCtx = offCanvas.getContext('2d');

    let terrain, windField, snowSystem, sky, scoring, ui;
    let lastTime = 0;

    function resizeCanvas() {
        const panel = document.getElementById('control-panel');
        const pw = panel && !panel.classList.contains('hidden')
            ? CONFIG.PANEL_WIDTH : 0;
        canvas.width = window.innerWidth - pw;
        canvas.height = window.innerHeight;

        // Offscreen at 1/PIXEL_SCALE resolution
        const ps = CONFIG.PIXEL_SCALE;
        offCanvas.width = Math.ceil(canvas.width / ps);
        offCanvas.height = Math.ceil(canvas.height / ps);

        if (terrain && terrain.sampleCount > 0) {
            terrain.generate(offCanvas.width, offCanvas.height);
        }
    }

    function init() {
        terrain = new Terrain();
        windField = new WindField();
        snowSystem = new SnowflakeSystem();
        sky = new Sky();
        scoring = new ScoringSystem();

        resizeCanvas();
        terrain.generate(offCanvas.width, offCanvas.height);

        ui = new UIManager(sky, terrain, snowSystem, scoring);

        window.addEventListener('resize', resizeCanvas);
        const observer = new MutationObserver(resizeCanvas);
        observer.observe(document.getElementById('control-panel'), { attributes: true, attributeFilter: ['class'] });

        lastTime = performance.now();
        requestAnimationFrame(loop);
    }

    function loop(timestamp) {
        requestAnimationFrame(loop);
        const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
        lastTime = timestamp;

        if (ui.paused) {
            drawPauseOverlay();
            return;
        }

        const ow = offCanvas.width, oh = offCanvas.height;

        // Update
        windField.update(dt, terrain);
        sky.update(dt);
        snowSystem.update(dt, windField, terrain);
        terrain.meltFreezeCycle(dt);
        terrain.windDrift(dt, windField);
        scoring.update(dt, snowSystem, terrain, windField);

        // Draw to offscreen (low-res)
        offCtx.clearRect(0, 0, ow, oh);
        sky.draw(offCtx, ow, oh);
        if (CONFIG.params.showWind) windField.draw(offCtx);
        terrain.draw(offCtx);
        snowSystem.draw(offCtx, sky.getSnowTint());
        scoring.drawGauge(offCtx, ow - 14, 16, 9);
        terrain.drawLegend(offCtx);

        // Scale up to main canvas with nearest-neighbor (pixel effect)
        ctx.imageSmoothingEnabled = false;
        ctx.mozImageSmoothingEnabled = false;
        ctx.webkitImageSmoothingEnabled = false;
        ctx.msImageSmoothingEnabled = false;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(offCanvas, 0, 0, canvas.width, canvas.height);

        // Draw overlays at full resolution (report card, FPS)
        ctx.imageSmoothingEnabled = true;
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.font = '11px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`${Math.round(1 / dt)} FPS | ${snowSystem.getActiveCount()} *`, 10, canvas.height - 10);

        // Report card at full res
        scoring.drawReport(ctx, canvas.width, canvas.height);
    }

    function drawPauseOverlay() {
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 28px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('|| PAUSED', canvas.width / 2, canvas.height / 2);
        ctx.font = '14px monospace';
        ctx.fillText('SPACE to continue', canvas.width / 2, canvas.height / 2 + 35);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
