import type { PickedVideo } from '@/core/media';

import { Card, formatBytes, formatDuration, Text } from '../ui';

export function VideoSummary({ video }: { video: PickedVideo }) {
  return (
    <Card>
      <Text variant="heading" numberOfLines={1}>
        {video.name}
      </Text>
      <Text muted>
        {formatBytes(video.size)} · {video.width}×{video.height} ·{' '}
        {formatDuration(video.durationMs)}
      </Text>
    </Card>
  );
}
