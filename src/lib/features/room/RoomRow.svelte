<script lang="ts">
	import { parseSeatPresence } from '#lib/core/sync/seat-presence.ts';
	import PlayerStatusRow from '#lib/features/player/PlayerStatusRow.svelte';
	import type { ComponentProps } from 'svelte';
	import PlayerNews from './PlayerNews.svelte';
	import PlayerCountOff from './PlayerCountOff.svelte';
	import PlayerTravellerPick from './PlayerTravellerPick.svelte';
	import YourCharacter from './YourCharacter.svelte';
	import type { RoomPlayer } from './player.svelte.ts';
	import { followedName } from './followed-view.ts';
	import { roomCharacters } from './room-script.svelte.ts';

	/**
	 * What JoinPanel shows once this phone is in a room: its one row over the page, and what the
	 * Storyteller sends it (its character, the count-off, a Traveller to pick, a script vote).
	 */
	interface Props extends Pick<
		ComponentProps<typeof PlayerStatusRow>,
		'link' | 'selectSeat' | 'mySeat' | 'seatNumber'
	> {
		player: RoomPlayer;
		/** A room vote is open: its ballot is the page's content. */
		balloting: boolean;
		/** Opens Rate the game, once the game has ended. */
		onRate: () => void;
	}

	let { player, balloting, onRate, ...row }: Props = $props();

	const view = $derived(player.view);
	const followed = $derived(followedName(view));
	let yourCharacter = $state<ReturnType<typeof YourCharacter>>();
</script>

<!-- The row the Storyteller's player view shows too (PlayerStatusRow): anything drawn from
     the table's public state goes in it, never here. -->
<PlayerStatusRow
	{...row}
	table={view?.public}
	choosing={!!view?.choosing}
	over={view?.ended}
	rate={view?.endedGameId ? onRate : undefined}
	character={view?.role ? () => yourCharacter?.show() : undefined}
	characterUntil={view?.roleUntil}
	characterOf={followed}
	presence={parseSeatPresence(view?.presence)}
/>
<PlayerNews table={view?.public} gameId={view?.gameId} mySeat={row.mySeat} />
<YourCharacter
	bind:this={yourCharacter}
	role={view?.role}
	name={followed}
	characters={roomCharacters(player.code)}
	onSeen={() => player.roleSeen()}
/>
<PlayerCountOff {player} />
<PlayerTravellerPick {player} />
<!-- Downloaded when a room vote opens. -->
{#if balloting}{#await import('./ScriptBallot.svelte') then { default: ScriptBallot }}<ScriptBallot
			{player}
		/>{/await}{/if}
