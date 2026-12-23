<script module lang="ts">
	import type { Character } from '#lib/core/data/index.ts';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import type { FlowNote } from './flow-notes.ts';

	/** One step of the game. */
	export interface FlowStep {
		/** The part whose settings it comes from. */
		part: string;
		/** Other parts its page draws, whose changes and failing tests mark it too. */
		also?: readonly string[];
		/** Names the step for tests: `flow-<id>`. */
		id: string;
		icon: IconSlot;
		title: string;
		line: string;
		/** A second line on what changes this step, such as the mode that does. */
		note?: FlowNote;
	}

	/** One team's card. */
	export interface FlowTeam {
		id: string;
		name: string;
		/** Its colour (`teamTone`). */
		tone: string | undefined;
		informed: boolean;
		/** Its roles, with how many are dealt when the game says. */
		roles: { id: string; name: string; count: number | undefined }[];
		/** The characters shown on its card; left out when the game holds none. */
		cast?: readonly Character[];
	}

	/** One line on the whole game, above its teams, such as how its tests went. */
	export interface FlowLine {
		id: string;
		icon: IconSlot;
		text: string;
		/** What the line names, after its text. */
		names?: string;
		failing?: boolean;
		/** Worth a look, not wrong: two of the names change the same part. */
		warn?: boolean;
	}
</script>

<script lang="ts">
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';

	/**
	 * How a game plays, drawn as a flowchart (Trevor, 2026-12-18): its teams at a number of
	 * players, the deal, each step of a round, the question that ends it, and the way back to the
	 * next round until a team has won. It only draws: what the steps are comes from whoever knows
	 * the kind of game (`GameFlow` for a game on the board). Tapping a step opens its
	 * own page where the game has them (`onOpen`), or goes to its settings.
	 */
	interface Props {
		/** The table sizes the game can be dealt for, and the one shown; none, no picker. */
		players?: { min: number; max: number; shown: number; onchange: (players: number) => void };
		lines?: readonly FlowLine[];
		teams: readonly FlowTeam[];
		/** What comes before the deal. */
		before?: FlowStep;
		deal: FlowStep;
		round: readonly FlowStep[];
		/** The part that says how a team wins: the question's and the end's. */
		winPart: string;
		/** The question that ends each round; none for a game of one round. */
		won?: string;
		/** What comes next while no team has won; the round's first step when left out. */
		next?: string;
		/** Each team's way to win. */
		wins: readonly { id: string; name: string; line: string }[];
		/** What changes how a team wins, on the end. */
		winNote?: FlowNote;
		/** Parts the file changes from its game, marked. */
		changed?: ReadonlySet<string>;
		/** The part whose settings are in view, outlined. */
		current?: string;
		/** Goes to a part's settings. */
		onPick: (part: string) => void;
		/** Opens a step's own page (`flow-pages.ts`), by its id; left out, a step goes to its settings. */
		onOpen?: (id: string) => void;
		/** Parts the test in view plays through, marked dashed (M100). */
		tested?: ReadonlySet<string>;
		/** Parts where a test fails, outlined in the accent. */
		failed?: ReadonlySet<string>;
	}
	let {
		players,
		lines = [],
		teams,
		before,
		deal,
		round,
		winPart,
		won,
		next,
		wins,
		winNote,
		changed = new Set(),
		current,
		onPick,
		onOpen,
		tested = new Set(),
		failed = new Set()
	}: Props = $props();

	const marked = (parts: ReadonlySet<string>, part: string, also: readonly string[] = []) =>
		[part, ...also].some((p) => parts.has(p)) || undefined;
	const open = (id: string, part: string) => (onOpen ? onOpen(id) : onPick(part));
</script>

