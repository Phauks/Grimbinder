import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { mainGameRules } from './lib/main-game.ts';

const read = (path: string): unknown =>
	JSON.parse(readFileSync(new URL(`../src/lib/core/data/${path}`, import.meta.url), 'utf8'));

it("keeps the main game's rules as its file has them (run `npm run main-game`)", () => {
	const rules = JSON.parse(JSON.stringify(mainGameRules(read('games/last-orders.game.json'))));
	expect(read('ruleset/main-game.json')).toEqual(rules);
});
