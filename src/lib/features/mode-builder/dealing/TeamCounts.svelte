<script module lang="ts">
	import type { Character } from '#lib/core/data/index.ts';
	import type { Span } from '#lib/core/data/ruleset/deal-counts.ts';

	/** One team: its types, how many of each are dealt and where that comes from. */
	export interface FlowTeam {
		id: string;
		name: string;
		/** Its colour (`teamTone`). */
		tone: string | undefined;
		informed: boolean;
		roles: {
			id: string;
			name: string;
			/** How many are dealt; none when the game doesn't say. */
			count: Span | undefined;
			/** Its rule in words, such as "Everyone else". */
			why?: string;
		}[];
		/** The characters shown on its card; left out when the game holds none. */
		cast?: readonly Character[];
	}

	/** A character that changes the counts, and how: "+2 Outsiders". */
	export interface CountChange {
		character: Character;
		summary: string;
	}
</script>

<script lang="ts">
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { spanText } from '#lib/features/setup/span-text.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import { spanWords } from './rule-words.ts';

	/**
	 * Who is dealt what, on How it plays (Trevor picked it, 2026-12-23: "better design how team
	 * counts are calculated and quantified"): a seat for each player in its team's colour, each
	 * team's total, and each type with its count and the rule it comes from.
	 */
	interface Props {
		teams: readonly FlowTeam[];
		/** How many players are dealt; none for a game whose counts aren't of players. */
		players?: number;
		/** The characters that change the counts; left out for a game that has none. */
		changes?: readonly CountChange[];
		current?: boolean;
		onPick: () => void;
	}
	let { teams, players, changes, current = false, onPick }: Props = $props();

	let open = $state(false);
	const totals = $derived(
		new Map(
			teams.map(({ id, roles }) => {
				const most = players ?? Infinity;
				const sum = (end: keyof Span) =>
					Math.min(
						most,
						roles.reduce((n, { count }) => n + (count?.[end] ?? 0), 0)
					);
				return [id, { least: sum('least'), most: sum('most') }];
			})
		)
	);
	const total = (team: FlowTeam): Span => totals.get(team.id) ?? { least: 0, most: 0 };
	/** Seats that could go to either side, or whose type the rules never deal. */
	const either = $derived(
		Math.max(0, (players ?? 0) - teams.reduce((sum, team) => sum + total(team).least, 0))
	);
	const counts = $derived(teams.flatMap((team) => team.roles.flatMap(({ count }) => count ?? [])));
	/** Every badge as wide as the widest, so the names line up; none in a game that has no counts. */
	const badges = $derived(
		!counts.length ? 'none' : counts.some((c) => c.least !== c.most) ? 'spans' : 'numbers'
	);
</script>

