import type { ToolInfo } from '@everything/catalog';
import type { Href } from 'expo-router';

import type { IconName } from '../ui/Icon';

export type { ToolCategory } from '@everything/catalog';

/**
 * Every feature exports one of these: the shared catalog entry (`@everything/catalog`)
 * plus app-only routing. The home screen and registry only know about manifests —
 * never about a feature's internals.
 *
 * Build it as `{ ...getTool('<id>'), href: '/tools/<id>' }`: `getTool` returns the
 * literal-typed entry, so a catalog icon that isn't a MaterialCommunityIcons name
 * fails to type-check here.
 */
export interface ToolManifest extends ToolInfo {
  /** MaterialCommunityIcons name. */
  icon: IconName;
  /** Route that opens the tool. Omit for "coming soon" entries. */
  href?: Href;
}
