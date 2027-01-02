import { beforeEach, expect, it } from 'vitest';
import { UNFINISHED_MS } from '#lib/core/sync/unfinished-game.ts';
import {
	dropOldScripts,
	fileScripts,
	forgetScripts,
	keepFileScripts,
	keepScripts,
	keptScripts,
	type KeptScripts
} from './kept-scripts.ts';

const kept = (table: string, at = Date.now()): KeptScripts => ({
	table,
	source: {} as KeptScripts['source'],
	on: true,
	at,
	saved: { board: table }
});

beforeEach(async () => {
	for (const table of ['one', 'two', 'old']) await forgetScripts(table);
});

it('keeps what each table’s scripts had, whichever table is out', async () => {
	await keepScripts(kept('one'));
	await keepScripts(kept('two'));
	expect((await keptScripts('one'))?.saved).toEqual({ board: 'one' });
	await forgetScripts('one');
	expect(await keptScripts('one')).toBeUndefined();
	expect((await keptScripts('two'))?.saved).toEqual({ board: 'two' });
});

it('lets go of those whose room is gone', async () => {
	// A table in the Library keeps its own for as long as it is there.
	await keepFileScripts('inn', { source: {} as KeptScripts['source'] });
	await keepScripts(kept('one'));
	await keepScripts(kept('old', Date.now() - UNFINISHED_MS - 1000));
	await dropOldScripts();
	expect(await keptScripts('old')).toBeUndefined();
	expect(await keptScripts('one')).toBeDefined();
	expect(await fileScripts('inn')).toBeDefined();
});
