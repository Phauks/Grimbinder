import { modeFileKind } from './file-kind.ts';
import { describe, expect, it } from 'vitest';
import {
	buildParts,
	closestPath,
	jsonChunks,
	cardFields,
	setPartAt,
	emptyFile,
	fieldControl,
	issuesAt,
	knownType,
	newPartValue,
	partFields,
	pathParts,
	pathText,
	setAt,
	topFields
} from './builder.ts';
import { electionFileValue } from './election-file.test-support.ts';
import { fileKind } from './file-kind.ts';
import { GAME_GUIDE_SECTIONS } from './game-guide.ts';
import { GUIDE_SECTIONS, GUIDE_TOP } from './mode-guide.ts';
import { FILE_GUIDE_SECTIONS } from './rule-guide.ts';
import { parseModeOrRule } from './validate.ts';
import { FILE_SECTIONS, WHOLE_GAME_SECTIONS } from './types.ts';

const sectionOf = (part: string) =>
	[...FILE_GUIDE_SECTIONS, ...GAME_GUIDE_SECTIONS].find((p) => p.part === part)!;

const allFields = () => [
	...GUIDE_TOP,
	...FILE_GUIDE_SECTIONS.flatMap((p) => [...p.fields, ...p.kinds.flatMap((k) => k.fields)])
];

describe('the Game designer form, drawn from the format guide', () => {
	it('has a control for every type the guide uses, or edits it as JSON on purpose', () => {
		const unknown = [...new Set(allFields().map((f) => f.type))].filter((t) => !knownType(t));
		expect(unknown).toEqual([]);
	});

	it('offers every part of the format, those that make a game mode apart', () => {
		const { any, wholeGame } = buildParts();
		expect(wholeGame.map((p) => p.part)).toEqual([...WHOLE_GAME_SECTIONS]);
		expect([...any, ...wholeGame].map((p) => p.part).sort()).toEqual([...FILE_SECTIONS].sort());
	});

	it('leaves the kind, format, revision and parts to the builder', () => {
		const names = topFields().map((f) => f.name);
		expect(names).toContain('id');
		expect(names).not.toContain('format');
		expect(names).not.toContain('setup');
	});

	it('reads choices from the values the guide lists', () => {
		expect(
			fieldControl({ name: 'x', type: 'text', required: true, about: '', values: ['a'] })
		).toEqual({ kind: 'choice', values: ['a'] });
		expect(fieldControl({ name: 'x', type: 'something new', required: true, about: '' })).toEqual({
			kind: 'json'
		});
	});

	it('every part and kind, added empty, gives a file the checker reads', () => {
		// Each kind's own fields come with every part's cite and instructions.
		const assignment = GUIDE_SECTIONS.find((p) => p.part === 'assignment')!;
		expect(partFields(assignment, 'draft').map((f) => f.name)).toEqual([
			'offers',
			'recycleUnchosen',
			'oneTypePerOffer',
			'cite',
			'instructions'
		]);
		const file = { ...emptyFile(), id: 'mine', name: 'Mine' };
		expect(parseModeOrRule(file).ok).toBe(true);
		const { any, wholeGame } = buildParts();
		for (const part of [...any, ...wholeGame]) {
			const value = newPartValue(part);
			const withPart = setAt(file, ['setup', part.part], part.list ? [value] : value);
			// Problems may be listed (required fields), but always at the part.
			const parsed = parseModeOrRule(withPart);
			if (!parsed.ok)
				for (const issue of parsed.issues)
					expect(issue.startsWith(`setup.${part.part}`), issue).toBe(true);
		}
		// The empty file is a special rule; a whole-game part makes it a game mode.
		expect(fileKind(file)).toBe('special-rule');
		expect(fileKind(setAt(file, ['setup', 'counts'], { kind: 'table' }))).toBe('game-mode');
	});
});

describe('editing the file', () => {
	it('sets and removes values without touching the rest', () => {
		const file = { name: 'A', setup: { forced: { inPlay: ['outlaw'] } } };
		const next = setAt(file, ['setup', 'forced', 'onScript'], ['cardcounter']);
		expect(next).toEqual({
			name: 'A',
			setup: { forced: { inPlay: ['outlaw'], onScript: ['cardcounter'] } }
		});
		expect(file.setup.forced).toEqual({ inPlay: ['outlaw'] });
		expect(setAt(next, ['setup', 'forced', 'inPlay'], undefined)).toEqual({
			name: 'A',
			setup: { forced: { onScript: ['cardcounter'] } }
		});
		expect(setAt({ l: ['a', 'b'] }, ['l', 0], undefined)).toEqual({ l: ['b'] });
	});

	it('finds the problems at a field, as the checker writes their paths', () => {
		expect(pathText(['setup', 'nightSteps', 0, 'when'])).toBe('setup.nightSteps[0].when');
		expect(pathParts('setup.nightSteps[0].when')).toEqual(['setup', 'nightSteps', 0, 'when']);
		const issues = [
			'setup.nightSteps[0].when: must be one of x',
			'sources[1].url: must be an https link',
			'id: bad'
		];
		expect(issuesAt(issues, ['setup', 'nightSteps', 0, 'when'])).toEqual(['must be one of x']);
		expect(issuesAt(issues, ['sources'])).toEqual(['[1].url: must be an https link']);
		expect(issuesAt(issues, ['name'])).toEqual([]);
	});
});

