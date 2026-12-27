/**
 * Shared files are read with the app's own readers before they are published or downloaded
 * (Trevor, 2026-12-17).
 */
import { describe, expect, it } from 'vitest';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { askFileValue } from './ask-file.test-support.ts';
import { bluffFileValue } from './bluff-file.test-support.ts';
import { quickFileValue } from './quick-file.test-support.ts';
import { roomsFileValue } from './rooms-file.test-support.ts';
import { placeFileValue } from './place-file.test-support.ts';
import { electionFileValue } from './election-file.test-support.ts';
import { nightFileValue } from './night-file.test-support.ts';
import { wordFileValue } from './word-file.test-support.ts';
import { GAME_MODE_REVISION } from './guide-fields.ts';
import { SPECIAL_RULES } from '#lib/core/testing/special-rules/index.ts';
import { fileKind } from './file-kind.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { STANDARD } from './registry.ts';
import { ALL_MODES } from '#lib/core/testing/game-modes/index.ts';
import { checkSharedFile } from './shared-file.ts';

const data = testGameData();
const WHOLE = ALL_MODES.find((m) => fileKind(m) === 'game-mode');

describe('checking a shared file', () => {
	it('reads a game mode and a special rule, upgraded to this revision', () => {
		const mode = { ...WHOLE, id: 'mine', revision: GAME_MODE_REVISION };
		expect(checkSharedFile('game-mode', mode, data).ok).toBe(true);
		expect(checkSharedFile('special-rule', SPECIAL_RULES[0], data).ok).toBe(true);
	});

	it("checks the main game's characters, and leaves another game's to its Storyteller", () => {
		const known = new Set(data.characters.map((c) => c.id));
		const rule = { ...SPECIAL_RULES.find((r) => r.id === 'trained-killer')!, rules: undefined };
		const bans = (id: string) => ({
			...rule,
			games: [{ id, version: 1 }],
			setup: { restricted: { banned: ['baker'] } }
		});
		const check = checkSharedFile('special-rule', bans(MAIN_GAME.id), data, known);
		expect(check.ok ? [] : check.issues.join()).toContain('baker');
		const other = checkSharedFile('special-rule', bans('village'), data, known);
		expect(other.ok ? [] : other.issues).toEqual([]);
	});

	it("reads a script for a game that isn't here, and refuses one with a character it can't have", () => {
		const script = (...ids: string[]) => [{ id: '_meta', name: 'Mine' }, ...ids];
		expect(checkSharedFile('script', script('miller', 'baker'), data).ok).toBe(true);
		expect(checkSharedFile('script', script('barkeep', 'baker'), data).ok).toBe(false);
	});

	it('refuses a file whose parts make it another kind', () => {
		const check = checkSharedFile('special-rule', WHOLE, data);
		expect(checkSharedFile('game-mode', STANDARD, data).ok).toBe(true);
		expect(check.ok).toBe(false);
	});

	it('refuses a file from a newer build until the app is refreshed', () => {
		const mode = { ...WHOLE, id: 'mine', revision: GAME_MODE_REVISION + 1 };
		const check = checkSharedFile('game-mode', mode, data);
		expect(check.ok ? [] : check.issues.join()).toContain('Refresh the app');
	});

	it('reads a game by its game parts', () => {
		const game = {
			id: 'mine',
			name: 'Mine',
			game: { day: { kind: 'majority', votes: 'together' } }
		};
		expect(checkSharedFile('game', game, data).ok).toBe(true);
		const bad = { ...game, game: { day: { kind: 'shout' } } };
		expect(checkSharedFile('game', bad, data).ok).toBe(false);
		expect(checkSharedFile('game', { ...game, game: { scripts: 'run me' } }, data).ok).toBe(false);
	});

	it('reads a game of elections by its own parts, and refuses what only a Storyteller runs', () => {
		const game = electionFileValue();
		expect(checkSharedFile('game', game, data).ok).toBe(true);
		const issues = (value: unknown) => {
			const check = checkSharedFile('game', value, data);
			return check.ok ? '' : check.issues.join('\n');
		};
		expect(issues({ ...game, setup: {} })).toContain('setup: ');
		expect(issues({ ...game, rules: { night: [] } })).toContain('rules: ');
		expect(issues({ ...game, fonts: { heading: 'creepster' } })).toContain('fonts: ');
		expect(issues({ ...game, game: { ...game.game, day: { kind: 'majority' } } })).toContain('day');
		expect(issues({ ...game, game: { ...game.game, types: undefined } })).toContain('game.types');
		expect(issues({ ...game, revision: GAME_MODE_REVISION + 1 })).toContain('Refresh the app');
	});

	it.each(['cards', 'dice'] as const)('reads a one night game of %s by its own parts', (played) => {
		const game = nightFileValue(played);
		expect(checkSharedFile('game', game, data).ok).toBe(true);
		const issues = (value: unknown) => {
			const check = checkSharedFile('game', value, data);
			return check.ok ? '' : check.issues.join('\n');
		};
		expect(issues({ ...game, rules: { night: [] } })).toContain('rules: ');
		// Without its vote, its night still says which kind of game it is.
		expect(issues({ ...game, game: { ...game.game, vote: undefined } })).toContain('game.vote');
		expect(issues({ ...game, game: { ...game.game, night: {} } })).toContain('cards or dice');
		expect(issues({ ...game, game: { ...game.game, day: {} } })).toContain('Refresh the app');
	});

	it.each(['imposter', 'crossed-wires', 'sketchy-character'] as const)(
		'reads a secret word game like %s by its own parts',
		(like) => {
			const game = wordFileValue(like);
			expect(checkSharedFile('game', game, data).ok).toBe(true);
			const issues = (changes: object, rest: object = {}) => {
				const check = checkSharedFile(
					'game',
					{ ...game, ...rest, game: { ...game.game, ...changes } },
					data
				);
				return check.ok ? '' : check.issues.join('\n');
			};
			expect(issues({}, { rules: { night: [] } })).toContain('rules: ');
			// Without its word or its vote, its clues still say which kind of game it is.
			expect(issues({ word: undefined })).toContain('game.word');
			expect(issues({ vote: undefined })).toContain('game.vote');
			expect(issues({ setup: { min: 3, max: 500 } })).toContain('game.setup.max');
			expect(issues({ day: {} })).toContain('Refresh the app');
		}
	);

	it('reads a secret word game of places by its own parts', () => {
		const game = placeFileValue();
		expect(checkSharedFile('game', game, data).ok).toBe(true);
		const issues = (changes: object) => {
			const file = { ...game, game: { ...game.game, ...changes } };
			const check = checkSharedFile('game', file, data);
			return check.ok ? '' : check.issues.join('\n');
		};
		// Without its places or its accusations, the other says which kind of game it is.
		expect(issues({ places: undefined })).toContain('game.places');
		expect(issues({ accusations: undefined })).toContain('game.accusations');
		expect(issues({ day: {} })).toContain('Refresh the app');
	});

	it('reads a game of made-up answers by its own parts', () => {
		const game = bluffFileValue();
		expect(checkSharedFile('game', game, data).ok).toBe(true);
		const issues = (changes: object) => {
			const file = { ...game, game: { ...game.game, ...changes } };
			const check = checkSharedFile('game', file, data);
			return check.ok ? '' : check.issues.join('\n');
		};
		expect(issues({ points: undefined })).toContain('game.points');
		expect(issues({ turns: undefined })).toContain('game.turns');
		expect(issues({ day: {} })).toContain('Refresh the app');
	});

	it('reads a quick guessing game by its own parts', () => {
		const game = quickFileValue();
		expect(checkSharedFile('game', game, data).ok).toBe(true);
		const issues = (changes: object) => {
			const file = { ...game, game: { ...game.game, ...changes } };
			const check = checkSharedFile('game', file, data);
			return check.ok ? '' : check.issues.join('\n');
		};
		// Without its words or its turns, the other says which kind of game it is.
		expect(issues({ words: undefined })).toContain('game.words');
		expect(issues({ turns: undefined })).toContain('game.turns');
		expect(issues({ day: {} })).toContain('Refresh the app');
	});

	it('reads a game of two rooms by its own parts', () => {
		const game = roomsFileValue();
		expect(checkSharedFile('game', game, data).ok).toBe(true);
		const issues = (changes: object) => {
			const file = { ...game, game: { ...game.game, ...changes } };
			const check = checkSharedFile('game', file, data);
			return check.ok ? '' : check.issues.join('\n');
		};
		expect(issues({ types: undefined })).toContain('game.types');
		expect(issues({ setup: { min: 6, max: 500 } })).toContain('game.setup.max');
		expect(issues({ day: {} })).toContain('Refresh the app');
	});

	it.each(['leading-question', 'moonword'] as const)(
		'reads a secret word game of questions like %s by its own parts',
		(like) => {
			const game = askFileValue(like);
			expect(checkSharedFile('game', game, data).ok).toBe(true);
			const issues = (changes: object) => {
				const file = { ...game, game: { ...game.game, ...changes } };
				const check = checkSharedFile('game', file, data);
				return check.ok ? '' : check.issues.join('\n');
			};
			// Without its questions or its ending, the other says which kind of game it is.
			expect(issues({ questions: undefined })).toContain('game.questions');
			expect(issues({ ending: undefined })).toContain('game.ending');
			expect(issues({ day: {} })).toContain('Refresh the app');
		}
	);

	it('reads scripts, characters and collections as the script loader does', () => {
		expect(checkSharedFile('script', [{ id: '_meta', name: 'S' }, 'barkeep'], data).ok).toBe(true);
		expect(checkSharedFile('script', { id: 'x' }, data).ok).toBe(false);
		const character = { id: 'mychar', name: 'My Char', team: 'townsfolk', ability: 'Something.' };
		expect(checkSharedFile('character', character, data).ok).toBe(true);
		expect(checkSharedFile('character', 'barkeep', data).ok).toBe(false);
		const collection = { id: 'c', name: 'C', characters: ['barkeep', character] };
		expect(checkSharedFile('collection', collection, data).ok).toBe(true);
		expect(checkSharedFile('collection', { ...collection, characters: [] }, data).ok).toBe(false);
	});

	it('reads an art pack as the app reads one, links and image data only', () => {
		const pack = {
			kind: 'art-pack',
			format: 1,
			id: 'inked',
			name: 'Inked',
			pictures: { outlaw: { evil: 'https://art.test/imp.png' } }
		};
		expect(checkSharedFile('art-pack', pack, data)).toEqual({ ok: true, file: pack });
		const script = { outlaw: { evil: 'javascript:alert(1)' } };
		expect(checkSharedFile('art-pack', { ...pack, pictures: script }, data).ok).toBe(false);
	});

	it('reads an info token set as the app reads one, words only', () => {
		const set = {
			kind: 'info-tokens',
			format: 1,
			id: 'cards',
			name: 'Cards',
			game: 'botc',
			cards: [{ id: 'a', text: 'Are you sure?', group: 'questions', onShow: 'alert(1)' }]
		};
		const checked = checkSharedFile('info-tokens', set, data);
		expect(checked.ok && checked.file).toMatchObject({
			cards: [{ id: 'a', text: 'Are you sure?', group: 'questions' }]
		});
		expect(JSON.stringify(checked)).not.toContain('alert');
		expect(checkSharedFile('info-tokens', { ...set, cards: [] }, data).ok).toBe(false);
	});

	it('reads an achievements set as data for the app’s own checks only', () => {
		const set = {
			kind: 'achievements',
			format: 1,
			id: 'milestones',
			name: 'Milestones',
			game: 'botc',
			achievements: [{ id: 'first', name: 'First', check: { kind: 'gamesPlayed', count: 1 } }]
		};
		expect(checkSharedFile('achievements', set, data)).toEqual({ ok: true, file: set });
		const code = [{ id: 'x', name: 'X', check: { kind: 'gamesPlayed', count: 1, run: 'go()' } }];
		expect(checkSharedFile('achievements', { ...set, achievements: code }, data).ok).toBe(false);
	});
});
