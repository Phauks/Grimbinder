<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NameText from '#lib/ui/primitives/NameText.svelte';
	import CaptionsDownload from './captions/CaptionsDownload.svelte';
	import TalkingDots from './captions/TalkingDots.svelte';
	import { captionsModel } from './captions/captions-model.svelte.ts';
	import type { VoiceCall } from './voice-call.svelte.ts';

	/**
	 * What people say in the call, as text, for someone who turned Show captions on (Trevor,
	 * 2026-12-22): a strip of a fixed height at the foot of the game screen, over whatever else
	 * is open, so a line never moves the board. It keeps to the newest line unless scrolled back.
	 */
	interface Props {
		call: VoiceCall;
	}
	let { call }: Props = $props();

	/** The others who let their voice be captioned, by name; people who left have none. */
	const from = $derived(
		call.captions.state.speakers
			.filter((id) => id !== call.you)
			.map((id) => call.names[id])
			.filter(Boolean)
	);

	const talking = $derived(call.captions.talking);

	let box = $state<HTMLElement>();
	/** Scrolled back to read: new lines wait below rather than pull it down. */
	let back = false;
	function scrolled() {
		if (box) back = box.scrollHeight - box.scrollTop - box.clientHeight > box.clientHeight / 2;
	}
	$effect(() => {
		if ((call.captions.lines.length || talking.length) && box && !back)
			box.scrollTop = box.scrollHeight;
	});
</script>

<!-- A keyboard scrolls it too, so it takes focus. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="captions" data-testid="call-captions">
	<div
		class="lines"
		role="log"
		aria-label={t('voice.captions.title')}
		tabindex="0"
		bind:this={box}
		onscroll={scrolled}
	>
		{#each call.captions.lines as line (line.id)}
			<p>
				<strong
					><NameText
						name={call.names[line.speaker] ?? ''}
						colour={call.colours[line.speaker]}
					/></strong
				>
				{line.text}
			</p>
		{/each}
		<!-- Hidden from screen readers, which read the line itself when it comes. -->
		{#each talking as speaker (speaker)}
			<p aria-hidden="true" data-testid="talking">
				<strong><NameText name={call.names[speaker] ?? ''} colour={call.colours[speaker]} /></strong
				>
				<TalkingDots />
			</p>
		{/each}
		{#if !call.captions.lines.length && !talking.length}
			{#if captionsModel.state === 'ready'}
				<p class="hint">
					{from.length
						? t('voice.captions.from', { names: from.join(', ') })
						: t('voice.captions.none')}
				</p>
			{:else}<CaptionsDownload turnsOn="captions" />{/if}
		{/if}
	</div>
</div>

<style>
	/* The padding is outside the scroll box, so three whole lines show and never a cut one. */
	.captions {
		padding-block: var(--space-2);
		font-size: 1.05rem;
		line-height: calc(1.4 * var(--line-spacing));
		color: var(--on-surface);
		background: var(--surface);
		border-top: 1px solid var(--border); /* px-ok: a hairline, as the bar's */
	}
	.lines {
		block-size: 3lh;
		padding-inline: var(--space-3);
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.lines:focus-visible {
		outline: 3px solid var(--focus); /* px-ok: the focus ring */
		outline-offset: -3px; /* px-ok: the focus ring, inside its box */
	}
	p {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.hint {
		color: var(--on-surface-muted);
	}
</style>
