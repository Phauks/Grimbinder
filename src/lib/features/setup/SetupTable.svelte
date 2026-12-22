<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { dealtTypes, distribution, splitPlayers } from '#lib/core/rules/setup/distribution.ts';
	import { typePlural } from '#lib/features/reference/game-words.svelte.ts';
	import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
	import { dealtRange, freeSetup } from '#lib/core/data/ruleset/ports.ts';
	import { typeTone } from '#lib/core/data/character-type.ts';
	import type { Ruleset } from '#lib/core/data/ruleset/types.ts';

	interface Props {
		/**
		 * Everyone at the table, Travellers included; the dealt players' column is highlighted.
		 * None highlighted when unknown (a printed script sheet).
		 */
		players?: number;
		/** Tapping anywhere in a column picks its count (Trevor, 2026-10-16 and 2026-10-17). */
		onPick?: (players: number) => void;
		/**
		 * The most players the script is made for (Teensyville: 6). Larger counts are greyed
		 * out but stay pickable (Trevor, 2026-10-19).
		 */
		maxPlayers?: number;
		/**
		 * The printed sheet's look: each player count a column under its own tab, good rows
		 * tinted blue and evil rows red, in ink a printer keeps (Trevor, 2026-11-16).
		 */
		printed?: boolean;
		/** The game whose table this is; Blood on the Clocktower's when not given. */
		ruleset?: Ruleset;
	}

	let { players, onPick, maxPlayers, printed = false, ruleset = MAIN_GAME }: Props = $props();
	const tooMany = (n: number) => maxPlayers !== undefined && n > maxPlayers;

	const rows = $derived(distribution(ruleset));
	const columns = $derived(Object.keys(rows).map(Number));
	const top = $derived(dealtRange(ruleset).max);
	/** A game with no setup sheet has no counts to show, only the player counts to pick. */
	const types = $derived(freeSetup(ruleset) ? [] : dealtTypes(ruleset));
	// Beyond the table the extra players are Travellers, so its last column still applies.
	const current = $derived(
		players === undefined
			? undefined
			: Math.min(splitPlayers(players, undefined, ruleset).dealt, top)
	);
</script>

<!--
	The setup sheet's counts for 5 to 15 players, laid out like the printed sheet (players
	across, character types down), and the one player count table everywhere: setup, New game
	and the script sheet (Trevor, 2026-10-17; https://wiki.bloodontheclocktower.com/Setup).
	Fixed size whatever the count.
-->
<table class="setup-table" class:printed data-testid="setup-table">
	<thead>
		<tr>
			<th scope="row">{t('setup.players')}</th>
			{#each columns as n (n)}
				<th
					scope="col"
					data-current={n === current ? '' : undefined}
					data-too-many={tooMany(n) ? '' : undefined}
					title={tooMany(n) ? t('setup.tooManyPlayers') : undefined}
				>
					{#if onPick}
						<button
							type="button"
							aria-label={tooMany(n)
								? `${t('common.players', { count: n })}, ${t('setup.tooManyPlayers')}`
								: t('common.players', { count: n })}
							aria-pressed={n === current}
							onclick={() => onPick(n)}>{n === top ? `${n}+` : n}</button
						>
					{:else}{n === top ? `${n}+` : n}{/if}
				</th>
			{/each}
		</tr>
	</thead>
	<tbody>
		{#each types as type (type)}
			<tr data-type={type} data-tone={typeTone(type, ruleset)}>
				<th scope="row">{typePlural(type)}</th>
				{#each columns as n (n)}
					<!-- The whole column is the tap target; the header's button serves the keyboard. -->
					<td
						data-current={n === current ? '' : undefined}
						data-pick={onPick ? '' : undefined}
						data-too-many={tooMany(n) ? '' : undefined}
						onclick={() => onPick?.(n)}
					>
						{rows[n][type]}
					</td>
				{/each}
			</tr>
		{/each}
	</tbody>
</table>

<style>
	.setup-table {
		width: 100%;
		table-layout: fixed;
		border-collapse: collapse;
		font-size: 0.78rem;
		font-variant-numeric: tabular-nums;
		text-align: center;
	}
	th,
	td {
		padding: 1px 0;
	}
	th[scope='row'] {
		width: 6.5em;
		padding-inline-end: var(--space-1);
		overflow: hidden;
		text-align: start;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-weight: 600;
	}
	thead th {
		font-weight: 600;
	}
	/* Lines between the player counts, and under the counts row (Trevor, 2026-10-18). */
	thead th {
		border-bottom: 1px solid var(--border);
	}
	th[scope='col'],
	td {
		border-inline-start: 1px solid var(--border);
	}
	/* Each type's name in its tokens' blue or red, whatever the theme (Trevor, 2026-10-29), as
	   text: the fills are about 2:1 on a dark surface, the text tints about 10:1. */
	tbody tr[data-tone='good'] th {
		color: var(--good-text);
	}
	tbody tr[data-tone='evil'] th {
		color: var(--evil-text);
	}
	tbody tr[data-tone^='team-'] th {
		color: var(--team-text);
	}
	button {
		width: 100%;
		min-height: var(--tap-target);
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	[data-pick] {
		cursor: pointer;
	}
	[data-current] {
		background: var(--surface-selected);
		color: var(--heading);
		font-weight: 700;
	}
	/* More players than the script is made for: greyed, still pickable. */
	[data-too-many]:not([data-current]) {
		color: var(--on-surface-muted);
		opacity: 0.45;
	}
	/* Printed: a column per player count under an accent tab, outlined in ink (Trevor,
	   2026-11-16). The type names and counts take the teams' own colours, dark on paper. */
	.setup-table.printed {
		border-collapse: separate;
		border-spacing: 0.2em 0;
		font-size: 0.85rem;
	}
	.printed th,
	.printed td {
		padding: 0.1em 0;
		border: 0;
	}
	.printed th[scope='col'],
	.printed td {
		border-inline: 0.1em solid var(--print-ink);
		font-weight: 700;
	}
	.printed th[scope='col'] {
		border-top: 0.1em solid var(--print-ink);
		border-radius: 0.5em 0.5em 0 0;
		background: var(--accent);
		color: var(--on-accent);
		font-family: var(--font-heading);
		font-size: 1.1em;
	}
	.printed thead th[scope='row'] {
		font-weight: var(--text-weight);
	}
	.printed tbody tr:last-child td {
		border-bottom: 0.1em solid var(--print-ink);
		border-radius: 0 0 0.5em 0.5em;
	}
	.printed tbody tr[data-tone='good'] > * {
		color: var(--good);
	}
	.printed tbody tr[data-tone='evil'] > * {
		color: var(--evil);
	}
	.printed tbody tr[data-tone='good'] td {
		background: var(--print-good-tint);
	}
	.printed tbody tr[data-tone='evil'] td {
		background: var(--print-evil-tint);
	}
	/* On white paper a light team colour is deepened to read as a number. */
	.printed tbody tr[data-tone^='team-'] > * {
		color: var(--team-deep);
	}
	.printed tbody tr[data-tone^='team-'] td {
		background: var(--team-tint);
	}
	/* The chosen total in gold; its counts below stay red (Trevor, 2026-10-18). */
	thead [data-current] {
		background: var(--count-current);
		color: var(--on-count-current);
	}
</style>
