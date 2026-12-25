import { testGameCharacters } from '#lib/core/testing/game-data.ts';
import { describe, expect, it } from 'vitest';
import { parseCharacterRules } from './character-rules.ts';
import { rulesOf } from './rules-of.ts';
import { Issues } from './validate.ts';

const parse = (raw: unknown, reminders?: string[]) => {
	const issues = new Issues();
	return { rules: parseCharacterRules(raw, 'rules', issues, reminders), issues: issues.list };
};

describe('choice and evil info rules', () => {
	it('reads every key', () => {
		const { rules, issues } = parse(
			{
				marksChoice: ['Chosen'],
				curses: 'Chosen',
				choosesLikeDemon: 'Chosen',
				choosesUnmarked: true,
				believesOtherCharacter: true,
				infoKind: { number: true },
				evilInfo: { notes: { demoninfo: 'a note' }, hidesDemon: true }
			},
			['Chosen']
		);
		expect(issues).toEqual([]);
		expect(rules).toEqual({
			marksChoice: ['Chosen'],
			curses: 'Chosen',
			choosesLikeDemon: 'Chosen',
			choosesUnmarked: true,
			believesOtherCharacter: true,
			infoKind: { number: true },
			evilInfo: { notes: { demoninfo: 'a note' }, hidesDemon: true }
		});
	});

	it('rejects reminders the character lacks and unknown fields', () => {
		expect(parse({ marksChoice: ['Safe'] }, ['Chosen']).issues).toEqual([
			'rules.marksChoice: not this character’s reminders: Safe'
		]);
		expect(parse({ curses: 'Safe' }, ['Chosen']).issues).toHaveLength(1);
		expect(parse({ infoKind: { twice: true } }).issues).toEqual([
			'rules.infoKind.twice: unknown field'
		]);
		expect(parse({ evilInfo: { notes: { dawn: 'x' } } }).issues).toEqual([
			'rules.evilInfo.notes.dawn: unknown field'
		]);
	});

	// Fog Bank and /Loose Lips: what each step must remember.
	it('holds the official notes and Snake Oil Seller facts in the rules files', () => {
		expect(rulesOf('fogbank', testGameCharacters())?.evilInfo?.hidesDemon).toBe(true);
		expect(rulesOf('looselips', testGameCharacters())?.evilInfo?.notes?.minioninfo).toBeUndefined();
		expect(rulesOf('looselips', testGameCharacters())?.evilInfo?.notes?.demoninfo).toBeDefined();
		expect(rulesOf('deputy', testGameCharacters())?.marksChoice).toEqual(['Safe']);
		expect(rulesOf('cardcounter', testGameCharacters())?.infoKind).toEqual({ number: true });
		expect(rulesOf('lawyer', testGameCharacters())?.infoKind).toEqual({ oncePerGame: true });
		expect(rulesOf('pretender', testGameCharacters())?.choosesLikeDemon).toBe('Chosen');
	});
});
