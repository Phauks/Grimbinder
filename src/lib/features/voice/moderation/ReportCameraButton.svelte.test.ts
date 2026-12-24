import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { VoiceCall } from '../voice-call.svelte.ts';
import ReportCameraButton from './ReportCameraButton.svelte';

const callSending = (send: (message: unknown) => void) =>
	new VoiceCall({ send, listenForVoice: () => () => {} } as never, 'player');

it('asks first, reports once, and the flag stays pressed', async () => {
	const send = vi.fn();
	const screen = render(ReportCameraButton, {
		call: callSending(send),
		member: 'alex-id',
		name: 'Alex'
	});
	const flag = screen.getByTestId('report-camera');
	await expect.element(flag).toHaveAccessibleName("Report Alex's camera");
	await flag.click();
	const ask = screen.getByRole('alertdialog', { name: 'Report this camera?' });
	await expect.element(ask).toHaveTextContent('never tell them who reported it');
	expect(send).not.toHaveBeenCalled();
	await ask.getByRole('button', { name: 'Confirm' }).click();
	expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'voice-camera-report', member: 'alex-id' });
	await expect.element(flag).toBeDisabled();
	await expect.element(flag).toHaveAccessibleName("You reported Alex's camera");
});

it("offers no flag for the Storyteller's camera, nor once out of the call", async () => {
	const call = callSending(() => {});
	const screen = render(ReportCameraButton, { call, member: 'storyteller', name: 'Storyteller' });
	await expect.element(screen.getByTestId('report-camera')).not.toBeInTheDocument();
	call.moderation = { removed: true };
	await screen.rerender({ call, member: 'alex-id', name: 'Alex' });
	await expect.element(screen.getByTestId('report-camera')).not.toBeInTheDocument();
});