{#snippet seats(count: number)}
	{#each Array.from({ length: count }, (_, i) => i) as seat (seat)}<i></i>{/each}
{/snippet}

<div class="who" data-badges={badges} aria-current={current || undefined}>
	{#if players !== undefined}
		<div class="seats" aria-hidden="true" data-testid="flow-seats">
			{#each teams as team (team.id)}
				{@const { least } = total(team)}
				{#if least}
					<span data-team={team.tone} style:flex-grow={least}>{@render seats(least)}</span>
				{/if}
			{/each}
			{#if either}<span class="either" style:flex-grow={either}>{@render seats(either)}</span>{/if}
		</div>
	{/if}
	<ul aria-label={t('modes.part.alignments')}>
		{#each teams as team (team.id)}
			<li>
				<button type="button" data-team={team.tone} data-testid="flow-team" onclick={onPick}>
					<span class="top">
						<span class="name">{team.name}</span>
						<Icon
							name={team.informed ? 'show' : 'hide'}
							label={team.informed ? t('modes.designer.informed') : t('modes.designer.uninformed')}
						/>
						{#if players !== undefined}
							<span class="total" data-testid="flow-total">
								{t('deal-designer.total', { count: spanWords(total(team)), players })}
							</span>
						{/if}
					</span>
					{#each team.roles as role (role.id)}
						<span class="role" class:none={role.count?.most === 0}>
							{#if badges !== 'none'}
								<span class="badge">
									{#if role.count}<CountBadge count={spanText(role.count)} />{/if}
								</span>
							{/if}
							<span class="role-name">{role.name}</span>
							{#if role.why}<span class="why">{role.why}</span>{/if}
						</span>
					{/each}
					{#if team.cast}
						<span class="cast" data-testid="flow-cast">
							{#each team.cast as character (character.id)}
								<span class="face"><CharacterPiece template="icon" {character} /></span>
							{/each}
						</span>
					{/if}
				</button>
			</li>
		{/each}
	</ul>
	{#if changes}
		<button
			type="button"
			class="changes"
			disabled={!changes.length}
			data-testid="flow-changes"
			onclick={() => (open = true)}
		>
			<Icon name="changes" />
			<span class="line">
				{changes.length
					? t('deal-designer.changes', { count: changes.length })
					: t('deal-designer.noChanges')}
			</span>
			<span class="open"><Icon name="forward" /></span>
		</button>
	{/if}
</div>

{#if changes}
	<Dialog bind:open title={t('deal-designer.changers')}>
		<ul class="changers" data-testid="count-changers">
			{#each changes as { character, summary } (character.id)}
				<li>
					<CharacterPiece template="badge" characterId={character.id} {character} />
					<span>{summary}</span>
				</li>
			{/each}
		</ul>
	</Dialog>
{/if}

<style>
	.who {
		--badge: 1.6rem;
		border: 1px solid var(--border); /* px-ok: hairline */
		border-radius: var(--radius-sm);
		background: var(--surface-raised);
		overflow: hidden;
	}
	.who[data-badges='spans'] {
		--badge: 2.6rem;
	}
	.who[aria-current] {
		outline: 0.15rem solid var(--accent);
		outline-offset: -0.15rem;
	}
	/* A team whose file gives it no colour. */
	.seats > span:not([data-team]),
	li button:not([data-team]) {
		--team: var(--accent);
	}
	.who [data-team='good'] {
		--team: var(--good);
	}
	.who [data-team='evil'] {
		--team: var(--evil);
	}
	/* One block a player, side by side in their team's colour. */
	.seats {
		display: flex;
		gap: 0.45rem;
		padding: var(--space-3) var(--space-3) var(--space-1);
	}
	.seats > span {
		display: flex;
		flex-basis: 0;
		gap: 0.15rem;
		min-width: 0;
	}
	i {
		flex: 1;
		height: 0.8rem;
		background: var(--team);
		forced-color-adjust: none;
	}
	i:first-child {
		border-start-start-radius: 0.4rem;
		border-end-start-radius: 0.4rem;
	}
	i:last-child {
		border-start-end-radius: 0.4rem;
		border-end-end-radius: 0.4rem;
	}
	.either i {
		box-sizing: border-box;
		border: 0.1rem dashed var(--on-surface-muted);
		background: none;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.who li + li {
		border-top: 1px solid var(--border); /* px-ok: hairline */
	}
	li button {
		display: grid;
		gap: var(--space-1);
		width: 100%;
		padding: var(--space-2) var(--space-3);
		border: 0;
		border-inline-start: 0.25rem solid var(--team);
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.top {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		color: var(--on-surface-muted);
	}
	.name {
		color: var(--heading);
		font-family: var(--font-heading);
		font-size: 1.1rem;
		overflow-wrap: anywhere;
	}
	.total {
		margin-inline-start: auto;
		color: var(--on-surface);
		font-weight: 700;
		white-space: nowrap;
	}
	.role {
		display: grid;
		grid-template-columns: var(--badge) auto minmax(0, 1fr);
		align-items: center;
		column-gap: var(--space-2);
		min-height: 1.7rem;
	}
	.who[data-badges='none'] .role {
		grid-template-columns: auto minmax(0, 1fr);
	}
	.none {
		color: var(--on-surface-muted);
	}
	.role-name {
		overflow-wrap: anywhere;
	}
	.why {
		justify-self: end;
		color: var(--on-surface-muted);
		font-size: 0.85rem;
		line-height: calc(1.25 * var(--line-spacing));
		text-align: end;
		text-wrap: balance;
	}
	.cast {
		display: flex;
		flex-wrap: wrap;
		gap: 0.15rem;
	}
	.face {
		display: inline-grid;
		place-items: center;
		width: 1.7rem;
		height: 1.7rem;
		font-size: 1.5rem;
	}
	.changes {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		width: 100%;
		min-height: var(--tap-target);
		padding: 0 var(--space-3);
		border: 0;
		border-top: 1px solid var(--border); /* px-ok: hairline */
		background: none;
		color: var(--on-surface-muted);
		font: inherit;
		font-size: 0.9rem;
		text-align: start;
		cursor: pointer;
	}
	.changes:disabled {
		cursor: default;
	}
	.changes:disabled .open {
		visibility: hidden;
	}
	.line {
		flex: 1;
	}
	.changers li {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap-target);
	}
</style>
