/** The small notes under a converted PDF: characters the PDF font couldn't draw, skipped images. */
export function PdfNotes({
  replaced,
  skippedImages = 0,
}: {
  replaced: number;
  skippedImages?: number;
}) {
  if (replaced <= 0 && skippedImages <= 0) return null;
  return (
    <div className="flex flex-col gap-1 text-sm text-zinc-600 dark:text-zinc-400">
      {replaced > 0 ? (
        <p>
          {replaced === 1 ? '1 character was' : `${replaced.toLocaleString()} characters were`}{' '}
          replaced with “?”: emoji and non-Latin text aren’t supported by the PDF font.
        </p>
      ) : null}
      {skippedImages > 0 ? (
        <p>
          {skippedImages === 1 ? '1 image was' : `${skippedImages} images were`} left out (a format
          the PDF can’t hold).
        </p>
      ) : null}
    </div>
  );
}
