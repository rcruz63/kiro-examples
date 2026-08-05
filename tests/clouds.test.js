import { describe, it, expect } from 'vitest';

/**
 * Configuration values matching the flattened CONFIG in the game.
 */
const CONFIG = {
  width: 480,
  height: 640,
  scoreBarHeight: 40
};

/**
 * initClouds extracted from index.html for testing.
 */
function initClouds(clouds) {
  for (let i = 0; i < 8; i++) {
    const opacity = 0.3 + Math.random() * 0.5;
    clouds.push({
      x: Math.random() * CONFIG.width,
      y: 20 + Math.random() * 300,
      width: 60 + Math.random() * 80,
      height: 30 + Math.random() * 40,
      opacity: opacity,
      speed: opacity * 2
    });
  }
}

/**
 * updateClouds extracted from index.html for testing.
 */
function updateClouds(clouds, dt) {
  for (let i = 0; i < clouds.length; i++) {
    clouds[i].x -= clouds[i].speed * dt;
    if (clouds[i].x + clouds[i].width < 0) {
      clouds[i].x = CONFIG.width;
    }
  }
}

describe('Cloud initialisation and scrolling — Task 7.3', () => {
  describe('initClouds', () => {
    it('creates exactly 8 clouds', () => {
      const clouds = [];
      initClouds(clouds);
      expect(clouds.length).toBe(8);
    });

    it('each cloud has opacity in [0.3, 0.8]', () => {
      const clouds = [];
      initClouds(clouds);
      for (const cloud of clouds) {
        expect(cloud.opacity).toBeGreaterThanOrEqual(0.3);
        expect(cloud.opacity).toBeLessThanOrEqual(0.8);
      }
    });

    it('speed equals opacity * 2 for each cloud', () => {
      const clouds = [];
      initClouds(clouds);
      for (const cloud of clouds) {
        expect(cloud.speed).toBeCloseTo(cloud.opacity * 2);
      }
    });

    it('cloud x positions are within [0, CONFIG.width)', () => {
      const clouds = [];
      initClouds(clouds);
      for (const cloud of clouds) {
        expect(cloud.x).toBeGreaterThanOrEqual(0);
        expect(cloud.x).toBeLessThan(CONFIG.width);
      }
    });

    it('cloud y positions are within [20, 320)', () => {
      const clouds = [];
      initClouds(clouds);
      for (const cloud of clouds) {
        expect(cloud.y).toBeGreaterThanOrEqual(20);
        expect(cloud.y).toBeLessThan(320);
      }
    });

    it('cloud widths are within [60, 140)', () => {
      const clouds = [];
      initClouds(clouds);
      for (const cloud of clouds) {
        expect(cloud.width).toBeGreaterThanOrEqual(60);
        expect(cloud.width).toBeLessThan(140);
      }
    });

    it('cloud heights are within [30, 70)', () => {
      const clouds = [];
      initClouds(clouds);
      for (const cloud of clouds) {
        expect(cloud.height).toBeGreaterThanOrEqual(30);
        expect(cloud.height).toBeLessThan(70);
      }
    });
  });

  describe('updateClouds', () => {
    it('moves clouds left by speed * dt', () => {
      const clouds = [{ x: 200, y: 100, width: 80, height: 40, opacity: 0.5, speed: 1.0 }];
      const dt = 1 / 60;
      const initialX = clouds[0].x;
      updateClouds(clouds, dt);
      expect(clouds[0].x).toBeCloseTo(initialX - 1.0 * dt);
    });

    it('wraps cloud to right edge when fully off-screen left', () => {
      const clouds = [{ x: -81, y: 100, width: 80, height: 40, opacity: 0.6, speed: 1.2 }];
      // cloud.x + cloud.width = -81 + 80 = -1 < 0 → should wrap
      updateClouds(clouds, 1 / 60);
      expect(clouds[0].x).toBe(CONFIG.width);
    });

    it('does not wrap cloud that is partially visible', () => {
      const clouds = [{ x: -79, y: 100, width: 80, height: 40, opacity: 0.4, speed: 0.8 }];
      // cloud.x + cloud.width = -79 + 80 = 1 > 0 → should not wrap
      const dt = 1 / 60;
      const expectedX = -79 - 0.8 * dt;
      updateClouds(clouds, dt);
      expect(clouds[0].x).toBeCloseTo(expectedX);
    });

    it('higher opacity clouds move faster (parallax effect)', () => {
      const clouds = [
        { x: 200, y: 50, width: 80, height: 40, opacity: 0.3, speed: 0.6 },
        { x: 200, y: 150, width: 80, height: 40, opacity: 0.8, speed: 1.6 }
      ];
      const dt = 1;
      updateClouds(clouds, dt);
      // Higher opacity cloud moved further left
      expect(clouds[1].x).toBeLessThan(clouds[0].x);
    });
  });
});
