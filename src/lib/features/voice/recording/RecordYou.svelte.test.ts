import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { callSettings } from '../call-settings.svelte.ts';
import type { VoiceSocket } from '../voice-call.svelte.ts';
import RecordYouTest from './RecordYou.test-support.svelte';

// The age said here stays in this file: the browser's storage is shared with test files that
// run beside it (CallSetup's asks for 13 or over).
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

/** A room whose call can record, or not; what this device sends is kept. */
function room() {
	const sent: { type: string }[] = [];
	let listener: Listener | undefined;
	const socket = {
		listenForVoice(given: Listener) {
			listener = given;
			return () => {};
		},
		send: (message: { type: string }) => sent.push(message)
	} as unknown as VoiceSocket;
	const receive = (message: object) => listener?.receive(message as never);
	const recording = (on: boolean, id?: string, me = false) =>
		receive({
			type: 'voice-recording',
			available: true,
			on,
			me,
			camera: false,
			speakers: me ? ['me'] : [],
			cameras: [],
			...(id && { recording: { id, key: 'k'.repeat(64) } })
		});
	return {
		sent,
		socket,
		recording,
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
const choices = (sent: { type: string }[]) => sent.filter((m) => m.type === 'voice-record-me');

describe('being recorded, each person for themselves', () => {
	beforeEach(() => {
		vi.restoreAllMocks();
		vi.spyOn(navigator.mediaDevices, 'getUserMedia').mockRejectedValue(
			new DOMException('Permission denied', 'NotAllowedError')
		);
		callSettings.update({ ready: true });
	});

	it('shows no mark and keeps both switches off while the game is not recorded', async () => {
		const { socket, start, recording } = room();
		const screen = render(RecordYouTest, { socket });
		start();
		recording(false);
		await expect.element(screen.getByTestId('recording-mark')).not.toBeInTheDocument();
		const voice = screen.getByRole('checkbox', { name: 'Record my voice' });
		await expect.element(voice).toBeDisabled();
		await expect.element(voice).not.toBeChecked();
		await expect.element(screen.getByRole('checkbox', { name: 'Record my camera' })).toBeDisabled();
	});

	it('asks once when recording starts, both off, and records nothing until 18 or over is said', async () => {
		const { sent, socket, start, recording } = room();
		const screen = render(RecordYouTest, { socket });
		start();
		recording(true, 'r1');
		await expect.element(screen.getByTestId('recording-mark')).toHaveTextContent('Recording');
		const ask = screen.getByRole('dialog', { name: 'Record you in this game?' });
		await expect.element(ask).toBeVisible();
		// Anyone near them is picked up too, even someone who said no.
		await expect.element(ask).toHaveTextContent(/also picks up people near you/);
		const voice = ask.getByRole('checkbox', { name: 'Record my voice' });
		await expect.element(voice).not.toBeChecked();
		// This browser can film its own camera, so that switch can be turned on too.
		const camera = ask.getByRole('checkbox', { name: 'Record my camera' });
		await expect.element(camera).toBeEnabled();
		await expect.element(camera).not.toBeChecked();

		// A no to 18 or over leaves it off, and the room is told nothing.
		await ask.getByText('Record my voice').click();
		const adult = screen.getByRole('alertdialog', { name: 'Are you 18 or over?' });
		await expect.element(adult).toHaveTextContent('Being recorded is for adults');
		await adult.getByRole('button', { name: 'Cancel' }).click();
		await expect.element(adult).not.toBeInTheDocument();
		expect(choices(sent)).toEqual([]);

		// A yes tells the room this person's choice, as they gave it.
		await ask.getByText('Record my voice').click();
		await adult.getByText('I am 18 or over').click();
		await adult.getByRole('button', { name: 'Confirm' }).click();
		await expect
			.poll(() => choices(sent))
			.toEqual([{ type: 'voice-record-me', voice: true, camera: false, adult: true }]);

		await screen.getByTestId('record-you-done').click();
		await expect.element(ask).not.toBeInTheDocument();
		// The same recording isn't asked about again; a new one is.
		recording(false, 'r1');
		recording(true, 'r1');
		await expect.element(screen.getByTestId('recording-mark')).toBeVisible();
		await expect.element(ask).not.toBeInTheDocument();
		recording(false);
		recording(true, 'r2');
		await expect.element(ask).toBeVisible();
	});

	it('turns a switch off without asking', async () => {
		const { sent, socket, start, recording } = room();
		const screen = render(RecordYouTest, { socket });
		start();
		recording(true, 'r1', true);
		await screen.getByTestId('record-you-done').click();
		await screen.getByTestId('call-view').getByText('Record my voice').click();
		await expect
			.poll(() => choices(sent))
			.toEqual([{ type: 'voice-record-me', voice: false, camera: false, adult: true }]);
		await expect
			.element(screen.getByRole('alertdialog', { name: 'Are you 18 or over?' }))
			.not.toBeInTheDocument();
	});
});
