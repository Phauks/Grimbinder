<script lang="ts">
	import type { Snippet } from 'svelte';
	import { seatView, startProblem, tableView, waitingOn } from '#lib/core/elections/game.ts';
	import { electionGame } from '#lib/features/modes/table-games.ts';
	import PlayersSection from '#lib/features/word-games/PlayersSection.svelte';
	import SetupProblem from '#lib/features/word-games/SetupProblem.svelte';
	import type { SeatPicks } from '#lib/features/table-game/seat-picks.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import ElectionRole from './ElectionRole.svelte';
	import ElectionScreen from './ElectionScreen.svelte';
	import ElectionTurn from './ElectionTurn.svelte';
	import { sharedElection } from './shared-election.svelte.ts';

	/**
	 * An election game on one device passed round the table. Before it starts, the players
	 * round the table (after New game's Create, Trevor 2026-12-18). Then each player holds to
	 * see their role in turn, and each turn begins with a gate: the device is passed to whoever
	 * must act, who says it is them before their secret shows. The screen is the one every
	 * player's own device shows; only Your turn differs.
	 */
	interface Props {
		game: string;
		/** Over the setup: the choice between this device and each player's own. */
		playOn?: Snippet;
	}

	let { game, playOn }: Props = $props();

	const store = $derived(sharedElection(game));
	const shared = $derived(store.shared);
	// A game in play keeps the file it started with.
	const rules = $derived(shared?.game.rules ?? electionGame(game));

	let players = $state<string[]>([]);
	// The last names, once for each game: removing every player leaves none.
	let loaded = '';
	$effect.pre(() => {
		if (loaded === game) return;
		loaded = game;
		players = store.lastPlayers();
	});
	const problem = $derived(rules ? startProblem(rules, players) : 'players');
	const problemText = $derived(
		problem === 'players'
			? t('elections.problem.players', {
					game: rules?.name ?? game,
					least: rules?.setup.min ?? 0,
					most: rules?.setup.max ?? 0
				})
			: problem
				? t('elections.problem.names')
				: undefined
	);

	const table = $derived(shared ? tableView(shared.game) : undefined);
	const seeing = $derived(
		shared && shared.seen < shared.game.names.length ? shared.seen : undefined
	);
	const next = $derived(shared ? waitingOn(shared.game)[0] : undefined);
	const holding = $derived(
		shared && next !== undefined && shared.holder === next ? next : undefined
	);
	const name = (seat: number | undefined) =>
		seat === undefined ? '' : (shared?.game.names[seat] ?? '');
</script>

{#snippet gate(seat: number)}
	<p class="lead">{t('elections.passTo')} <PlayerBadge name={name(seat)} /></p>
	<div class="actions">
		<Button variant="accent" onclick={() => store.hold(seat)} data-testid="election-ready"
			>{t('elections.ready', { name: name(seat) })}</Button
		>
	</div>
{/snippet}

{#snippet turn(picks: SeatPicks)}
	{#if shared && rules && table}
		<div class="turn" data-testid="election-your-turn">
			{#if seeing !== undefined}
				<!-- Each player sees their role in turn before the first government. -->
				<p class="lead">{t('elections.passTo')} <PlayerBadge name={name(seeing)} /></p>
				{#key seeing}
					<ElectionRole
						{rules}
						names={shared.game.names}
						mine={seatView(shared.game, seeing)}
						label={t('elections.holdOwnRole', { name: name(seeing) })}
					/>
				{/key}
				<div class="actions">
					<Button variant="accent" onclick={() => store.seenRole()} data-testid="election-seen"
						>{seeing === shared.game.names.length - 1
							? t('elections.seenLast')
							: t('elections.seenRole')}</Button
					>
				</div>
			{:else if table.phase === 'over'}
				<ElectionTurn {rules} {table} mine={seatView(shared.game, 0)} {picks} onact={() => {}} />
				<div class="actions">
					<Button
						variant="accent"
						icon="add"
						onclick={() => store.clear()}
						data-testid="election-again">{t('elections.newGame')}</Button
					>
				</div>
			{:else if holding !== undefined}
				{@const mine = seatView(shared.game, holding)}
				<ElectionTurn {rules} {table} {mine} {picks} onact={(action) => store.act(action)}>
					{#key holding}
						<ElectionRole {rules} names={shared.game.names} {mine} />
					{/key}
				</ElectionTurn>
			{:else if next !== undefined}
				{@render gate(next)}
			{/if}
		</div>
	{/if}
{/snippet}

{#if !rules}
	<!-- An unknown game: nothing to set up. -->
{:else if !shared || !table}
	<Page title={rules.name} gameMenu>
		{@render playOn?.()}
		<PlayersSection bind:players />
		<SetupProblem problem={problemText} onstart={() => store.start(players)} />
	</Page>
{:else}
	<ElectionScreen {rules} {table} {turn} />
{/if}

<style>
	.turn {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}
</style>
