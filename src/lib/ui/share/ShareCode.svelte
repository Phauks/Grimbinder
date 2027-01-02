<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { concealed, streamerMode } from '#lib/ui/streamer-mode.ts';
	import CopyButton from './CopyButton.svelte';

	/**
	 * A code to type on another device, in large type under its header with Copy beside it:
	 * the share screen's room code (SharePanel) and Room transfer's code. Copy copies the code
	 * alone, without the spaces that group it for reading (Trevor, 2026-10-19).
	 */
	interface Props {
		label: string;
		/** As it is read ("482 913"); dots hold its place until it comes. */
		value: string | undefined;
		testid?: string;
		/** Beside the header, e.g. the Storyteller's room connection (Trevor, 2026-10-31). */
		status?: Snippet;
		/**
		 * An eye beside Copy hides the code from anyone looking at the screen, as a password
		 * field's eye does (Room transfer, Trevor 2026-10-31). Copy still copies it. It starts
		 * hidden (Trevor, 2026-11-01: "room transfer code should start hidden"). Streamer mode
		 * makes every code one of these.
		 */
		hideable?: boolean;
		/** Fixed text before the code that is never typed ("T-" on a transfer code). */
		prefix?: string;
		/**
		 * A few words before the code, which is then smaller and at the row's end: a window about
		 * something else, such as Add a Storyteller.
		 */
		hint?: string;
		/** The caller's own icon button after Copy (the Room's Share, when it shows no QR code). */
		action?: Snippet;
	}

	let {
		label,
		value,
		testid = 'share-code',
		status,
		hideable = false,
		prefix,
		hint,
		action
	}: Props = $props();

	const covers = $derived(hideable || streamerMode());
	let revealed = $state(false);
	const hidden = $derived(covers && !revealed);
	// Turned on in Settings over an open screen: a code shown before is covered again.
	$effect(() => {
		if (streamerMode()) revealed = false;
	});
	/** One dot per character, spaces kept, so the hidden code reads as the same shape. */
	const masked = $derived(value && concealed(value));

	const id = $props.id();
</script>

<div class="code-block">
	<!-- The code and the link each under a header (Trevor, 2026-10-20). -->
	<div class="head">
		<h2 class="header" {id}>{label}</h2>
		{@render status?.()}
	</div>
	<div class="code-row" class:small={hint}>
		{#if hint}<span class="hint">{hint}</span>{/if}
		<!-- The code keeps its place while hidden, under the dots, so nothing moves. -->
		<p class="code" class:prefixed={!!prefix} aria-labelledby={id}>
			{#if prefix}<span class="prefix">{prefix}</span>{/if}
			<span class="value" class:concealed={hidden} data-testid={testid} aria-hidden={hidden}>
				{value ?? '··· ···'}
			</span>
			{#if hidden}<span class="mask" data-testid="{testid}-hidden">{masked ?? '··· ···'}</span>{/if}
		</p>
		<CopyButton
			label={t('share.copyCode')}
			text={value?.replace(/\s/g, '')}
			failed={t('share.copyCodeFailed')}
		/>
		{#if covers}
			<IconButton
				icon={hidden ? 'show' : 'hide'}
				label={t('share.hideCode')}
				aria-pressed={hidden}
				onclick={() => (revealed = !revealed)}
			/>
		{/if}
		{@render action?.()}
	</div>
</div>

<style>
	.code-block {
		display: grid;
		gap: var(--space-1);
	}
	.head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-2);
	}
	.header {
		margin: 0;
		font-size: 1.1rem;
	}
	/* The copy icon sits right after the code. */
	.code-row {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	.code {
		margin: 0;
		font-family: var(--font-heading);
		font-size: 2.6rem;
		letter-spacing: 0.08em;
		font-variant-numeric: tabular-nums;
		display: grid;
		grid-template-columns: auto auto;
		justify-content: start;
		white-space: nowrap;
	}
	.value,
	.mask {
		grid-area: 1 / 2;
	}
	/* Eight digits, the prefix, Copy and the eye share a phone's row without running off it. */
	.code.prefixed {
		font-size: min(2.6rem, 8vw);
	}
	.hint {
		flex: 1;
		color: var(--on-surface-muted);
	}
	.small .code {
		font-size: 1.5rem;
	}
	.prefix {
		grid-area: 1 / 1;
		color: var(--on-surface-muted);
	}
	.concealed {
		visibility: hidden;
	}
</style>
