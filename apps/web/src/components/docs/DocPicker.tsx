import type { FileKind } from '@everything/docs';

import { acceptFor } from '../../lib/docs/files';
import { ErrorNote, FileDrop } from '../ui';
import { RecentFiles } from './RecentFiles';
import type { useDocOpener } from './useDocOpener';

type Props = {
  kinds: readonly FileKind[];
  opener: ReturnType<typeof useDocOpener>;
  label: string;
  hint: string;
};

/** A viewer with nothing open: pick a file, or reopen a recent one. */
export function DocPicker({ kinds, opener, label, hint }: Props) {
  return (
    <div className="flex flex-col gap-5">
      <FileDrop
        files={[]}
        onChange={(files) => {
          if (files[0]) void opener.open(files[0]);
        }}
        accept={acceptFor(kinds)}
        label={label}
        hint={hint}
      />
      {opener.error ? <ErrorNote>{opener.error}</ErrorNote> : null}
      <RecentFiles
        entries={opener.recents}
        onOpen={(e) => void opener.openRecent(e)}
        onClear={opener.clearRecents}
      />
    </div>
  );
}
