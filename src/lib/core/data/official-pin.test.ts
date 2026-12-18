/**
 * Pins TPI's data for every official character and jinx in one place (M100): what each
 * character's rules tests used to check one file at a time in their "data (roles.json)" block
 * (type and edition, setup, reminder tokens, place on the night sheet, app hooks), now one
 * snapshot, `official-pin.snap.json`. A data sync that changes a character fails here; review
 * the change, then update the snapshot with `npx vitest run src/lib/core/data/official-pin -u`.
 */
import { describe, expect, it } from 'vitest';
import { defaultAlignment, findJinx, jinxesAmong } from '#lib/core/data/index.ts';
import { committedGameData } from '#lib/core/testing/committed-data.ts';

const data = committedGameData();

describe('official characters (roles.json)', () => {
	it('match the pinned data', async () => {
		const pin = Object.fromEntries(
			[...data.byId.values()]
				.filter((c) => c.edition !== undefined)
				.sort((a, b) => a.id.localeCompare(b.id))
				.map((c) => [
					c.id,
					{
						name: c.name,
						type: c.type,
						edition: c.edition,
						alignment: defaultAlignment(c.type) ?? null,
						setup: c.setup,
						reminders: c.reminders,
						remindersGlobal: c.remindersGlobal,
						firstNight: data.nightSheet.firstNight.includes(c.id),
						otherNight: data.nightSheet.otherNight.includes(c.id),
						special: c.special
					}
				])
		);
		await expect(`${JSON.stringify(pin, null, '\t')}\n`).toMatchFileSnapshot(
			'./official-pin.snap.json'
		);
	});
});

describe('official jinxes (jinxes.json)', () => {
	it.each(data.jinxes.all.map((j) => j.characters))(
		'%s + %s: is between two official characters, with a reason, when both are on the script',
		(a, b) => {
			const jinx = findJinx(data.jinxes, a, b);
			expect(data.byId.get(a)).toBeDefined();
			expect(data.byId.get(b)).toBeDefined();
			expect(jinx?.reason).not.toBe('');
			expect(jinxesAmong(data.jinxes, [a, b])).toContain(jinx);
			expect(jinxesAmong(data.jinxes, [a])).not.toContain(jinx);
			expect(jinxesAmong(data.jinxes, [b])).not.toContain(jinx);
		}
	);
});
