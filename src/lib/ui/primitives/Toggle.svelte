<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Switch } from '@ark-ui/svelte/switch';
	import { afterAnswer } from './after-answer.ts';

	interface Props {
		label: string;
		checked: boolean;
		/** A handler that saves or asks first returns that promise, which the switch waits for. */
		onChange: (checked: boolean) => unknown;
		/**
		 * `checked` is the room's, so it follows a moment after a press with nothing to wait for:
		 * the switch keeps what was pressed until it does.
		 */
		fromRoom?: boolean;
		disabled?: boolean;
		/** The label stays its accessible name but isn't shown (a row's title already says it). */
		hideLabel?: boolean;
		/**
		 * A line beside the switch, under the label, inside the tap target (Trevor, 2026-10-22:
		 * a switch has no text beneath it). The switch stays on the label's line.
		 */
		description?: string;
		/**
		 * Why a switch that can't be used is off, on its own line beside the switch (Trevor,
		 * 2026-12-22, option B), or what one in use covers. It takes no height, so nothing moves
		 * as it comes and goes.
		 */
		note?: string | Snippet;
	}

	let {
		label,
		checked,
		onChange,
		fromRoom = false,
		disabled,
		hideLabel = false,
		description,
		note
	}: Props = $props();
	const noteId = $props.id();

	/**
	 * What the switch shows: always `checked`. Ark's switch keeps its own copy and turns it on
	 * after `onChange` runs, so a change the page refused (sign-in or the age question backed out
	 * of) left it showing on while the page had it off (Trevor, 2026-12-25). It is put back to
	 * `checked` once the handler has answered (after-answer.ts).
	 */
	let shown = $derived(checked);

	/** The hidden checkbox screen readers read: the browser ticks it itself, so it follows too. */
	let input = $state<HTMLInputElement | null>(null);
	$effect(() => {
		if (input) input.checked = shown;
	});

	function change(value: boolean) {
		const answer = onChange(value);
		if (fromRoom) return;
		afterAnswer(answer, () => {
			shown = checked;
			if (input) input.checked = checked;
		});
	}
</script>

<!-- An on/off switch; the whole row is the tap target. -->
<Switch.Root bind:checked={shown} {disabled} onCheckedChange={(details) => change(details.checked)}>
	{#if description}
		<span class="toggle-text">
			<Switch.Label>{label}</Switch.Label>
			<span class="toggle-description">{description}</span>
		</span>
	{:else}
		<Switch.Label class={hideLabel ? 'visually-hidden' : undefined}>{label}</Switch.Label>
	{/if}
	{#if note}<span class="toggle-note" id={noteId}
			>{#if typeof note === 'string'}{note}{:else}{@render note()}{/if}</span
		>{/if}
	<Switch.Control><Switch.Thumb /></Switch.Control>
	<Switch.HiddenInput bind:ref={input} aria-describedby={note ? noteId : undefined} />
</Switch.Root>

<style>
	:global([data-scope='switch'][data-part='root']) {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		min-height: var(--tap-target);
		font-family: var(--font-control);
		cursor: pointer;
		touch-action: manipulation;
		/* Holds the hidden checkbox (Ark places it absolutely). Without it, the input sits
		   against the nearest positioned box outside a scroll box, and a long list of switches
		   made the box around that scroll box scroll too: Theme's second scrollbar (Trevor,
		   2026-11-19). */
		position: relative;
	}
	.toggle-text {
		display: grid;
		gap: var(--space-1);
		min-width: 0;
	}
	.toggle-description {
		font-size: 0.9rem;
		color: var(--on-surface-muted);
	}
	.toggle-note {
		min-width: 0;
		margin-inline-start: auto;
		text-align: end;
		font-size: 0.9rem;
		color: var(--on-surface-muted);
	}
	/* With a description the switch keeps to the label's line. */
	:global([data-scope='switch'][data-part='root']:has(.toggle-text)) {
		align-items: flex-start;
		padding-block: var(--space-2);
	}
	/* All of it but the note, which says why it is off and so stays readable. */
	:global([data-scope='switch'][data-part='root'][data-disabled] > :not(.toggle-note)) {
		opacity: 0.5;
	}
	:global([data-scope='switch'][data-part='control']) {
		display: flex;
		flex: none;
		width: calc(3 * var(--u));
		height: calc(1.75 * var(--u));
		padding: calc(0.1875 * var(--u));
		border-radius: var(--radius-full);
		background: var(--surface-selected);
		box-shadow: inset 0 0 0 1px var(--border);
		transition: background var(--duration-fast);
	}
	:global([data-scope='switch'][data-part='control'][data-state='checked']) {
		background: var(--accent);
	}
	:global([data-scope='switch'][data-part='thumb']) {
		width: calc(calc(1.75 * var(--u)) - 0.375 * var(--u));
		aspect-ratio: 1;
		border-radius: 50%;
		background: var(--on-accent);
		transition: translate var(--duration-fast) var(--ease-out);
	}
	:global([data-scope='switch'][data-part='thumb'][data-state='checked']) {
		translate: calc(calc(3 * var(--u)) - calc(1.75 * var(--u))) 0;
	}
	:global([data-scope='switch'][data-part='control'][data-focus-visible]) {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}
</style>
