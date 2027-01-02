<script lang="ts" module>
	import { BOARD } from '../designer.svelte.ts';
	import type { TableKind } from './table-kinds.ts';

	/** A game on a table of its own pieces, which has a designer of its own (features/table-maker). */
	export const ON_TABLE = 'table';
	export type GameWay = typeof BOARD | TableKind['id'];
</script>

<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import BuilderRow from '../BuilderRow.svelte';
	import { TABLE_KINDS } from './table-kinds.ts';

	/**
	 * How a game of one's own is played: on the board, day and night, run by the app in one of
	 * its ways (`table-kinds.ts`), or moved by hand on a table.
	 */
	interface Props {
		value: GameWay | typeof ON_TABLE;
		onChange: (way: GameWay | typeof ON_TABLE) => void;
	}
	let { value, onChange }: Props = $props();

	const WAYS = {
		board: ['table-designer.played.board', 'table-designer.played.boardAbout'],
		election: ['table-designer.played.election', 'table-designer.played.electionAbout'],
		'one-night': ['table-designer.played.oneNight', 'table-designer.played.oneNightAbout'],
		word: ['table-designer.played.word', 'table-designer.played.wordAbout'],
		ask: ['table-designer.played.ask', 'table-designer.played.askAbout'],
		place: ['table-designer.played.place', 'table-designer.played.placeAbout'],
		quick: ['table-designer.played.quick', 'table-designer.played.quickAbout'],
		bluff: ['table-designer.played.bluff', 'table-designer.played.bluffAbout'],
		trick: ['table-designer.played.trick', 'table-designer.played.trickAbout'],
		rooms: ['table-designer.played.rooms', 'table-designer.played.roomsAbout'],
		[ON_TABLE]: ['table-designer.played.table', 'table-designer.played.tableAbout']
	} as const satisfies Record<Props['value'], readonly [string, string]>;
	const options = ([BOARD, ON_TABLE, ...TABLE_KINDS.map(({ id }) => id)] as Props['value'][]).map(
		(way) => ({ value: way, label: t(WAYS[way][0]) })
	);
</script>

<BuilderRow label={t('table-designer.played')} path="game" wide>
	<ChoiceGroup
		label={t('table-designer.played')}
		hideLabel
		{value}
		{options}
		{onChange}
		testid="designer-played"
	>
		{#snippet item(option)}
			<span class="way">
				<b>{option.label}</b>
				<small>{t(WAYS[option.value][1])}</small>
			</span>
		{/snippet}
	</ChoiceGroup>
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
