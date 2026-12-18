import type { Chrome } from '#lib/features/shell/shell.ts';

// A scheduled game's own page keeps the app's sidebar, as a public game's does.
export const load = (): { chrome: Chrome } => ({ chrome: 'app' });
