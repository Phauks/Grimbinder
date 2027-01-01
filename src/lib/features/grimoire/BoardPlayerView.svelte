<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Layer } from '#lib/core/backgrounds/layers.ts';
	import type { LoadedScript } from '#lib/core/data/index.ts';
	import type { GameLog } from '#lib/core/engine/index.ts';
	import { charactersInPlay, type CharacterLookup, type Game } from '#lib/core/model/index.ts';
	import type {
		PublicCorner,
		PublicLook,
		PublicSeatLayout
	} from '#lib/core/sync/public-projection.ts';
	import { dealtSeats } from '#lib/core/town/dealt-seats.ts';
	import { scriptKey } from '#lib/features/player/notebook.ts';
	import PlayerScreen from '#lib/features/player/PlayerScreen.svelte';
	import PlayerStatusRow from '#lib/features/player/PlayerStatusRow.svelte';
	import { travellersInPlay } from '#lib/features/player/travellers-in-play.ts';
	import { seatRoles } from '#lib/core/sync/seat-roles.ts';
	import YourCharacter from '#lib/features/room/YourCharacter.svelte';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import { tableState } from '#lib/features/room/table-state.svelte.ts';
	import type { WatchedTable } from '#lib/core/sync/watched-table.ts';

	/**
	 * What players see on /play, drawn from the Storyteller's game: where the game is up to and
	 * the day timer, the script, the night order and the town as the table knows it, with notes and guesses as on /play. The board's Script
	 * dialog keeps the Storyteller's own (Trevor, 2026-10-23: "feature parity"); the grim cover
	 * keeps the table's, blank each time (Trevor, 2026-10-27: "As if they were within the app.
	 * We shouldn't even block notes").
	 */
	interface Props {
		game: Game;
		log: GameLog;
		script: LoadedScript;
		characters: CharacterLookup;
		layout: PublicSeatLayout;
		corner: PublicCorner;
		look?: PublicLook;
		/** The board's own background picture or layers, or the room they come from (PlayerGrim). */
		picture?: Blob;
		layers?: readonly Layer[];
		pictureRoom?: string;
		/**
		 * Where notes and guesses are kept: the Storyteller's own unless given (the grim cover
		 * gives its table notebook, `tableNotebook`).
		 */
		notebook?: string;
		/** Someone else's board: the table and its end as that room's phones have them. */
		watched?: WatchedTable;
		/** The toolbar's buttons, as a phone in the room has them (PlayerScriptActions). */
		actions?: Snippet;
	}

	let {
		game,
		log,
		script,
		characters,
		layout,
		corner,
		look,
		picture,
		layers,
		pictureRoom,
		notebook,
		watched,
		actions
	}: Props = $props();

	// The very state a phone in the room gets (Trevor, 2026-10-27: "Design it so that these
	// additions move in automatically"), so the status row and the town show what phones show.
	// A spectator's, as the Storyteller's room sent it with the grimoire (Trevor, 2026-11-15).
	const town = $derived(
		watched?.table ?? tableState(roomHost(), game, characters, layout, corner, log)
	);
	// Who is connected, as the room tells the Storyteller; with no room, nothing to say.
	const presence = $derived.by(() => {
		const host = roomHost();
		return host.code ? host.seatPresence : undefined;
	});
	const guessKey = $derived(notebook ?? `storyteller:${game.gameId}`);
	// The end of the game as the room tells phones (Trevor, 2026-10-30): "Game over" over the
	// tabs, and the final grimoire on the Grim tab once Share grim sends it.
	const ended = $derived.by(() => {
		if (watched) return watched.ended;
		const over = roomHost().ended;
		return over?.gameId === game.gameId ? over : undefined;
	});
	const final = $derived.by(() => {
		const host = roomHost();
		const shared = host.grimoire.revealed;
		if (shared?.gameId !== game.gameId) return undefined;
		const { winner, reason } = ended ?? {};
		return {
			grimoire: shared.grimoire,
			ended: { ...(winner ? { winner } : {}), ...(reason ? { reason } : {}) },
			room: host.code ?? undefined
		};
	});
	// Your character as each seat's phone has it, while players may see theirs (Trevor,
	// 2026-10-30): the Storyteller picks a seat, then sees that seat's card.
	let yourCharacter = $state<ReturnType<typeof YourCharacter>>();
	const roleSeats = $derived.by(() => {
		const shown = roomHost().rolesShown.gameId === game.gameId;
		const roles = shown ? seatRoles(game, characters) : {};
		return town.seats.map((seat) => ({
			seatId: seat.seatId,
			seatNumber: seat.seatNumber,
			name: seat.playerName,
			role: roles[seat.seatId]
		}));
	});
</script>

<!-- Opened from the status line, as on /play. -->
<YourCharacter bind:this={yourCharacter} characters={script.characters} seats={roleSeats} />
<PlayerScreen
	{script}
	players={dealtSeats(town.seats).dealt}
	inPlay={charactersInPlay(game)}
	travellers={travellersInPlay(town.seats)}
	rules={town.rules}
	ruleCharacters={town.ruleCharacters}
	town={{
		seats: town.seats,
		history: town.history,
		block: town.block,
		now: town.now,
		layout: town.layout,
		storytellerName: town.storytellerName,
		storyteller: town.storyteller,
		corner: town.corner,
		followed: watched ? undefined : roomHost().spectators.followed,
		look,
		picture,
		layers,
		pictureRoom,
		guessKey,
		final
	}}
	notesKey={notebook ?? scriptKey(script)}
	{status}
	{actions}
/>

<!-- The toolbar's status, as on /play: where the game is up to and the day timer. -->
{#snippet status()}
	<PlayerStatusRow
		table={town}
		over={ended}
		{presence}
		unseatedNames={roomHost().unseatedInGame.flatMap((m) => (m.name ? [m.name] : []))}
		character={roleSeats.some((s) => s.role) ? () => yourCharacter?.show() : undefined}
		characterUntil={roomHost().rolesShown.gameId === game.gameId
			? roomHost().rolesShown.until
			: undefined}
	/>
{/snippet}
