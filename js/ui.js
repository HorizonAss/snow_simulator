/**
 * ui.js — Control panel binding & keyboard shortcuts
 */
class UIManager {
    constructor(sky, terrain, snowSystem, scoring) {
        this.sky = sky;
        this.terrain = terrain;
        this.snowSystem = snowSystem;
        this.scoring = scoring;
        this.panelVisible = true;
        this.paused = false;
        this.panel = document.getElementById('control-panel');
        this._bindSliders();
        this._bindButtons();
        this._bindKeyboard();
    }

    _bindSliders() {
        const sliders = [
            { id: 'temperature', param: 'temperature' },
            { id: 'humidity', param: 'humidity' },
            { id: 'pressure', param: 'pressure' },
            { id: 'windSpeed', param: 'windSpeed' },
            { id: 'windDirection', param: 'windDirection' },
            { id: 'snowfallRate', param: 'snowfallRate' },
            { id: 'groundTemp', param: 'groundTemp' }
        ];

        for (const s of sliders) {
            const slider = document.getElementById(s.id);
            const value = document.getElementById(s.id + 'Value');
            if (!slider || !value) continue;
            slider.value = CONFIG.params[s.param];
            value.textContent = CONFIG.params[s.param] + (CONFIG.ranges[s.param]?.unit || '');

            slider.addEventListener('input', () => {
                CONFIG.params[s.param] = parseFloat(slider.value);
                value.textContent = slider.value + (CONFIG.ranges[s.param]?.unit || '');
            });
        }

        // Wind viz checkbox
        const windCb = document.getElementById('showWind');
        if (windCb) {
            windCb.checked = CONFIG.params.showWind;
            windCb.addEventListener('change', () => {
                CONFIG.params.showWind = windCb.checked;
            });
        }
    }

    _bindButtons() {
        // Time of day buttons
        const todBtns = document.querySelectorAll('.tod-btn');
        todBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                todBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.sky.setTimeOfDay(btn.dataset.tod);
            });
        });

        // Regenerate terrain
        const regenBtn = document.getElementById('regenTerrain');
        if (regenBtn) {
            regenBtn.addEventListener('click', () => {
                const canvas = document.getElementById('snowCanvas');
                const ps = CONFIG.PIXEL_SCALE;
                this.terrain.generate(
                    Math.ceil(canvas.width / ps),
                    Math.ceil(canvas.height / ps)
                );
            });
        }

        // Toggle scoring
        const scoreToggle = document.getElementById('toggleScore');
        if (scoreToggle) {
            scoreToggle.addEventListener('click', () => {
                scoreToggle.classList.toggle('active');
            });
        }
    }

    _bindKeyboard() {
        document.addEventListener('keydown', (e) => {
            switch (e.key.toLowerCase()) {
                case 'h':
                    this.panelVisible = !this.panelVisible;
                    this.panel.classList.toggle('hidden', !this.panelVisible);
                    break;
                case 'r':
                    this.scoring.showReport = !this.scoring.showReport;
                    break;
                case 'g':
                    const canvas = document.getElementById('snowCanvas');
                    const ps = CONFIG.PIXEL_SCALE;
                    this.terrain.generate(
                        Math.ceil(canvas.width / ps),
                        Math.ceil(canvas.height / ps)
                    );
                    break;
                case ' ':
                    e.preventDefault();
                    this.paused = !this.paused;
                    document.getElementById('pauseIndicator').classList.toggle('show', this.paused);
                    break;
                case 'escape':
                    // Not closing window, but could hide report
                    this.scoring.showReport = false;
                    break;
                case '1': this.sky.setTimeOfDay('morning'); this._highlightTod('morning'); break;
                case '2': this.sky.setTimeOfDay('noon'); this._highlightTod('noon'); break;
                case '3': this.sky.setTimeOfDay('dusk'); this._highlightTod('dusk'); break;
                case '4': this.sky.setTimeOfDay('night'); this._highlightTod('night'); break;
                case 'f11':
                    e.preventDefault();
                    document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
                    break;
            }
        });
    }

    _highlightTod(tod) {
        document.querySelectorAll('.tod-btn').forEach(b => {
            b.classList.toggle('active', b.dataset.tod === tod);
        });
    }
}
