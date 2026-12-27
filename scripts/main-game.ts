/**
 * Writes the main game's rules (`src/lib/core/data/ruleset/main-game.json`) from its file. The
 * rules are read before the file, which is thirty times their size, has loaded.
 *
 * Run `npm run main-game` after changing the file; `main-game.test.ts` fails when they differ.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { mainGameRules } from './lib/main-game.ts';

const at = (path: string) => new URL(`../src/lib/core/data/${path}`, import.meta.url);
const file: unknown = JSON.parse(readFileSync(at('games/last-orders.game.json'), 'utf8'));
writeFileSync(at('ruleset/main-game.json'), `${JSON.stringify(mainGameRules(file), null, '\t')}\n`);
