<script lang="ts">
	import { provideCharacters } from '#lib/features/characters/character-context.ts';
	import { shownScript } from '#lib/features/scripts/shown-script.ts';
	import type { Snippet } from 'svelte';
	import type { LoadedScript } from '#lib/core/data/index.ts';
	import { madeFontsOf, rulesetOf } from '#lib/core/data/ruleset/index.ts';
	import { useMadeFonts } from '#lib/ui/fonts/made-fonts.svelte.ts';
	import { useGameWords } from '#lib/features/reference/game-words.svelte.ts';
	import type { PublicHistory } from '#lib/core/sync/public-history.ts';
	import type { PublicRule, PublicSeat } from '#lib/core/sync/public-projection.ts';
	import { finalGrimoireOf, type PlayerGrimTown } from './player-grim-town.ts';
	import { joinedRoom } from '#lib/features/room/joined-room.svelte.ts';
	import PlayerGrim from './PlayerGrim.svelte';
	import CallBeside from '#lib/features/voice/CallBeside.svelte';
	import ChatHere from '#lib/features/voice/ChatHere.svelte';
	import { playersDialog } from '#lib/features/room/players-dialog.svelte.ts';
	import { unreadCount } from '#lib/features/voice/chat/conversations.ts';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import PlayerHistory from './PlayerHistory.svelte';
	import PlayerNotes from './PlayerNotes.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import PlayerPane from './PlayerPane.svelte';
	import PlayerScriptTabs from './PlayerScriptTabs.svelte';
	import type { TravellerInPlay } from './travellers-in-play.ts';

	/**
	 * The player screen, set up once: /play renders it, and so does the Storyteller's player view
	 * (the board's Script, the grim cover's Player view). Every choice about how it looks is made
	 * here, never by either host (Trevor, 2026-10-28: "It should be the same feature!!!!"), so a
	 * new player feature shows on both sides. In a game it is the game screen, the grim with the
	 * pane (PlayerPane); a script read with no game is a page of tabs, Script, Night, Grim and
	 * Notes (Trevor, 2026-12-17: "Players should still be able to just have a script page").
	 */
	interface Props {
		script: LoadedScript;
		/** Seats at the table; highlights that column of the Players breakdown. */
		players?: number;
		/** Characters on seats, in a game: Travellers start closed when none plays. */
		inPlay?: readonly string[];
		travellers?: readonly TravellerInPlay[];
		rules?: readonly PublicRule[];
		ruleCharacters?: readonly string[];
		/** The town as the table knows it, from the Storyteller's board; a phone reads its room. */
		town?: PlayerGrimTown & { guessKey: string };
		/** Where the notes are kept (`scriptKey`, `saved:<id>`, `game:<key>` or the cover's). */
		notesKey: string | undefined;
		/** In a game (a room, or a Local game): the game screen. With a town, always. */
		game?: boolean;
		tab?: string;
		/** The game screen's toolbar: where the game is up to, then its buttons (PlayerPane). */
		status?: Snippet;
		/** It is night in the game (PlayerPane). */
		night?: boolean;
		actions?: Snippet;
		/** More's Session in the game screen (PlayerPane). */
		session?: Snippet;
		/** A card floating over the game screen (PlayerPane). */
		notice?: Snippet;
		/** The game as the town saw it, from a phone's room; the Storyteller's comes with `town`. */
		history?: { seats: readonly PublicSeat[]; history: PublicHistory };
	}

	let {
		script: written,
		players,
		inPlay,
		travellers,
		rules,
		ruleCharacters,
		town,
		notesKey,
		game = !!town,
		tab = $bindable('script'),
		status,
		night,
		actions,
		session,
		notice,
		history
	}: Props = $props();

	/** In this reader's language. */
	const script = $derived(shownScript(written));
	const characters = $derived(new Map(script?.characters.map((c) => [c.id, c])));
	provideCharacters(() => characters);

	// The room's game has its chat beside the player's notes (Trevor, 2026-12-17: messages are
	// foundational), on a phone and in the Storyteller's player view alike.
	const gameCall = gameCallOf();
	const call = $derived(gameCall?.call);
	const chatUnread = $derived(call ? unreadCount(call, call.chatRead) : 0);

	const notesTown = $derived(town && { seats: town.seats, guessKey: town.guessKey, now: town.now });
	/** The Grimoire this player looks at for their night step, in place of their town (plan M161). */
	const looking = $derived(game && !town ? joinedRoom.player : undefined);
	const told = $derived(town?.history ? { seats: town.seats, history: town.history } : history);
	/** The finished grimoire once the Storyteller shares it: History then tells the whole game. */
	const final = $derived.by(() => {
		const sent = game ? finalGrimoireOf(town, joinedRoom.player, undefined) : undefined;
		return sent && !sent.live ? sent : undefined;
	});
	// Players' phones say the game's own words too.
	useGameWords(
		() => rulesetOf(written),
		() => written.languages
	);
	useMadeFonts(() => madeFontsOf(script));
</script>

{#if game}
	<PlayerPane
		{script}
		{players}
		{inPlay}
		{travellers}
		{rules}
		{ruleCharacters}
		{grim}
		{notes}
		history={told || final ? historyView : undefined}
		chat={call ? chatView : undefined}
		{chatUnread}
		{status}
		{night}
		{actions}
		{session}
		{notice}
		bind:tab
	/>
{:else}
	<PlayerScriptTabs
		{script}
		{players}
		{inPlay}
		{travellers}
		{rules}
		{ruleCharacters}
		{grim}
		{notes}
		bind:tab
	/>
{/if}

{#snippet grim()}
	<!-- The call's faces (online play) are on the seats, or in a column beside the board. -->
	<CallBeside middle
		>{#if looking?.nightGrimoire}{#await import('./NightGrimoire.svelte') then { default: NightGrimoire }}<NightGrimoire
					player={looking}
					given={looking.nightGrimoire}
				/>{/await}{:else}<PlayerGrim
				{script}
				{town}
				localKey={notesKey}
				eye={!game}
				fullScreen
			/>{/if}</CallBeside
	>
{/snippet}
{#snippet notes()}<PlayerNotes {notesKey} town={notesTown} />{/snippet}
{#snippet chatView()}<ChatHere bind:open={playersDialog.chatWith} />{/snippet}
{#snippet historyView()}{#if final}{#await import('#lib/features/grimoire/SharedStory.svelte') then { default: SharedStory }}<SharedStory
				grimoire={final.grimoire}
				ended={final.ended}
				town={townHistory}
			/>{/await}{:else}{@render townHistory()}{/if}{/snippet}
{#snippet townHistory()}{#if told}<PlayerHistory {...told} />{/if}{/snippet}
{#if looking}
	<LazyDialog
		load={() => import('./MovedDialog.svelte')}
		bind:open={looking.moved}
		player={looking}
	/>
{/if}
