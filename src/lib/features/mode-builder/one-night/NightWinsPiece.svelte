<script lang="ts">
	import { conditionFor, withWays } from '#lib/core/one-night/edit.ts';
	import { modeLabel } from '#lib/features/modes/labels.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import BuilderRow from '../BuilderRow.svelte';
	import type { Designer } from '../designer.svelte.ts';
	import EntryHead from '../EntryHead.svelte';
	import { roleChoices } from '../table/table-fields.ts';
	import WaysField from './WaysField.svelte';

	/**
	 * The vote that ends a one night game, and every way to win it: each team's, then those of
	 * the roles that win on their own, as a Tanner does.
	 */
	let { designer }: { designer: Designer } = $props();

	const game = $derived(designer.nightParts);
	const roles = $derived(roleChoices(game));
	const loners = $derived(
		game.types.flatMap((role, i) => (role.alsoWins ? [{ role, i, ways: role.alsoWins }] : []))
	);
</script>

<BuilderRow
	label={modeLabel('field', 'least')}
	name="least"
	path="game.vote.least"
	onGuide={() => designer.guideTo('game.vote.least')}
>
	<NumberSelect
		label={modeLabel('field', 'least')}
		hideLabel
		min={1}
		max={game.setup.max}
		value={game.vote.least}
		onchange={(n) => designer.set(['game', 'vote', 'least'], n)}
	/>
</BuilderRow>
{#each game.alignments as team, i (team.id)}
	<h3>{team.name || team.id}</h3>
	<BuilderRow
		label={modeLabel('field', 'winLine')}
		name="winLine"
		path="game.alignments[{i}].winLine"
		wide
		onGuide={() => designer.guideTo('game.alignments.winLine')}
	>
		<TextField
			label={modeLabel('field', 'winLine')}
			hideLabel
			value={team.winLine ?? ''}
			disabled={!team.wins}
			oninput={(line) => designer.set(['game', 'alignments', i, 'winLine'], line || undefined)}
		/>
	</BuilderRow>
	<WaysField
		ways={team.wins ?? []}
		path="game.alignments[{i}].wins"
		name="wins"
		{roles}
		onChange={(ways) =>
			designer.changeNight((g) =>
				withWays(
					g,
					{ of: 'team', id: team.id },
					ways,
					t('night-designer.winLine', { team: team.name })
				)
			)}
		onGuide={() => designer.guideTo('game.alignments.wins')}
	/>
{/each}
{#each loners as { role, i, ways } (role.id)}
	<EntryHead
		path="game.types[{i}].alsoWins"
		name={t('night-designer.ownWay', { role: role.one })}
		removeLabel={t('night-designer.removeOwnWay', { role: role.one })}
		onRemove={() => designer.changeNight((g) => withWays(g, { of: 'role', id: role.id }, []))}
	/>
	<WaysField
		{ways}
		path="game.types[{i}].alsoWins"
		name="alsoWins"
		{roles}
		own
		onChange={(next) => designer.changeNight((g) => withWays(g, { of: 'role', id: role.id }, next))}
		onGuide={() => designer.guideTo('game.types.alsoWins')}
	/>
{/each}
<BuilderRow label={t('night-designer.ownWays')} labelId="night-own-ways">
	<Select
		label={t('night-designer.ownWays')}
		labelledBy="night-own-ways"
		value={undefined}
		placeholder={t('table-designer.add')}
		options={roles.filter(({ value }) => !loners.some(({ role }) => role.id === value))}
		disabled={loners.length === roles.length}
		onChange={(id) =>
			designer.changeNight((g) => withWays(g, { of: 'role', id }, [[conditionFor('ownDies', id)]]))}
		testid="night-own-ways"
	/>
</BuilderRow>

<style>
	/* The band over a team's ways to win, as over any entry of a list. */
	h3 {
		grid-column: 1 / -1;
		margin: 0;
		padding: var(--space-2);
		border-radius: var(--radius-sm);
		background: var(--surface-hover);
		color: var(--on-surface);
		font-size: 1em;
		font-weight: 600;
	}
</style>
