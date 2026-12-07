import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Screen } from '../ui/Screen';
import { Text } from '../ui/Text';
import { receiveFile, VIEWER_FOR_KIND } from './incoming';

/** Route for "Open with Everything": copies the file, then hands it to the matching viewer. */
export function OpenIncomingScreen() {
  const { uri } = useLocalSearchParams<{ uri?: string }>();
  const [failure, setFailure] = useState<string | null>(null);
  const problem = uri ? failure : 'No file was given.';

  useEffect(() => {
    if (!uri) return;
    let live = true;
    receiveFile(uri).then(
      ({ kind, item }) => {
        if (!live) return;
        if (!kind) {
          setFailure('Everything can’t open this kind of file.');
          return;
        }
        router.replace({
          pathname: VIEWER_FOR_KIND[kind],
          params: { shared: JSON.stringify([item]), ts: String(Date.now()) },
        });
      },
      () => live && setFailure('This file couldn’t be read. Try sharing it to Everything instead.'),
    );
    return () => {
      live = false;
    };
  }, [uri]);

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Opening…' }} />
      {problem ? (
        <Card>
          <Text>{problem}</Text>
          <Button label="Go to home" icon="home-outline" onPress={() => router.replace('/')} />
        </Card>
      ) : (
        <ActivityIndicator />
      )}
    </Screen>
  );
}
