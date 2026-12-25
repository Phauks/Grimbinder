import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { VoiceCall } from '../voice-call.svelte.ts';
import StreamedYou from './StreamedYou.svelte';

const callWith = (stream?: object) => ({ you: 'me', stream }) as unknown as VoiceCall;

describe('being asked about a stream', () => {
	it('is once a stream, also after the Storyteller was in the waiting room', async () => {
		const streamed = callWith({
			on: true,
			live: { by: 'ann', name: 'Ann' },
			me: { voice: false, camera: false }
		});
		const screen = render(StreamedYou, { call: streamed });
		await screen.getByRole('button', { name: 'Done' }).click();
		await expect.element(screen.getByTestId('streamed-you')).not.toBeInTheDocument();
		await screen.rerender({ call: callWith() });
		await screen.rerender({ call: streamed });
		await new Promise((r) => setTimeout(r, 200));
		await expect.element(screen.getByTestId('streamed-you')).not.toBeInTheDocument();
	});
});
