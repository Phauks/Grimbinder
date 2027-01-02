<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { SeatPoint } from './seat-layout.ts';

	/** A spot between two seats of a ring, pressed to sit someone down there. */
	interface Props {
		at: SeatPoint;
		/** The names on either side, which its own name says. */
		between: readonly [string, string];
		/** Drawn smaller than what can be pressed, where seats' names are close. */
		small?: boolean;
		onclick: () => void;
	}
	let { at, between, small, onclick }: Props = $props();
</script>

<button
	type="button"
	class:small
	style:left="{at.x}%"
	style:top="{at.y}%"
	aria-label={t('common.placeBetween', { one: between[0], other: between[1] })}
	{onclick}><Icon name="add" /></button
>

<style>
	button {
		position: absolute;
		z-index: var(--z-above-3);
		display: grid;
		place-items: center;
		width: var(--tap-target);
		height: var(--tap-target);
		padding: 0;
		translate: -50% -50%;
		border: 0;
		border-radius: 50%;
		background: none;
		color: var(--accent);
		cursor: pointer;
	}
	button::before {
		content: '';
		position: absolute;
		inset: 0;
		border: 2px dashed var(--accent);
		border-radius: 50%;
		background: var(--surface-raised);
	}
	/* Over the circle, which comes first. */
	button > :global(*) {
		position: relative;
	}
	.small::before {
		inset: 12%;
	}
	button:hover::before {
		background: var(--surface-selected);
	}
</style>
