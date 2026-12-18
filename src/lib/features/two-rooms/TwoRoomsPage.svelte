<script lang="ts">
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import { formatRoomCode, normaliseRoomCode } from '#lib/core/sync/room-code.ts';
	import {
		TWO_ROOMS,
		type TwoRoomsAction,
		type TwoRoomsSeatView,
		type TwoRoomsTableView
	} from '#lib/core/two-rooms/two-rooms.ts';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import { playerName, type RoomPlayer } from '#lib/features/room/player.svelte.ts';
	import { releaseRoom, useRoom } from '#lib/features/room/room-connection.ts';
	import SetupProblem from '#lib/features/word-games/SetupProblem.svelte';
	import WordGameScreen from '#lib/features/word-games/WordGameScreen.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { readLastSetup, saveLastSetup } from './last-setup.ts';
	import TwoRoomsPlay from './TwoRoomsPlay.svelte';
	import TwoRoomsSetup from './TwoRoomsSetup.svelte';
	import { setupProblemText } from './two-rooms-text.ts';

	/**
	 * Two Rooms and a Boom's own screen. With no room code it is the host's, opened from New
	 * game's Create: this device's room becomes the game's lobby, the host sets the game up
	 * (Trevor, 2026-12-18: New game only picks the game), and starts it with everyone who
	 * joined. With a code (`#code`, from Join game) it is a player's. Everyone, the host too,
	 * plays on their own phone.
	 */
	const KIND = TWO_ROOMS.kind;
	const host = roomHost();
	const fromLink = $derived(normaliseRoomCode(page.url.hash.slice(1)));
	const hosting = $derived(!fromLink || fromLink === host.code);
	const code = $derived(fromLink ?? host.code);

	// The host's device opens its room, if it has none yet, then makes it this game's lobby.
	$effect(() => {
		if (!fromLink) untrack(() => host.prepare());
	});
	$effect(() => {
		if (!hosting || host.status !== 'open' || host.party?.kind === KIND) return;
		host.send({ type: 'party', kind: KIND });
	});

	let player = $state.raw<RoomPlayer>();
	$effect(() => {
		if (!code) return;
		const p = untrack(() => useRoom(code));
		player = p;
		return () => releaseRoom(p);
	});

	const party = $derived(player?.view?.party?.kind === KIND ? player.view.party : undefined);
	const named = $derived(!!player?.view?.me.name);
	let typedName = $state(playerName.current);
	function join() {
		const name = typedName.trim();
		if (!name || !player) return;
		playerName.set(name);
		player.setName(name);
	}

	let setup = $state(readLastSetup());
	const lobby = $derived(host.party?.kind === KIND ? (host.party.lobby ?? []) : []);
	const problem = $derived(
		hosting && !host.code && (host.problem || host.framed)
			? t('two-rooms.problem.offline')
			: setupProblemText(lobby.length, setup)
	);
	function start() {
		saveLastSetup(setup);
		host.send({ type: 'party-start', setup, members: lobby.map((m) => m.memberId) });
	}
	function newGame() {
		host.send({ type: 'party-close' });
		host.send({ type: 'party', kind: KIND });
	}

	const table = $derived(party?.table as TwoRoomsTableView | undefined);
	const mine = $derived(party?.mine as TwoRoomsSeatView | undefined);
	/** When the table last changed here: its clock counts on from then. */
	const received = $derived.by(() => {
		void table;
		return Date.now();
	});
	const act = (action: TwoRoomsAction) => void player?.partyAct(action);
</script>

{#if table}
	<TwoRoomsPlay {table} {mine} {received} {hosting} {act} onnewgame={newGame} />
{:else}
	<WordGameScreen testid="two-rooms" phase="lobby" pills={[t('two-rooms.lobby')]}>
		<PageSection title={t('two-rooms.players')} card>
			{#snippet aside()}
				<span class="code" data-testid="two-rooms-code" aria-label={t('two-rooms.roomCode')}
					>{code ? formatRoomCode(code) : ''}</span
				>
			{/snippet}
			{#if party?.lobby?.length}
				<ul class="joined" data-testid="two-rooms-lobby">
					{#each party.lobby as name, i (i)}<li><PlayerBadge {name} /></li>{/each}
				</ul>
			{:else}
				<NoneState />
			{/if}
		</PageSection>
		{#if player && !named}
			<div class="name">
				<TextField
					label={t('two-rooms.yourName')}
					value={typedName}
					maxlength={24}
					oninput={(v) => (typedName = v)}
					oncommit={join}
					testid="two-rooms-name"
				/>
				<Button disabled={!typedName.trim()} onclick={join}>{t('two-rooms.join')}</Button>
			</div>
		{/if}
		{#if hosting}
			<TwoRoomsSetup bind:setup />
			<SetupProblem {problem} onstart={start} />
		{/if}
	</WordGameScreen>
{/if}

<style>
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
