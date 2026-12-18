import type { Chrome } from '#lib/features/shell/shell.ts';

// Public games keeps the app's sidebar, as every other page does.
export const load = (): { chrome: Chrome } => ({ chrome: 'app' });
