import { describe, expect, it } from 'vitest';
import type { Script } from '#lib/core/data/index.ts';
import { createGame, dispatch, type Command, type EngineContext } from '#lib/core/engine/index.ts';
import { characterLookup, type CharacterLookup, type Game } from '#lib/core/model/index.ts';
import { testGameData, testGameScript, type TestGameScript } from '#lib/core/testing/game-data.ts';
import {
	believerAmong,
	bluffSetFor,
	charactersReallyInPlay,
	believerInPlay,
	randomBelieverBluffs,
	randomBluffs,
	aroundLocked,
	setBluffs,
	showableBluffSets,
	toggleBluff
} from './bluffs.ts';

const data = testGameData();

function game(
	id: TestGameScript,
	cast: string[],
	extra: (seats: string[]) => Command[] = () => []
) {
	const loaded = testGameScript(id);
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
		const { game: g, characters } = game(
			'first-round',
			['cardcounter', 'pianoplayer', 'outlaw'],
			(s) => [
				{
					type: 'AddReminder',
					seatId: s[0],
					reminder: { characterId: 'impostor', label: 'Is The Impostor' }
				}
			]
		);
		const inPlay = charactersReallyInPlay(g, characters);
		expect(inPlay.has('cardcounter')).toBe(false);
		expect(inPlay.has('impostor')).toBe(true);
		expect(inPlay.has('pianoplayer')).toBe(true);
	});

	it('has a Pretender set with a Pretender', () => {
		const { game: g, characters } = game('bad-blood', [
			'riverboatcaptain',
			'pretender',
			'revenant'
		]);
		expect(believerInPlay(g, characters)).toBe('Pretender');
	});

	it('has no Pretender set without a Pretender', () => {
		const { game: g, characters } = game('first-round', ['cardcounter', 'outlaw']);
		expect(believerInPlay(g, characters)).toBeUndefined();
	});

	it('offers every set with characters, named by position', () => {
		const pretender = game('bad-blood', ['riverboatcaptain', 'pretender', 'revenant'], () => [
			{ type: 'SetBluffs', set: 0, characterIds: ['nightporter', 'jailer', 'landlady'] },
			{ type: 'SetBluffs', set: 1, characterIds: ['riverboatcaptain'] }
		]);
		expect(showableBluffSets(pretender.game, pretender.characters).map((s) => s.label)).toEqual([
			'Beast',
			'Pretender'
		]);
		const plain = game('first-round', ['cardcounter', 'outlaw'], () => [
			{ type: 'SetBluffs', set: 0, characterIds: ['pianoplayer'] }
		]);
		expect(showableBluffSets(plain.game, plain.characters)).toEqual([
			{ set: 0, label: 'Beast', characterIds: ['pianoplayer'] }
		]);
		expect(
			showableBluffSets(game('first-round', ['cardcounter', 'outlaw']).game, plain.characters)
		).toEqual([]);
		const three = game('first-round', ['cardcounter', 'outlaw'], () => [
			{ type: 'SetBluffs', set: 0, characterIds: ['pianoplayer'] },
			{ type: 'SetBluffs', set: 1, characterIds: [] },
			{ type: 'SetBluffs', set: 2, characterIds: ['deputy'] }
		]);
		expect(showableBluffSets(three.game, three.characters).map((s) => s.label)).toEqual([
			'Beast',
			'Set 3'
		]);
	});
});

describe('random Demon bluffs', () => {
	it('picks three different characters, none in play', () => {
		const choices = ['cardcounter', 'pianoplayer', 'sheriff', 'saloonowner', 'deputy'];
		const picks = randomBluffs(choices, new Set(['pianoplayer', 'deputy']), 3, () => 0.5);
		expect(new Set(picks).size).toBe(3);
		expect(picks.toSorted()).toEqual(['cardcounter', 'saloonowner', 'sheriff']);
	});

	it('picks fewer when fewer are left', () => {
		expect(
			randomBluffs(['cardcounter', 'pianoplayer'], new Set(['cardcounter']), 3, Math.random)
		).toEqual(['pianoplayer']);
	});

	it('follows the random source, so each tap can differ', () => {
		const choices = ['cardcounter', 'pianoplayer', 'sheriff', 'saloonowner'];
		expect(randomBluffs(choices, new Set(), 3, () => 0)).toEqual([
			'cardcounter',
			'pianoplayer',
			'sheriff'
		]);
		expect(randomBluffs(choices, new Set(), 3, () => 0.99)).toEqual([
			'saloonowner',
			'sheriff',
			'pianoplayer'
		]);
	});
});

