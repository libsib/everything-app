export type StampMode = 'watermark' | 'numbers';
export type WatermarkStrength = 'light' | 'medium' | 'strong';
export type WatermarkPosition = 'diagonal' | 'center' | 'bottom';
export type NumberFormat = 'plain' | 'of-total' | 'page';
export type NumberPosition = 'bottom-center' | 'bottom-right' | 'top-right';

export type WatermarkOptions = {
  text: string;
  strength: WatermarkStrength;
  position: WatermarkPosition;
};
export type NumberOptions = { format: NumberFormat; position: NumberPosition };

export const WATERMARK_MAX_LENGTH = 60;

export const MODE_OPTIONS = [
  { value: 'watermark', label: 'Watermark' },
  { value: 'numbers', label: 'Page numbers' },
] as const;

export const STRENGTH_OPTIONS = [
  { value: 'light', label: 'Light' },
  { value: 'medium', label: 'Medium' },
  { value: 'strong', label: 'Strong' },
] as const;

export const WATERMARK_POSITION_OPTIONS = [
  { value: 'diagonal', label: 'Diagonal' },
  { value: 'center', label: 'Center' },
  { value: 'bottom', label: 'Bottom' },
] as const;

export const NUMBER_FORMAT_OPTIONS = [
  { value: 'plain', label: '1' },
  { value: 'of-total', label: '1 of N' },
  { value: 'page', label: 'Page 1' },
] as const;

export const NUMBER_POSITION_OPTIONS = [
  { value: 'bottom-center', label: 'Bottom', hint: 'center' },
  { value: 'bottom-right', label: 'Bottom', hint: 'right' },
  { value: 'top-right', label: 'Top', hint: 'right' },
] as const;
