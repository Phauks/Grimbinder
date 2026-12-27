import { describe, expect, it } from 'vitest';
import { editionScript, type Script } from '#lib/core/data/index.ts';
import { createGame, dispatch, type Command, type EngineContext } from '#lib/core/engine/index.ts';
import { characterLookup, type CharacterLookup, type Game } from '#lib/core/model/index.ts';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import {
	believerAmong,
	bluffSetFor,
	charactersReallyInPlay,
	lunaticInPlay,
	randomBelieverBluffs,
	randomBluffs,
	aroundLocked,
	setBluffs,
	showableBluffSets,
	toggleBluff
} from './bluffs.ts';

const data = committedGameData();

function game(
	edition: 'tb' | 'bmr',
	cast: string[],
	extra: (seats: string[]) => Command[] = () => []
) {
	const loaded = editionScript(edition, data);
	if (!loaded) throw new Error(edition);
	const script: Script = {
		entries: loaded.characters.map((c) => ({ kind: 'official', id: c.id }))
	};
	const characters = characterLookup(data, script);
	let n = 0;
	const ctx: EngineContext = { characters, newId: () => `id${n++}`, now: () => 0, random: () => 0 };
	const created = createGame({ type: 'CreateGame', script, playerCount: cast.length }, ctx);
	if (!created.ok) throw new Error(created.error.message);
	let session = created.session;
	const seats = session.game.seating;
	const commands: Command[] = [
		...cast.map((characterId, i): Command => ({
			type: 'AssignCharacter',
			seatId: seats[i],
			characterId
		})),
		...extra(seats)
	];
	for (const command of commands) {
		const result = dispatch(session, command, ctx);
		if (!result.ok) throw new Error(result.error.message);
		session = result.session;
	}
	return { game: session.game as Game, characters: characters as CharacterLookup };
}

describe('bluffs and characters in play', () => {
	it("leaves the Drunk's believed Townsfolk out of play (wiki: Drunk)", () => {
		const { game: g, characters } = game('tb', ['chef', 'empath', 'imp'], (s) => [
			{
				type: 'AddReminder',
				seatId: s[0],
				reminder: { characterId: 'drunk', label: 'Is The Drunk' }
			}
		]);
		const inPlay = charactersReallyInPlay(g, characters);
		expect(inPlay.has('chef')).toBe(false);
		expect(inPlay.has('drunk')).toBe(true);
		expect(inPlay.has('empath')).toBe(true);
	});

	it('has a Lunatic set with a Lunatic', () => {
		const { game: g, characters } = game('bmr', ['sailor', 'lunatic', 'zombuul']);
		expect(lunaticInPlay(g, characters)).toBe(true);
	});

	it('has no Lunatic set without a Lunatic', () => {
		const { game: g, characters } = game('tb', ['chef', 'imp']);
		expect(lunaticInPlay(g, characters)).toBe(false);
	});

	it('offers every set with characters, named by position', () => {
		const lunatic = game('bmr', ['sailor', 'lunatic', 'zombuul'], () => [
			{ type: 'SetBluffs', set: 0, characterIds: ['chambermaid', 'exorcist', 'innkeeper'] },
			{ type: 'SetBluffs', set: 1, characterIds: ['sailor'] }
		]);
		expect(showableBluffSets(lunatic.game, lunatic.characters).map((s) => s.label)).toEqual([
			'Demon',
			'Lunatic'
		]);
		const plain = game('tb', ['chef', 'imp'], () => [
			{ type: 'SetBluffs', set: 0, characterIds: ['empath'] }
		]);
		expect(showableBluffSets(plain.game, plain.characters)).toEqual([
			{ set: 0, label: 'Demon', characterIds: ['empath'] }
		]);
		expect(showableBluffSets(game('tb', ['chef', 'imp']).game, plain.characters)).toEqual([]);
		const three = game('tb', ['chef', 'imp'], () => [
			{ type: 'SetBluffs', set: 0, characterIds: ['empath'] },
			{ type: 'SetBluffs', set: 1, characterIds: [] },
			{ type: 'SetBluffs', set: 2, characterIds: ['monk'] }
		]);
		expect(showableBluffSets(three.game, three.characters).map((s) => s.label)).toEqual([
			'Demon',
			'Set 3'
		]);
	});
});

