/**
 * Changing the script mid-game (08-script-loading.md §5.6). The Storyteller can override
 * anything, so characters that are not on the new script stay where they are and are only
 * warned about. Travellers, Fabled and Loric need no script entry
 * (Travellers, Fabled).
 */
import { describe, expect, it } from 'vitest';
import type { CharacterId, Script } from '#lib/core/data/index.ts';
import { GENERIC_REMINDER_ID } from '#lib/core/model/index.ts';
import { newGame, run } from '#lib/core/model/fixtures.test-support.ts';
import { publicProjection } from '#lib/core/sync/public-projection.ts';
import { dispatch, openSession, redo, replay, undo } from './log.ts';

const names = ['Ana', 'Ben', 'Cat', 'Dev', 'Eve', 'Fay'];

function scriptOf(name: string, ids: CharacterId[]): Script {
	return { meta: { name }, entries: ids.map((id) => ({ kind: 'official', id })) };
}

const smaller = scriptOf('Smaller', [
	'outlaw',
	'gunfighter',
	'barkeep',
	'cardcounter',
	'railroadtycoon'
]);

function setup() {
	const { session, ctx, seats } = newGame(names);
	const s = run(
		session,
		ctx,
		{ type: 'AssignCharacter', seatId: seats[0], characterId: 'outlaw' },
		{ type: 'AssignCharacter', seatId: seats[1], characterId: 'gunfighter' },
		{ type: 'AssignCharacter', seatId: seats[2], characterId: 'apothecary' },
		{ type: 'AssignCharacter', seatId: seats[3], characterId: 'schoolteacher' },
		{ type: 'AssignCharacter', seatId: seats[4], characterId: 'quickdraw', alignment: 'good' },
		{
			type: 'AddReminder',
			seatId: seats[1],
			reminder: { characterId: 'apothecary', label: 'Poisoned' }
		},
		{ type: 'AddRuleCharacter', characterId: 'houseexceptions' },
		{ type: 'SetBluffs', set: 0, characterIds: ['saloonowner', 'cardcounter', 'sheriff'] },
		{ type: 'SetDead', seatId: seats[1], dead: true }
	);
	return { session: s, ctx, seats };
}

function changeScript(script: Script) {
	const { session, ctx } = setup();
	const result = dispatch(session, { type: 'ChangeScript', script }, ctx);
	if (!result.ok) throw new Error(result.error.message);
	return { before: session, result, ctx };
}

describe('ChangeScript', () => {
	it('replaces the script and changes nothing else', () => {
		const { before, result } = changeScript(smaller);
		expect(result.session.log.entries.at(-1)?.events).toEqual([
			{ type: 'ScriptChanged', script: smaller }
		]);
		expect(result.session.game).toEqual({ ...before.game, script: smaller });
	});

	it('warns about each character the new script lacks, removing none', () => {
		const { result } = changeScript(smaller);
		const warnings = result.warnings.filter((w) => w.code === 'not-on-script');
		expect(warnings.map((w) => w.message).sort()).toEqual(
			[
				'Saloon Owner is not on the script',
				'Apothecary is not on the script',
				'Sheriff is not on the script',
				'Schoolteacher is not on the script'
			].sort()
		);
		expect(result.warnings).toHaveLength(warnings.length);
	});

	// Trevor, 2026-10-24: "got message 'generic is not on the script'".
	it('never warns about a generic reminder, which belongs to no character', () => {
		const { session, ctx, seats } = setup();
		const s = run(session, ctx, {
			type: 'AddReminder',
			seatId: seats[0],
			reminder: { characterId: GENERIC_REMINDER_ID, label: 'Note' }
		});
		const result = dispatch(s, { type: 'ChangeScript', script: smaller }, ctx);
		if (!result.ok) throw new Error(result.error.message);
		expect(result.warnings.map((w) => w.message)).not.toContain(expect.stringMatching(/generic/i));
		expect(result.warnings.flatMap((w) => w.characters ?? [])).not.toContain(GENERIC_REMINDER_ID);
	});

	it('warns about bag tiles not on the new script', () => {
		const { session, ctx } = newGame(names);
		const s = run(session, ctx, {
			type: 'BuildBag',
			tiles: [
				{ shows: 'outlaw', grimoire: 'outlaw' },
				{ shows: 'bookkeeper', grimoire: 'impostor' }
			],
			includeTravellers: false,
			shuffle: false
		});
		const result = dispatch(s, { type: 'ChangeScript', script: smaller }, ctx);
		if (!result.ok) throw new Error(result.error.message);
		expect(result.warnings.map((w) => w.message).sort()).toEqual([
			'Bookkeeper is not on the script',
			'Impostor is not on the script'
		]);
	});

	it('gives no warnings when everything is on the new script', () => {
		const { session, ctx, seats } = newGame(names);
		const s = run(session, ctx, {
			type: 'AssignCharacter',
			seatId: seats[0],
			characterId: 'outlaw'
		});
		const result = dispatch(s, { type: 'ChangeScript', script: smaller }, ctx);
		expect(result.ok && result.warnings).toEqual([]);
	});

	it('does nothing when the script is the same', () => {
		const { session, ctx } = setup();
		const result = dispatch(session, { type: 'ChangeScript', script: session.game.script }, ctx);
		if (!result.ok) throw new Error(result.error.message);
		expect(result.session).toBe(session);
		expect(result.warnings.map((w) => w.code)).toEqual(['no-change']);
	});

	it('undoes and redoes as one step', () => {
		const { before, result } = changeScript(smaller);
		const undone = undo(result.session);
		expect(undone.game).toEqual(before.game);
		expect(redo(undone).game.script).toEqual(smaller);
	});

	it('replays from the log, including a saved copy', () => {
		const { result, ctx } = changeScript(smaller);
		const later = run(result.session, ctx, {
			type: 'AssignCharacter',
			seatId: result.session.game.seating[5],
			characterId: 'railroadtycoon'
		});
		expect(replay(later.log)).toEqual(later.game);
		const copy = openSession(JSON.parse(JSON.stringify(later.log)));
		expect(copy.game).toEqual(later.game);
		expect(copy.game.script).toEqual(smaller);
	});

	it('leaves the public projection unchanged', () => {
		const { before, result } = changeScript(smaller);
		expect(publicProjection(result.session.game)).toEqual(publicProjection(before.game));
	});
});
