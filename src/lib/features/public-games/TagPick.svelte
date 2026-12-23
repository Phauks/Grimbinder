<script lang="ts">
	import { PUBLIC_TAGS, type PublicPlayers, type PublicTag } from '#lib/core/sync/public-games.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Chip from '#lib/ui/primitives/Chip.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { playersOptions, tagText } from './public-game-text.ts';

	/**
	 * Who a game is for and its tags, as a public listing and a scheduled game both pick them
	 * (Trevor, 2026-12-23, the tags review): one Players choice, then the fixed tags.
	 */
	let {
		players,
		tags,
		legend,
		disabled = false,
		onPlayers,
		onTags
	}: {
		players: PublicPlayers;
		tags: readonly PublicTag[];
		legend: string;
		disabled?: boolean;
		onPlayers: (players: PublicPlayers) => void;
		onTags: (tags: PublicTag[]) => void;
	} = $props();

	function toggle(tag: PublicTag) {
		const next = tags.includes(tag) ? tags.filter((x) => x !== tag) : [...tags, tag];
		onTags(PUBLIC_TAGS.filter((x) => next.includes(x)));
	}
</script>

<Select
	label={t('public-games.players')}
	value={players}
	options={playersOptions()}
	{disabled}
	onChange={(v) => onPlayers(v as PublicPlayers)}
/>
<fieldset class="tag-pick" {disabled}>
	<legend>{legend}</legend>
	{#each PUBLIC_TAGS as tag (tag)}<Chip pressed={tags.includes(tag)} onclick={() => toggle(tag)}
			>{tagText(tag)}</Chip
		>{/each}
</fieldset>

<style>
	.tag-pick {
		border: 0;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
	}
	.tag-pick legend {
		padding: 0 0 var(--space-1);
		color: var(--on-surface-muted);
		font-family: var(--font-heading);
	}
</style>
