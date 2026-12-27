/**
 * Every "You are" card a night step shows, filled in with the right character (Trevor,
 * 2026-11-01: "snake charmer, you are should autopopulate you are snake charmer", and look
 * at every place a "You are" occurs). Each case follows the character's night text (TPI's
 * botc-release roles.json) and the wiki page cited beside it; the rules are data in
 * `data/rules/<id>.json` (`infoTokenCharacters`).
 */
import { describe, expect, it } from 'vitest';
import { testGameData, testGameRules } from '#lib/core/testing/game-data.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import { ruleEntries } from '#lib/core/data/parts/info-token-characters.ts';
import { infoTokensNamedIn } from '#lib/core/data/info-tokens.ts';
import { stepInfoCards, type FillContext } from './info-token-characters.ts';
import { nightTextFor } from './night-text.ts';
import { SHOWN_OWN_CHARACTER } from './character-changes.ts';

const data = testGameData();
const character = (id: string) => data.byId.get(id)!;

/** The cards `id`'s step offers on `night`, as token id and the characters filled in. */
function cards(id: string, night: 'first' | 'other', context: FillContext = {}) {
	return stepInfoCards(character(id), nightTextFor(character(id), night)?.text, context).map(
		(c) => ({ token: c.token.id, ids: c.filled?.characterIds, upTo: c.filled?.upTo })
	);
}

describe('"You are" cards', () => {
	it('every step whose text names "You are" says how it is filled', () => {
		const unfilled = data.characters.flatMap((c) =>
			(['first', 'other'] as const).flatMap((night) => {
				const named = infoTokensNamedIn(nightTextFor(c, night)?.text).some(
					(t) => t.id === 'you-are'
				);
				const rule = testGameRules().get(c.id)?.infoTokenCharacters?.['you-are'];
				return named && ruleEntries(rule).length === 0 ? [`${c.id} (${night})`] : [];
			})
		);
		expect(unfilled).toEqual([]);
	});

	describe('the Rattlesnake Handler', () => {
		// The Rattlesnake Handler learns they are now the Demon; the old Demon learns they are now
		// the Rattlesnake Handler.
		it('shows "You are" twice: the Demon, then the Rattlesnake Handler', () => {
			const s = scenario([
				'rattlesnakehandler',
				'outlaw',
				'cardcounter',
				'apothecary',
				'pianoplayer'
			]);
			expect(
				cards('rattlesnakehandler', 'other', { game: s.game, characters: s.characters })
			).toEqual([
				{ token: 'you-are', ids: ['outlaw'], upTo: 1 },
				{ token: 'you-are', ids: ['rattlesnakehandler'], upTo: 1 }
			]);
		});

		it('still names the Demon once the tokens are swapped', () => {
			const s = scenario([
				'rattlesnakehandler',
				'outlaw',
				'cardcounter',
				'apothecary',
				'pianoplayer'
			]).do((at) => ({
				type: 'SwapCharacters',
				seatId: at.seat('rattlesnakehandler'),
				withSeatId: at.seat('outlaw')
			}));
			expect(
				cards('rattlesnakehandler', 'other', { game: s.game, characters: s.characters })[0].ids
			).toEqual(['outlaw']);
		});
	});

	// Trevor (2026-11-02): players draw the Demon token and the Storyteller decides who is the
	// Pretender, so the real Demon needs no "You are".
	it('the Pretender step offers no "You are"', () => {
		expect(cards('pretender', 'first').map((c) => c.token)).not.toContain('you-are');
	});

	// The Right Hand learns which Demon she has become
	// (Right Hand).
	it.each([
		[
			'righthand',
			'other',
			['righthand', 'bodyhopper', 'cardcounter', 'oddity', 'pianoplayer'],
			'bodyhopper'
		]
	] as const)('%s: "You are" shows the Demon in play', (id, night, cast, demon) => {
		const s = scenario([...cast]);
		const card = cards(id, night, { game: s.game, characters: s.characters }).find(
			(c) => c.token === 'you-are'
		);
		expect(card).toEqual({ token: 'you-are', ids: [demon], upTo: 1 });
	});

	it('prefers a living Demon, as when the Right Hand takes over a dead one', () => {
		const s = scenario(['righthand', 'outlaw', 'cardcounter', 'pianoplayer', 'deputy'])
			.dies('outlaw')
			.becomes('righthand', 'outlaw');
		expect(cards('righthand', 'other', { game: s.game, characters: s.characters })).toEqual([
			{ token: 'you-are', ids: ['outlaw'], upTo: 1 }
		]);
	});

	// A player whose character the step changes learns the new one: the Taxidermist's
	// (Taxidermist), the Train Dispatcher's, the Pony Express Rider's Runaway Heiress,
	// the Dentist's, the Tailor's, the Trickster's, the Recruiter's, the Rainmaker's Demon.
	it.each([
		['taxidermist', 'other'],
		['traindispatcher', 'first'],
		['ponyexpressrider', 'other'],
		['dentist', 'other'],
		['tailor', 'other'],
		['trickster', 'other'],
		['recruiter', 'first'],
		['rainmaker', 'other']
	] as const)('%s: "You are" shows the character the step just made', (id, night) => {
		const you = (changed?: string[]) =>
			cards(id, night, changed ? { changed } : {}).find((c) => c.token === 'you-are');
		expect(you()).toEqual({ token: 'you-are', ids: [], upTo: 1 });
		expect(you(['hexer', 'bonerancher'])).toEqual({
			token: 'you-are',
			ids: ['bonerancher'],
			upTo: 1
		});
	});

	// The Trainee and Assayer hold another character's token, marked with their own
	// reminder (Trainee,
	// Assayer).
	it.each([
		['trainee', 'Is The Trainee', 'deputy'],
		['assayer', 'Is The Assayer', 'apothecary']
	] as const)('%s: "You are" shows the character on the marked player', (id, token, held) => {
		const s = scenario([id, 'outlaw', 'cardcounter', 'pianoplayer', 'deputy']);
		const swapped = s.becomes(id, held).reminder(id, id, token);
		expect(cards(id, 'first', { game: s.game, characters: s.characters })).toEqual([
			{ token: 'you-are', ids: [], upTo: 1 }
		]);
		expect(cards(id, 'first', { game: swapped.game, characters: swapped.characters })).toEqual([
			{ token: 'you-are', ids: [held], upTo: 1 }
		]);
	});

	// The Storyteller taps the player woken: a Wagon Master neighbour, the player the Blank Cards
	// shows.
	it.each([
		['wagonmaster', 'first'],
		['blankcards', 'other']
	] as const)('%s: "You are" asks which player first', (id, night) => {
		const card = stepInfoCards(character(id), nightTextFor(character(id), night)?.text).find(
			(c) => c.token.id === 'you-are'
		);
		expect(card?.filled).toEqual({ characterIds: [], upTo: 1, chosenAt: 0 });
	});

	// The Runaway Heiress's own step offers no "You are": the Pony Express Rider's step shows the Runaway Heiress their new
	// Townsfolk, and the Runaway Heiress stops being the
	// Runaway Heiress, so no Runaway Heiress step follows.
	it.each(['first', 'other'] as const)('damsel (%s): no "You are" card', (night) => {
		expect(cards('runawayheiress', night).map((c) => c.token)).not.toContain('you-are');
		expect(cards('ponyexpressrider', night, { changed: ['barkeep'] })).toContainEqual({
			token: 'you-are',
			ids: ['barkeep'],
			upTo: 1
		});
	});

	// Only the alignment changes: the card shows alone, with a thumb signal
	// (Tent Revivalist, Tempter).
	it.each([
		['tentrevivalist', 'other'],
		['tempter', 'other']
	] as const)('%s: "You are" shows alone', (id, night) => {
		expect(cards(id, night).find((c) => c.token === 'you-are')).toEqual({
			token: 'you-are',
			ids: [],
			upTo: 0
		});
	});

	it('a player woken to learn a changed character is shown it, whatever its own rules say', () => {
		const text = 'Wake this player. Show the *YOU ARE* info token, then the Apothecary token.';
		const shown = stepInfoCards(character('apothecary'), text, {}, SHOWN_OWN_CHARACTER);
		expect(shown.map((c) => c.filled?.characterIds)).toEqual([['apothecary']]);
		// The Rattlesnake Handler's own two cards give way to the one the step fills.
		const charmer = stepInfoCards(character('rattlesnakehandler'), text, {}, SHOWN_OWN_CHARACTER);
		expect(charmer.map((c) => c.filled?.characterIds)).toEqual([['rattlesnakehandler']]);
	});
});

