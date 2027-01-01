import { describe, expect, it } from 'vitest';
import { characterToSend, characterWithDraft, gameToSend, gameWithDraft } from './use-draft.ts';
import { askHelper, readAsk } from './ask-helper.ts';
import { HELPER_LIMITS, type HelperModel, type ModelMessage } from './helper.ts';
import { helperRules, NEW_GAME_FILE } from './draft-rules.ts';
import { helperInstructions } from './instructions.ts';
import { readAnswer } from './read-answer.ts';
import { builderRuleset } from '#lib/core/data/game-characters.ts';
import { aboutOf } from '#lib/core/data/guide-texts.ts';
import { GAME_PARTS } from '#lib/core/data/ruleset/parts/index.ts';
import { COUNT_RULE } from '#lib/core/data/ruleset/parts/setup.ts';
import { parseGame } from '#lib/core/modes/validate.ts';
import {
	characterEntry,
	emptyCharacterFields,
	fieldsFromEntry
} from '#lib/core/rules/character-builder.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { addTestGames, BAR_THE_DOORS, WEREWOLF } from '#lib/core/testing/games/index.ts';

addTestGames();

const game = builderRuleset(BAR_THE_DOORS.id);

const LAMPLIGHTER = {
	id: 'lamplighter',
	name: 'Lamplighter',
	team: 'villager',
	ability: 'Each night, choose a player: the Werewolves cannot eliminate them tonight.',
	reminders: ['Lit'],
	otherNightReminder: 'The Lamplighter points to a player. Place the Lit token beside them.',
	rules: { protects: { who: 'marked', token: 'Lit', from: 'demon' } }
};

const { id, name, about, ...parts } = builderRuleset('mafia');
const GAME = {
	id: 'harbour',
	name: 'Harbour',
	about,
	game: Object.fromEntries(
		Object.keys(GAME_PARTS).map((part) => [part, parts[part as keyof typeof GAME_PARTS]])
	)
};
void id;
void name;

/** A model that says these, in turn, and keeps what it was sent. */
function saying(...answers: unknown[]) {
	const sent: (readonly ModelMessage[])[] = [];
	const model: HelperModel = {
		model: 'test',
		complete: async (messages) => {
			sent.push(messages);
			const next = answers.shift();
			return typeof next === 'string' ? next : JSON.stringify(next);
		}
	};
	return { model, sent };
}

const asking = (text: string) => ({
	kind: 'character' as const,
	model: 'gpt' as const,
	turns: [{ by: 'person' as const, text }]
});

describe('what the model is told', () => {
	it('holds every rule part and game part the app has, and nothing that changes between asks', () => {
		for (const ruleset of [MAIN_GAME, WEREWOLF]) {
			const text = helperInstructions('character', ruleset);
			for (const rule of helperRules(ruleset)) expect(text).toContain(`\n${rule.key}: `);
			for (const type of ruleset.types) expect(text).toContain(`"${type.id}" (`);
			expect(helperInstructions('character', ruleset)).toBe(text);
		}
		const text = helperInstructions('game', game);
		for (const part of Object.keys(GAME_PARTS)) expect(text).toMatch(new RegExp(`\n${part}[ :]`));
	});

	it('says what each game part and its settings mean, as the File guide does', () => {
		const text = helperInstructions('game', game);
		for (const { spec } of Object.values(GAME_PARTS)) {
			expect(aboutOf(spec)).not.toBe('');
			expect(text).toContain(aboutOf(spec));
		}
		expect(text).toContain(`/*${aboutOf(COUNT_RULE)}*/`);
	});

	it('shows only examples the reader takes', () => {
		const examples = (text: string) =>
			text
				.split('\n')
				.filter((line) => line.startsWith('{"id"'))
				.map((line): unknown => JSON.parse(line));
		const characters = examples(helperInstructions('character', game));
		expect(characters.length).toBeGreaterThan(3);
		for (const character of characters)
			expect(readAnswer(JSON.stringify({ reply: '', character }), 'character', game)).toMatchObject(
				{ problems: [] }
			);
		const games = examples(helperInstructions('game', game));
		expect(games).toHaveLength(2);
		for (const file of games)
			expect(readAnswer(JSON.stringify({ reply: '', file }), 'game', game)).toMatchObject({
				problems: []
			});
	});
});