{#snippet noted(id: string, note: FlowNote | undefined)}
	{#if note}
		<span class="note" data-warn={note.warn || undefined} data-testid="flow-note-{id}">
			{#if note.warn}<Icon name="warning" />{/if}
			<span>{note.text}</span>
		</span>
	{/if}
{/snippet}

{#snippet opens()}{#if onOpen}<Icon name="forward" />{/if}{/snippet}

{#snippet node({ part, also, id, icon, title, line, note }: FlowStep)}
	<button
		type="button"
		class="node"
		data-testid="flow-{id}"
		data-step={id}
		data-changed={marked(changed, part, also)}
		data-tested={marked(tested, part, also)}
		data-failed={marked(failed, part, also)}
		aria-current={current === part || undefined}
		onclick={() => open(id, part)}
	>
		<Icon name={icon} />
		<span class="node-title">{title}{@render opens()}</span>
		<span class="node-line">{line}</span>
		{@render noted(id, note)}
	</button>
{/snippet}

<section class="plays" aria-labelledby="plays-title" data-testid="game-flow">
	<header class="plays-head">
		<h2 id="plays-title">{t('modes.designer.plays')}</h2>
		{#if players}
			<div class="players">
				<NumberSelect
					label={t('modes.designer.players')}
					hideLabel
					min={players.min}
					max={players.max}
					value={players.shown}
					format={(n) => t('modes.designer.playerCount', { count: n })}
					onchange={players.onchange}
				/>
			</div>
		{/if}
	</header>

	{#each lines as line (line.id)}
		<p
			class="line"
			data-failing={line.failing || undefined}
			data-warn={line.warn || undefined}
			data-testid="flow-{line.id}"
		>
			<Icon name={line.icon} />
			<span
				>{line.names ? `${line.text} ` : line.text}{#if line.names}<b>{line.names}</b>{/if}</span
			>
		</p>
	{/each}
	{#if teams.length}
		<ul class="teams" aria-label={t('modes.part.alignments')}>
			{#each teams as team (team.id)}
				<li>
					<button
						type="button"
						class="team"
						data-team={team.tone}
						data-testid="flow-team"
						aria-current={current === 'alignments' || undefined}
						onclick={() => onPick('alignments')}
					>
						<span class="team-top">
							<span class="team-name">{team.name}</span>
							<Icon
								name={team.informed ? 'show' : 'hide'}
								label={team.informed
									? t('modes.designer.informed')
									: t('modes.designer.uninformed')}
							/>
						</span>
						<span class="tokens">
							{#each team.roles as role (role.id)}
								<span class="token">
									{#if role.count !== undefined}<CountBadge count={role.count} />{/if}
									<span class="token-name">{role.name}</span>
								</span>
							{/each}
						</span>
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
	{:else}
		<NoneState icon="players" text={t('none.players')} />
	{/if}

	<div class="flow">
		{#if before}
			{@render node(before)}
			<span class="down" aria-hidden="true"></span>
		{/if}
		{@render node(deal)}
		<span class="down" aria-hidden="true"></span>
		<div class="round">
			{#each round as step, i (i)}
				{@render node(step)}
				<span class="down" aria-hidden="true"></span>
			{/each}
			{#if won}
				<button
					type="button"
					class="decision"
					data-testid="flow-won"
					aria-current={current === winPart || undefined}
					onclick={() => open('over', winPart)}
				>
					{won}
				</button>
				<span class="loop" aria-hidden="true">
					<span>{t('modes.designer.again', { phase: next ?? round[0]?.title ?? '' })}</span>
				</span>
			{/if}
		</div>
		{#if won}<span class="down yes" aria-hidden="true"><span>{t('modes.yes')}</span></span>{/if}
		<button
			type="button"
			class="node end"
			data-testid="flow-over"
			data-step="over"
			data-changed={changed.has(winPart) || undefined}
			data-tested={tested.has(winPart) || undefined}
			data-failed={failed.has(winPart) || undefined}
			aria-current={current === winPart || undefined}
			onclick={() => open('over', winPart)}
		>
			<Icon name="alignment" />
			<span class="node-title">{t('modes.designer.over')}{@render opens()}</span>
			{#each wins as win (win.id)}
				<span class="node-line"><b>{win.name}</b> {win.line}</span>
			{/each}
			{@render noted('over', winNote)}
		</button>
	</div>
</section>

<style>
	.plays {
		display: grid;
		gap: var(--space-3);
		align-content: start;
		min-width: 0;
	}
	.plays-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}
	h2 {
		margin: 0;
		font-size: 1.2rem;
	}
	.players {
		min-width: 9rem;
	}
	.teams {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr));
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	/* A team whose file gives it no colour. */
	.team:not([data-team]) {
		--team: var(--accent);
	}
	.team {
		display: grid;
		gap: var(--space-2);
		width: 100%;
		height: 100%;
		padding: var(--space-2);
		border: 1px solid var(--border); /* px-ok: hairline */
		border-top: 0.25rem solid var(--team);
		border-radius: var(--radius-sm);
		background: var(--surface-raised);
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.team[data-team='good'] {
		--team: var(--good);
	}
	.team[data-team='evil'] {
		--team: var(--evil);
	}
	.team-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-1);
		color: var(--on-surface-muted);
	}
	.team-name {
		font-family: var(--font-heading);
		font-size: 1.1rem;
		color: var(--heading);
	}
	.tokens {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.token {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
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
	.token-name {
		font-size: 0.85rem;
	}
	.flow {
		display: grid;
		justify-items: start;
	}
	.node {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		column-gap: var(--space-2);
		row-gap: var(--space-1);
		width: min(100%, 18rem);
		min-height: var(--tap-target);
		padding: var(--space-2);
		border: 1px solid var(--border); /* px-ok: hairline */
		border-radius: var(--radius-sm);
		background: var(--surface-raised);
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.node-title {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		font-weight: 700;
	}
	.node-line {
		grid-column: 2;
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
	.node-line b {
		color: var(--on-surface);
	}
	.note {
		grid-column: 2;
		display: flex;
		align-items: center;
		gap: var(--space-1);
		color: var(--heading);
		font-size: 0.85rem;
		font-weight: 700;
	}
	.line[data-warn],
	.note[data-warn] {
		color: var(--evil-text);
	}
	.node[data-changed] {
		border-color: var(--accent);
	}
	/* A test's marks (M100): the parts the test in view plays through dashed, where one fails ringed. */
	.node[data-tested] {
		border-style: dashed;
		border-color: var(--accent-edge);
	}
	.node[data-failed] {
		border-color: var(--danger-edge);
		box-shadow: inset 0 0 0 0.15rem var(--danger-edge);
	}
	.line {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--border); /* px-ok: hairline */
		border-radius: var(--radius-sm);
		overflow-wrap: anywhere;
	}
	.line[data-failing] {
		border-color: var(--danger-edge);
		color: var(--danger-edge);
	}
	.node[aria-current],
	.team[aria-current],
	.decision[aria-current] {
		outline: 0.15rem solid var(--accent);
		outline-offset: 0.15rem;
	}
	/* An arrow down to the next step, centred under a node. */
	.down {
		position: relative;
		width: 0;
		height: var(--space-3);
		margin-inline-start: min(9rem, 50%);
		border-inline-start: 0.12rem solid var(--on-surface-muted);
	}
	.down::after {
		content: '';
		position: absolute;
		inset-inline-start: -0.4rem;
		bottom: 0;
		border: 0.35rem solid transparent;
		border-top: 0.45rem solid var(--on-surface-muted);
		border-bottom: 0;
	}
	/* The round, with the way back from the ending up to its first phase on its left. */
	.flow {
		padding-inline-start: 2rem;
	}
	.round {
		position: relative;
		display: grid;
		justify-items: start;
		width: 100%;
	}
	.loop {
		position: absolute;
		inset-inline-start: -1.4rem;
		top: 1.4rem;
		/* To the question's left point, half its height above the round's end. */
		bottom: 3rem;
		width: 1.4rem;
		border: 0.12rem solid var(--on-surface-muted);
		border-inline-end: 0;
		border-radius: var(--radius-sm) 0 0 var(--radius-sm);
	}
	.loop::after {
		content: '';
		position: absolute;
		inset-inline-end: -0.1rem;
		top: -0.4rem;
		border: 0.35rem solid transparent;
		border-inline-start: 0.45rem solid var(--on-surface-muted);
		border-inline-end: 0;
	}
	.loop span {
		position: absolute;
		top: 50%;
		inset-inline-start: 0;
		transform: translate(-50%, -50%) rotate(-90deg);
		padding: 0 var(--space-1);
		background: var(--pin-background, var(--surface));
		color: var(--on-surface-muted);
		font-size: 0.8rem;
		white-space: nowrap;
	}
	/* The question at the end of each round, as wide as a step, a team winning or not. */
	.decision {
		display: grid;
		place-items: center;
		width: min(100%, 18rem);
		aspect-ratio: 3 / 1;
		padding: 0 var(--space-6);
		border: 0;
		clip-path: polygon(50% 0, 100% 50%, 50% 100%, 0 50%);
		background: var(--accent);
		color: var(--on-accent);
		font: inherit;
		font-size: 0.9rem;
		font-weight: 700;
		text-align: center;
		cursor: pointer;
	}
	.yes {
		height: calc(var(--space-3) * 2);
	}
	.yes span {
		position: absolute;
		top: 50%;
		inset-inline-start: var(--space-1);
		transform: translateY(-50%);
		color: var(--on-surface-muted);
		font-size: 0.8rem;
	}
	.end {
		align-items: start;
	}
</style>
