import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { accountApi } from '#lib/features/account/account-api.ts';
import type { SessionInfo } from '#lib/core/protocol/account/account-protocol.ts';
import { adultCheck } from '#lib/features/account/adult-check.svelte.ts';
import PublicGamePage from './PublicGamePage.svelte';

vi.mock('./public-games-api.ts', () => ({
	loadPublicGame: () =>
		Promise.resolve({
			code: '123456',
			listing: { name: 'Friday town', description: '', tags: [], language: 'en', talk: 'voice' },
			game: { id: 'botc', name: 'Clocktower', host: 'Storyteller' },
			seats: [null, null]
		}),
	pingPublicGame: () => Promise.resolve(undefined)
}));

// Join pressed while the page still asked who is signed in sent someone to sign in who
// was (2026-12-23).
it('waits to know who is signed in before asking them to sign in', async () => {
	let answer: (info: SessionInfo) => void = () => {};
	vi.spyOn(accountApi, 'session').mockReturnValue(new Promise((done) => (answer = done)));
	const screen = render(PublicGamePage, { code: '123456' });
	await screen.getByTestId('public-game-join').click();
	const { href } = location;

	answer({
		user: {
			id: 'a',
			email: 'a@example.com',
			username: 'reader',
			icon: null,
			hasPassword: false,
			adult: false,
			adultAt: null,
			createdAt: 0
		},
		delivery: 'email'
	});
	await expect.poll(() => adultCheck.asking).toBe('public-games');
	// Never sent to the sign-in page.
	expect(location.href).toBe(href);
});
