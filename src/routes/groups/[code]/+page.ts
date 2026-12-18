import type { Chrome } from '#lib/features/shell/shell.ts';

// One group's own page keeps the app's sidebar, as Groups does.
export const load = (): { chrome: Chrome } => ({ chrome: 'app' });
