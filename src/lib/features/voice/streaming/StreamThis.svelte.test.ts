import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { sha256Hex } from '#lib/core/codes/hash.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';
import { callSettings } from '../call-settings.svelte.ts';
import RoomCall from '../recording/RecordYou.test-support.svelte';
import type { VoiceSocket } from '../voice-call.svelte.ts';

// The age said here stays in this file: the browser's storage is shared with test files that
// run beside it.
vi.mock('#lib/features/account/device-age.svelte.ts', () => {
	let said = 0;
	return {
		deviceAge: {
			atLeast: (age: number) => said >= age,
			say: (age: number) => void (said = Math.max(said, age))
		}
	};
});

type Listener = Parameters<VoiceSocket['listenForVoice']>[0];
type Sent = { type: string; hash?: string };

/** A room this device is in as Dana ('me'), whose game can be streamed. */
function room() {
	const sent: Sent[] = [];
	let listener: Listener | undefined;
	const socket = {
		listenForVoice(given: Listener) {
			listener = given;
			return () => {};
		},
		send: (message: Sent) => sent.push(message)
	} as unknown as VoiceSocket;
	const receive = (message: object) => listener?.receive(message as never);
	return {
		socket,
		streamed: () => sent.filter((m) => m.type.startsWith('stream-')),
		status(by?: string, me = { voice: false, camera: false }, on = true, game = true) {
			const live = by && { by, name: by === 'me' ? 'Dana' : 'Ann', at: 5, layout: 'table' };
			receive({ type: 'stream-status', on, game, ...(live && { live }), me });
		},
		start() {
			receive({ type: 'voice-ice', iceServers: [] });
			receive({
				type: 'voice-view',
				on: true,
				you: 'me',
				view: { here: 'town', rooms: [], communication: {} },
				names: { me: 'Dana', ann: 'Ann' }
			});
		}
	};
}

describe('streaming a game', () => {
	beforeEach(() => {
		vi.restoreAllMocks();
		vi.spyOn(navigator.mediaDevices, 'getUserMedia').mockRejectedValue(
			new DOMException('Permission denied', 'NotAllowedError')
		);
		callSettings.update({ ready: true });
		preferences.update({ streamerMode: false });
	});

	it('shows nothing of streaming where the server can’t', async () => {
		const { socket, start } = room();
		const screen = render(RoomCall, { socket });
		start();
		await expect.element(screen.getByTestId('call-view')).toBeVisible();
		await expect.element(screen.getByTestId('stream-this')).not.toBeInTheDocument();
		await expect
			.element(screen.getByRole('checkbox', { name: 'Stream my voice' }))
			.not.toBeInTheDocument();
	});

	it('makes a link only for someone 18 or over who agrees, and keeps it covered', async () => {
		const { socket, start, status, streamed } = room();
		const screen = render(RoomCall, { socket });
		start();
		status(undefined, undefined, false);
		const button = screen.getByTestId('stream-this');
		await expect.element(button).toBeDisabled();
		// Allowed in the Room, or at a table, with no game to stream.
		status(undefined, undefined, true, false);
		await expect.element(button).toBeDisabled();
		status();
		await expect.element(button).toBeEnabled();
		await button.click();
		const agree = screen.getByRole('dialog', { name: 'Stream this game' });
		await expect.element(agree).toHaveTextContent('Each person says yes for themselves.');

		// A no to 18 or over makes no link.
		const make = agree.getByRole('button', { name: 'I agree, make the link' });
		await make.click();
		const adult = screen.getByRole('alertdialog', { name: 'Are you 18 or over?' });
		await adult.getByRole('button', { name: 'Cancel' }).click();
		await expect.element(adult).not.toBeInTheDocument();
		expect(streamed()).toEqual([]);

		await make.click();
		await adult.getByText('I’m 18 or over').click();
		await adult.getByRole('button', { name: 'Confirm' }).click();
		await expect.poll(() => streamed().length).toBe(1);
		const { hash, ...rest } = streamed()[0];
		expect(rest).toEqual({ type: 'stream-start', agreed: true, adult: true, layout: 'table' });
		expect(preferences.current.streamerMode).toBe(true);

		// The room says it is live: the link, covered until the eye, holds the secret it was told
		// only the hash of.
		status('me');
		const yours = screen.getByRole('dialog', { name: 'Your stream' });
		const link = yours.getByTestId('stream-link');
		await expect.element(link).toHaveTextContent(/^•+$/);
		await yours.getByRole('button', { name: 'Show link' }).click();
		await expect.element(link).toHaveTextContent('/stream#');
		const shown = new URL(link.element().textContent ?? '');
		expect(await sha256Hex(shown.hash.split('.')[1])).toBe(hash);
		expect(shown.search).toBe('');

		// The long link is cut short: on a narrow screen it once pushed this button off the edge.
		await yours.getByRole('button', { name: 'End stream' }).click();
		// Not the last: the Twitch part loads by itself and may say "no chat" after it.
		await expect.poll(streamed).toContainEqual({ type: 'stream-end' });
	});

	it('asks everyone else once, both off, and marks the game as streamed', async () => {
		const { socket, start, status, streamed } = room();
		const screen = render(RoomCall, { socket });
		start();
		status();
		await expect.element(screen.getByRole('checkbox', { name: 'Stream my voice' })).toBeDisabled();
		status('ann');
		await expect.element(screen.getByTestId('stream-mark')).toHaveTextContent('Live stream');
		const ask = screen.getByRole('dialog', { name: 'Ann is streaming this game' });
		await expect.element(ask).toBeVisible();
		const voice = ask.getByRole('checkbox', { name: 'Stream my voice' });
		await expect.element(voice).not.toBeChecked();
		await expect.element(ask.getByRole('checkbox', { name: 'Stream my camera' })).not.toBeChecked();
		// This device said 18 or over above, so the yes goes straight to the room.
		await ask.getByText('Stream my voice').click();
		await expect
			.poll(streamed)
			.toEqual([{ type: 'stream-me', voice: true, camera: false, adult: true }]);
		await ask.getByRole('button', { name: 'Done' }).click();
		await expect.element(ask).not.toBeInTheDocument();
		// Nobody else can stream it now, and a new link asks nobody again.
		await expect.element(screen.getByTestId('stream-this')).toBeDisabled();
		status('ann', { voice: true, camera: false });
		await expect.element(ask).not.toBeInTheDocument();
	});
});
