<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { CallFace } from '../call-faces.ts';
	import CallFaceView from '../CallFaceView.svelte';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import TalkBar from './TalkBar.svelte';
	import TalkTitle from './TalkTitle.svelte';
	import { talkNames } from './talk-names.ts';
	import type { TalkNow } from './talk-now.ts';

	/**
	 * A private talk on the grim (Trevor's pick, 2026-12-22: "A: on the grim"): in the middle of
	 * the board, your own face, that this is private and with whom, and the talk's controls. The
	 * others in it are on their seats, and every other seat is dimmed (SeatCamera). `faces` are
	 * those with no seat to be on; none where the faces show beside the board instead.
	 */
	interface Props {
		call: VoiceCall;
		talk: TalkNow;
		faces: readonly CallFace[];
	}
	let { call, talk, faces }: Props = $props();
	const wide = new MediaQuery('min-width: 40rem', false);
</script>

<div class="talk" data-testid="talk-centre">
	{#if faces.length}<div class="faces">
			{#each faces as face (face.id)}<span class="tile"
					><CallFaceView {face} speaking={call.speaking.includes(face.id)} /></span
				>{/each}
		</div>{/if}
	<div class="words" data-on-board>
		<TalkTitle {call} {talk} />
		{#if wide.current}<p>{t('voice.talk.with', { names: talkNames(call, talk.others) })}</p>{/if}
	</div>
	<TalkBar {call} {talk} compact={!wide.current} />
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
