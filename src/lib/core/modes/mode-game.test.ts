/**
 * A game mode that changes parts of its game plays with those parts (Trevor, 2026-12-17: games
 * and modes "are the same"). The changed game travels with the game's script (`meta.game`), so
 * every rule that asks the game's ruleset (`rulesetOf`) reads the changed parts, and everyone in
 * a room plays the same game.
 */
import { describe, expect, it } from 'vitest';
import { loadScript, scriptToJson, toScript } from '#lib/core/data/index.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { votesToBlock } from '#lib/core/data/ruleset/ports.ts';
import { blockThreshold } from '#lib/core/rules/day/voting.ts';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import { GAME_MODE_FORMAT, modeGame, modeScript, parseGameMode, type GameMode } from './index.ts';
import {
	addTestGames,
	classicScript,
	WEREWOLF,
	WEREWOLF_FILE
} from '#lib/core/testing/games/index.ts';

// So a mode that names Werewolf is checked against it.
addTestGames();

const data = committedGameData();
/** Classic Werewolf, the Werewolf file's own script, with its own characters. */
function classicWerewolf() {
	const json = classicScript(WEREWOLF_FILE);
	const loaded = loadScript(json, data);
	if (!loaded.script) throw new Error('Classic Werewolf did not load');
	return { json, loaded: loaded.script, script: toScript(loaded.script) };
}
const { json: werewolfJson, loaded: werewolfLoaded, script: werewolf } = classicWerewolf();
/** Classic Werewolf's file with other details (`_meta`). */
const withMeta = (meta: object) => [{ id: '_meta', ...meta }, ...werewolfJson.slice(1)];
const inMode = (mode: GameMode) =>
	modeScript(mode, werewolf, werewolfLoaded.characters, data.characters);

/** A Werewolf mode that puts nominees on the block, as Blood on the Clocktower does. */
const onTheBlock = {
	format: GAME_MODE_FORMAT,
	id: 'werewolf-on-the-block',
	name: 'Werewolf on the block',
	games: [{ id: 'werewolf', version: WEREWOLF.version }],
	sources: [],
	setup: {},
	game: { day: { kind: 'block', votes: 'sequence' } }
};

function parsed(file: unknown): GameMode {
	const read = parseGameMode(file);
	if (!read.ok) throw new Error(read.issues.join('\n'));
	return read.mode;
}

describe('a mode that changes parts of its game', () => {
	it('lays its parts over the game, each part whole, and keeps the rest', () => {
		const game = modeGame(parsed(onTheBlock), werewolf);
		expect(game?.id).toBe(WEREWOLF.id);
		expect(game?.day).toEqual({ kind: 'block', votes: 'sequence' });
		expect(game?.death).toEqual(WEREWOLF.death);
		expect(game?.alignments).toEqual(WEREWOLF.alignments);
	});

	it('changes nothing about the game when it sets no game part', () => {
		const plain = { ...onTheBlock, game: undefined };
		expect(modeGame(parsed(plain), werewolf)).toBeUndefined();
		expect(inMode(parsed(plain)).meta).toEqual(werewolf.meta);
	});

	it('writes the changed game into the script, so play reads the changed parts', () => {
		const script = inMode(parsed(onTheBlock));
		expect(script.meta?.ruleset).toBe(WEREWOLF.id);
		expect(rulesetOf(script).day.kind).toBe('block');
		// Seven alive: Werewolf's majority needs 4, the block needs half rounded up, also 4; with
		// eight alive the majority needs 5 and the block 4.
		expect(votesToBlock(rulesetOf(werewolf), 8)).toBe(5);
		expect(votesToBlock(rulesetOf(script), 8)).toBe(4);
	});

	it('a game in the mode counts its votes by the changed day', () => {
		const town = Array.from({ length: 8 }, () => 'villager');
		town[0] = 'werewolf';
		town[1] = 'seer';
		const script = inMode(parsed(onTheBlock));
		const needed = (s: ReturnType<typeof scenario>) => blockThreshold(s.game, s.characters).needed;
		expect(needed(scenario(town, { script }))).toBe(4);
		expect(needed(scenario(town, { script: werewolf }))).toBe(5);
	});

	it('must still hold together with each game it names', () => {
		// Werewolf deals Villagers and Werewolves; a mode that drops the Werewolf type deals a type the
		// game no longer has.
		const read = parseGameMode({
			...onTheBlock,
			game: { types: WEREWOLF.types.filter((t) => t.id !== 'werewolf') }
		});
		expect(read.ok).toBe(false);
		if (!read.ok) {
			expect(read.issues).toContain(
				'game.setup.counts.werewolf: not one of the types, with Werewolf'
			);
		}
	});
});

describe('a script that carries its game', () => {
	it('reads the game back from its file, and the game names the script’s game', () => {
		const script = inMode(parsed(onTheBlock));
		const loaded = loadScript(withMeta(script.meta ?? {}), data);
		expect(loaded.problems.map((p) => p.message)).toEqual([]);
		expect(loaded.script?.meta.ruleset).toBe(WEREWOLF.id);
		expect(loaded.script && rulesetOf(toScript(loaded.script)).day.kind).toBe('block');
		expect(loaded.script && scriptToJson(loaded.script)[0]).toMatchObject({
			game: { id: WEREWOLF.id, day: { kind: 'block' } }
		});
	});

	it('ignores a game that doesn’t read, with a warning, and plays the game it names', () => {
		const loaded = loadScript(
			withMeta({ name: 'W', ruleset: 'ultimate-werewolf', game: { id: 'werewolf' } }),
			data
		);
		expect(loaded.problems.map((p) => p.message).join(' ')).toContain(
			'Ignored the game it carries'
		);
		expect(loaded.script?.meta.game).toBeUndefined();
		expect(loaded.script?.meta.ruleset).toBe('ultimate-werewolf');
	});
});
