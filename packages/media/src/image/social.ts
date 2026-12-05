/** Social-media upload sizes, shared by the image-resize and image-presets tools. */

export type SocialSizeId =
  | 'instagram-post'
  | 'instagram-portrait'
  | 'instagram-story'
  | 'facebook-cover'
  | 'x-post'
  | 'x-header'
  | 'linkedin-post'
  | 'linkedin-banner'
  | 'youtube-thumbnail'
  | 'whatsapp-dp';

export type SocialSize = {
  id: SocialSizeId;
  /** Platform, for grouping ("Instagram"). */
  platform: string;
  label: string;
  width: number;
  height: number;
};

/** Recommended upload sizes (2026). One source for image-resize and image-presets. */
export const SOCIAL_SIZES: readonly SocialSize[] = [
  { id: 'instagram-post', platform: 'Instagram', label: 'Post', width: 1080, height: 1080 },
  {
    id: 'instagram-portrait',
    platform: 'Instagram',
    label: 'Portrait',
    width: 1080,
    height: 1350,
  },
  { id: 'instagram-story', platform: 'Instagram', label: 'Story', width: 1080, height: 1920 },
  { id: 'facebook-cover', platform: 'Facebook', label: 'Cover', width: 851, height: 315 },
  { id: 'x-post', platform: 'X', label: 'Post', width: 1600, height: 900 },
  { id: 'x-header', platform: 'X', label: 'Header', width: 1500, height: 500 },
  { id: 'linkedin-post', platform: 'LinkedIn', label: 'Post', width: 1200, height: 627 },
  { id: 'linkedin-banner', platform: 'LinkedIn', label: 'Banner', width: 1584, height: 396 },
  { id: 'youtube-thumbnail', platform: 'YouTube', label: 'Thumbnail', width: 1280, height: 720 },
  { id: 'whatsapp-dp', platform: 'WhatsApp', label: 'DP', width: 640, height: 640 },
];

export function socialSize(id: SocialSizeId): SocialSize {
  const found = SOCIAL_SIZES.find((s) => s.id === id);
  if (!found) throw new Error(`Unknown social size: ${id}`);
  return found;
}

/** "Instagram Post · 1080×1080". */
export function socialSizeLabel(s: SocialSize): string {
  return `${s.platform} ${s.label} · ${s.width}×${s.height}`;
}
