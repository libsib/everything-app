import type { ToolManifest } from '@/core/types/tool';

export const manifest: ToolManifest = {
  id: 'voice-recorder',
  title: 'Voice recorder',
  description: 'Record voice notes and keep them on device',
  category: 'audio',
  icon: 'microphone-outline',
  keywords: ['record', 'recorder', 'voice', 'memo', 'dictaphone', 'audio note', 'mic'],
  href: '/tools/voice-recorder',
};
