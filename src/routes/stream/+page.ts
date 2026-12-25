import type { Chrome } from '#lib/features/shell/shell.ts';

// What viewers of a stream see: the page alone, with nothing of the app's over it.
export const load = (): { chrome: Chrome } => ({ chrome: 'none' });
