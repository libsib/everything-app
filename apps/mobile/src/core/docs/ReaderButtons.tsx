import { IconButton } from '../ui/IconButton';
import { FONT_STEPS, type useReadingSettings } from './readingSettings';

/** Smaller / larger text buttons for a viewer's toolbar. */
export function FontSizeButtons({ settings }: { settings: ReturnType<typeof useReadingSettings> }) {
  const { fontStep, update } = settings;
  return (
    <>
      <IconButton
        icon="format-font-size-decrease"
        label="Smaller text"
        disabled={fontStep === 0}
        onPress={() => update({ fontStep: fontStep - 1 })}
      />
      <IconButton
        icon="format-font-size-increase"
        label="Larger text"
        disabled={fontStep === FONT_STEPS.length - 1}
        onPress={() => update({ fontStep: fontStep + 1 })}
      />
    </>
  );
}

/** Header button that closes the file and goes back to the viewer's start (recents). */
export function OpenAnotherButton({ onPress }: { onPress: () => void }) {
  return <IconButton icon="folder-open-outline" label="Open another file" onPress={onPress} />;
}
