/** Pure glue for the presets page (the presets and search maths are in @everything/media). */
import {
  KB_TARGET_OPTIONS,
  parseCustomKb,
  type KbTargetOption,
} from '@everything/media/image/presets';
import { formatBytes, percentSaved } from '@everything/shared';

import { sizeChange } from '../../../lib/imageFiles';

/** The KB target picked (a preset or the typed custom value), or null if invalid. */
export function targetKbFor(option: KbTargetOption, custom: string): number | null {
  if (option === 'custom') return parseCustomKb(custom);
  return KB_TARGET_OPTIONS.find((o) => o.value === option)?.kb ?? null;
}

type Item = { width?: number; height?: number; blob: { size: number } };

/** Title and subtitle of the done card, worded like the app. */
export function presetsSummary(
  items: readonly Item[],
  beforeBytes: number,
  afterBytes: number,
): { title: string; subtitle: string } {
  const dims = (it: Item) => `${it.width}×${it.height}`;
  const sizes = beforeBytes > 0 ? sizeChange(beforeBytes, afterBytes) : formatBytes(afterBytes);
  if (items.length === 1) {
    return { title: `${dims(items[0])} · ${formatBytes(items[0].blob.size)}`, subtitle: sizes };
  }
  const allSame = items.every((it) => dims(it) === dims(items[0]));
  const pct = beforeBytes > 0 ? percentSaved(beforeBytes, afterBytes) : 0;
  return {
    title: pct > 0 ? `${pct}% smaller (${items.length} images)` : `Done (${items.length} images)`,
    subtitle: `${allSame ? dims(items[0]) : items.map(dims).join(', ')} · ${sizes}`,
  };
}
