/**
 * Writes the loading screen's moving logo into `src/app.html` (`scripts/lib/loading-screen.ts`).
 * Usage: `npm run moons:sync` after changing the logo or a move in
 * `src/lib/features/shell/moons/moves.ts`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { withLoadingScreen } from './lib/loading-screen.ts';

const file = new URL('../src/app.html', import.meta.url);
writeFileSync(file, withLoadingScreen(readFileSync(file, 'utf8')));