describe('telling a mode file from a script', () => {
	it('reads a mode file, labelled by its parts, and not a script or a character', () => {
		// Labelled by its setup: one that sets the whole game is a game mode.
		const counts = { kind: 'table' };
		expect(modeFileKind({ ...emptyFile(), setup: { counts } })).toBe('game-mode');
		expect(modeFileKind(emptyFile())).toBe('special-rule');
		expect(modeFileKind(electionFileValue())).toBe('game');
		expect(modeFileKind([{ id: '_meta', name: 'S' }, 'barkeep'])).toBeUndefined();
		expect(modeFileKind({ id: 'x', name: 'X', ability: 'Each night...' })).toBeUndefined();
		expect(modeFileKind({ format: 1, setup: [] })).toBeUndefined();
		expect(modeFileKind(null)).toBeUndefined();
		// One with parts missing still reads as one, so its problems are listed.
		expect(modeFileKind({ format: 2, id: 'Bad Id' })).toBe('special-rule');
		expect(modeFileKind({ format: 2, id: 'g', game: { types: [] } })).toBe('game');
		// Its revision or its kind is enough: `format` is only in older files.
		expect(modeFileKind({ revision: 48, id: 'x' })).toBe('special-rule');
		expect(modeFileKind({ kind: 'special-rule', id: 'x' })).toBe('special-rule');
		// Another kind of file says so.
		expect(
			modeFileKind({ kind: 'sound-pack', format: 1, revision: 48, id: 'harbour' })
		).toBeUndefined();
	});
});

describe('the redesigned builder (Trevor, 2026-11-01)', () => {
	const pool = GUIDE_SECTIONS.find((p) => p.part === 'pool')!;

	it('keeps a source, the host’s instructions and file text off a part’s settings', () => {
		const own = cardFields(pool, pool.kinds[0].kind).shown.map((f) => f.name);
		expect(own).not.toContain('cite');
		expect(own).not.toContain('instructions');
		const { shown, asText } = cardFields(sectionOf('restricted'), undefined);
		expect(shown.map((f) => f.name)).toEqual(['banned', 'notChoosable']);
		expect(asText.map((f) => f.name)).toEqual(['onlyFor']);
	});

	it('gives an object of plain settings, or a list of them, a control for each', () => {
		const rounds = cardFields(sectionOf('rounds'), undefined).shown.map((f) => fieldControl(f));
		expect(rounds.map((c) => c.kind)).toEqual(['objects', 'object']);
		const talking = cardFields(sectionOf('communication'), undefined);
		expect(talking.asText).toEqual([]);
	});

	it('turns a part on when one of its settings is changed while it is off', () => {
		expect(setPartAt(pool, undefined, ['count'], 2)).toEqual({
			kind: pool.kinds[0].kind,
			count: 2
		});
		expect(setPartAt(pool, { kind: 'script' }, ['count'], 2)).toEqual({ kind: 'script', count: 2 });
	});

	it('jumps from a problem to the nearest setting that holds it', () => {
		const paths = ['id', 'setup.pool', 'setup.pool.count', 'setup.nightSteps[0]'];
		expect(closestPath('setup.pool.count', paths)).toBe('setup.pool.count');
		expect(closestPath('setup.pool.kind', paths)).toBe('setup.pool');
		expect(closestPath('setup.nightSteps[0].when', paths)).toBe('setup.nightSteps[0]');
		expect(closestPath('setup.poolish', paths)).toBeUndefined();
	});

	it('splits the JSON by part, joining back to the file exactly, in any key order', () => {
		const file = {
			id: 'x',
			setup: { pool: { kind: 'script', note: '"setup": {' }, deaths: { kind: 'none' } },
			name: 'After parts'
		};
		const chunks = jsonChunks(file);
		expect(chunks.map((c) => c.text).join('')).toBe(JSON.stringify(file, null, 2));
		expect(chunks.filter((c) => c.part).map((c) => c.part)).toEqual(['pool', 'deaths']);
		expect(chunks.find((c) => c.part === 'pool')?.text).toContain('"kind": "script"');
		const empty = { id: 'y', setup: {} };
		expect(
			jsonChunks(empty)
				.map((c) => c.text)
				.join('')
		).toBe(JSON.stringify(empty, null, 2));
	});
});
