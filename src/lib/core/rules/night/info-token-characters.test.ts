/**
 * The characters a night step's info token is filled in with (Trevor, 2026-10-24: the Finger Pointer
 * and Stage Manager always show their own token with "This character selected you"). Each
 * character's case is decided from its night text (TPI's botc-release roles.json) and the
 * wiki page cited beside it.
 */
import { describe, expect, it } from 'vitest';
import { WEREWOLF } from '#lib/core/testing/games/index.ts';
import { testGameData, testGameRules } from '#lib/core/testing/game-data.ts';
import { infoTokensNamedIn } from '#lib/core/data/info-tokens.ts';
import { parseCharacterRules } from '#lib/core/data/character-rules.ts';
import { Issues } from '#lib/core/data/validate.ts';
import { ruleEntries } from '#lib/core/data/parts/info-token-characters.ts';
import type { Character } from '#lib/core/data/types.ts';
import type { Game } from '#lib/core/model/types.ts';
import {
	blankCard,
	cardsOnLines,
	fillCard,
	filledInfoToken,
	stepInfoCards,
	infoTokenCharacterRulesOf,
	shownOrder,
	shuffled,
	stepInfoTokens,
	withChosen
} from './info-token-characters.ts';
import { nightTextFor, nightTextStepLines, stepNightText } from './night-text.ts';

const data = testGameData();
const character = (id: string) => data.byId.get(id)!;
const filled = (id: string, token: string, count = 1) =>
	filledInfoToken(character(id), token, count);

