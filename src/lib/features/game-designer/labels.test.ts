import { describe, expect, it } from 'vitest';
import { buildParts, fieldControl, partFields, topFields } from '#lib/core/modes/builder.ts';
import { GAME_GUIDE_SECTIONS } from '#lib/core/modes/format-guide.ts';
import { ASK_FORMS } from '#lib/core/item-tests/ask-forms.ts';
import { BLUFF_FORMS } from '#lib/core/item-tests/bluff-forms.ts';
import { PLACE_FORMS } from '#lib/core/item-tests/place-forms.ts';
import { QUICK_FORMS } from '#lib/core/item-tests/quick-forms.ts';
import { TRICK_FORMS } from '#lib/core/item-tests/trick-forms.ts';
import { ROOMS_FORMS } from '#lib/core/item-tests/rooms-forms.ts';
import { ELECTION_FORMS } from '#lib/core/item-tests/election-forms.ts';
import { CARD_FORMS, DICE_FORMS } from '#lib/core/item-tests/night-forms.ts';
import { WORD_FORMS } from '#lib/core/item-tests/word-forms.ts';
import {
	CHECK_FORMS,
	entryForm,
	probeFields,
	STEP_FORMS
} from '#lib/core/item-tests/entry-forms.ts';
import { en } from '#lib/i18n/messages/en.ts';

/** Every part, kind and field the Game designer draws from the guide has a label of its own. */
describe('Game designer labels', () => {
	it('names every part, kind and field in plain words', () => {
		const has = (group: string, name: string, parent?: string) =>
			(parent && `modes.${group}.${parent}.${name}` in en) || `modes.${group}.${name}` in en;
		const missing = new Set<string>();
		for (const f of topFields()) if (!has('field', f.name)) missing.add(`field ${f.name}`);
		const { any, wholeGame } = buildParts();
		for (const p of [...any, ...wholeGame, ...GAME_GUIDE_SECTIONS]) {
			if (!has('part', p.part)) missing.add(`part ${p.part}`);
			for (const k of p.kinds) if (!has('kind', k.kind)) missing.add(`kind ${k.kind}`);
			for (const k of [undefined, ...p.kinds.map((x) => x.kind)])
				for (const f of partFields(p, k)) {
					for (const own of [f, ...(f.fields ?? [])]) {
						const parent = own === f ? p.part : f.name;
						if (!has('field', own.name, parent)) missing.add(`field ${parent}.${own.name}`);
						const { kind, ...control } = fieldControl(own);
						if ((kind === 'choice' || kind === 'choices') && 'values' in control)
							for (const v of control.values ?? []) if (!has('value', v)) missing.add(`value ${v}`);
					}
				}
		}
		expect([...missing]).toEqual([]);
	});
});

/** Every step and check of a game's test has its name, its questions and their answers in words. */
describe("a test's forms", () => {
	it('names every form, question and answer in plain words', () => {
		const missing = new Set<string>();
		for (const id of Object.keys({ ...STEP_FORMS, ...CHECK_FORMS })) {
			if (!(`modes.tests.form.${id}` in en)) missing.add(`form ${id}`);
			// `votesNeeded` takes no arguments of its own, so its fields are every probe's.
			const fields = id === 'probe' ? probeFields('day.votesNeeded') : entryForm(id).fields;
			for (const f of fields) {
				if (!(`modes.tests.field.${f.key}` in en)) missing.add(`field ${f.key}`);
				if (f.kind !== 'choice') continue;
				for (const o of f.of ?? [])
					if (!(`modes.tests.option.${o}` in en)) missing.add(`option ${o}`);
			}
		}
		expect([...missing]).toEqual([]);
	});

	it.each([
		['election', 'election-designer', ELECTION_FORMS],
		['night of cards', 'night-designer', CARD_FORMS],
		['night of dice', 'night-designer', DICE_FORMS],
		['secret words', 'word-designer', WORD_FORMS],
		['questions', 'ask-tests', ASK_FORMS],
		['places', 'place-tests', PLACE_FORMS],
		['quick guesses', 'quick-tests', QUICK_FORMS],
		['made-up answers', 'bluff-tests', BLUFF_FORMS],
		['tricks', 'trick-tests', TRICK_FORMS],
		['two rooms', 'rooms-tests', ROOMS_FORMS]
	])("names every one of a game of %s's too", (_, area, { steps, checks }) => {
		const missing: string[] = [];
		for (const [id, form] of Object.entries({ ...steps, ...checks })) {
			if (!(`${area}.form.${id}` in en)) missing.push(`form ${id}`);
			for (const f of form!.fields)
				if (!(`${area}.field.${f.key}` in en) && !(`modes.tests.field.${f.key}` in en))
					missing.push(`field ${f.key}`);
			for (const o of form!.fields.flatMap((f) => (f.kind === 'choice' ? (f.of ?? []) : [])))
				if (!(`${area}.option.${o}` in en) && !(`modes.tests.option.${o}` in en))
					missing.push(`option ${o}`);
		}
		expect(missing).toEqual([]);
	});
});
