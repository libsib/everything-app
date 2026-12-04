/** An error whose message is written for the user and can be shown as is. */
export class EncryptError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EncryptError';
  }
}

/** Thrown when the user cancels a running job. The screen shows nothing for it. */
export class CancelledError extends Error {
  constructor() {
    super('Cancelled');
    this.name = 'CancelledError';
  }
}

export const WRONG_SECRET = 'Wrong password or key, or the file was changed.';
export const DAMAGED = 'The file is damaged, incomplete or was changed. Nothing was saved.';
