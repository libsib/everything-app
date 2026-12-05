/** Microphone support and error messages (pure, bun-tested). */

export type MicProblem = { kind: 'unsupported' | 'denied' | 'error'; message: string };

/** Why this browser can't record at all, or null when it can. */
export function recorderSupport(env: {
  secureContext: boolean;
  getUserMedia: boolean;
  mediaRecorder: boolean;
}): MicProblem | null {
  if (!env.secureContext) {
    return {
      kind: 'unsupported',
      message: 'Recording needs a secure (https) page. Open this site over https and try again.',
    };
  }
  if (!env.getUserMedia || !env.mediaRecorder) {
    return {
      kind: 'unsupported',
      message:
        'This browser can’t record audio. Try a recent Chrome, Edge, Firefox or Safari, or the app.',
    };
  }
  return null;
}

/** A getUserMedia / MediaRecorder failure as something the user can act on. */
export function micProblem(e: unknown): MicProblem {
  const name = (e as { name?: unknown } | null)?.name;
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
    case 'PermissionDeniedError':
      return {
        kind: 'denied',
        message:
          'Microphone access was blocked. Allow the microphone for this site (the icon in the address bar, or your browser’s site settings), then try again.',
      };
    case 'NotFoundError':
    case 'DevicesNotFoundError':
    case 'OverconstrainedError':
      return { kind: 'error', message: 'No microphone was found. Connect one and try again.' };
    case 'NotReadableError':
    case 'TrackStartError':
    case 'AbortError':
      return {
        kind: 'error',
        message:
          'The microphone couldn’t be started. Another app may be using it; close it and try again.',
      };
    default:
      return {
        kind: 'error',
        message:
          e instanceof Error && e.message
            ? `Could not record: ${e.message}`
            : 'Could not start recording.',
      };
  }
}
