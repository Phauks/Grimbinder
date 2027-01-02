<script lang="ts">
	import { making } from '#lib/features/table-maker/making.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Select from '#lib/ui/primitives/Select.svelte';
	import BuilderRow from '../BuilderRow.svelte';
	import { BOARD, type Designer } from '../designer.svelte.ts';
	import PlayedChoice, { ON_TABLE } from './PlayedChoice.svelte';
	import { TABLE_KINDS } from './table-kinds.ts';
	import { startIds } from './table-starts.ts';

	/**
	 * How a game of one's own is played, one the app runs starting from a small game of that shape
	 * (`table-starts.ts`). Changing it back finds the parts as they were.
	 */
	let { designer }: { designer: Designer } = $props();

	const kind = $derived(designer.tableKind);
</script>

<PlayedChoice
	value={kind?.id ?? BOARD}
	onChange={(way) => {
		if (way === ON_TABLE) making.table = true;
		else designer.playAs(designer.startOf(way));
	}}
/>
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
