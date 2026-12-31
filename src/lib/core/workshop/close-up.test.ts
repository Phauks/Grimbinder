import { describe, expect, it } from 'vitest';
import lastOrders from '#lib/core/data/games/last-orders.game.json' with { type: 'json' };
import crookedCouncil from '#lib/core/testing/games/crooked-council.game.json' with { type: 'json' };
import werewolf from '#lib/core/testing/games/werewolf.game.json' with { type: 'json' };
import { ICON_COLOURS } from '#lib/core/data/image-colour.ts';
import { closeUpOf, waveOf } from './close-up.ts';
import { hasCloseUp } from './close-up-kinds.ts';
import { FIRST_GAME_CLOSE_UP } from './first-game-close-up.ts';
import { WORKSHOP_KINDS } from './workshop.ts';

describe('a game’s close-up', () => {
	it('is a night on the board: who was marked, by whom, and who else has a reminder there', () => {
		expect(closeUpOf('game', werewolf)).toEqual({
			show: 'board',
			seats: [
				{
					name: 'Villager',
					picture: expect.objectContaining({ colour: ICON_COLOURS.blue }),
					reminders: [
						expect.objectContaining({ label: 'Dead', side: 'evil' }),
						expect.objectContaining({ label: 'Seen', side: 'good' })
					]
				},
				expect.objectContaining({
					name: 'Werewolf',
					picture: expect.objectContaining({ colour: ICON_COLOURS.red })
				}),
				expect.objectContaining({ name: 'Seer', reminders: [] })
			]
		});
	});

	it('is the first game’s own, kept so Home needn’t wait for its file', () => {
		expect(closeUpOf('game', lastOrders)).toEqual(FIRST_GAME_CLOSE_UP);
	});

	it('is a turn, for a game the app runs itself', () => {
		expect(closeUpOf('game', crookedCouncil)).toMatchObject({
			show: 'table',
			file: { name: crookedCouncil.name }
		});
	});

	it('is none for a file that can’t be read, or has no pictures', () => {
		expect(closeUpOf('game', { id: 'x' })).toBeUndefined();
		const plain = werewolf.characters.map((character) => ({ ...character, image: undefined }));
		expect(closeUpOf('game', { ...werewolf, characters: plain })).toBeUndefined();
	});
});

describe('a picture on another site', () => {
	const away = 'https://pictures.example.com/fox.png';
	it('is never in a close-up, which would load it for everyone looking at a list', () => {
		const linked = werewolf.characters.map((character) => ({ ...character, image: away }));
		expect(closeUpOf('game', { ...werewolf, characters: linked })).toBeUndefined();
		const [villager, ...rest] = werewolf.characters;
		const one = { ...werewolf, characters: [{ ...villager, image: away }, ...rest] };
		expect(JSON.stringify(closeUpOf('game', one))).not.toContain('example.com');
		expect(closeUpOf('character', { ...villager, team: 'townsfolk', image: away })).toBeUndefined();
	});
});

describe('other kinds’ close-ups', () => {
	const audio = 'data:audio/mpeg;base64,SUQz';
	it('name a sound pack’s first recordings, without the recordings', () => {
		const sounds = ['One', 'Two', 'Three', 'Four'].map((name) => ({
			id: name.toLowerCase(),
			name,
			audio,
			...(name === 'One' ? { moment: 'dusk' } : {})
		}));
		const pack = { kind: 'sound-pack', format: 1, id: 'pack', name: 'Pack', sounds };
		expect(closeUpOf('sound-pack', pack)).toEqual({
			show: 'sounds',
			sounds: [{ name: 'One', moment: 'dusk' }, { name: 'Two' }, { name: 'Three' }]
		});
	});

	it('leave a clock’s sounds behind', () => {
		const clock = { kind: 'nomination-clock', face: 'x', sounds: { vote: audio } };
		expect(closeUpOf('nomination-clock', clock)).toEqual({
			show: 'clock',
			file: { kind: 'nomination-clock', face: 'x' }
		});
	});

	it('show a data pack’s first word, or its first question', () => {
		const pack = { kind: 'data-pack', format: 1, id: 'harbour', name: 'Harbour' };
		const words = [{ id: 'boats', name: 'Boats', words: ['Canoe', 'Ferry'] }];
		const questions = [
			{ id: 'sea', name: 'The sea', questions: [{ question: 'Left on a ship?', answer: 'Port' }] }
		];
		expect(closeUpOf('data-pack', { ...pack, words, questions })).toEqual({
			show: 'words',
			list: 'Boats',
			word: 'Canoe'
		});
		expect(closeUpOf('data-pack', { ...pack, questions })).toEqual({
			show: 'question',
			question: 'Left on a ship?',
			answer: 'Port'
		});
	});

	it('show one character with its own reminder', () => {
		const [, seer] = werewolf.characters;
		const character = { ...seer, team: 'townsfolk' };
		expect(closeUpOf('character', character)).toMatchObject({
			show: 'board',
			seats: [{ name: 'Seer', reminders: [{ label: 'Seen' }] }]
		});
	});

	it('are only for the kinds that say they have one', () => {
		for (const kind of WORKSHOP_KINDS)
			if (!hasCloseUp(kind)) expect(closeUpOf(kind, {}), kind).toBeUndefined();
	});
});

it('a wave is as tall as its loudest part, and flat for silence', () => {
	expect(waveOf([1, 2, 4])).toEqual([25, 50, 100]);
	expect(waveOf([0, 0])).toEqual([0, 0]);
});
