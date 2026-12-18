import type { Chrome } from '#lib/features/shell/shell.ts';

// A listed game's own page keeps the app's sidebar, as Public games does.
export const load = (): { chrome: Chrome } => ({ chrome: 'app' });