describe('random Demon bluffs', () => {
	it('picks three different characters, none in play', () => {
		const choices = ['chef', 'empath', 'soldier', 'mayor', 'monk'];
		const picks = randomBluffs(choices, new Set(['empath', 'monk']), 3, () => 0.5);
		expect(new Set(picks).size).toBe(3);
		expect(picks.toSorted()).toEqual(['chef', 'mayor', 'soldier']);
	});

	it('picks fewer when fewer are left', () => {
		expect(randomBluffs(['chef', 'empath'], new Set(['chef']), 3, Math.random)).toEqual(['empath']);
	});

	it('follows the random source, so each tap can differ', () => {
		const choices = ['chef', 'empath', 'soldier', 'mayor'];
		expect(randomBluffs(choices, new Set(), 3, () => 0)).toEqual(['chef', 'empath', 'soldier']);
		expect(randomBluffs(choices, new Set(), 3, () => 0.99)).toEqual(['mayor', 'soldier', 'empath']);
	});
});

describe('aroundLocked', () => {
	it('keeps locked bluffs in their places and fills the rest in turn', () => {
		expect(
			aroundLocked(['chef', 'monk', 'mayor'], new Set(['monk']), ['empath', 'soldier'])
		).toEqual(['empath', 'monk', 'soldier']);
		expect(aroundLocked(['monk'], new Set(['monk']), ['empath', 'soldier'])).toEqual([
			'monk',
			'empath',
			'soldier'
		]);
		// Fewer to pick than places to fill: the unfilled ones empty.
		expect(aroundLocked(['chef', 'monk'], new Set(['monk']), [])).toEqual(['monk']);
	});
});

describe('toggleBluff', () => {
	it('adds a character, takes it out again, and stops at three', () => {
		expect(toggleBluff([], 'soldier', 3)).toEqual(['soldier']);
		expect(toggleBluff(['soldier', 'monk'], 'soldier', 3)).toEqual(['monk']);
		expect(toggleBluff(['soldier', 'monk', 'chef'], 'mayor', 3)).toBeUndefined();
		// Taking one out of a full set still works.
		expect(toggleBluff(['soldier', 'monk', 'chef'], 'chef', 3)).toEqual(['soldier', 'monk']);
	});
});

describe("the Lunatic's bluffs on the Characters screen (https://wiki.bloodontheclocktower.com/Lunatic)", () => {
	const { characters } = game('bmr', ['sailor', 'lunatic', 'zombuul']);

	it('shows their set while a Lunatic is chosen, and not without one', () => {
		// Wiki: "Show any three good character tokens as bluffs."
		expect(believerAmong(['sailor', 'lunatic', 'zombuul'], characters)).toBe(true);
		expect(believerAmong(['sailor', 'goon', 'zombuul'], characters)).toBe(false);
	});

	it('picks three good characters at random, which may be in play', () => {
		// Wiki: "(These can even be characters that are in play.)"
		const picked = randomBelieverBluffs(['sailor', 'chambermaid'], characters, 3, () => 0);
		expect(picked).toEqual(['sailor', 'chambermaid']);
	});

	it("never picks the Lunatic's own token", () => {
		// Wiki: "The Lunatic thinks that they are the Demon."
		const picked = randomBelieverBluffs(
			['lunatic', 'sailor', 'goon', 'fool'],
			characters,
			3,
			() => 0
		);
		expect(picked).toEqual(['sailor', 'goon', 'fool']);
	});
});

describe('setBluffs', () => {
	it('fills a set, making any missing before it empty first', () => {
		const { game: g } = game('tb', ['chef', 'imp']);
		expect(setBluffs(g, 0, ['monk'])).toEqual([
			{ type: 'SetBluffs', set: 0, characterIds: ['monk'] }
		]);
		expect(setBluffs(g, 1, ['monk'])).toEqual([
			{ type: 'SetBluffs', set: 0, characterIds: [] },
			{ type: 'SetBluffs', set: 1, characterIds: ['monk'] }
		]);
	});
});

describe('who a bluff set is for', () => {
	const { game: g, characters } = game('bmr', ['sailor', 'lunatic', 'zombuul']);
	const at = (...ids: string[]) => ({
		script: g.script,
		inPlay: ids.map((id) => data.byId.get(id)!),
		players: 7,
		characters
	});

	it("is the Demon for the first, and the Lunatic for the second while they're chosen", () => {
		const inPlay = at('sailor', 'lunatic', 'zombuul');
		expect(bluffSetFor(0, inPlay)).toMatchObject({ shown: true, character: { id: 'zombuul' } });
		expect(bluffSetFor(1, inPlay)).toMatchObject({ shown: true, character: { id: 'lunatic' } });
	});

	it('is nobody named for a set the Storyteller added', () => {
		expect(bluffSetFor(1, at('sailor', 'zombuul'))).toBeUndefined();
		expect(bluffSetFor(2, at('sailor', 'lunatic', 'zombuul'))).toBeUndefined();
	});
});
