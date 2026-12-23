import type { Game } from '#lib/core/model/index.ts';
import { inSampleFrame } from '#lib/features/room/host-storage.ts';
import { sidePane, type PaneView } from '#lib/features/room/side-pane.svelte.ts';
import type { VoiceCall } from '#lib/features/voice/voice-call.svelte.ts';

/** The pane's views that a call shows on; on any other, faces would cover what is shown. */
const WITH_CALL: readonly PaneView[] = ['players', 'chat', 'call'];

/**
 * The Features page's sample call (features/showcase/samples), in its frame alone and while
 * the demo game shows a view about people talking. Call from a component's setup.
 */
export function followSampleCall(game: () => Game | undefined): {
	readonly current: { sample: () => VoiceCall } | undefined;
} {
	let made = $state.raw<{ sample: () => VoiceCall }>();
	if (inSampleFrame())
		void import('#lib/features/showcase/samples/sample-call.svelte.ts').then(({ SampleCall }) => {
			made = {
				sample: () =>
					new SampleCall(
						(game()?.seating ?? []).map((id) => ({ id, name: game()?.seats[id]?.playerName ?? '' }))
					)
			};
		});
	const ready = $derived(!!game() && WITH_CALL.includes(sidePane.view));
	return {
		get current() {
			return ready ? made : undefined;
		}
	};
}
