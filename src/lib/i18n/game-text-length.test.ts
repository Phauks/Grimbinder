import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { wordCount } from '#lib/i18n/text-length.test-support.ts';

/**
 * The words in our own games, modes and special rules are short too (Trevor, 2026-12-26: "What
 * about in game work, and stuff associated with our workshop items"). When this fails, shorten
 * the text without changing the rule it states.
 */
const ROOT = path.resolve(import.meta.dirname, '../../..');

/** What a character does, read by the player holding it. */
const ABILITY = 25;
/** What the Storyteller does, step by step, or how two characters or a term work. */
const STEP = 30;
/** What a game is about, or where a reminder goes. */
const NOTE = 20;

/** The limit for each field that holds text, by its name. */
const LIMITS: Record<string, number> = {
	ability: ABILITY,
	optionalRuleText: ABILITY,
	firstNightReminder: STEP,
	otherNightReminder: STEP,
	instructions: STEP,
	reason: STEP,
	text: STEP,
	about: NOTE,
	note: NOTE
};

/** A mark for a token, and the sentence that says a game isn't finished. */
const NOT_COUNTED = /:reminder:|^Proof of concept: [^.]*\. /g;

/** Longer because each part is something the Storyteller does. This list only shrinks. */
const LONG_TODO: readonly string[] = [
	'last-orders.game.json: .characters.rattlesnakehandler.firstNightReminder',
	'last-orders.game.json: .characters.rattlesnakehandler.otherNightReminder',
	'last-orders.game.json: .characters.jailer.otherNightReminder',
	'last-orders.game.json: .characters.assayer.jinxes.peepingtom.reason',
	'last-orders.game.json: .characters.assayer.jinxes.blacklace.reason',
	'last-orders.game.json: .characters.assayer.jinxes.nightowl.reason',
	'last-orders.game.json: .characters.fogbank.otherNightReminder',
	'last-orders.game.json: .characters.pretender.firstNightReminder',
	'last-orders.game.json: .characters.dentist.otherNightReminder',
	'last-orders.game.json: .characters.stagemanager.firstNightReminder',
	'last-orders.game.json: .characters.stagemanager.otherNightReminder',
	'last-orders.game.json: .characters.patsy.rules.reminderTargets.Is The Patsy.note',
	'last-orders.game.json: .characters.rainmaker.otherNightReminder',
	'last-orders.game.json: .characters.babyinthebasket.otherNightReminder',
	'last-orders.game.json: .characters.outlaw.otherNightReminder',
	'last-orders.game.json: .characters.bodyhopper.otherNightReminder',
	'last-orders.game.json: .characters.latecaller.otherNightReminder',
	'last-orders.game.json: .characters.markedformercy.firstNightReminder'
];

/** Every text over its limit, as `file: where.it.is`. */
function longTexts(file: string): string[] {
	const found: string[] = [];
	const visit = (value: unknown, field: string, where: string): void => {
		if (typeof value === 'string') {
			const limit = LIMITS[field];
			if (limit && wordCount(value.replace(NOT_COUNTED, '')) > limit)
				found.push(`${path.basename(file)}: ${where}`);
		} else if (Array.isArray(value)) {
			value.forEach((item, i) => visit(item, field, `${where}.${item?.id ?? i}`));
		} else if (value && typeof value === 'object') {
			for (const [key, item] of Object.entries(value)) visit(item, key, `${where}.${key}`);
		}
	};
	visit(JSON.parse(readFileSync(path.join(ROOT, file), 'utf8')), '', '');
	return found;
}

describe('the words in our games', () => {
	it('are short', () => {
		const files = globSync(
			[
				'src/lib/core/testing/games/*.game.json',
				'src/lib/core/testing/{special-rules,game-modes}/*.json',
				'src/lib/core/data/ruleset/main-game.json',
				'src/lib/core/data/games/*.game.json'
			],
			{ cwd: ROOT }
		);
		expect(files.length).toBeGreaterThan(20);
		expect(files.sort().flatMap(longTexts)).toEqual([...LONG_TODO]);
	});
});
