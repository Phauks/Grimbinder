import { expect, it } from 'vitest';
import { loadScript, toScript } from '#lib/core/data/script.ts';
import { gameScriptJson, gameScripts, type GameFile } from '#lib/core/modes/index.ts';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import werewolf from '#lib/core/testing/games/werewolf.game.json' with { type: 'json' };
import { customGames } from '#lib/features/modes/custom-games.svelte.ts';
import { downloads } from '#lib/features/workshop/workshop-downloads.svelte.ts';
import { usedItems } from './room-needs-host.ts';

it('names the Workshop game whose own script is played, never for a script someone added to', () => {
	const added = customGames.add(werewolf);
	if (!added.ok) throw new Error(added.issues.join('; '));
	const file = added.game as GameFile;
	const json = gameScriptJson(file, gameScripts(file)[0]);
	const data = committedGameData();
	const script = toScript(loadScript(json, data).script!);
	const used = (s: typeof script) => usedItems({ gameId: 'g1' }, s);
	// Its file is only on this device: the Storyteller's own.
	expect(used(script)).toEqual([]);

	downloads.set('abcdefghij', { kind: 'game', version: 3, ref: file.id });
	expect(used(script)).toEqual([{ id: 'abcdefghij', version: 3 }]);
	const mine = { id: 'mine', name: 'Mine', team: 'villager', ability: 'Mine.' };
	expect(used(toScript(loadScript([...json, mine], data).script!))).toEqual([]);
});
