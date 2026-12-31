<script lang="ts">
	// For CallBeside.svelte.test.ts: a board with a call whose people the test chooses.
	import CallBeside from './CallBeside.svelte';
	import CallBesideMiddle from './CallBesideMiddle.test-support.svelte';
	import { followGameCall } from './game-call.svelte.ts';
	import type { RemoteMedia, VoiceCall, VoiceSocket } from './voice-call.svelte.ts';

	interface Props {
		socket: VoiceSocket;
		/** Who is in the call, and whether their voice or their camera arrives. */
		people: { here: string[]; kind?: 'audio' | 'video' };
		/** The board shows a shared screen in its middle, for those who have it there. */
		middle?: boolean;
		/** The board has a vote open. */
		vote?: boolean;
		/** The board is a phone's width. */
		narrow?: boolean;
	}
	let { socket, people, middle = false, vote = false, narrow = false }: Props = $props();
	const gameCall = followGameCall(
		() => ({ socket, code: 'ABCDEFGHI' }),
		'player',
		() => undefined
	);
	const silence = new MediaStream();
	const remote = $derived(
		people.here.map(
			(speaker) => ({ speaker, kind: people.kind ?? 'audio', stream: silence }) as RemoteMedia
		)
	);
	/** Sounds and pictures need a real call: these people are heard without one. */
	function heard(call: VoiceCall): boolean {
		Object.defineProperty(call, 'remote', { get: () => remote });
		return true;
	}
</script>

<div style:--u="1rem" style:--space-1="0.25rem" style:inline-size={narrow ? '24rem' : '70rem'}>
	{#if gameCall.call && heard(gameCall.call)}
		<CallBeside {middle}
			><div data-testid="board" style:min-block-size="25rem">
				<CallBesideMiddle {vote} {middle} />
			</div></CallBeside
		>
	{/if}
</div>
