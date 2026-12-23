<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import type { Action, SeatView, TableView } from '#lib/core/elections/game.ts';
	import { electionRules } from '#lib/core/elections/rules.ts';
	import { electionGame } from '#lib/features/modes/table-games.ts';
	import { partyRoom } from '#lib/features/room/party-room.svelte.ts';
	import PartyLobby from '#lib/features/room/PartyLobby.svelte';
	import GameCallSound from '#lib/features/voice/GameCallSound.svelte';
	import SetupProblem from '#lib/features/word-games/SetupProblem.svelte';
	import type { SeatPicks } from '#lib/features/table-game/seat-picks.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Panel from '#lib/ui/layout/Panel.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ElectionRole from './ElectionRole.svelte';
	import ElectionScreen from './ElectionScreen.svelte';
	import ElectionTurn from './ElectionTurn.svelte';

	/**
	 * An election game on each player's own device, the room server holding the deck and roles
	 * (Trevor, 2026-12-17: hidden state stays on the room server; core/party). The device that
	 * opened it from New game hosts: its room becomes the game's lobby (the shared PartyLobby),
	 * and it starts the game with everyone who joined, playing from its own phone like the rest.
	 * A phone that came from Join game has the room's code; it names itself and waits for the deal.
	 */
	interface Props {
		game: string;
		/** The room's code when this phone joined one; none on the host's device. */
		joined?: string;
		/** Over the host's lobby: the choice between own devices and this one passed round. */
		playOn?: Snippet;
	}

	let { game, joined, playOn }: Props = $props();

	// Each game has its own page, so the room's game is fixed for this screen's life.
	const room = partyRoom<TableView, SeatView>(
		untrack(() => game),
		() => joined,
		// A game the app doesn't bring goes to the room as its file, for every phone to play from.
		() => (electionRules(game) ? undefined : electionGame(game))
	);
	const rules = $derived(room.file && 'election' in room.file ? room.file : electionGame(game));

	const problem = $derived.by(() => {
		if (room.offline) return t('room.party.offline');
		if (!rules) return undefined;
		const { min, max } = rules.setup;
		return room.lobby.length < min || room.lobby.length > max
			? t('elections.problem.players', { game: rules.name, least: min, most: max })
			: undefined;
	});

	const table = $derived(room.table);
	const mine = $derived(room.mine);
	const act = (action: Action) => room.act(action);
</script>

{#snippet turn(picks: SeatPicks)}
	{#if rules && table}
		<div class="turn" data-testid="election-your-turn">
			{#if mine}
				<ElectionTurn {rules} {table} {mine} {picks} onact={act}>
					<ElectionRole {rules} names={table.names} {mine} />
				</ElectionTurn>
			{:else}
				<p class="lead">{t('elections.watching')}</p>
			{/if}
			{#if room.hosting && table.phase === 'over'}
				<div class="actions">
					<Button
						variant="accent"
						icon="add"
						onclick={() => room.newGame()}
						data-testid="election-again">{t('elections.newGame')}</Button
					>
				</div>
			{/if}
		</div>
	{/if}
{/snippet}

<GameCallSound />
{#if rules && table}
	<ElectionScreen {rules} {table} {turn} own={mine?.seat} />
{:else if rules}
	<Page title={rules.name} gameMenu>
		<Panel first>
			{#if room.hosting}{@render playOn?.()}{/if}
			<PartyLobby {room} testid="election" />
		</Panel>
		{#if room.hosting}
			<SetupProblem {problem} onstart={() => room.start({ game })} />
		{:else}
			<p class="line">{t('elections.lobbyWait')}</p>
		{/if}
	</Page>
{:else}
	<!-- A phone waits here for the room to send the game's file; without a room, there is none. -->
	<Page title={t('modes.game.electionGames')} gameMenu>
		<p class="line" data-testid="election-missing">
			{joined ? t('elections.lobbyWait') : t('elections.missing')}
		</p>
	</Page>
{/if}

<style>
	.turn {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}
	.line {
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