describe('info tokens filled in with the step’s own character', () => {
	// The player learns which character chose them, so the card always shows that character.
	it.each([
		['fingerpointer'],
		['temperancespeaker'],
		['jailer'],
		['dentist'],
		['coffeewagon'],
		['latecaller'],
		['teaparty'],
		['stagemanager']
	])('%s: "This character selected you" shows itself', (id) => {
		expect(filled(id, 'selected-you')).toEqual({ characterIds: [id], upTo: 1 });
	});

	// Itself, then one more the Storyteller picks: the Gunsmith's not-in-play ability.
	it.each([['gunsmith']])(
		'%s: "This character selected you" shows itself and room for one more',
		(id) => {
			expect(filled(id, 'selected-you')).toEqual({ characterIds: [id], upTo: 2 });
		}
	);

	// The player becomes, or is shown they are, this very character.
	it.each([['outlaw'], ['bodyhopper'], ['homesteader'], ['babyinthebasket'], ['stampede']])(
		'%s: "You are" shows itself',
		(id) => {
			expect(filled(id, 'you-are')).toEqual({ characterIds: [id], upTo: 1 });
		}
	);

	// Another player is shown who this character's player is.
	it.each([['lamplighter'], ['patsy'], ['pretender']])(
		'%s: "This player is" shows itself',
		(id) => {
			expect(filled(id, 'this-player-is', 3)).toEqual({ characterIds: [id], upTo: 3 });
		}
	);

	it('leaves a changed character to the change the step makes', () => {
		// Taxidermist : the new character is the one chosen.
		expect(filled('taxidermist', 'you-are')).toEqual({ characterIds: [], upTo: 1 });
		// Dentist : the swapped players' new characters vary.
		expect(filled('dentist', 'you-are')).toEqual({ characterIds: [], upTo: 1 });
	});

	it('only fills in a token the character’s own night text names, or its step offers', () => {
		const stray = [...testGameRules()].flatMap(([id, rules]) =>
			Object.entries(rules.infoTokenCharacters ?? {}).flatMap(([token, rule]) => {
				const named = (['first', 'other'] as const).some((night) =>
					infoTokensNamedIn(nightTextFor(character(id), night)?.text).some((t) => t.id === token)
				);
				return named || ruleEntries(rule).some((e) => e.offer) ? [] : [`${id}: ${token}`];
			})
		);
		expect(stray).toEqual([]);
	});

	describe('the Hypnotist', () => {
		// The Hypnotist learns one good and one evil character, one of which is the chosen
		// player's. TPI's text names no card, so the step offers "This player is" itself.
		const hypnotist = character('hypnotist');

		it('offers "This player is" though its night text names no card', () => {
			expect(infoTokensNamedIn(nightTextFor(hypnotist, 'other')?.text)).toEqual([]);
			expect(
				stepInfoTokens(hypnotist, nightTextFor(hypnotist, 'other')?.text).map((t) => t.id)
			).toEqual(['this-player-is']);
		});

		it('asks for the chosen player, then picks the other from the opposite alignment', () => {
			const filled = filledInfoToken(hypnotist, 'this-player-is', 3)!;
			expect(filled).toEqual({
				characterIds: [],
				upTo: 2,
				chosenAt: 0,
				othersOpposite: true,
				goodFirst: true
			});
			expect(withChosen(filled, character('surveyor'))).toEqual({
				characterIds: ['surveyor'],
				upTo: 2,
				goodFirst: true,
				othersAlignment: 'evil'
			});
			expect(withChosen(filled, character('plaguerider')).othersAlignment).toBe('good');
		});

		// Glossary
		it('opens blank for a drunk Hypnotist: no true character, any two characters', () => {
			// Trevor (2026-12-17): "it should give me a blank choice".
			const filled = filledInfoToken(hypnotist, 'this-player-is', 3)!;
			expect(blankCard(filled)).toEqual({ characterIds: [], upTo: 2, goodFirst: true });
			expect(withChosen(filled, character('surveyor'), true)).toEqual(blankCard(filled));
		});

		// The player sees the good character on top and the evil one below, whichever is true
		// (Trevor, 2026-10-27).
		it('shows the good character above the evil one, whichever was chosen', () => {
			const typeOf = (id: string) => data.byId.get(id)?.type;
			const filled = filledInfoToken(hypnotist, 'this-player-is', 3)!;
			const good = withChosen(filled, character('surveyor'));
			const evil = withChosen(filled, character('plaguerider'));
			expect(shownOrder(good, ['surveyor', 'plaguerider'], typeOf)).toEqual([
				'surveyor',
				'plaguerider'
			]);
			expect(shownOrder(evil, ['plaguerider', 'surveyor'], typeOf)).toEqual([
				'surveyor',
				'plaguerider'
			]);
			expect(shownOrder(evil, ['hexer', 'oddity'], typeOf)).toEqual(['oddity', 'hexer']);
		});
	});

	it('shuffles a card that shuffles, and keeps a plain card as picked', () => {
		expect(shuffled(['a', 'b'], () => 0)).toEqual(['b', 'a']);
		expect(shuffled(['a', 'b'], () => 0.99)).toEqual(['a', 'b']);
		const typeOf = () => undefined;
		const card = { characterIds: [], upTo: 2 };
		expect(shownOrder({ ...card, shuffle: true }, ['a', 'b'], typeOf, () => 0)).toEqual(['b', 'a']);
		expect(shownOrder(card, ['b', 'a'], typeOf)).toEqual(['b', 'a']);
	});

	// A game with its own types and teams: the Werewolves kill at night, the Villagers are good.
	it("reads the game's own types and teams, not Clocktower's", () => {
		const own = (type: string) => ({ ...character('cardcounter'), id: type, type }) as Character;
		const card = {
			characterIds: [],
			upTo: 2,
			chosenAt: 0,
			othersOpposite: true,
			goodFirst: true
		} as const;
		const picked = (type: string) => withChosen(card, own(type), false, WEREWOLF);
		expect(picked('villager').othersAlignment).toBe('evil');
		expect(picked('werewolf').othersAlignment).toBe('good');
		const typeOf = (id: string) => id;
		expect(
			shownOrder(picked('werewolf'), ['werewolf', 'villager'], typeOf, Math.random, WEREWOLF)
		).toEqual(['villager', 'werewolf']);
	});

	it('a step with no rule offers only what its text names', () => {
		expect(
			stepInfoTokens(character('outlaw'), 'Show the *YOU ARE* token.').map((t) => t.id)
		).toEqual(['you-are']);
	});

	it('reads a homebrew character’s own rule, never the official one it shares an id with', () => {
		const homebrew = {
			...character('fingerpointer'),
			rules: { infoTokenCharacters: { 'you-are': { characters: ['self', 'outlaw'], upTo: 3 } } }
		} as Character;
		expect(infoTokenCharacterRulesOf(homebrew)).toEqual({
			'you-are': { characters: ['self', 'outlaw'], upTo: 3 }
		});
		expect(filledInfoToken(homebrew, 'you-are', 1)).toEqual({
			characterIds: ['fingerpointer', 'outlaw'],
			upTo: 3
		});
		expect(filledInfoToken(homebrew, 'selected-you', 1)).toBeUndefined();
	});
});

