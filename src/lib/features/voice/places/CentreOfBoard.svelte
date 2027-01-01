<script lang="ts">
	import type { Snippet } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { CallFace } from '../call-faces.ts';
	import CallFaceView from '../CallFaceView.svelte';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import { talkNames } from '../talks/talk-names.ts';

	/**
	 * The middle of the board while this device talks apart, in a private talk (TalkCentre) or a
	 * place (PlaceCentre): where it is, with whom, and the way out. The people here are on their
	 * seats, you too, and every other seat is dimmed (SeatCamera). `faces` are those with no seat
	 * to be on; none where the faces show beside the board instead.
	 */
	interface Props {
		call: VoiceCall;
		/** The others here, by speaker id. */
		others: readonly string[];
		faces: readonly CallFace[];
		title: Snippet;
		/** The controls, icons alone where the words don't fit (`compact`). */
		controls: Snippet<[compact: boolean]>;
		testid: string;
	}
	let { call, others, faces, title, controls, testid }: Props = $props();
	const wide = new MediaQuery('min-width: 40rem', false);
</script>

<div class="talk" data-testid={testid}>
	{#if faces.length}<div class="faces">
			{#each faces as face (face.id)}<span class="tile"
					><CallFaceView {face} speaking={call.speaking.includes(face.id)} /></span
				>{/each}
		</div>{/if}
	<div class="words" data-on-board>
		{@render title()}
		{#if wide.current && others.length}<p>
				{t('voice.talk.with', { names: talkNames(call, others) })}
			</p>{/if}
	</div>
	{@render controls(!wide.current)}
</div>

<style>
	.talk {
		position: absolute;
		inset-block-start: 50%;
		inset-inline-start: 50%;
		translate: -50% -50%;
		display: grid;
		justify-items: center;
		gap: var(--space-1);
		z-index: var(--z-held);
	}
	.faces {
		display: flex;
		gap: var(--space-1);
	}
	.tile {
		inline-size: clamp(calc(2 * var(--tap-target)), 24cqmin, 24vmin);
	}
	.words {
		display: grid;
		justify-items: center;
		gap: var(--space-1);
		color: var(--on-surface);
		/* Over the script's logo. */
		text-shadow:
			0 0 0.4em var(--surface),
			0 0 0.4em var(--surface);
	}
	p {
		margin: 0;
		text-align: center;
	}
	/* On a phone the ring's middle is above the board's, as the reminder tray is under it. */
	@media (max-width: 40rem) {
		.talk {
			translate: -50% calc(-50% - 1.8 * var(--u));
		}
	}
</style>
