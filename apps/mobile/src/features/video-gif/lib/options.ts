export const LENGTHS = [
  { value: '2', label: '2s' },
  { value: '3', label: '3s' },
  { value: '5', label: '5s' },
  { value: '8', label: '8s' },
] as const;

export const WIDTHS = [
  { value: '320', label: 'Small', hint: '320px' },
  { value: '480', label: 'Medium', hint: '480px' },
  { value: '640', label: 'Large', hint: '640px' },
] as const;

export const FPS = [
  { value: '10', label: '10 fps', hint: 'Smaller' },
  { value: '15', label: '15 fps', hint: 'Smoother' },
] as const;

export type LengthValue = (typeof LENGTHS)[number]['value'];
export type WidthValue = (typeof WIDTHS)[number]['value'];
export type FpsValue = (typeof FPS)[number]['value'];

/**
 * Very rough GIF size guess: palette GIFs of real footage land around
 * 0.08–0.15 bytes per pixel per frame. Only used for a "~X MB" hint.
 */
export function estimateGifBytes(width: number, height: number, fps: number, sec: number): number {
  return Math.round(width * height * fps * sec * 0.12);
}