describe('reading infoTokenCharacters', () => {
	const parse = (infoTokenCharacters: unknown) => {
		const issues = new Issues();
		const rules = parseCharacterRules({ infoTokenCharacters }, 'rules', issues);
		return { rules, issues: issues.list };
	};

	it('reads characters and a larger count', () => {
		const rule = { 'selected-you': { characters: ['self'], upTo: 2 } };
		expect(parse(rule)).toEqual({ rules: { infoTokenCharacters: rule }, issues: [] });
	});

	it('rejects a card shown without characters, an unknown card, and too many characters', () => {
		expect(parse({ 'this-is-the-demon': { characters: ['self'] } }).issues).toHaveLength(1);
		expect(parse({ 'no-such-card': { characters: ['self'] } }).issues).toHaveLength(1);
		expect(parse({ 'selected-you': { characters: ['self', 'outlaw'] } }).issues).toHaveLength(1);
		expect(parse({ 'selected-you': { characters: [''] } }).issues).toHaveLength(1);
		expect(parse({ 'selected-you': [] }).issues).toHaveLength(1);
		expect(parse({ 'selected-you': { characters: ['self'], upTo: 9 } }).issues).toHaveLength(1);
		expect(parse({ 'selected-you': { characters: ['self'], more: 1 } }).issues).toHaveLength(1);
	});

	it('reads a chosen player’s character, opposite-alignment others, order and offer', () => {
		const rule = {
			'this-player-is': {
				characters: ['chosen'],
				upTo: 2,
				others: 'opposite-alignment',
				order: 'good-first',
				offer: true
			}
		};
		expect(parse(rule)).toEqual({ rules: { infoTokenCharacters: rule }, issues: [] });
		const card = rule['this-player-is'];
		expect(parse({ 'this-player-is': { ...card, characters: ['self'] } }).issues).toHaveLength(1);
		expect(
			parse({ 'this-player-is': { ...card, characters: ['chosen', 'chosen'] } }).issues
		).toHaveLength(1);
		expect(parse({ 'this-player-is': { ...card, order: 'evil-first' } }).issues).toHaveLength(1);
		expect(parse({ 'this-player-is': { ...card, shuffle: true } }).issues).toHaveLength(1);
		const shuffles = { ...card, order: undefined };
		expect(parse({ 'this-player-is': { ...shuffles, shuffle: true } }).issues).toEqual([]);
		expect(parse({ 'this-player-is': { ...shuffles, shuffle: false } }).issues).toHaveLength(1);
		expect(parse({ 'this-player-is': { ...card, others: 'any' } }).issues).toHaveLength(1);
	});
});

