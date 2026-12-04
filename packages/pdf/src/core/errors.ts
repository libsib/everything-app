export class PdfError extends Error {}

/** The PDF needs a password (or the one given was wrong). */
export class PdfPasswordError extends PdfError {
  constructor(readonly wrongPassword: boolean) {
    super(
      wrongPassword
        ? 'Wrong password. Try again.'
        : 'This PDF is password-protected. Remove its password with "Lock / unlock PDF" first.',
    );
  }
}
