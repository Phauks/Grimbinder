import { describe, expect, it } from 'vitest';
import { packJson } from '../codes/deflate.ts';
import { isPanelIcon, packPanel, PANEL_STALE_MS, readPanel, type PanelGame } from './panel.ts';

const NOW = 1_800_000_000_000;
const game: PanelGame = {
	at: NOW,
	phase: 'Day 2',
	guess: 'Who’s evil?',
	seats: [
		{ number: 1, name: 'Ana', share: 40 },
		{ number: 2, dead: true }
	],
	votes: [{ seat: 1, when: 'Day 2', votes: 3, needed: 4 }],
	script: {
		name: 'First Round',
		characters: [
			{
				name: 'Card Counter',
				ability: 'Learn a number.',
				tone: 'good',
				icon: '/data/icons/emoji/abacus.svg'
			}
		]
	}
};

describe('what the viewer panel is sent', () => {
	it('is read as it was packed', async () => {
		expect(await readPanel(await packPanel(game), NOW)).toEqual(game);
	});

	it('fits what Twitch takes: pictures go first, then abilities, then the script', async () => {
		/** Words with nothing in common, so they don't pack small. */
		const long = (length: number) =>
			Array.from(crypto.getRandomValues(new Uint8Array(length)), (b) => (b % 36).toString(36)).join(
				''
			);
		const script = (count: number, ability: number) => ({
			...game,
			script: {
				name: 'Long',
				characters: Array.from({ length: count }, () => ({
					name: long(12),
					ability: long(ability),
					icon: `/data/icons/emoji/${long(120)}.svg`
				}))
			}
		});
		const read = async (sent: PanelGame) => {
			const packed = await packPanel(sent);
			expect(packed.length).toBeLessThanOrEqual(5000);
			return readPanel(packed, NOW);
		};
		const pictures = (await read(script(25, 100)))?.script?.characters;
		expect(pictures?.[0]).toEqual({ name: expect.any(String), ability: expect.any(String) });
		const abilities = (await read(script(25, 400)))?.script?.characters;
		expect(abilities).toHaveLength(25);
		expect(abilities?.[0]).toEqual({ name: expect.any(String) });
		const characters = Array.from({ length: 80 }, () => ({ name: long(80) }));
		const names = await read({ ...game, script: { name: 'Long', characters } });
		expect(names).toMatchObject({ seats: game.seats, votes: game.votes });
		expect(names?.script).toBeUndefined();
	});

	it('is no game when there is none, it is long over or it isn’t ours', async () => {
		const packed = await packPanel(game);
		expect(await readPanel(undefined, NOW)).toBeUndefined();
		expect(await readPanel('not packed', NOW)).toBeUndefined();
		expect(await readPanel(packed, NOW + PANEL_STALE_MS)).toBeUndefined();
		expect(await readPanel(await packJson({ seats: [] }, 5000), NOW)).toBeUndefined();
		const cleared = await packPanel({ at: 0, seats: [], votes: [] });
		expect(await readPanel(cleared, NOW)).toBeUndefined();
	});

	it('keeps only what it knows, checked', async () => {
		const sent = {
			at: NOW,
			seats: [{ number: 1, name: 7, dead: 'yes', extra: 1 }, { name: 'No number' }, null],
			votes: 'none',
			script: {
				name: 'S',
				characters: [
					{ name: 'A', tone: 'url(x)', icon: 'https://elsewhere.example/a.svg' },
					{ ability: 'No name' }
				]
			}
		};
		expect(await readPanel(await packJson(sent, 5000), NOW)).toEqual({
			at: NOW,
			seats: [{ number: 1 }],
			votes: [],
			script: { name: 'S', characters: [{ name: 'A' }] }
		});
	});

	it('shows the app’s own pictures and no others', () => {
		expect(isPanelIcon('/data/icons/emoji/abacus.svg')).toBe(true);
		for (const path of ['//elsewhere.example/a.svg', '/data/icons/../x.svg', 'data:image/png,x'])
			expect(isPanelIcon(path), path).toBe(false);
	});
});
