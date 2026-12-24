<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import BuilderRow from '../BuilderRow.svelte';
	import { BOARD, type Designer } from '../designer.svelte.ts';
	import { TABLE_KINDS, type TableKind } from './table-kinds.ts';
	import { startIds } from './table-starts.ts';

	/**
	 * How a game of one's own is played: on the board, day and night, or run by the app in one of
	 * its ways (`table-kinds.ts`), starting from a small game of that
	 * shape (`table-starts.ts`). Changing it back finds the
	 * parts as they were.
	 */
	let { designer }: { designer: Designer } = $props();

	const kind = $derived(designer.tableKind);
	type Way = typeof BOARD | TableKind['id'];
	const WAYS = {
		board: ['table-designer.played.board', 'table-designer.played.boardAbout'],
		election: ['table-designer.played.election', 'table-designer.played.electionAbout'],
		'one-night': ['table-designer.played.oneNight', 'table-designer.played.oneNightAbout'],
		word: ['table-designer.played.word', 'table-designer.played.wordAbout'],
		ask: ['table-designer.played.ask', 'table-designer.played.askAbout'],
		place: ['table-designer.played.place', 'table-designer.played.placeAbout'],
		quick: ['table-designer.played.quick', 'table-designer.played.quickAbout'],
		bluff: ['table-designer.played.bluff', 'table-designer.played.bluffAbout'],
		rooms: ['table-designer.played.rooms', 'table-designer.played.roomsAbout']
	} as const satisfies Record<Way, readonly [string, string]>;
	const options = ([BOARD, ...TABLE_KINDS.map(({ id }) => id)] as Way[]).map((value) => ({
		value,
		label: t(WAYS[value][0])
	}));
</script>

<BuilderRow
	label={t('table-designer.played')}
	name="game"
	path="game"
	wide
	onGuide={() => designer.guide({ section: kind?.id ?? TABLE_KINDS[0]!.id })}
>
	<ChoiceGroup
		label={t('table-designer.played')}
		hideLabel
		value={kind?.id ?? BOARD}
		{options}
		onChange={(way) => designer.playAs(designer.startOf(way))}
		testid="designer-played"
	>
		{#snippet item(option)}
			<span class="way">
				<b>{option.label}</b>
				<small>{t(WAYS[option.value as Way][1])}</small>
			</span>
		{/snippet}
	</ChoiceGroup>
</BuilderRow>
<!-- In place but off for a game on the board, so choosing another way moves nothing here. -->
<BuilderRow label={t('table-designer.startFrom')} labelId="designer-start">
	<Select
		label={t('table-designer.startFrom')}
		labelledBy="designer-start"
		value={kind ? designer.playedAs : undefined}
		placeholder={t('common.none')}
		options={startIds((kind ?? TABLE_KINDS[0]!).id).map((id) => ({
			value: id,
			label: t(`table-designer.start.${id}`)
		}))}
		disabled={!kind}
		onChange={(id) => designer.playAs(id)}
		testid="designer-start"
	/>
</BuilderRow>

<style>
	.way {
		display: grid;
		gap: var(--space-1);
		text-align: start;
	}
	small {
		opacity: 0.8;
	}
</style>
