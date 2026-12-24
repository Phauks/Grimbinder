<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';

	/**
	 * One setting on a Game designer card: its name with the file's key for it beside it, a link
	 * to the format guide's row for it (Trevor, 2026-11-01: "each setting should have a link to
	 * the specific part of the mode creation guide"), which stands in for a description, and its
	 * control under them, or beside the name when it is a switch. A `wide` one (a list, a block of text) takes the card's whole width.
	 */
	interface Props {
		label: string;
		/** The file's key, shown in the coding font; none for a setting that isn't one of its own. */
		name?: string;
		/** Where it is in the file, as a problem names it (`setup.pool.count`). */
		path?: string;
		/** The label's id, for a control labelled by it. */
		labelId?: string;
		/** Opens the format guide at this setting; left out, no link. */
		onGuide?: () => void;
		children: Snippet;
		/** `data-field`. */
		field?: string;
		/** Takes the card's whole width. */
		wide?: boolean;
		/** A small control (a switch) on the name's line, beside the guide link. */
		inline?: boolean;
	}

	let {
		label,
		name,
		path,
		labelId,
		onGuide,
		children,
		field,
		wide = false,
		inline = false
	}: Props = $props();
</script>

<div class="row" class:wide data-path={path} data-field={field}>
	<div class="top">
		<span class="name">
			<span class="label" id={labelId}>{label}</span>
			{#if name}<code>{name}</code>{/if}
		</span>
		{#if inline}<span class="inline">{@render children()}</span>{/if}
		{#if onGuide}
			<IconButton
				icon="glossary"
				label={t('modes.builder.guideFor', { setting: label })}
				onclick={onGuide}
			/>
		{/if}
	</div>
	{#if !inline}<div class="control">{@render children()}</div>{/if}
</div>

<style>
	.row {
		display: grid;
		align-content: start;
		gap: var(--space-1);
		min-width: 0;
	}
	.row.wide {
		grid-column: 1 / -1;
	}
	.top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-1);
		min-width: 0;
		/* As tall with no guide link, so the controls side by side line up. */
		min-height: var(--tap-target);
	}
	.inline {
		margin-inline-start: auto;
	}
	.name {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: var(--space-1);
		min-width: 0;
	}
	.label {
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	code {
		color: var(--on-surface-muted);
		font-size: 0.8em;
		overflow-wrap: anywhere;
	}
	.control {
		min-width: 0;
	}
</style>
