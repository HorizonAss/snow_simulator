/**
 * config.js — All constants, defaults, color palettes, physics constants
 * Global CONFIG object accessible by all modules
 */
const CONFIG = {
  MAX_SNOWFLAKES: 2000,
  TERRAIN_SAMPLE_INTERVAL: 8,
  PANEL_WIDTH: 280,
  PIXEL_SCALE: 4,  // render at 1/4 resolution, scale up for pixel look

  // Live-adjustable parameters (modified by UI sliders)
  params: {
    temperature: -5,
    humidity: 75,
    pressure: 1013,
    windSpeed: 3,
    windDirection: 270,
    snowfallRate: 5,
    groundTemp: -2,
    showWind: false,
    timeOfDay: 'night'
  },

  // Parameter ranges for sliders
  ranges: {
    temperature: { min: -25, max: 2, step: 1, unit: '°C' },
    humidity: { min: 30, max: 100, step: 1, unit: '%' },
    pressure: { min: 950, max: 1050, step: 1, unit: 'hPa' },
    windSpeed: { min: 0, max: 15, step: 0.5, unit: 'm/s' },
    windDirection: { min: 0, max: 360, step: 5, unit: '°' },
    snowfallRate: { min: 1, max: 10, step: 1, unit: '级' },
    groundTemp: { min: -10, max: 10, step: 0.5, unit: '°C' }
  },

  // Nakaya snowflake types based on temperature
  snowflakeTypes: [
    { name: 'dry', tempMin: -25, tempMax: -15, shape: 'dot', sizeMin: 2, sizeMax: 4, termVelMin: 30, termVelMax: 60 },
    { name: 'dendrite', tempMin: -15, tempMax: -10, shape: 'hexstar', sizeMin: 5, sizeMax: 10, termVelMin: 50, termVelMax: 90 },
    { name: 'plate', tempMin: -10, tempMax: -5, shape: 'hexagon', sizeMin: 4, sizeMax: 7, termVelMin: 60, termVelMax: 100 },
    { name: 'wet', tempMin: -5, tempMax: 2, shape: 'circle', sizeMin: 6, sizeMax: 13, termVelMin: 90, termVelMax: 160 }
  ],

  // Time-of-day presets: grayscale [r, g, b]
  timePresets: {
    morning: {
      skyTop: [180, 180, 180], skyBottom: [220, 220, 220],
      ambientLight: 0.7, snowTint: [255, 255, 255], label: '早晨'
    },
    noon: {
      skyTop: [200, 200, 200], skyBottom: [240, 240, 240],
      ambientLight: 1.0, snowTint: [255, 255, 255], label: '正午'
    },
    dusk: {
      skyTop: [100, 100, 100], skyBottom: [60, 60, 60],
      ambientLight: 0.5, snowTint: [200, 200, 200], label: '黄昏'
    },
    night: {
      skyTop: [0, 0, 0], skyBottom: [20, 20, 20],
      ambientLight: 0.2, snowTint: [255, 255, 255], label: '夜晚'
    }
  },

  // Scoring weights
  scoring: {
    serenity: 0.30,
    magnificence: 0.30,
    realism: 0.25,
    aesthetics: 0.15
  },

  // Terrain generation
  terrain: {
    octaves: 3,
    persistence: 0.5,
    baseScale: 0.004,
    minHeightRatio: 0.30,
    maxHeightRatio: 0.65,
    hillCount: { min: 2, max: 5 },
    angleOfRepose: 3.0,
    meltRate: 1.5,    // snow melt speed per degree per second
    freezeRate: 1.0   // water freeze speed per degree per second
  },

  // Physics constants (pixel-space adapted)
  physics: {
    gravity: 200,        // px/s²
    airDensityBase: 1.225,
    dragCoefficient: 0.8,
    buoyancyFactor: 0.05
  },

  // Gust parameters
  wind: {
    gustIntervalMin: 3,
    gustIntervalMax: 8,
    gustDuration: 1.5,
    gustMultiplier: 2.5,
    noiseScale: 200,
    noiseSpeed: 0.3
  }
};

/**
 * Get the snowflake type based on current temperature
 */
function getSnowflakeType(temperature) {
  for (const type of CONFIG.snowflakeTypes) {
    if (temperature >= type.tempMin && temperature < type.tempMax) {
      return type;
    }
  }
  // Default: if temp >= 2, return wet; if < -25, return dry
  if (temperature >= 2) return CONFIG.snowflakeTypes[3];
  return CONFIG.snowflakeTypes[0];
}

/**
 * Linearly interpolate between two [r,g,b] colors
 */
function lerpColor(c1, c2, t) {
  t = Math.max(0, Math.min(1, t));
  return [
    Math.round(c1[0] + (c2[0] - c1[0]) * t),
    Math.round(c1[1] + (c2[1] - c1[1]) * t),
    Math.round(c1[2] + (c2[2] - c1[2]) * t)
  ];
}

function rgbStr(c, alpha) {
  if (alpha !== undefined) return `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

function lerp(a, b, t) {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function randRange(min, max) {
  return min + Math.random() * (max - min);
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}
