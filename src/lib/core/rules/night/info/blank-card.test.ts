/**
 * A blank card for information that may be false (Trevor, 2026-12-17: "any role that receives
 * multi-faceted information, when they could or would receive posioned/drunk information,
 * needs a blank card"): every step that shows a player characters offers "Any other", which
 * the night step opens as a blank card. https://wiki.bloodontheclocktower.com/Glossary
 */
import { describe, expect, it } from 'vitest';
import type { CharacterId } from '#lib/core/data/index.ts';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import { scenario, type Scenario } from '#lib/core/testing/scenario.ts';
import { blankCharacters } from '#lib/core/rules/night/info-token-characters.ts';
import { nightOrder } from '#lib/core/rules/night/night-order.ts';
import type { Night } from '#lib/core/model/overrides.ts';
import { answerOptions } from './answers.ts';
import { learnedRoles } from './learned-roles.ts';
import { withNightInfo } from './steps.ts';

const data = committedGameData();

function steps(s: Scenario, night: Night) {
	const inPlay = s.game.seating.map((seat) => data.byId.get(s.game.seats[seat].characterId!)!);
	const order = nightOrder({ night, sheet: data.nightSheet, inPlay, players: inPlay.length });
	return withNightInfo(order.steps, s.game, s.characters, night);
}

/**
 * `id` poisoned, with the player its information is about marked (the Grandmother's
 * Grandchild) and an Outsider executed today (the Undertaker's and Godfather's information).
 */
function poisonedGame(id: CharacterId): Scenario {
	const cast = [
		id,
		...['poisoner', 'imp', 'chef', 'butler', 'slayer', 'monk'].filter((c) => c !== id)
	];
	let s = scenario(cast).poisoned(id);
	const target = data.byId.get(id)?.rules?.learns?.reminders?.target;
	if (target) s = s.reminder('chef', id, target);
	return s.execute('butler');
}

describe('a blank card for every character shown characters', () => {
	// Wiki: "If their ability would give them information, the Storyteller may give them false
	// information."
	it('offers "Any other" wherever a poisoned player would be shown characters', () => {
		const shown = new Set<CharacterId>();
		const missing: string[] = [];
		for (const character of data.byId.values()) {
			if (character.type === 'fabled' || character.type === 'loric') continue;
			const s = poisonedGame(character.id);
			for (const night of ['first', 'other'] as const) {
				for (const step of steps(s, night)) {
					if (step.character?.id !== character.id || !step.info) continue;
					const offers: boolean[] = [];
					if (step.info.kind === 'answer')
						for (const a of step.info.answers)
							if (a.kind === 'character' || a.kind === 'characters')
								offers.push(answerOptions(s.game, a, s.characters).some((o) => o.anyOther));
					if (step.info.kind === 'picker')
						for (const p of step.info.pickers)
							if (p.kind === 'pair-character')
								offers.push(!!learnedRoles(s.game, p, s.characters)?.anyOther);
					if (offers.length > 0) shown.add(character.id);
					if (offers.includes(false)) missing.push(`${character.id} (${night} night)`);
				}
			}
		}
		expect(missing).toEqual([]);
		// The sweep reaches the characters Trevor's games show characters to.
		expect([...shown]).toEqual(
			expect.arrayContaining([
				'washerwoman',
				'librarian',
				'investigator',
				'grandmother',
				'dreamer',
				'undertaker',
				'ravenkeeper',
				'king',
				'pixie',
				'harlot'
			])
		);
	});

	it('is a card with no words and nothing filled in, room for one character or a set', () => {
		expect(blankCharacters()).toMatchObject({
			token: { text: '' },
			filled: { characterIds: [], upTo: 1 }
		});
		expect(blankCharacters(4).filled.upTo).toBe(4);
		expect(blankCharacters(0).filled.upTo).toBe(1);
		expect(blankCharacters(20).filled.upTo).toBe(6);
	});
});
