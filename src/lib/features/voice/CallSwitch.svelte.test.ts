import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { BRAND } from '#lib/core/brand.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import CallSwitch from './CallSwitch.svelte';
import type { NightTalk } from './night-talk.ts';
import type { VoiceCall } from './voice-call.svelte.ts';

vi.mock('#lib/ui/primitives/toaster.ts', () => ({ toast: vi.fn() }));

/** The parts of a call the switches read, as the room last said them. */
function callWith(full?: number, pro = true) {
	const call = $state({
		pro,
		room: { voice: true, video: false },
		chatOn: false,
		on: true,
		reactions: { on: true },
		screen: { allowed: false },
		recording: { available: true, on: false, full },
		route: { onHost: false },
		control: vi.fn()
	});
	return call;
}

describe("Record, when the Pro member's recordings are full", () => {
	beforeEach(() => vi.mocked(toast).mockClear());

	it('says why it stays off when the room refuses it', async () => {
		const call = callWith();
		const screen = render(CallSwitch, { call: call as unknown as VoiceCall });
		await screen.getByText('Record').click();
		expect(call.control).toHaveBeenCalledWith({ type: 'voice-record', on: true });
		call.recording.full = Date.now();
		await expect
			.poll(() => vi.mocked(toast).mock.calls)
			.toEqual([['The Pro member has used all 15 GB. They need to delete a recording first.']]);
	});

	it('says nothing of a refusal from before this screen opened, or on a device that only sees', async () => {
		render(CallSwitch, { call: callWith(Date.now() - 120_000) as unknown as VoiceCall });
		const seen = callWith();
		render(CallSwitch, { call: seen as unknown as VoiceCall, readOnly: true });
		seen.recording.full = Date.now();
		await new Promise((r) => setTimeout(r, 100));
		expect(toast).not.toHaveBeenCalled();
	});
});

// Trevor, 2027-01-02: "without having the webcam enabled or on".
describe('Reactions', () => {
	it('are turned on and off, in a call or with voice and video off', async () => {
		const call = callWith();
		const screen = render(CallSwitch, { call: call as unknown as VoiceCall });
		const reactions = screen.getByRole('checkbox', { name: 'Reactions', exact: true });
		await expect.element(reactions).toBeChecked();
		await screen.getByText('Reactions').click();
		expect(call.control).toHaveBeenCalledWith({ type: 'voice-reactions', on: false });
		call.reactions.on = false;
		await expect.element(reactions).not.toBeChecked();
		call.on = false;
		await expect.element(reactions).toBeEnabled();
		await screen.getByText('Reactions').click();
		expect(call.control).toHaveBeenLastCalledWith({ type: 'voice-reactions', on: true });
	});
});

describe('Screen sharing', () => {
	it('can be turned on with voice and video off', async () => {
		const call = callWith();
		call.on = false;
		call.room.voice = false;
		const screen = render(CallSwitch, { call: call as unknown as VoiceCall });
		await screen.getByText('Screen sharing').click();
		expect(call.control).toHaveBeenCalledWith({ type: 'voice-screens', on: true });
	});
});

describe('Record, in a game without Pro', () => {
	it('stays off, and says it needs Pro', async () => {
		const call = callWith(undefined, false);
		const screen = render(CallSwitch, { call: call as unknown as VoiceCall });
		await expect
			.element(screen.getByRole('checkbox', { name: 'Record', exact: true }))
			.toBeDisabled();
		await expect.element(screen.getByText('Needs Pro in this game')).toBeVisible();
		call.pro = true;
		await expect
			.element(screen.getByRole('checkbox', { name: 'Record', exact: true }))
			.toBeEnabled();
		await expect.element(screen.getByText('Needs Pro in this game')).not.toBeInTheDocument();
	});
});

describe('Record, while the call runs on the Storyteller’s own computer', () => {
	it('stays off and says why, then can be used again on our servers', async () => {
		const call = callWith();
		call.recording.available = false;
		call.route.onHost = true;
		const screen = render(CallSwitch, { call: call as unknown as VoiceCall });
		const record = screen.getByRole('checkbox', { name: 'Record', exact: true });
		const why = screen.getByText(`Only when the call is on ${BRAND.shortName} servers`);
		await expect.element(record).toBeDisabled();
		await expect.element(why).toBeVisible();
		call.recording.available = true;
		call.route.onHost = false;
		await expect.element(record).toBeEnabled();
		await expect.element(why).not.toBeInTheDocument();
	});
});

describe('Private messages', () => {
	const night = (changePrivateWith?: (who: string) => void) =>
		({
			on: () => false,
			allowed: () => true,
			change: changePrivateWith && vi.fn(),
			privateWith: 'neighbours',
			changePrivateWith
		}) as unknown as NightTalk;

	it('goes to nobody, neighbours or anyone, as the Storyteller chooses', async () => {
		const change = vi.fn();
		const call = { ...callWith(), chatOn: true } as unknown as VoiceCall;
		const screen = render(CallSwitch, { call, night: night(change) });
		const choice = screen.getByTestId('private-with').getByRole('combobox');
		await expect.element(choice).toHaveTextContent('Neighbours only');
		await choice.click();
		await screen.getByRole('option', { name: 'Anyone' }).click();
		expect(change).toHaveBeenCalledWith('anyone');
	});

	it('is only seen by players, and off with Chat off', async () => {
		const on = { ...callWith(), chatOn: true } as unknown as VoiceCall;
		const seen = render(CallSwitch, { call: on, night: night(), readOnly: true });
		await expect.element(seen.getByTestId('private-with').getByRole('combobox')).toBeDisabled();
		seen.unmount();
		const off = render(CallSwitch, {
			call: callWith() as unknown as VoiceCall,
			night: night(vi.fn())
		});
		await expect.element(off.getByTestId('private-with').getByRole('combobox')).toBeDisabled();
	});
});
