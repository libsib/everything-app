import type { FileKind } from '@everything/docs';
import { ActivityIndicator } from 'react-native';

import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Screen } from '../ui/Screen';
import { Text } from '../ui/Text';
import { useTheme } from '../ui/theme';
import { RecentDocs, useRecentDocs } from './RecentDocs';
import type { useOpenDoc } from './useOpenDoc';

type Props = {
  kinds: readonly FileKind[];
  hint: string;
  chooseLabel: string;
  doc: ReturnType<typeof useOpenDoc>;
};

/** What a viewer shows with no file open: pick a file, or reopen a recent one. */
export function ViewerStart({ kinds, hint, chooseLabel, doc }: Props) {
  const t = useTheme();
  const { recents, clear } = useRecentDocs(kinds);
  return (
    <Screen>
      <Text muted>{hint}</Text>
      <Button
        label={chooseLabel}
        icon="folder-open-outline"
        onPress={doc.choose}
        disabled={doc.opening}
      />
      {doc.opening && <ActivityIndicator />}
      {doc.error && (
        <Card>
          <Text style={{ color: t.danger }}>{doc.error}</Text>
        </Card>
      )}
      <RecentDocs
        recents={recents}
        onOpen={(r) => void doc.open(r)}
        onClear={clear}
        disabled={doc.opening}
      />
    </Screen>
  );
}
