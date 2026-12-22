<script lang="ts">
	import { teamTone } from '#lib/core/data/character-type.ts';
	import { withoutNumber } from '#lib/core/data/ruleset/round-names.ts';
	import type { Character } from '#lib/core/data/index.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import type { GameParts } from '#lib/core/data/ruleset/types.ts';
	import { teamWins } from '#lib/features/modes/win-words.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import type { FlowNote } from './flow-notes.ts';

	/**
	 * How the game being written plays, as a flowchart (Trevor, 2026-12-18: "the final product on
	 * the right", "a flowchart that showcases how various things work"): its teams with how many
	 * of each character type at a number of players, then the deal, each phase of a round, what a
	 * death does and how the game ends, looping back to the next round until a team has won. Every
	 * step comes from the game's parts, and tapping one goes to that part's settings.
	 */
	interface Props {
		/** The parts as the game plays them (`partsAsPlayed`). */
		parts: Partial<GameParts>;
		/** The game's characters, shown on their team's card. */
		cast?: readonly Character[];
		/** Game parts the file changes from its game, marked. */
		changed: ReadonlySet<string>;
		/** The part whose settings are in view, outlined. */
		current?: string;
		/** Goes to a part's settings. */
		onPick: (part: string) => void;
		/** Parts the test in view plays through, marked dashed (M100). */
		tested?: ReadonlySet<string>;
		/** Parts where a test fails, outlined in the accent. */
		failed?: ReadonlySet<string>;
		/** One line on how the game's tests went, above the teams; set while it has tests. */
		testsLine?: { text: string; failing: boolean };
		/** The game's modes and rules being tried, in one line above the teams; set for a game. */
		trying?: FlowNote;
		/** Which of those change each step, by step. */
		notes?: Readonly<Record<string, FlowNote>>;
	}
	let {
		parts,
		cast = [],
		changed,
		current,
		onPick,
		tested = new Set(),
		failed = new Set(),
		testsLine,
		trying,
		notes = {}
	}: Props = $props();

	const host = $derived(parts.terms?.host ?? t('modes.designer.aHost'));
	const role = $derived((parts.terms?.role ?? t('modes.designer.aRole')).toLowerCase());
	const setup = $derived(parts.setup);
	const min = $derived(setup?.min ?? 1);
	const max = $derived(Math.max(min, setup?.max ?? min));
	let chosen = $state<number>();
	const players = $derived(Math.min(max, Math.max(min, chosen ?? min + 3)));
	const counts = $derived(
		setup?.kind === 'table' ? (setup.counts[String(players)] ?? {}) : undefined
	);
	const teamTypes = (team: string) =>
		(parts.types ?? []).filter((type) => type.alignment === team && type.role !== 'rule');

	const castOf = (team: string) =>
		cast.filter((c) => teamTypes(team).some((type) => type.id === c.type));

	const nightLine = $derived(
		parts.host && parts.host.by !== 'person'
			? t('modes.designer.nightNarrated', { host })
			: t('modes.designer.nightHost', { host })
	);
	const dayLine = $derived.by(() => {
		const day = parts.day;
		if (!day || day.kind === 'none') return t('modes.designer.dayNone', { host });
		const votes = t(`modes.designer.votes.${day.votes}`);
		const elimination = parts.terms?.elimination ?? t('modes.designer.anElimination');
		return day.kind === 'block'
			? t('modes.designer.dayBlock', { votes, outcome: elimination })
			: t('modes.designer.dayMajority', { votes, outcome: elimination });
	});
	const deathLine = $derived.by(() => {
		const death = parts.death;
		if (!death) return '';
		return [
			death.reveal === 'character'
				? t('modes.designer.deathShown', { role })
				: t('modes.designer.deathHidden'),
			death.speak ? t('modes.designer.deathSpeak') : t('modes.designer.deathSilent'),
			death.vote === 'once' ? t('modes.designer.deathVote') : t('modes.designer.deathNoVote')
		].join(', ');
	});
	const phases = $derived(
		(parts.rounds?.phases ?? []).map((phase) => ({
			part: phase.runs,
			icon: (phase.runs === 'night' ? 'night' : 'day') as IconSlot,
			title: withoutNumber(phase.name),
			line: phase.runs === 'night' ? nightLine : dayLine
		}))
	);
</script>

