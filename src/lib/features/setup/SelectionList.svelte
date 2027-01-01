<script lang="ts">
	/*
	 * Character selection's list (Trevor, 2026-10-31: the late player screen uses the same
	 * one, not a copy): the counts, search and tools pinned at the top, then the characters by
	 * type, each type's heading held just beneath the band.
	 */
	import type { Snippet } from 'svelte';
	import { innerHeight } from 'svelte/reactivity/window';
	import type { Character, CharacterId, CharacterType } from '#lib/core/data/index.ts';
	import type { SetupAnalysis } from '#lib/core/rules/setup/setup.ts';
	import CharacterPicker, {
		type PickerItemState
	} from '#lib/features/characters/CharacterPicker.svelte';
	import CharacterSearchBox from '#lib/features/characters/CharacterSearchBox.svelte';
	import { watchPinnedBand } from '#lib/ui/watch-pinned.ts';
	import CountsBar from './CountsBar.svelte';

	interface Props {
		/** The counts at the top; `head` stands in their place on a list with none. */
		analysis?: SetupAnalysis;
		/** Travellers selected. */
		travellers?: number;
		travellerLimits?: { min: number; max: number };
		characters: readonly Character[];
		selected: readonly CharacterId[];
		query?: string;
		/** The icon buttons beside the search: Random, Selected only, Clear, or the caller's own. */
		tools?: Snippet;
		/** In place of the counts: the bluff sets being filled. */
		head?: Snippet;
		item: Snippet<[Character, PickerItemState]>;
		groupAside?: Snippet<[CharacterType]>;
		types: readonly CharacterType[];
		keepTypes?: readonly CharacterType[];
		closedTypes?: readonly CharacterType[];
		collapsibleKey: string;
		/** `page`: Character selection's screen. `sheet`: inside a dialog, pinned to its top. */
		surface: 'page' | 'sheet';
		onSelect: (id: CharacterId) => void;
	}

	let {
		analysis,
		travellers = 0,
		travellerLimits,
		characters,
		selected,
		query = $bindable(''),
		tools,
		head,
		item,
		groupAside,
		types,
		keepTypes,
		closedTypes,
		collapsibleKey,
		surface,
		onSelect
	}: Props = $props();

	/** The band's height, so each type's heading pins just beneath it. */
	let bandHeight = $state(0);
	/** A tall head (several bluff sets on a phone) scrolls away, so the characters keep room. */
	const pinned = $derived(!head || bandHeight <= (innerHeight.current ?? 0) * 0.45);
	const top = $derived(surface === 'page' ? 'var(--app-top)' : '0rem');
</script>

<div
	class="band"
	data-surface={surface}
	data-testid="selection-band"
	data-scrolls={pinned ? undefined : ''}
	style:--band-top={top}
	bind:offsetHeight={bandHeight}
	{@attach watchPinnedBand}
>
	{#if head}{@render head()}{:else if analysis}<CountsBar
			{analysis}
			{travellers}
			{travellerLimits}
		/>{/if}
	<div class="find">
		<CharacterSearchBox bind:query shortcut={surface === 'page'} />
		{#if tools}<div class="tools">{@render tools()}</div>{/if}
	</div>
</div>
<CharacterPicker
	{characters}
	mode="multi"
	{selected}
	bind:query
	showSearch={false}
	{collapsibleKey}
	{surface}
	contained={false}
	{types}
	pinTop={pinned ? `calc(${top} + ${Math.max(0, bandHeight - 1)}px)` : top}
	{keepTypes}
	{closedTypes}
	{onSelect}
	{item}
	{groupAside}
/>

<style>
	/* Only the chosen counts stay in view while scrolling; the setup table scrolls away. */
	.band {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
		position: sticky;
		top: var(--band-top);
		z-index: var(--z-raised);
		padding-block: var(--space-2);
		box-shadow: 0 1px 0 var(--border);
	}
	.band[data-scrolls] {
		position: relative;
		top: 0;
	}
	.band[data-surface='page'] {
		/* Edge to edge, so nothing shows beside it. */
		margin-inline: calc(-1 * var(--page-gutter));
		padding-inline: var(--page-gutter);
	}
	/* Filled as a pinned heading is, only while the characters pass under it. */
	.band[data-surface='page']:global([data-stuck]) {
		background: var(--pin-background);
		background-attachment: fixed;
	}
	.band[data-surface='sheet'] {
		background: var(--dialog-background);
	}
	/* Search, then the tools as icon buttons right beside it. */
	.find {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-auto-columns: auto;
		grid-auto-flow: column;
		align-items: center;
		gap: var(--space-2);
	}
	.tools {
		display: flex;
		gap: var(--space-1);
	}
	/* A phone: the search has a row of its own, so what is typed is read whole. */
	@media (max-width: 40rem) {
		.find {
			grid-auto-flow: row;
		}
		.tools {
			justify-content: flex-end;
		}
	}
	.tools :global(.icon-button) {
		background: var(--surface-raised);
		box-shadow: var(--button-ring);
	}
	@media (hover: hover) {
		.tools :global(.icon-button:hover:not(:disabled)) {
			background: var(--surface-selected);
		}
	}
	/* A computer window: the band spans the characters' column, not the window, reaching as far
	   out as the type bands do (Collapsible's .head[data-type-band]) so their ends never show
	   beside it when they pass under it (Trevor, 2026-11-03). */
	@media (min-width: 75rem) {
		.band[data-surface='page'] {
			margin-inline: calc(-1 * var(--space-2));
			padding-inline: var(--space-2);
		}
	}
</style>