describe('reading an answer', () => {
	const read = (character: object, more: object = {}) =>
		readAnswer(JSON.stringify({ reply: 'Here it is.', character, ...more }), 'character', game);

	it('gives a character as a script entry, with what the app cannot run', () => {
		expect(read(LAMPLIGHTER, { unsupported: ['Choosing the same player again'] })).toEqual({
			reply: 'Here it is.',
			missing: ['Choosing the same player again'],
			byHand: [],
			draft: LAMPLIGHTER,
			problems: []
		});
	});

	it('leaves out a rule the app cannot read, and says the host runs it', () => {
		const answer = read({
			...LAMPLIGHTER,
			rules: { ...LAMPLIGHTER.rules, actsWhenDead: 'sometimes', flies: true }
		});
		expect(answer?.draft?.rules).toEqual(LAMPLIGHTER.rules);
		expect(answer).toMatchObject({ byHand: ['Acts when dead'], missing: [] });
		expect(answer?.problems.join()).toMatch(/actsWhenDead.*flies/s);
	});

	it('refuses a type the game does not have, in the character and in its rules', () => {
		const answer = read({
			...LAMPLIGHTER,
			team: 'pirate',
			rules: { learns: { measure: 'any-of', choose: 1, types: ['pirate'] } }
		});
		expect(answer?.problems).toEqual([
			expect.stringContaining('team: must be one of villager'),
			'rules.learns: the game has no type "pirate"'
		]);
	});

	it('never takes a picture, a night number or a dash from the model', () => {
		const answer = read({
			...LAMPLIGHTER,
			ability: 'You see — once.',
			image: 'https://example.com/a.png',
			firstNight: 4,
			rules: { ...LAMPLIGHTER.rules, nightOrder: { first: { stage: 'info' } } }
		});
		expect(answer?.draft).toEqual({ ...LAMPLIGHTER, ability: 'You see, once.' });
	});

	it('reads a draft the model forgot to wrap, or wrote words around', () => {
		const bare = { reply: 'Hi.', ...LAMPLIGHTER, unsupported: ['A'] };
		expect(readAnswer(`Sure!\n${JSON.stringify(bare)}`, 'character', game)).toMatchObject({
			draft: LAMPLIGHTER,
			missing: ['A']
		});
	});

	it('takes a question back, and nothing that is not an answer', () => {
		expect(readAnswer('{"reply":"Which side is it on?"}', 'character', game)).toEqual({
			reply: 'Which side is it on?',
			missing: [],
			byHand: [],
			problems: []
		});
		const asked = { reply: 'Only characters here.', unsupported: ['Drafting a whole script'] };
		expect(readAnswer(JSON.stringify(asked), 'character', game)).toMatchObject({
			missing: ['Drafting a whole script']
		});
		expect(readAnswer('I would love to.', 'character', game)).toBeUndefined();
	});

	it('gives a whole game as a file Import reads', () => {
		const answer = readAnswer(JSON.stringify({ reply: '', file: GAME }), 'game', game);
		expect(answer?.problems).toEqual([]);
		expect(parseGame(answer?.draft).ok).toBe(true);
		const broken = { ...GAME, game: { ...GAME.game, types: 3 } };
		expect(
			readAnswer(JSON.stringify({ reply: '', file: broken }), 'game', game)?.problems.join()
		).toContain('game.types');
	});
});

describe('asking', () => {
	it('sends the instructions, the talk and the draft', async () => {
		const { model, sent } = saying({ reply: 'Done.', character: LAMPLIGHTER });
		await askHelper(
			model,
			{
				kind: 'character',
				model: 'gpt',
				turns: [
					{ by: 'person', text: 'A lamplighter' },
					{ by: 'helper', text: 'Here.' },
					{ by: 'person', text: 'Weaker' }
				],
				draft: LAMPLIGHTER
			},
			game
		);
		expect(sent).toHaveLength(1);
		expect(sent[0].map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'user']);
		expect(sent[0][0].content).toBe(helperInstructions('character', game));
		expect(sent[0][3].content).toBe(`DRAFT: ${JSON.stringify(LAMPLIGHTER)}\n\nWeaker`);
	});

	it('hands back once what the app could not read', async () => {
		const wrong = { ...LAMPLIGHTER, rules: { protects: { who: 'marked' } } };
		const { model, sent } = saying(
			{ reply: 'One.', character: wrong },
			{ reply: 'Two.', character: LAMPLIGHTER }
		);
		expect(await askHelper(model, asking('A lamplighter'), game)).toEqual({
			reply: 'Two.',
			draft: LAMPLIGHTER,
			missing: [],
			byHand: []
		});
		expect(sent[1].at(-1)?.content).toContain('rules.protects');
	});

	it('keeps the readable part when the second try is no better', async () => {
		const wrong = { ...LAMPLIGHTER, rules: { protects: { who: 'marked' } } };
		const { model } = saying({ reply: 'One.', character: wrong }, 'no');
		expect(await askHelper(model, asking('A lamplighter'), game)).toMatchObject({
			reply: 'One.',
			byHand: ['Protects']
		});
	});

	it('has no answer when neither try is one', async () => {
		const { model } = saying('no', 'no');
		expect(await askHelper(model, asking('A lamplighter'), game)).toBeUndefined();
	});
});

