/**
 * What the zip worker runs, over Blobs (File is a Blob) read with `Blob.slice`, so
 * only a chunk of each input is in memory at a time. The zip format, Zip Slip and
 * zip-bomb checks are @everything/zip's. No DOM here: test/zip-tools.check.ts runs it.
 */
import {
  extractItem,
  readZipIndex,
  streamZip,
  ZIP_MIME,
  type ByteSource,
  type Compression,
  type ZipIndex,
  type ZipItem,
  type ZipSource,
} from '@everything/zip';

export type ZipJob =
  | { kind: 'create'; files: readonly File[]; compression: Compression }
  | { kind: 'index'; zip: Blob }
  | { kind: 'extract'; zip: Blob; items: readonly ZipItem[] };

export type ExtractedFile = { path: string; name: string; blob: Blob };

export type ZipJobResult =
  | { kind: 'create'; blob: Blob }
  | { kind: 'index'; index: ZipIndex }
  | { kind: 'extract'; files: ExtractedFile[] };

const READ_FAILED =
  'A file couldn’t be read. It may have been changed, moved or deleted. Choose it again.';

async function readSlice(blob: Blob, offset: number, length: number): Promise<Uint8Array> {
  try {
    return new Uint8Array(await blob.slice(offset, offset + length).arrayBuffer());
  } catch {
    throw new Error(READ_FAILED);
  }
}

export function blobByteSource(blob: Blob): ByteSource {
  return { size: blob.size, read: (offset, length) => readSlice(blob, offset, length) };
}

/** Collects output chunks as a few mid-sized Blobs, which browsers may keep on disk. */
export function blobSink(type = '') {
  const PART = 4 * 1024 * 1024;
  const parts: Blob[] = [];
  let pending: Uint8Array<ArrayBuffer>[] = [];
  let pendingBytes = 0;
  const flush = () => {
    if (pending.length) parts.push(new Blob(pending));
    pending = [];
    pendingBytes = 0;
  };
  return {
    write: async (chunk: Uint8Array) => {
      // fflate may reuse its buffers, so keep a copy.
      pending.push(chunk.slice() as Uint8Array<ArrayBuffer>);
      pendingBytes += chunk.length;
      if (pendingBytes >= PART) flush();
    },
    finish: () => {
      flush();
      return new Blob(parts, { type });
    },
  };
}

export async function runZipJob(
  job: ZipJob,
  progress: (fraction: number) => void = () => {},
): Promise<ZipJobResult> {
  switch (job.kind) {
    case 'create': {
      const sources: ZipSource[] = job.files.map((f) => ({
        name: f.name,
        size: f.size,
        read: (offset, length) => readSlice(f, offset, length),
      }));
      const sink = blobSink(ZIP_MIME);
      await streamZip(sources, job.compression, sink.write, progress);
      return { kind: 'create', blob: sink.finish() };
    }
    case 'index':
      return { kind: 'index', index: await readZipIndex(blobByteSource(job.zip)) };
    case 'extract': {
      const src = blobByteSource(job.zip);
      const todo = job.items.filter((i) => !i.encrypted);
      const total = todo.reduce((sum, i) => sum + i.size, 0);
      const files: ExtractedFile[] = [];
      let done = 0;
      for (const item of todo) {
        const sink = blobSink();
        await extractItem(src, item, sink.write, (n) =>
          progress(total ? (done + n) / total : files.length / todo.length),
        );
        done += item.size;
        files.push({ path: item.path, name: item.name, blob: sink.finish() });
      }
      progress(1);
      return { kind: 'extract', files };
    }
  }
}
