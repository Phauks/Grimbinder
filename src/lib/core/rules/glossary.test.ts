/** Rules terms marked in game text, from the main game's rulebook. */
import { describe, expect, it } from 'vitest';
import { testGameData, testGameRules } from '#lib/core/testing/game-data.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import {
	glossaryBlock,
	glossarySegments,
	rulebookTerms,
	type GlossarySegment,
	typeAbout
} from './glossary.ts';
import { WEREWOLF } from '#lib/core/testing/games/index.ts';

const GLOSSARY = rulebookTerms(MAIN_GAME);

const data = testGameData();
const names = data.characters.map((c) => c.name);

/** Everything the app shows that the glossary marks: ability, night and jinx text, day reminders. */
const blocks: string[] = [
	...data.characters.flatMap((c) => [
		c.ability,
		c.firstNightReminder ?? '',
		c.otherNightReminder ?? ''
	]),
	...data.jinxes.all.map((j) => j.reason),
	...[...testGameRules().values()].flatMap((rules) =>
		(rules.dayReminders?.reminders ?? []).flatMap((r) =>
			r.template.flatMap((s) => ('text' in s ? [s.text] : []))
		)
	),
	// The automatic line for an impairable character (describe.ts).
	'is poisoned',
	'is drunk'
].filter(Boolean);

const terms = (segments: GlossarySegment[]) =>
	segments.flatMap((s) => (s.kind === 'term' ? [s.term.id] : []));

describe('glossary terms', () => {
	it('has unique ids and spellings', () => {
		const ids = GLOSSARY.map((t) => t.id);
		expect(new Set(ids).size).toBe(ids.length);
		const spellings = GLOSSARY.flatMap((t) => [t.term, ...t.variants].map((s) => s.toLowerCase()));
		expect(new Set(spellings).size).toBe(spellings.length);
	});

	it('every term occurs in some text of the game, or in the app’s own words', () => {
		const found = new Set(
			blocks.flatMap((text) => terms(glossarySegments(text, { exclude: names })))
		);
		const missing = GLOSSARY.filter((t) => !found.has(t.id)).map((t) => t.term);
		// The rest are words the app shows, or that scripts for this game use in their own text.
		expect(missing).toEqual([
			'Might',
			'Register',
			'Each night*',
			'Once per game',
			'Resurrected',
			'True info',
			'Info token',
			'Reminder token',
			'Omen',
			'Henchman info',
			'Beast info',
			'Each night',
			'Info',
			'Declare'
		]);
	});

	it('defines every term in a sentence of its own', () => {
		for (const term of GLOSSARY) expect(term.text, term.term).toMatch(/^[A-Z].*[.!?”"]$/);
	});
});

describe('glossarySegments', () => {
	it('marks whole words only, ignoring case', () => {
		const text = 'Each night, choose a player: they are Poisoned tonight.';
		const segments = glossarySegments(text);
		expect(terms(segments)).toEqual(['each-night', 'choose', 'player', 'poisoned']);
		expect(segments.map((s) => s.text).join('')).toBe(text);
		expect(
			terms(glossarySegments('The Apothecary is deadly; the bluffing hatter made it.'))
		).toEqual(['mad']);
	});

	it('marks each term at its first use only', () => {
		const segments = glossarySegments('poisoned and drunk, then poisoned and drunk again');
		expect(terms(segments)).toEqual(['poisoned', 'drunk']);
		const seen = new Set<string>();
		expect(terms(glossarySegments('they are drunk', { seen }))).toEqual(['drunk']);
		expect(terms(glossarySegments('still drunk', { seen }))).toEqual([]);
	});

	it('leaves the terms a block skips unmarked, e.g. the Glossary entry being read', () => {
		const [segments] = glossaryBlock(['poisoned players stay poisoned while drunk'], {
			skip: ['poisoned']
		});
		expect(terms(segments!)).toEqual(['player', 'drunk']);
	});

	it('prefers the longest term and never overlaps', () => {
		expect(terms(glossarySegments('a not-in-play character and an in play one'))).toEqual([
			'not-in-play',
			'character',
			'in-play'
		]);
		expect(terms(glossarySegments('the character token of a character'))).toEqual([
			'character-token',
			'character'
		]);
		expect(terms(glossarySegments('your 2 alive neighbors'))).toEqual(['alive-neighbors']);
		expect(terms(glossarySegments('Each night*, you learn'))).toEqual(['each-night-star']);
		for (const text of blocks) {
			const segments = glossarySegments(text, { exclude: names });
			expect(segments.map((s) => s.text).join('')).toBe(text);
			const marked = segments.filter((s) => s.kind === 'term');
			expect(new Set(marked.map((s) => s.term.id)).size).toBe(marked.length);
		}
	});

	it('marks character types, the Beast and alignments', () => {
		expect(
			terms(glossarySegments('A Citizen, Outcasts, a Henchman and Beasts (except Strangers)'))
		).toEqual(['townsfolk', 'outsider', 'minion', 'demon', 'traveller']);
		expect(terms(glossarySegments('One Omen is in play'))).toEqual(['fabled', 'in-play']);
		expect(terms(glossarySegments('2 players that are not the Beast'))).toEqual([
			'player',
			'the-demon'
		]);
		expect(terms(glossarySegments('1 good & 1 evil character token: good wins'))).toEqual([
			'good',
			'evil-character',
			'win'
		]);
	});

	it('does not mark character names', () => {
		const drunk = data.byId.get('impostor')!;
		expect(terms(glossarySegments(drunk.ability, { exclude: names }))).not.toContain('impostor');
		expect(terms(glossarySegments('The Drunk is drunk.', { exclude: ['Drunk'] }))).toEqual([
			'drunk'
		]);
	});
});

describe('each game marks its own rulebook', () => {
	it('marks nothing in a game with no rulebook, rather than the main game’s terms', () => {
		expect(WEREWOLF.rulebook).toEqual([]);
		expect(glossarySegments('You are drunk tonight.', { ruleset: WEREWOLF })).toEqual([
			{ kind: 'text', text: 'You are drunk tonight.' }
		]);
	});

	it("marks a game's own terms", () => {
		const game = { ...MAIN_GAME, rulebook: [{ id: 'lynch', term: 'Lynch', text: 'The vote.' }] };
		const marked = glossarySegments('Then a lynch.', { ruleset: game });
		expect(marked.map((s) => s.kind)).toEqual(['text', 'term', 'text']);
	});
});

describe('what a character type is for', () => {
	it("is the type's own line, else the rulebook's entry for it", () => {
		expect(typeAbout(WEREWOLF, 'werewolf')).toBe(
			WEREWOLF.types.find((t) => t.id === 'werewolf')?.about
		);
		expect(typeAbout(MAIN_GAME, 'minion')).toBe(
			MAIN_GAME.rulebook.find((e) => e.id === 'minion')?.text
		);
	});

	it.each([MAIN_GAME, WEREWOLF].map((r) => [r.id, r] as const))(
		'%s says it of every type',
		(_, game) => {
			expect(game.types.filter((t) => !typeAbout(game, t.id)).map((t) => t.id)).toEqual([]);
		}
	);
});
