<script lang="ts">
	import { withElectedWin, withQuestWins } from '#lib/core/elections/edit.ts';
	import { roleName, teamName } from '#lib/features/elections/election-words.ts';
	import { modeLabel } from '#lib/features/modes/labels.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import BuilderRow from '../BuilderRow.svelte';
	import type { Designer } from '../designer.svelte.ts';
	import { roleChoices } from './election-sections.ts';

	/**
	 * Every way a team wins a game of elections: a full track or enough quests, a role elected or
	 * killed, too many failed votes, or a last chance to name a player.
	 */
	let { designer }: { designer: Designer } = $props();

	const NONE = '';
	/** Within the most quests a room plays (`read-election.ts`). */
	const QUESTS_MOST = 5;

	const game = $derived(designer.electionParts);
	const policies = $derived(game.election.policies);
	const quests = $derived(game.election.quests);
	const none = { value: NONE, label: t('common.none') };
	const roles = $derived([none, ...roleChoices(game)]);
	const set = (path: string, value: unknown) => designer.set(path.split('.'), value);
	const guide = (field: string) => () => designer.guide({ section: 'election', field });

	/** Each role killed, for every team but its own. */
	const kills = $derived(
		game.types.flatMap((role) =>
			game.alignments
				.filter((team) => team.id !== role.alignment)
				.map((team) => ({
					value: `${role.id} ${team.id}`,
					label: t('election-designer.killed', {
						role: roleName(game, role.id),
						team: teamName(game, team.id)
					}),
					win: { role: role.id, alignment: team.id }
				}))
		)
	);
	const killed = $derived(policies?.killedWin);
	const chance = $derived(quests?.lastChance);
	/** The last chance with one of its two roles changed; none without both. */
	function setChance(change: { role?: string; target?: string }) {
		const other = game.types.find((r) => r.id !== (change.role ?? change.target))?.id ?? NONE;
		const next = { role: chance?.role ?? other, target: chance?.target ?? other, ...change };
		set('game.election.quests.lastChance', next.role && next.target ? next : undefined);
	}
</script>

{#if policies}
	<BuilderRow
		label={t('election-designer.fullTrack')}
		name="tracks"
		onGuide={guide('game.election.policies.tracks')}
	>
		<span>{t('election-designer.fullTrackAbout')}</span>
	</BuilderRow>
	<BuilderRow
		label={modeLabel('field', 'electedWin')}
		name="electedWin"
		path="game.election.policies.electedWin"
		labelId="election-elected"
		onGuide={guide('game.election.policies.electedWin')}
	>
		<Select
			label={modeLabel('field', 'electedWin')}
			labelledBy="election-elected"
			value={policies.electedWin?.role ?? NONE}
			options={roles}
			onChange={(role) => {
				const at = policies.electedWin ?? { card: policies.tracks.at(-1)?.card ?? '', from: 1 };
				designer.changeElection((g) =>
					withElectedWin(g, role === NONE ? undefined : { ...at, role })
				);
			}}
		/>
	</BuilderRow>
	<BuilderRow
		label={modeLabel('field', 'killedWin')}
		name="killedWin"
		path="game.election.policies.killedWin"
		labelId="election-killed"
		onGuide={guide('game.election.policies.killedWin')}
	>
		<Select
			label={modeLabel('field', 'killedWin')}
			labelledBy="election-killed"
			value={killed ? `${killed.role} ${killed.alignment}` : NONE}
			options={[none, ...kills]}
			onChange={(value) =>
				set('game.election.policies.killedWin', kills.find((k) => k.value === value)?.win)}
		/>
	</BuilderRow>
{/if}
{#if quests}
	<BuilderRow
		label={modeLabel('field', 'wins')}
		name="wins"
		path="game.election.quests.wins"
		onGuide={guide('game.election.quests.wins')}
	>
		<NumberSelect
			label={modeLabel('field', 'wins')}
			hideLabel
			min={1}
			max={QUESTS_MOST}
			value={quests.wins}
			onchange={(n) => designer.changeElection((g) => withQuestWins(g, n))}
		/>
	</BuilderRow>
{/if}
<BuilderRow
	label={modeLabel('field', 'failLimitWins')}
	name="failLimitWins"
	path="game.election.failLimitWins"
	labelId="election-failed"
	onGuide={guide('game.election.failLimitWins')}
>
	<Select
		label={modeLabel('field', 'failLimitWins')}
		labelledBy="election-failed"
		value={game.election.failLimitWins ?? NONE}
		options={[
			policies ? { value: NONE, label: t('election-designer.topCard') } : none,
			...game.alignments.map((team) => ({
				value: team.id,
				label: t('elections.wins', { team: team.name })
			}))
		]}
		onChange={(team) => set('game.election.failLimitWins', team || undefined)}
	/>
</BuilderRow>
{#if quests}
	<BuilderRow
		label={modeLabel('field', 'lastChance')}
		name="lastChance"
		path="game.election.quests.lastChance"
		wide
		onGuide={guide('game.election.quests.lastChance')}
	>
		<div class="chance">
			<Select
				label={t('election-designer.namer')}
				value={chance?.role ?? NONE}
				options={roles}
				onChange={(role) => setChance({ role })}
			/>
			<Select
				label={t('election-designer.target')}
				value={chance?.target ?? NONE}
				options={roles}
				onChange={(target) => setChance({ target })}
			/>
		</div>
	</BuilderRow>
{/if}

<style>
	.chance {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
		gap: var(--space-3);
	}
</style>
