<script lang="ts">
	import type { DiceNight } from '#lib/core/data/ruleset/read-night.ts';
	import { tableShown } from '#lib/core/modes/table-edit.ts';
	import { withJoining, withTaker, withTwoDice, type Joining } from '#lib/core/one-night/edit.ts';
	import { modeLabel } from '#lib/features/modes/labels.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import BuilderRow from '../BuilderRow.svelte';
	import type { Designer } from '../designer.svelte.ts';
	import SpacePanel from '../table/SpacePanel.svelte';
	import { roleChoices } from '../table/table-fields.ts';

	/**
	 * A night of dice: how many hours it has, the role that takes something and what, and at
	 * each number of players, how many dice each rolls and who joins the taker.
	 */
	let { designer, dice }: { designer: Designer; dice: DiceNight } = $props();

	const PATH = 'game.night.dice';
	/** As many as a room plays (`read-night.ts`). */
	const HOURS_MOST = 12;

	const game = $derived(designer.nightParts);
	const { min, max } = $derived(game.setup);
	let chosen = $state<number>();
	const players = $derived(tableShown(game, chosen));
	const joining = $derived(dice.followers?.at[players]);
	const guide = (name: string) => () => designer.guideTo(`${PATH}.${name}`);
	const set = (keys: readonly string[], value: unknown) =>
		designer.set(['game', 'night', 'dice', ...keys], value);

	function setJoining(change: { count?: number; watchers?: boolean; takerHidden?: boolean }) {
		// A setting switched off is left out of the file.
		const next = Object.fromEntries(
			Object.entries({ count: 0, ...joining, ...change }).filter(([, value]) => value !== false)
		) as unknown as Joining;
		designer.changeNight((g) =>
			withJoining(g, players, next, {
				one: t('night-designer.follower'),
				many: t('night-designer.followers')
			})
		);
	}
</script>

<BuilderRow
	label={modeLabel('field', 'sides')}
	name="sides"
	path="{PATH}.sides"
	onGuide={guide('sides')}
>
	<NumberSelect
		label={modeLabel('field', 'sides')}
		hideLabel
		min={2}
		max={HOURS_MOST}
		value={dice.sides}
		format={(count) => t('night-designer.hours', { count })}
		onchange={(n) => set(['sides'], n)}
	/>
</BuilderRow>
<BuilderRow
	label={modeLabel('field', 'taker')}
	name="taker"
	path="{PATH}.taker"
	labelId="night-taker"
	onGuide={guide('taker')}
>
	<Select
		label={modeLabel('field', 'taker')}
		labelledBy="night-taker"
		value={dice.taker}
		options={roleChoices(game)}
		onChange={(role) => designer.changeNight((g) => withTaker(g, role))}
	/>
</BuilderRow>
<BuilderRow
	label={modeLabel('field', 'takes')}
	name="takes"
	path="{PATH}.takes"
	onGuide={guide('takes')}
>
	<TextField
		label={modeLabel('field', 'takes')}
		hideLabel
		value={dice.takes}
		oninput={(v) => set(['takes'], v)}
	/>
</BuilderRow>
<BuilderRow
	label={modeLabel('field', 'peek')}
	name="peek"
	path="{PATH}.peek"
	inline
	onGuide={guide('peek')}
>
	<Toggle
		label={modeLabel('field', 'peek')}
		hideLabel
		checked={!!dice.peek}
		onChange={(on) => set(['peek'], on || undefined)}
	/>
</BuilderRow>
{#each ['one', 'many'] as const as word (word)}
	<BuilderRow
		label={modeLabel('field', `followers.${word}`)}
		name="followers.{word}"
		path="{PATH}.followers.{word}"
		onGuide={guide(`followers.${word}`)}
	>
		<TextField
			label={modeLabel('field', `followers.${word}`)}
			hideLabel
			value={dice.followers?.[word] ?? ''}
			disabled={!dice.followers}
			oninput={(v) => set(['followers', word], v)}
		/>
	</BuilderRow>
{/each}
<BuilderRow
	label={t('night-designer.tables')}
	name="followers.at"
	path="{PATH}.followers.at"
	wide
	onGuide={guide('followers.at')}
>
	<div class="tables">
		<NumberSelect
			label={t('modes.designer.players')}
			{min}
			{max}
			value={players}
			format={(count) => t('table-designer.players', { count })}
			onchange={(n) => (chosen = n)}
			testid="night-table-size"
		/>
		<SpacePanel title={t('table-designer.players', { count: players })}>
			<div class="fields">
				<NumberSelect
					label={t('night-designer.diceEach')}
					min={1}
					max={2}
					value={dice.two?.includes(players) ? 2 : 1}
					onchange={(n) => designer.changeNight((g) => withTwoDice(g, players, n === 2))}
				/>
				<NumberSelect
					label={t('night-designer.joins')}
					max={players - 1}
					value={joining?.count ?? 0}
					onchange={(count) => setJoining({ count })}
					testid="night-joins"
				/>
			</div>
			<div class="fields">
				<Toggle
					label={t('night-designer.watchers')}
					checked={!!joining?.watchers}
					disabled={!joining}
					onChange={(watchers) => setJoining({ watchers })}
				/>
				<Toggle
					label={t('night-designer.takerHidden')}
					checked={!!joining?.takerHidden}
					disabled={!joining}
					onChange={(takerHidden) => setJoining({ takerHidden })}
				/>
			</div>
		</SpacePanel>
	</div>
</BuilderRow>

<style>
	.tables {
		display: grid;
		gap: var(--space-3);
	}
	.fields {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
		align-items: end;
		gap: var(--space-3);
	}
</style>
