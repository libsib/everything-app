import {
  COMPRESS_KIND_LABEL,
  detectCompressKind,
  type CompressKind,
} from '@everything/media/compress-hub';
import { formatBytes } from '@everything/shared';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';

import { Icon } from '../../components/Icon';
import { Card, ErrorNote, FileDrop, Note } from '../../components/ui';
import { handOff } from '../../lib/handoff';
import { KINDS, WEB_COMPRESSOR } from './lib/route';

export default function CompressHubTool() {
  const navigate = useNavigate();
  const [picked, setPicked] = useState<{ file: File; kind: CompressKind | null } | null>(null);

  const pick = (files: File[]) => {
    const file = files[0];
    if (!file) {
      setPicked(null);
      return;
    }
    const kind = detectCompressKind(file.name, file.type);
    const toolId = kind ? WEB_COMPRESSOR[kind] : null;
    if (toolId) {
      // Same hand-off as the app: the compressor opens with the file already chosen.
      handOff(toolId, [file]);
      void navigate({ to: '/tools/$toolId', params: { toolId } });
      return;
    }
    setPicked({ file, kind });
  };

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Pick any file and it opens in the right compressor, ready to go.
      </p>

      <FileDrop
        files={picked ? [picked.file] : []}
        onChange={pick}
        label="Drop a file to compress"
        hint="Photos and PDFs compress here; video and audio in the app"
      />

      {picked && picked.kind ? (
        <Note icon="cellphone">
          {COMPRESS_KIND_LABEL[picked.kind]} needs the Everything app for now: it uses FFmpeg, which
          isn’t in the website yet.
        </Note>
      ) : null}
      {picked && !picked.kind ? (
        <ErrorNote>
          Can’t compress “{picked.file.name}” ({formatBytes(picked.file.size)}) yet. Try a photo,
          PDF, video or audio file.
        </ErrorNote>
      ) : null}

      <Card>
        <h3 className="font-semibold">What it handles</h3>
        <ul className="flex flex-col gap-3">
          {KINDS.map(({ kind, icon, formats }) => (
            <li key={kind} className="flex items-center gap-3">
              <Icon name={icon} size={22} className="shrink-0 text-zinc-500 dark:text-zinc-400" />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{COMPRESS_KIND_LABEL[kind]}</p>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">{formats}</p>
              </div>
              <span
                className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                  WEB_COMPRESSOR[kind]
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
                    : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'
                }`}
              >
                {WEB_COMPRESSOR[kind] ? 'In browser' : 'App only'}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