describe('reading an ask', () => {
	it('cuts a long talk, and takes nothing that does not end with the person', () => {
		const turns = Array.from({ length: 21 }, (_, i) => ({
			by: i % 2 ? 'helper' : 'person',
			text: 'x'.repeat(5000)
		}));
		const ask = readAsk({ kind: 'game', turns });
		expect(ask?.turns).toHaveLength(HELPER_LIMITS.turns);
		expect(ask?.turns.every((turn) => turn.text.length === HELPER_LIMITS.text)).toBe(true);
		expect(readAsk({ kind: 'game', turns: turns.slice(0, 2) })).toBeUndefined();
		expect(readAsk({ kind: 'poem', turns })).toBeUndefined();
		const draft = { about: 'x'.repeat(HELPER_LIMITS.draft) };
		expect(readAsk({ kind: 'game', turns, draft })).toBeUndefined();
	});
});

describe('choosing who writes', () => {
	it('takes a model the app offers, and the first one for anything else', () => {
		const turns = [{ by: 'person', text: 'A lamplighter' }];
		const chosen = (model?: unknown) => readAsk({ kind: 'character', turns, model })?.model;
		expect(chosen('haiku')).toBe('haiku');
		for (const other of [undefined, 'openai/gpt-6-sol', 1]) expect(chosen(other)).toBe('gpt');
	});
});

describe('using a draft', () => {
	it('never sends who made a character, and keeps it when a draft changes the character', () => {
		const about = {
			almanac: { overview: 'Lights the way.' },
			credit: { by: 'Sam', people: [{ name: 'Kit', link: 'https://kit.example/', work: 'art' }] }
		};
		const now = fieldsFromEntry({ ...LAMPLIGHTER, ...about });
		const sent = characterToSend(now, game);
		expect(sent).toMatchObject({ id: LAMPLIGHTER.id, ability: LAMPLIGHTER.ability });
		expect(JSON.stringify(sent)).not.toMatch(/Sam|Kit|kit\.example|Lights the way/);
		expect(characterWithDraft(now, { ...sent, ability: 'New.' }, game)).toMatchObject(about);
	});

	it('marks what it wrote, through saving, and never sends the mark', () => {
		const used = characterWithDraft(emptyCharacterFields(), LAMPLIGHTER, game);
		const entry = characterEntry(used);
		expect(entry.ai).toBe(true);
		const saved = fieldsFromEntry(entry);
		expect(saved.ai).toBe(true);
		expect(characterToSend(saved, game)).not.toHaveProperty('ai');
		expect(fieldsFromEntry(LAMPLIGHTER)).not.toHaveProperty('ai');
		const file = gameWithDraft({}, { ...NEW_GAME_FILE, ...GAME });
		expect(gameToSend(file)).not.toHaveProperty('ai');
		expect(parseGame(file)).toMatchObject({ ok: true, game: { ai: true } });
		expect(parseGame({ ...file, ai: 'yes' })).toMatchObject({ ok: false });
	});

	it('keeps what the Helper does not write of the character it changes', () => {
		const now = {
			...fieldsFromEntry(LAMPLIGHTER),
			image: 'data:image/png;base64,AA',
			imageColour: { colour: 'team' },
			firstNight: 3,
			rules: { nightOrder: { other: { stage: 'protect' } }, actsWhenDead: true }
		};
		const used = characterWithDraft(now, { ...LAMPLIGHTER, ability: 'New.' }, game);
		expect(used).toMatchObject({
			ability: 'New.',
			image: now.image,
			imageColour: { colour: 'team' },
			firstNight: 3
		});
		expect(used.rules).toEqual({ nightOrder: now.rules.nightOrder, ...LAMPLIGHTER.rules });
		expect(characterWithDraft(now, { ...LAMPLIGHTER, id: 'other' }, game).image).toBe('');
	});

	it('keeps what a game holds, but starts another game afresh', () => {
		const now = { ...NEW_GAME_FILE, ...GAME, version: 4, characters: [LAMPLIGHTER] };
		const draft = { ...NEW_GAME_FILE, ...GAME, name: 'Docks' };
		expect(gameWithDraft(now, draft)).toEqual({ ...now, name: 'Docks', ai: true });
		expect(gameWithDraft(now, { ...draft, id: 'docks' })).toEqual({
			...draft,
			id: 'docks',
			ai: true
		});
	});
});
