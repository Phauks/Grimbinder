<script lang="ts">
	import type { SpecValue } from '#lib/core/data/field-spec.ts';
	import type { SETUP_CHOICE } from '#lib/core/data/ruleset/parts/setup.ts';
	import { tableShown, withDealt, type Counts } from '#lib/core/modes/table-edit.ts';
	import { modeLabel } from '#lib/features/modes/labels.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import BuilderRow from '../BuilderRow.svelte';
	import type { Designer } from '../designer.svelte.ts';

	/**
	 * How many of each role a table is dealt: the fewest and most players, then, for a game with
	 * a sheet, each role's count at one number of players, with how many that deals.
	 */
	interface Props {
		designer: Designer;
		setup: SpecValue<typeof SETUP_CHOICE>;
		/** The roles on the sheet. */
		roles: readonly { readonly id: string; readonly many: string }[];
		/** The fewest players a room plays. */
		least: number;
		onPlayers: (min: number, max: number) => void;
		onCounts: (counts: Counts) => void;
		/** A role whose count the rules set. */
		fixed?: string;
	}
	let { designer, setup, roles, least, onPlayers, onCounts, fixed }: Props = $props();

	/** As many as a room plays (`read-election.ts`, `read-night.ts`). */
	const MOST = 20;

	const { min, max } = $derived(setup);
	const counts = $derived(setup.kind === 'table' ? setup.counts : undefined);
	let chosen = $state<number>();
	const players = $derived(tableShown({ setup }, chosen));
	const row = $derived(counts?.[players] ?? {});
	const dealt = $derived(Object.values(row).reduce((sum, n) => sum + n, 0));
	const guide = (name: string) => () => designer.guideTo(`game.setup.${name}`);
	const format = (count: number) => t('table-designer.players', { count });
</script>

<BuilderRow
	label={modeLabel('field', 'min')}
	name="min"
	path="game.setup.min"
	onGuide={guide('min')}
>
	<NumberSelect
		label={modeLabel('field', 'min')}
		hideLabel
		min={least}
		{max}
		value={min}
		{format}
		onchange={(n) => onPlayers(n, max)}
	/>
</BuilderRow>
<BuilderRow
	label={modeLabel('field', 'max')}
	name="max"
	path="game.setup.max"
	onGuide={guide('max')}
>
	<NumberSelect
		label={modeLabel('field', 'max')}
		hideLabel
		{min}
		max={MOST}
		value={max}
		{format}
		onchange={(n) => onPlayers(min, n)}
	/>
</BuilderRow>
{#if counts}
	<BuilderRow
		label={t('table-designer.dealt')}
		name="counts"
		path="game.setup.counts"
		wide
		onGuide={guide('counts')}
	>
		<div class="dealt" data-testid="designer-dealt">
			<NumberSelect
				label={t('modes.designer.players')}
				{min}
				{max}
				value={players}
				{format}
				onchange={(n) => (chosen = n)}
			/>
			{#each roles as role (role.id)}
				<NumberSelect
					label={role.many || role.id}
					max={players}
					value={row[role.id] ?? 0}
					disabled={role.id === fixed}
					onchange={(n) => onCounts(withDealt(counts, players, role.id, n))}
				/>
			{/each}
			<span class="total">
				<span>{t('table-designer.dealt')}</span>
				<CountBadge count={dealt} total={players} warn={dealt !== players} />
			</span>
		</div>
	</BuilderRow>
{/if}

<style>
	.dealt {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 9rem), 1fr));
		align-items: end;
		gap: var(--space-3);
	}
	.total {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap-target);
	}
</style>
