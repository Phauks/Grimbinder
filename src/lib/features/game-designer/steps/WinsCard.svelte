<script lang="ts">
	import { teamTone } from '#lib/core/data/character-type.ts';
	import type { TypeRule } from '#lib/core/data/ruleset/types.ts';
	import {
		draftTeams,
		newWin,
		WIN_KINDS,
		winKind,
		type DraftTeam,
		type WinKind
	} from '#lib/core/modes/team-parts.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import BuilderTable from '../BuilderTable.svelte';
	import type { Designer } from '../designer.svelte.ts';
	import CardHead from './CardHead.svelte';
	import { SIDES, teamsOf, typeOptions, WINS } from './steps.ts';

	/**
	 * How each side wins, picked from drop-downs (Trevor, 2026-12-24: "better delineate what parts
	 * it affects (win conditions)"): everything on a side's card must hold for it to win.
	 */
	let { designer }: { designer: Designer } = $props();

	/** The most left alive a win can ask about, or what the file says when that is more. */
	const MOST_ALIVE = 10;

	const teams = $derived(teamsOf(designer));
	const types = $derived(typeOptions(designer));
	const tones = $derived({
		alignments: teams.map((team) => ({
			id: String(team.id ?? ''),
			...(typeof team.colour === 'string' ? { colour: team.colour } : {})
		}))
	} as Parameters<typeof teamTone>[1]);
	const kinds = WIN_KINDS.map((kind) => ({ value: kind, label: t(`modes.win.${kind}`) }));
	const firstTypes = $derived(types.map((type) => ({ id: type.value }) as Pick<TypeRule, 'id'>));

	const winsOf = (team: DraftTeam): DraftTeam[] => draftTeams(team.win);
	const change = (at: number, next: DraftTeam) =>
		designer.setGamePart('alignments', teams.with(at, next));
	const setWins = (at: number, win: DraftTeam[]) => change(at, { ...teams[at], win });
	function setAlone(at: number, alone: boolean) {
		const team = Object.fromEntries(
			Object.entries(teams[at]!).filter(([key]) => key !== 'winsAlone')
		);
		change(at, alone ? { ...team, win: [], winsAlone: true } : team);
	}
</script>

<BuilderTable path={WINS}>
	{#snippet head()}<CardHead {designer} card={WINS} />{/snippet}
	{#each teams as team, i (i)}
		{@const name = String(
			team.name || t('modes.builder.item', { part: t('modes.designer.side'), number: i + 1 })
		)}
		{@const alone = team.winsAlone === true}
		<div
			class="team"
			data-team={teamTone(String(team.id ?? ''), tones)}
			data-path="{SIDES}[{i}].win"
			role="group"
			aria-label={name}
		>
			<strong>{t('modes.win.heading', { side: name })}</strong>
			{#each winsOf(team) as win, n (n)}
				{@const kind = winKind(win)}
				{@const wins = winsOf(team)}
				<div class="condition" data-kind={kind}>
					<Select
						label={t('modes.win.condition')}
						hideLabel
						value={kind}
						options={kinds}
						placeholder={t('common.none')}
						onChange={(k) => setWins(i, wins.with(n, newWin(k as WinKind, firstTypes)))}
					/>
					{#if kind === 'eliminatedTag'}
						<Select
							label={t('modes.win.type')}
							hideLabel
							value={String(win.eliminatedTag)}
							options={types}
							placeholder={t('common.none')}
							onChange={(type) => setWins(i, wins.with(n, { eliminatedTag: type }))}
						/>
					{:else if kind === 'aliveAtMost'}
						{@const alive = Number(win.aliveAtMost)}
						<NumberSelect
							label={t('modes.designer.players')}
							hideLabel
							value={alive}
							min={1}
							max={Math.max(MOST_ALIVE, alive)}
							format={(count) => t('modes.designer.playerCount', { count })}
							onchange={(count) => setWins(i, wins.with(n, { aliveAtMost: count }))}
						/>
					{/if}
					<DeleteButton
						label={t('modes.win.remove', { side: name, number: n + 1 })}
						onclick={() => setWins(i, wins.toSpliced(n, 1))}
					/>
				</div>
			{/each}
			<div class="foot">
				<Button
					variant="field"
					icon="add"
					disabled={alone}
					onclick={() => setWins(i, [...winsOf(team), newWin('aliveAtMost', firstTypes)])}
				>
					{t(winsOf(team).length ? 'modes.win.and' : 'modes.win.add')}
				</Button>
				<Toggle
					label={t('modes.field.alignments.winsAlone')}
					checked={alone}
					onChange={(on) => setAlone(i, on)}
				/>
			</div>
		</div>
	{:else}
		<NoneState icon="alignment" text={t('none.sides')} />
	{/each}
</BuilderTable>

<style>
	.team {
		grid-column: 1 / -1;
		display: grid;
		gap: var(--space-2);
		min-width: 0;
		padding-inline-start: var(--space-3);
		border-inline-start: 0.25rem solid var(--team);
		scroll-margin-top: var(--space-3);
	}
	/* A side whose file gives it no colour. */
	.team:not([data-team]) {
		--team: var(--accent);
	}
	.team[data-team='good'] {
		--team: var(--good);
	}
	.team[data-team='evil'] {
		--team: var(--evil);
	}
	.condition {
		display: grid;
		grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-2);
	}
	/* The delete buttons line up whether or not a condition asks about something. */
	.condition > :global(:last-child) {
		grid-column: 3;
	}
	.foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-4);
	}
	/* A narrow card: what it asks about is under the condition. */
	@container builder (max-width: 30rem) {
		.condition {
			grid-template-columns: minmax(0, 1fr) auto;
		}
		.condition > :global(:last-child) {
			grid-column: 2;
			grid-row: 1;
		}
	}
</style>