{#snippet noted(part: string)}
	{@const note = notes[part]}
	{#if note}
		<span class="note" data-warn={note.warn || undefined} data-testid="flow-note-{part}">
			{#if note.warn}<Icon name="warning" />{/if}
			<span>{note.text}</span>
		</span>
	{/if}
{/snippet}

{#snippet node(part: string, icon: IconSlot, title: string, line: string, testid: string)}
	<button
		type="button"
		class="node"
		data-testid="flow-{testid}"
		data-changed={changed.has(part) || undefined}
		data-tested={tested.has(part) || undefined}
		data-failed={failed.has(part) || undefined}
		aria-current={current === part || undefined}
		onclick={() => onPick(part)}
	>
		<Icon name={icon} />
		<span class="node-title">{title}</span>
		<span class="node-line">{line}</span>
		{@render noted(part)}
	</button>
{/snippet}

<section class="plays" aria-labelledby="plays-title" data-testid="game-flow">
	<header class="plays-head">
		<h2 id="plays-title">{t('modes.designer.plays')}</h2>
		{#if setup}
			<div class="players">
				<NumberSelect
					label={t('modes.designer.players')}
					hideLabel
					{min}
					{max}
					value={players}
					format={(n) => t('modes.designer.playerCount', { count: n })}
					onchange={(n) => (chosen = n)}
				/>
			</div>
		{/if}
	</header>

	{#if trying}
		<p class="trying" data-warn={trying.warn || undefined} data-testid="flow-trying">
			<Icon name={trying.warn ? 'warning' : 'fabled'} />
			<span>{t('modes.designer.trying')}: <b>{trying.text}</b></span>
		</p>
	{/if}
	{#if testsLine}
		<p class="tests-line" data-failing={testsLine.failing || undefined} data-testid="flow-tests">
			<Icon name={testsLine.failing ? 'warning' : 'check'} />
			<span>{testsLine.text}</span>
		</p>
	{/if}
	{#if parts.alignments?.length}
		<ul class="teams" aria-label={t('modes.part.alignments')}>
			{#each parts.alignments as team (team.id)}
				<li>
					<button
						type="button"
						class="team"
						data-team={teamTone(team.id, { alignments: parts.alignments })}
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
							{#each teamTypes(team.id) as type (type.id)}
								{@const count = counts?.[type.id]}
								<span class="token">
									{#if count !== undefined}<CountBadge {count} />{/if}
									<span class="token-name">{count === 1 ? type.one : type.many}</span>
								</span>
							{/each}
						</span>
						{#if cast.length}
							<span class="cast" data-testid="flow-cast">
								{#each castOf(team.id) as character (character.id)}
									<span class="face"><CharacterPiece template="icon" {character} /></span>
								{/each}
							</span>
						{/if}
					</button>
				</li>
			{/each}
		</ul>
	{:else}
		<NoneState />
	{/if}

	<div class="flow">
		{@render node(
			'setup',
			'deal',
			t('modes.designer.deal'),
			setup?.kind === 'free'
				? t('modes.designer.dealFree', { host, role })
				: t('modes.designer.dealTable', { role }),
			'deal'
		)}
		<span class="down" aria-hidden="true"></span>
		<div class="round">
			{#each phases as phase, i (i)}
				{@render node(phase.part, phase.icon, phase.title, phase.line, phase.part)}
				<span class="down" aria-hidden="true"></span>
			{/each}
			{@render node('death', 'dead', t('modes.designer.death'), deathLine, 'death')}
			<span class="down" aria-hidden="true"></span>
			<button
				type="button"
				class="decision"
				data-testid="flow-won"
				aria-current={current === 'alignments' || undefined}
				onclick={() => onPick('alignments')}
			>
				{t('modes.designer.won')}
			</button>
			<span class="loop" aria-hidden="true">
				<span>{t('modes.designer.again', { phase: phases[0]?.title ?? '' })}</span>
			</span>
		</div>
		<span class="down yes" aria-hidden="true"><span>{t('modes.yes')}</span></span>
		<button
			type="button"
			class="node end"
			data-testid="flow-over"
			data-changed={changed.has('alignments') || undefined}
			data-tested={tested.has('alignments') || undefined}
			data-failed={failed.has('alignments') || undefined}
			aria-current={current === 'alignments' || undefined}
			onclick={() => onPick('alignments')}
		>
			<Icon name="alignment" />
			<span class="node-title">{t('modes.designer.over')}</span>
			{#each parts.alignments ?? [] as team (team.id)}
				<span class="node-line">
					<b>{team.name}</b>
					{parts.types
						? teamWins({ types: parts.types, alignments: parts.alignments ?? [] }, team)
						: ''}
				</span>
			{/each}
			{@render noted('alignments')}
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
	.trying {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
		color: var(--on-surface-muted);
	}
	.trying b {
		color: var(--on-surface);
	}
	.note[data-warn],
	.trying[data-warn] {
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
	.tests-line {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--border); /* px-ok: hairline */
		border-radius: var(--radius-sm);
		overflow-wrap: anywhere;
	}
	.tests-line[data-failing] {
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
		background: var(--surface);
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