describe('aroundLocked', () => {
	it('keeps locked bluffs in their places and fills the rest in turn', () => {
		expect(
			aroundLocked(['cardcounter', 'deputy', 'saloonowner'], new Set(['deputy']), [
				'pianoplayer',
				'sheriff'
			])
		).toEqual(['pianoplayer', 'deputy', 'sheriff']);
		expect(aroundLocked(['deputy'], new Set(['deputy']), ['pianoplayer', 'sheriff'])).toEqual([
			'deputy',
			'pianoplayer',
			'sheriff'
		]);
		// Fewer to pick than places to fill: the unfilled ones empty.
		expect(aroundLocked(['cardcounter', 'deputy'], new Set(['deputy']), [])).toEqual(['deputy']);
	});
});

describe('toggleBluff', () => {
	it('adds a character, takes it out again, and stops at three', () => {
		expect(toggleBluff([], 'sheriff', 3)).toEqual(['sheriff']);
		expect(toggleBluff(['sheriff', 'deputy'], 'sheriff', 3)).toEqual(['deputy']);
		expect(toggleBluff(['sheriff', 'deputy', 'cardcounter'], 'saloonowner', 3)).toBeUndefined();
		// Taking one out of a full set still works.
		expect(toggleBluff(['sheriff', 'deputy', 'cardcounter'], 'cardcounter', 3)).toEqual([
			'sheriff',
			'deputy'
		]);
	});
});

describe("the Pretender's bluffs on the Characters screen", () => {
	const { characters } = game('bad-blood', ['riverboatcaptain', 'pretender', 'revenant']);

	it('shows their set while a Pretender is chosen, and not without one', () => {
		expect(believerAmong(['riverboatcaptain', 'pretender', 'revenant'], characters)).toBe(
			'Pretender'
		);
		expect(believerAmong(['riverboatcaptain', 'turncoat', 'revenant'], characters)).toBeUndefined();
	});

	it('picks three good characters at random, which may be in play', () => {
		const picked = randomBelieverBluffs(
			['riverboatcaptain', 'nightporter'],
			characters,
			3,
			() => 0
		);
		expect(picked).toEqual(['riverboatcaptain', 'nightporter']);
	});

	it("never picks the Pretender's own token", () => {
		const picked = randomBelieverBluffs(
			['pretender', 'riverboatcaptain', 'turncoat', 'rodeoclown'],
			characters,
			3,
			() => 0
		);
		expect(picked).toEqual(['riverboatcaptain', 'turncoat', 'rodeoclown']);
	});
});

describe('setBluffs', () => {
	it('fills a set, making any missing before it empty first', () => {
		const { game: g } = game('first-round', ['cardcounter', 'outlaw']);
		expect(setBluffs(g, 0, ['deputy'])).toEqual([
			{ type: 'SetBluffs', set: 0, characterIds: ['deputy'] }
		]);
		expect(setBluffs(g, 1, ['deputy'])).toEqual([
			{ type: 'SetBluffs', set: 0, characterIds: [] },
			{ type: 'SetBluffs', set: 1, characterIds: ['deputy'] }
		]);
	});
});

describe('who a bluff set is for', () => {
	const { game: g, characters } = game('bad-blood', ['riverboatcaptain', 'pretender', 'revenant']);
	const at = (...ids: string[]) => ({
		script: g.script,
		inPlay: ids.map((id) => data.byId.get(id)!),
		players: 7,
		characters
	});

	it("is the Demon for the first, and the Pretender for the second while they're chosen", () => {
		const inPlay = at('riverboatcaptain', 'pretender', 'revenant');
		expect(bluffSetFor(0, inPlay)).toMatchObject({ shown: true, character: { id: 'revenant' } });
		expect(bluffSetFor(1, inPlay)).toMatchObject({ shown: true, character: { id: 'pretender' } });
	});

	it('is nobody named for a set the Storyteller added', () => {
		expect(bluffSetFor(1, at('riverboatcaptain', 'revenant'))).toBeUndefined();
		expect(bluffSetFor(2, at('riverboatcaptain', 'pretender', 'revenant'))).toBeUndefined();
	});
});
