<script lang="ts">
	import { tableShown, withDealt, withPlayers } from '#lib/core/elections/edit.ts';
	import { modeLabel } from '#lib/features/modes/labels.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import BuilderRow from '../BuilderRow.svelte';
	import type { Designer } from '../designer.svelte.ts';

	/**
	 * How many of each role a table is dealt: the fewest and most players, then each role's
	 * count at one number of players, with how many that deals.
	 */
	let { designer }: { designer: Designer } = $props();

	/** As many as a room plays (`read-election.ts`). */
	const MOST = 20;

	const game = $derived(designer.electionParts);
	const { min, max } = $derived(game.setup);
	let chosen = $state<number>();
	const players = $derived(tableShown(game, chosen));
	const row = $derived(game.setup.counts[players] ?? {});
	const dealt = $derived(Object.values(row).reduce((sum, n) => sum + n, 0));
	const guide = (name: string) => () =>
		designer.guide({ section: 'election', field: `game.setup.${name}` });
	const format = (count: number) => t('election-designer.players', { count });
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
		min={2}
		{max}
		value={min}
		{format}
		onchange={(n) => designer.changeElection((g) => withPlayers(g, n, max))}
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
		onchange={(n) => designer.changeElection((g) => withPlayers(g, min, n))}
	/>
</BuilderRow>
<BuilderRow
	label={t('election-designer.dealt')}
	name="counts"
	path="game.setup.counts"
	wide
	onGuide={guide('counts')}
>
	<div class="dealt" data-testid="election-dealt">
		<NumberSelect
			label={t('modes.designer.players')}
			{min}
			{max}
			value={players}
			{format}
			onchange={(n) => (chosen = n)}
		/>
		{#each game.types as role (role.id)}
			<NumberSelect
				label={role.many || role.id}
				max={players}
				value={row[role.id] ?? 0}
				onchange={(n) => designer.changeElection((g) => withDealt(g, players, role.id, n))}
			/>
		{/each}
		<span class="total">
			<span>{t('election-designer.dealt')}</span>
			<CountBadge count={dealt} total={players} warn={dealt !== players} />
		</span>
	</div>
</BuilderRow>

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