describe('the Stage Manager', () => {
	// Trevor (2026-11-01): "This character selected you" with the Stage Manager, then "You are mad
	// as" with the madness character, shown together.
	it('offers "You are bluffing as", shown after "This character selected you"', () => {
		const shown = stepInfoCards(
			character('stagemanager'),
			nightTextFor(character('stagemanager'), 'other')?.text
		);
		expect(shown.map((c) => c.token.id)).toEqual(['selected-you', 'bluffing-as']);
		expect(shown[0].filled).toEqual({ characterIds: ['stagemanager'], upTo: 1 });
		expect(shown[1].filled?.characterIds).toEqual([]);
		expect(shown[1].filled?.before?.token.id).toBe('selected-you');
		expect(shown[1].filled?.before?.characterIds).toEqual(['stagemanager']);
	});
});

describe('the Late Caller', () => {
	// Trevor (2026-11-02): the chosen player is asked "Sleep with the Late Caller?"; with a yes, the
	// Late Caller is shown "This player is" with that player's character.
	it('asks the chosen player, then shows the Late Caller their character', () => {
		const shown = stepInfoCards(
			character('latecaller'),
			nightTextFor(character('latecaller'), 'other')?.text
		);
		expect(shown.map((c) => c.token.id)).toEqual(['selected-you', 'late-call', 'this-player-is']);
		expect(shown[1].filled).toBeUndefined();
		expect(shown[2].filled).toEqual({ characterIds: [], upTo: 1, chosenAt: 0 });
	});
});

describe('reading several cards for one token', () => {
	it('rejects a marked character without its token, and an unknown card shown before', async () => {
		const { parseCharacterRules } = await import('#lib/core/data/character-rules.ts');
		const { Issues } = await import('#lib/core/data/validate.ts');
		const parse = (infoTokenCharacters: unknown) => {
			const issues = new Issues();
			parseCharacterRules({ infoTokenCharacters }, 'rules', issues);
			return issues.list;
		};
		expect(parse({ 'you-are': [{ characters: ['demon'] }, { characters: ['self'] }] })).toEqual([]);
		expect(parse({ 'you-are': { characters: ['marked'] } })).toHaveLength(1);
		expect(parse({ 'you-are': { characters: ['marked'], token: 'Bluffing' } })).toEqual([]);
		expect(parse({ 'game:bluffing-as': { characters: [], after: 'no-such-card' } })).toHaveLength(
			1
		);
		expect(parse({ 'you-are': { characters: [], upTo: -1 } })).toHaveLength(1);
	});
});