describe('a card filled with a prep value (Marked for Mercy, Marked for Mercy)', () => {
	// With the named character not in play, the evil players are shown "These characters are
	// not in play" and that one character: never the Demon's bluffs (Trevor, 2026-11-01).
	it('shows the named character on "These characters are not in play", once it is named', () => {
		const storm = character('markedformercy');
		expect(filledInfoToken(storm, 'not-in-play', 3)).toEqual({ characterIds: [], upTo: 1 });
		expect(
			filledInfoToken(storm, 'not-in-play', 3, { 'markedformercy.named': 'pianoplayer' })
		).toEqual({
			characterIds: ['pianoplayer'],
			upTo: 1
		});
	});

	it('reads a value character only with its key', () => {
		const issues = (rule: object) => {
			const list = new Issues();
			parseCharacterRules({ infoTokenCharacters: { 'not-in-play': rule } }, 'r', list);
			return list.list;
		};
		expect(issues({ characters: ['value'], value: 'named', upTo: 1 })).toEqual([]);
		expect(issues({ characters: ['value'] })).toHaveLength(1);
		expect(issues({ characters: ['self'], value: 'named' })).toHaveLength(1);
	});
});

// Trevor, 2026-11-09: "if a token would be applied, it should showcase in that step"; "The
// mad as is not showing up as an eyeball under cerenovus".
describe('cardsOnLines', () => {
	it("puts the Stage Manager's You are bluffing as on the line of This character selected you", () => {
		const c = character('stagemanager');
		const steps = stepNightText({ character: c, reminder: c.otherNightReminder }, 'other')!;
		const lines = nightTextStepLines(steps);
		const placed = cardsOnLines(lines, stepInfoCards(c, c.otherNightReminder));
		expect(placed.rest).toEqual([]);
		// One eye, showing both: "This character selected you", then "You are bluffing as" (Trevor,
		// 2026-12-17: of the two eyes, "one of them is unnecessary").
		const line = placed.onLine.findIndex((l) => l.length > 0);
		expect(placed.onLine[line].map((x) => x.token.id)).toEqual(['bluffing-as']);
		expect(placed.onLine[line][0].filled?.before).toEqual({
			token: expect.objectContaining({ id: 'selected-you' }),
			characterIds: ['stagemanager']
		});
		expect(lines[line].some((x) => x.kind === 'info' && x.label.match(/selected you/i))).toBe(true);
		expect(placed.onLine.flat()).toHaveLength(1);
	});
	it('keeps the cards aside for a step with no lines, one standing for the card it follows', () => {
		const c = character('stagemanager');
		const cards = stepInfoCards(c, c.otherNightReminder);
		expect(cardsOnLines([], cards).rest).toEqual(cards.filter((x) => x.token.id === 'bluffing-as'));
	});

	it("keeps both of the Rattlesnake Handler's You are cards", () => {
		const c = character('rattlesnakehandler');
		const steps = stepNightText({ character: c, reminder: c.firstNightReminder }, 'first')!;
		const placed = cardsOnLines(nightTextStepLines(steps), stepInfoCards(c, c.firstNightReminder));
		expect(placed.onLine.flat().map((x) => x.token.id)).toEqual(['you-are', 'you-are']);
	});
});

// Stage Manager
describe("the Stage Manager's You are bluffing as card", () => {
	it('is filled with the character the Mad player is mad as', () => {
		const game = {
			seating: ['a', 'b'],
			seats: {
				a: { reminders: [] },
				b: {
					reminders: [
						{
							characterId: 'stagemanager',
							label: 'Bluffing',
							reminderId: 'r',
							madAs: 'cardcounter'
						}
					]
				}
			}
		} as unknown as Game;
		const rule = ruleEntries(
			infoTokenCharacterRulesOf(character('stagemanager'))?.['game:bluffing-as']
		)[0];
		expect(fillCard(character('stagemanager'), rule, 1, { game }).characterIds).toEqual([
			'cardcounter'
		]);
		expect(fillCard(character('stagemanager'), rule, 1, {}).characterIds).toEqual([]);
	});
});
