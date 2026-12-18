<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import type { Action, SeatView, TableView } from '#lib/core/elections/game.ts';
	import { electionRules } from '#lib/core/elections/rules.ts';
	import { formatRoomCode } from '#lib/core/sync/room-code.ts';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import { playerName, type RoomPlayer } from '#lib/features/room/player.svelte.ts';
	import { releaseRoom, useRoom } from '#lib/features/room/room-connection.ts';
	import SetupProblem from '#lib/features/word-games/SetupProblem.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import ElectionRole from './ElectionRole.svelte';
	import ElectionScreen from './ElectionScreen.svelte';
	import ElectionTurn from './ElectionTurn.svelte';

	/**
	 * An election game on each player's own device, the room server holding the deck and roles
	 * (Trevor, 2026-12-17: hidden state stays on the room server; core/party). The device that
	 * opened it from New game hosts: its room becomes the game's lobby, and it starts the game
	 * with everyone who joined, playing from its own phone like the rest. A phone that came from
	 * Join game has the room's code; it names itself and waits for the deal.
	 */
	interface Props {
		game: string;
		/** The room's code when this phone joined one; none on the host's device. */
		joined?: string;
		/** Over the host's lobby: the choice between own devices and this one passed round. */
		playOn?: Snippet;
	}

	let { game, joined, playOn }: Props = $props();

	const rules = $derived(electionRules(game));
	const host = roomHost();
	const hosting = $derived(!joined || joined === host.code);
	const code = $derived(joined ?? host.code);

	// The host's device opens its room, if it has none yet, then makes it this game's lobby.
	$effect(() => {
		if (!joined) untrack(() => host.prepare());
	});
	$effect(() => {
		if (!hosting || host.status !== 'open' || host.party?.kind === game) return;
		host.send({ type: 'party', kind: game });
	});

	let player = $state.raw<RoomPlayer>();
	$effect(() => {
		if (!code) return;
		const p = untrack(() => useRoom(code));
		player = p;
		return () => releaseRoom(p);
	});

	const party = $derived(player?.view?.party?.kind === game ? player.view.party : undefined);
	const named = $derived(!!player?.view?.me.name);
	let typedName = $state(playerName.current);
	function join() {
		const name = typedName.trim();
		if (!name || !player) return;
		playerName.set(name);
		player.setName(name);
	}

	const lobby = $derived(host.party?.kind === game ? (host.party.lobby ?? []) : []);
	const problem = $derived.by(() => {
		if (hosting && !host.code && (host.problem || host.framed))
			return t('elections.problem.offline');
		if (!rules) return undefined;
		const { min, max } = rules.players;
		return lobby.length < min || lobby.length > max
			? t('elections.problem.players', { game: rules.name, least: min, most: max })
			: undefined;
	});
	function start() {
		host.send({
			type: 'party-start',
			setup: { game },
			members: lobby.map((m) => m.memberId)
		});
	}
	function newGame() {
		host.send({ type: 'party-close' });
		host.send({ type: 'party', kind: game });
	}

	const table = $derived(party?.table as TableView | undefined);
	const mine = $derived(party?.mine as SeatView | undefined);
	const act = (action: Action) => void player?.partyAct(action);
</script>

{#snippet turn()}
	{#if rules && table}
		<div class="turn" data-testid="election-your-turn">
			{#if mine}
				<ElectionTurn {rules} {table} {mine} onact={act} />
				<ElectionRole {rules} names={table.names} {mine} />
			{:else}
				<p class="lead">{t('elections.watching')}</p>
			{/if}
			{#if hosting && table.phase === 'over'}
				<Button variant="accent" icon="add" onclick={newGame} data-testid="election-again"
					>{t('elections.newGame')}</Button
				>
			{/if}
		</div>
	{/if}
{/snippet}

{#if rules && table}
	<ElectionScreen {rules} {table} {turn} />
{:else if rules}
	<Page title={rules.name} gameMenu>
		{#if hosting}{@render playOn?.()}{/if}
		<PageSection title={t('elections.players')} card>
			{#snippet aside()}
				<span class="code" data-testid="election-code" aria-label={t('elections.roomCode')}
					>{code ? formatRoomCode(code) : ''}</span
				>
			{/snippet}
			<p class="line">{t('elections.joinLine')}</p>
			{#if party?.lobby?.length}
				<ul class="joined" data-testid="election-lobby">
					{#each party.lobby as name, i (i)}<li><PlayerBadge {name} /></li>{/each}
				</ul>
			{:else}
				<NoneState />
			{/if}
		</PageSection>
		{#if player && !named}
			<div class="name">
				<TextField
					label={t('elections.yourName')}
					value={typedName}
					maxlength={24}
					oninput={(v) => (typedName = v)}
					oncommit={join}
					testid="election-name"
				/>
				<Button disabled={!typedName.trim()} onclick={join} data-testid="election-join"
					>{t('elections.join')}</Button
				>
			</div>
		{/if}
		{#if hosting}
			<SetupProblem {problem} onstart={start} />
		{:else}
			<p class="line">{t('elections.lobbyWait')}</p>
		{/if}
	</Page>
{/if}

<style>
	.turn {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}
	.lead,
	.line {
		margin: 0;
	}
	.line {
		color: var(--on-surface-muted);
	}
	.code {
		font-variant-numeric: tabular-nums;
		letter-spacing: 0.1em;
		color: var(--accent);
	}
	.joined {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.name {
		display: grid;
		grid-template-columns: 1fr auto;
		align-items: end;
		gap: var(--space-2);
	}
</style>
