/*
 * Foundry draws the canvas with all pixels of the screen, or with one pixel per CSS pixel (its Pixel Resolution Scaling
 * setting). This allows steps in between and one below. The browser stretches the canvas to the size of the window.
 */

/** Pixels per CSS pixel, by value of the setting. "default" leaves it to Foundry. */
export const RESOLUTIONS = { r150: 1.5, r125: 1.25, r100: 1, r75: 0.75 };

/** Never more than Foundry would use on this screen. */
export const limitResolution = (resolution, value) => Math.min(resolution, RESOLUTIONS[value] ?? Infinity);
