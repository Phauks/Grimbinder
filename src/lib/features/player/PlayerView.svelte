<script lang="ts">
	import { shownScript } from '#lib/features/scripts/shown-script.ts';
	import { PlayerDesk } from '#lib/features/voice/chat/storyteller-desk.svelte.ts';
	import GroupGames from '#lib/features/groups/GroupGames.svelte';
	import JoinTabs from '#lib/features/room/JoinTabs.svelte';
	import { offerScriptToReports } from '#lib/features/reports/report-script.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { onMount, untrack } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { loadScriptText, type ScriptLoadResult, type GameData } from '#lib/core/data/index.ts';
	import { loadOfficialData, officialData } from '#lib/features/characters/game-data.svelte.ts';
	import { scriptCharacters } from '#lib/features/modes/script-characters.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import {
		chooseScript,
		currentScript,
		restoreScripts
	} from '#lib/features/scripts/current-script.svelte.ts';
	import TakePhotoButton from '#lib/features/scripts/TakePhotoButton.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import {
		loadScriptChoice,
		firstGameScripts,
		scriptChoiceSource,
		type ScriptChoice
	} from '#lib/features/modes/script-choices.svelte.ts';
	import type { FetchedScript } from '#lib/features/scripts/fetch-script.ts';
	import type { ScriptSource } from '#lib/features/scripts/saved-scripts.ts';
	import { fetchSharedRef, scriptShareable } from '#lib/features/scripts/share-codes.ts';
	import {
		isOfflineHash,
		offlineRoomFrom,
		sharedRefFromHash
	} from '#lib/features/scripts/share.ts';
	import type { LoadedScript } from '#lib/core/data/index.ts';
	import { parsePlayersPhase } from '#lib/core/rules/game-phase.ts';
	import OfflineGame from './OfflineGame.svelte';
	import { markOfflineScript, offlineScript } from './offline-script.svelte.ts';
	import { startingTown } from '#lib/core/town/local-town.ts';
	import { dealtSeats } from '#lib/core/town/dealt-seats.ts';
	import { travellersInPlay } from './travellers-in-play.ts';
	import {
		keptLocalSeats,
		keptLocalTown,
		localNotesKey,
		openOnGrim,
		saveLocalTown,
		startLocalTown
	} from './local-town.svelte.ts';
	import { recordLocalVisit } from './local-town-visits.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import JoinAsk from '#lib/features/room/JoinAsk.svelte';
	import ActionList from '#lib/ui/primitives/ActionList.svelte';
	import ActionRow from '#lib/ui/primitives/ActionRow.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { scriptKey } from './notebook.ts';
	import { normaliseRoomCode } from '#lib/core/sync/room-code.ts';
	import { roomScript } from '#lib/features/room/followed-script.svelte.ts';
	import PlayerScriptActions from './PlayerScriptActions.svelte';
	import { scriptVersion } from './player-script.ts';
	import ScriptByline from './ScriptByline.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import { finalGrimoire } from '#lib/features/room/final-grimoire.svelte.ts';
	import { passNotes } from './pass-notes.svelte.ts';
	import PlayerRoom from './PlayerRoom.svelte';
	import RateCard from '#lib/features/room/RateCard.svelte';
	import StandInCard from '#lib/features/room/StandInCard.svelte';
	import {
		gameNotesKey,
		lastRoom,
		leaveLastRoom,
		roomTable
	} from '#lib/features/room/room-memory.svelte.ts';
	import { playerSettings } from './player-settings.svelte.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import { screenTheme } from '#lib/ui/themes/screen-theme.svelte.ts';
	import { sheetTheme } from '#lib/ui/themes/sheet-backgrounds.ts';
	import { roomHref } from '#lib/features/room/party-route.ts';
	import { leaveWithoutAsking } from '#lib/features/shell/shell.ts';
	import LeaveGuard from '#lib/features/setup/LeaveGuard.svelte';
	import { noteMoment } from '#lib/features/surveys/moments.ts';
	import ScriptName from '#lib/features/scripts/ScriptName.svelte';
	import { scriptLogo } from '#lib/core/data/script-logo.ts';
	import { shownRoomCode } from '#lib/ui/streamer-mode.ts';
	import type { LeaveCard } from '#lib/features/room/LeaveGameDialog.svelte';
	import SwitchPlace from '#lib/features/room/move/SwitchPlace.svelte';
	import { playersOnlyLine } from './players-only-games.svelte.ts';
	import { holdJoinedRoom } from '#lib/features/room/hold-room.svelte.ts';
	import { choiceKey } from '#lib/features/secret-choice/choice-key.ts';
	import { characterShowing } from './character-showing.ts';
	import { releaseRoom, useRoom } from '#lib/features/room/room-connection.ts';
	import type { RoomPlayer } from '#lib/features/room/player.svelte.ts';
	import { acceptedRoomRules } from '#lib/features/join-rules/accepted.svelte.ts';
	import { followGameCall } from '#lib/features/voice/game-call.svelte.ts';
	import { watchModeration } from '#lib/features/voice/moderation/moderation-notices.svelte.ts';
	import TalkAskCard from '#lib/features/voice/talks/TalkAskCard.svelte';
	import RecordYou from '#lib/features/voice/recording/RecordYou.svelte';
	import StreamedYou from '#lib/features/voice/streaming/StreamedYou.svelte';
	import CallAudio from '#lib/features/voice/CallAudio.svelte';
	import CallSetup from '#lib/features/voice/CallSetup.svelte';

	// A reading page for players, not a grimoire (Trevor, 2026-10-16): no seats or controls.

	interface Props {
		/**
		 * Opened from Join game or a room's link (Trevor, 2026-10-19: joining should land in the
		 * player view, not a page of its own): the Room tab opens on that room, or the code form.
		 */
		join?: { code?: string };
	}

	let { join }: Props = $props();
	/**
	 * The script's tabs load beside the page, not before it: they bring the grim, the night
	 * order and the notes, so Join game and its room row show while they arrive.
	 */
	const playerScreen = import('./PlayerScreen.svelte');
	/** On Join game, a typed code opens that room's own link. */
	const openRoom = (code: string) => void goto(resolve('/join/[code]', { code }));

	let data = $state<GameData>();
	/** A room vote is open, so its ballot takes the place of the tabs. */
	let voting = $state(false);
	/** The room this phone is in, whose name the You sheet sets. */
	let joinedRoom = $state<string>();
	let error = $state<string>();
	// Joining lands on the script (Trevor, 2026-10-23), or on the grim for a phone with a seat
	// to pick (seatToPick below); the room is the row above the tabs.
	// A players-only game opened from New game or Join game starts on its town (plan M55).
	/** Opened as a players-only game, from New game or Join game. */
	const startedLocal = openOnGrim.take();
	let tab = $state(startedLocal ? 'grim' : 'script');
	// A phone with no seat that could take one turns to the Grim tab, where seats are picked,
	// once as it joins; away from it the status box says Select seat (Trevor, 2026-11-16).
	let turnedToSeats = false;
	function seatToPick(unseated: boolean) {
		if (!unseated || turnedToSeats) return;
		turnedToSeats = true;
		tab = 'grim';
	}
	// The finished grimoire shows on the Grim tab (Share grim, R5): turn to it when it arrives.
	$effect(() => {
		if (!finalGrimoire.open) return;
		tab = 'grim';
		finalGrimoire.open = false;
	});

	/** The character data couldn't be read: the page starts again by itself once it can be. */
	let dataMissing = $state(false);
	async function start() {
		dataMissing = false;
		try {
			const [game] = await Promise.all([
				loadOfficialData(),
				// The script chosen on /scripts; reports its own storage errors.
				restoreScripts()
			]);
			data = game;
			error = undefined;
			// Restored first, so the shared script ends up current rather than the last one used.
			await openSharedLink();
		} catch (e) {
			// Shown inline below, so only logged.
			reportError(e, { area: 'play', notify: false });
			error = errorMessage(e);
			dataMissing = !officialData.current;
		}
	}
	onMount(() => void start());
	$effect(() => {
		if (dataMissing && officialData.current) void untrack(start);
	});

	// A shared link (/play#c=…, #e=, #bs= or #s=) loads its script through the same checks as
	// the Scripts page: the Script check opens when something was skipped or changed
	// (08-script-loading.md §5.3, §5.5).
	let checking = $state<ScriptLoadResult>();
	let checkingSource = $state.raw<ScriptSource>({ kind: 'share' });
	let checkOpen = $state(false);
	/** The link being opened is an offline code's (`&o=1`), so the game shows as offline. */
	let fromOffline = false;
	/** The live room that offline code named, if any. */
	let offlineRoom: string | undefined;
	/** Remounts the room row once the phone stops following its last room. */
	let roomRow = $state(0);
	/**
	 * The room's row is made once and moved to where the screen shows it: Join game's page, then
	 * the game screen's toolbar once the script arrives. Made again there, what was open in it
	 * meanwhile closed (Rate this game, Count off's Your name with a name half typed).
	 */
	let rowParking = $state<HTMLElement>();
	let rowHeld = $state<HTMLElement>();
	function holdsRoomRow(slot: HTMLElement) {
		const row = rowHeld;
		if (!row) return;
		slot.append(row);
		return () => {
			// Svelte keeps its own place in the parking (a comment marker), so the row can come and go.
			// eslint-disable-next-line svelte/no-dom-manipulating -- the row only moves, whole
			if (row.parentNode === slot) rowParking?.append(row);
		};
	}
	async function useScript(loaded: LoadedScript, source: ScriptSource) {
		// Another script than the last room's: that room's script would replace it again as soon
		// as the room reconnects, so the phone leaves it (it stays in Your games).
		const last = lastRoom();
		const followed = last && roomScript(last);
		if (last && !join && (!followed || scriptKey(followed) !== scriptKey(loaded))) {
			leaveLastRoom();
			joinedRoom = undefined;
			roomRow++;
		}
		await chooseScript(loaded, source);
		markOfflineScript(fromOffline ? scriptKey(loaded) : undefined, offlineRoom);
	}
	/** Runs the Script check on fetched script text, or uses it straight away when clean. */
	async function useFetched(fetched: FetchedScript) {
		const result = loadScriptText(fetched.text, await loadOfficialData());
		if (!result.script || result.problems.some((p) => p.severity !== 'info')) {
			checking = result;
			checkingSource = fetched.source;
			checkOpen = true;
		} else await useScript(result.script, fetched.source);
	}

	async function openSharedLink() {
		const hash = location.hash;
		if (!sharedRefFromHash(hash)) return;
		history.replaceState(history.state, '', location.pathname + location.search);
		await openScriptHash(hash);
	}
	/** Loads the script a link's hash names: this page's own, or one read from a sheet's QR code. */
	async function openScriptHash(hash: string) {
		const ref = sharedRefFromHash(hash);
		if (!ref) return;
		fromOffline = isOfflineHash(hash);
		offlineRoom = offlineRoomFrom(hash);
		try {
			await useFetched(await fetchSharedRef(ref));
		} catch (e) {
			reportError(e, { area: 'play', notify: false });
			toast(t('player.sharedLinkFailed'), errorMessage(e));
		}
	}

	// On a room's link, only the script that room sends (plan J1, Trevor 2026-10-22: "when
	// joining game, there should be no other information available"), never the device's own.
	const joining = $derived(join && normaliseRoomCode(join.code ?? ''));
	const script = $derived(
		!data ? undefined : join ? roomScript(joining || undefined) : currentScript.current
	);
	// The whole player screen, its dialogs and sheets included, takes the sheet background
	// (Trevor, 2026-10-25); leaving it brings back the app theme. Join game keeps the app
	// theme until a game is open (Trevor, 2026-10-28).
	$effect.pre(() => {
		if (join && !script) return;
		return screenTheme.show(sheetTheme(playerSettings.current.sheetBackground, preferences.theme));
	});
	const logo = $derived(script && scriptLogo(script));
	const shownName = $derived(script && shownScript(script).name);
	// A report sent from here carries the script (Trevor, 2026-10-22).
	offerScriptToReports(() => script);
	/** No script yet: the first game's are offered here. */
	const choosing = $derived(!!data && !script);
	let sheetOpen = $state(false);
	/** A script picked in the Choose a script sheet is played at once, as the first game's are. */
	function chooseFromSheet(choice: ScriptChoice) {
		if (!data) return;
		try {
			void useScript(loadScriptChoice(choice, data), scriptChoiceSource(choice));
		} catch (e) {
			reportError(e, { area: 'play' });
		}
	}

	/** What Share links to: the saved script, or the script itself. */
	const shareable = $derived.by(() => {
		if (!script) return undefined;
		return scriptShareable(
			script,
			currentScript.current === script ? currentScript.saved : undefined
		);
	});
	/** The room that sent this script, when there is one: Share hands on its link and code. */
	const inRoom = $derived(
		script
			? [joining || undefined, lastRoom()].find((c) => c && roomScript(c) === script)
			: undefined
	);
	// One notebook per game in a room (Trevor, 2026-10-25: a new game kept the last one's
	// scratch pads); otherwise per script: saved scripts by their library id.
	const key = $derived.by(() => {
		if (!script) return undefined;
		if (inRoom && inRoom === lastRoom() && roomTable.gameId) return gameNotesKey(inRoom);
		return localNotesKey(
			script,
			currentScript.current === script ? currentScript.saved : undefined
		);
	});

	// Online play's call rides this phone's connection to the room it is in (features/voice):
	// the room row's own, shared, so the phone stays one member with one socket.
	let callRoom = $state.raw<RoomPlayer>();
	$effect(() => {
		const code = inRoom && inRoom === lastRoom() ? inRoom : undefined;
		if (!code) return;
		const player = useRoom(code);
		callRoom = player;
		return () => {
			callRoom = undefined;
			releaseRoom(player);
		};
	});
	/**
	 * The room uses something from the Workshop or the Storyteller's own files, so what asks about
	 * them is downloaded. It then stays for this screen: it remembers a question closed with Cancel.
	 */
	let asksNeeds = $state(false);
	$effect(() => {
		if (callRoom?.view?.needs?.length || callRoom?.ownFiles.length) asksNeeds = true;
	});
	const gameCall = followGameCall(
		() =>
			callRoom && {
				socket: callRoom.voiceSocket,
				code: callRoom.code,
				player: callRoom,
				desk: new PlayerDesk(callRoom)
			},
		'player',
		() => {
			const kept = callRoom && acceptedRoomRules(callRoom.code);
			return kept?.rules && { rules: kept.rules, acceptedAt: kept.acceptedAt };
		}
	);
	// Captions here spell the script's characters right.
	$effect(() => {
		const script = callRoom?.script;
		const known = officialData.current?.byId;
		gameCall.spelling = script ? scriptCharacters(script, known).map((c) => c.name) : [];
	});
	watchModeration(
		() => gameCall.call,
		(seatId) => {
			const seat = callRoom?.view?.public?.seats.find((s) => s.seatId === seatId);
			return seat && (seat.playerName ?? t('common.seat', { number: seat.seatNumber }));
		}
	);

	/**
	 * A players-only game's town (as PlayerGrim reads it, with no room) gives the Script and
	 * Night tabs its players and Travellers, as a room's table does (Trevor, 2026-11-16: "parity
	 * is having issues").
	 */
	const localSeatsShown = $derived.by(() => {
		const seats = !lastRoom() && !join && key ? keptLocalSeats(key) : [];
		return seats.length ? seats : undefined;
	});

	// With no room, the Grim tab is the player's own town (plan M55): Join game lists it, so it
	// can be opened again.
	$effect(() => {
		if (!script || inRoom || join || !key) return;
		const saved = currentScript.current === script ? currentScript.saved : undefined;
		const visit = {
			key,
			name: script.name,
			at: Date.now(),
			...(saved && saved.scriptId !== 'unsaved' ? { scriptId: saved.scriptId } : {})
		};
		// Writes the list it reads, so not followed.
		untrack(() => {
			recordLocalVisit(visit);
			// A game started from New game is kept at once, so Join game lists it.
			if (startedLocal && !keptLocalTown(visit.key)) saveLocalTown(visit.key, startingTown());
		});
	});

	/** The Room everyone gathers in again once the game is over. */
	function toRoom() {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- roomHref resolves it
		if (callRoom) void goto(roomHref(callRoom.code));
	}

	/**
	 * Leaving a game, not just a script: a room's, or a players-only town with seats, as Join
	 * game lists it (Trevor, 2026-11-06). A script only being read keeps the plain question.
	 */
	function leaveCard(): { title: string; card: LeaveCard; room?: string } | undefined {
		if (!script) return undefined;
		const logo = scriptLogo(script);
		const named = { name: script.name, ...(logo ? { logo } : {}) };
		const title = t('shell.leave.title');
		if (inRoom) {
			const code = shownRoomCode(inRoom);
			const line =
				inRoom === lastRoom() && roomTable.storyteller
					? t('room.recentLine', { code, name: roomTable.storyteller })
					: code;
			// Players and spectators alike may leave the room too (Trevor, 2026-11-16).
			return { title, card: { ...named, line, when: t('shell.leave.room') }, room: inRoom };
		}
		const seats = key ? (keptLocalTown(key)?.seats ?? []) : [];
		if (join || seats.length === 0) return undefined;
		const dead = seats.filter((s) => s.dead).length;
		return {
			title,
			card: { ...named, line: playersOnlyLine(seats.length, dead), when: t('shell.leave.town') }
		};
	}

	/** A Local game this phone keeps: the header offers New game (Trevor, 2026-11-10). */
	const localGame = $derived(
		!!script && !inRoom && !join && !!key && !!keptLocalTown(key)?.seats.length
	);
	/**
	 * The Local games shown as the game screen (PlayerPane). A town begun on the script
	 * page's Grim tab moves there once the player turns from that tab, not while a seat is being
	 * named on it; one opened as a game, or kept from before, is there from the start.
	 */
	const framed = new SvelteSet<string>();
	$effect(() => {
		if (key && localGame && (tab !== 'grim' || startedLocal)) framed.add(key);
	});
	let newGameOpen = $state(false);
	/** Counts the games started here, so the tabs open the new, empty one. */
	let localGeneration = $state(0);
	/** Keep seats, as on New game (Trevor, 2026-12-13): the town's seats and names stay. */
	let keepLocalSeats = $state(true);
	const localKeepable = $derived(!!key && !!keptLocalTown(key)?.seats.some((s) => s.name));
	async function startNewLocalGame() {
		if (!key) return;
		const town = keptLocalTown(key);
		await startLocalTown(key, keepLocalSeats && localKeepable ? town : undefined);
		localGeneration += 1;
		tab = 'grim';
	}

	/**
	 * The game screen (PlayerPane), in a room or a Local game: one toolbar row over the
	 * grim in place of the page's header (Trevor, 2026-12-17: the Storyteller's screen for
	 * players). A room vote's ballot is a page of its own, so not while one is open.
	 */
	const gameScreen = $derived(
		!!script && !error && !voting && (!!inRoom || (localGame && !!key && framed.has(key)))
	);
	// Settings > Player names this phone in its room, as the page's cog did (YouButton).
	const held = holdJoinedRoom(() => (gameScreen ? joinedRoom : undefined));
	passNotes(held);
	/** Turns this device to the grim, once for each `key` there is. */
	function turnsToGrim(key: () => string | undefined) {
		const now = $derived(key());
		$effect(() => {
			if (now) tab = 'grim';
		});
	}
	// A vote on a nomination, where the hand to raise is; what the Storyteller gives this player
	// for their night step (plan M161); a secret choice, each time it is played; and their own
	// character, each time the Storyteller shows it.
	turnsToGrim(() => held.player?.view?.nominationVote?.voteId);
	turnsToGrim(() => held.player?.view?.nightInfo?.id);
	turnsToGrim(() => choiceKey(held.player?.view?.secretChoice));
	turnsToGrim(() => characterShowing(held.player?.view));
	/**
	 * The game so far as the town saw it, for the pane's History: what the room sends every
	 * phone, while the Storyteller shows it (Game settings).
	 */
	const townHistory = $derived.by(() => {
		const table = held.player?.view?.public;
		return table?.history && { seats: table.seats, history: table.history };
	});

	const night = $derived(parsePlayersPhase(held.player?.view?.public?.now)?.kind === 'night');

	/** The script came from an offline code and no room sent it: the game is offline. */
	const offline = $derived(!!script && !inRoom && !join && offlineScript.key === scriptKey(script));

	const version = $derived(
		scriptVersion(currentScript.current === script ? currentScript.saved : undefined, script?.meta)
	);
</script>

<!-- A shared link opened while /play is already showing changes only the hash. -->
<svelte:window onhashchange={() => data && void openSharedLink()} />

{#if gameScreen}
	<!-- A game's own screen, as the Storyteller's board is: the whole window, the toolbar's ☰
	     opening the drawer (GameLead). -->
	<main class="game-screen">
		<h1 class="visually-hidden">{shownName}</h1>
		{@render screen(true)}
	</main>
{:else}
	<!-- Print and Share stay on the title's line at every width (Trevor, 2026-10-19). Join game,
	     until this device is in a room, is a page of the app's like any other. -->
	<Page
		title={shownName ?? (join ? t('room.joinTitle') : t('player.title'))}
		titleBelow={!join || !!joinedRoom || !!shownName}
		actionSlots={5}
		wide
	>
		<!-- A script's own page, as the Storyteller's board is (Trevor, 2026-12-16): no sidebar, the
		     whole window's width, and the hamburger before the title opens the drawer. -->
		<!-- The script's logo before its name, when it has one; nothing in its place otherwise
		     (Trevor, 2026-10-23). -->
		{#snippet lead()}
			<ScriptName name={shownName} {logo} size="lead" />
		{/snippet}
		<!-- Players are already in a script: no Change script and no Code (Trevor, 2026-10-16).
		     Another script loads only from a share link or QR code. Before a game is joined or a
		     script loaded, there is nothing to print or share, so neither shows (Trevor,
		     2026-10-23); the settings cog does (plan E2), except on Join game until this phone is
		     in a room (Trevor, 2026-10-29). -->
		{#snippet actions()}
			<PlayerScriptActions
				{script}
				{version}
				share={shareable}
				room={inRoom}
				joined={joinedRoom}
				rules={roomTable.rules}
				cog={!join || !!joinedRoom}
				newGame={localGame ? () => (newGameOpen = true) : undefined}
			/>
		{/snippet}
		<!-- Author and version under the title, or a blank line so nothing moves (Trevor). The
		     Storyteller only for the room this script came from: Join game's code form shows none
		     (Trevor, 2026-10-26: "even before i have joined a game, it say a storyteller"). -->
		{#snippet subtitle()}
			<ScriptByline
				author={script?.meta.author}
				{version}
				storyteller={inRoom && inRoom === lastRoom() ? roomTable.storyteller : undefined}
				profile={inRoom && inRoom === lastRoom()
					? { roomCode: inRoom, look: roomTable.storytellerLook }
					: undefined}
				inline
			/>&nbsp;
		{/snippet}

		{#if error}
			<p role="alert">{t('player.loadFailed', { error })}</p>
			<Button onclick={() => void start()}>{t('errors.tryAgain')}</Button>
		{:else}
			<!-- Join game's code form is its Private tab, beside Public games (Trevor, 2026-12-18). -->
			{#if join && !joining}
				<JoinTabs>
					{#snippet privateTab()}
						<div class="room-slot" {@attach holdsRoomRow}></div>
						<GroupGames onJoin={openRoom} />
					{/snippet}
				</JoinTabs>
			{:else}<div class="room-slot" {@attach holdsRoomRow}></div>{/if}
			{#if offline}<OfflineGame room={offlineScript.room} />{/if}
		{/if}
		{#if voting}
			<!-- A room vote is open: its ballot, under the room row, is the screen (Trevor,
			     2026-10-26: "voting should be its own screen. Not a popup"). -->
		{:else if error || (join && choosing)}
			<!-- No script yet: the room sends its own once the phone is in, and the tabs follow. -->
		{:else if choosing}
			<!-- Only when no script is loaded; no Change script once there is one (Trevor). -->
			<PageSection title={t('player.chooseScript')}>
				<ul class="choose">
					{#each firstGameScripts() as option (option.value)}
						<li>
							<Button onclick={() => chooseFromSheet(option.value)}>{option.label}</Button>
						</li>
					{/each}
					<!-- A players-only game can start from a photo of the printed sheet (Trevor,
					     2026-11-05: Take a Photo easy to see here, plan M54). -->
					<li>
						<TakePhotoButton
							onconfirm={(loaded, source) => void useScript(loaded, source)}
							onlink={(hash) => void openScriptHash(hash)}
						/>
					</li>
					<!-- Every other script from the same sheet as New game's Custom (Trevor, 2026-11-06). -->
					<li>
						<Button variant="quiet" icon="search" onclick={() => (sheetOpen = true)}
							>{t('modes.scriptSearch.custom')}</Button
						>
					</li>
				</ul>
			</PageSection>
			<!-- Only while choosing: it goes once a script plays. -->
			<LazyDialog
				load={() => import('#lib/features/modes/ScriptChooser.svelte')}
				bind:open={sheetOpen}
				onpick={chooseFromSheet}
			/>
		{:else if !script}
			<p class="muted">{t('player.loading')}</p>
		{:else}
			{@render screen(false)}
		{/if}
	</Page>
{/if}

<!-- One row for the room (plan J12, no Room tab): Join game's code form until the phone is in a
     room; on /play, the room it last joined while it is in it. In the game screen it is the
     toolbar's status. Kept in place as the script arrives, so the room stays open. -->
{#snippet room()}
	<div class="room-slot" {@attach holdsRoomRow}></div>
	{#if offline}<OfflineGame room={offlineScript.room} />{/if}
{/snippet}

<!-- The room's row alone: Join game's code form, or the room this phone is in. -->
{#snippet roomPart()}
	{#key roomRow}
		<PlayerRoom
			initialCode={join ? (join.code ?? null) : undefined}
			onCode={join ? openRoom : undefined}
			onVoting={(v) => (voting = v)}
			onRoom={(room) => (joinedRoom = room)}
			onSeatToPick={seatToPick}
			selectSeat={tab === 'grim' ? undefined : () => (tab = 'grim')}
		/>
	{/key}
{/snippet}

<!-- The same screen the Storyteller's player view shows (PlayerScreen): the game screen in a
     room or a Local game, the script's page of tabs otherwise. In a room, the table's own
     column of the Players breakdown is picked for the player (Trevor, 2026-10-26: "so players
     don't have to think"). -->
{#snippet screen(game: boolean)}
	{#if script}
		{#key localGeneration}{#await playerScreen}<p class="muted">
					{t('player.loading')}
				</p>{:then { default: PlayerScreen }}<PlayerScreen
					{script}
					players={localSeatsShown
						? dealtSeats(localSeatsShown).dealt || undefined
						: inRoom === lastRoom()
							? roomTable.players
							: undefined}
					travellers={localSeatsShown ? travellersInPlay(localSeatsShown) : roomTable.travellers}
					rules={roomTable.rules}
					ruleCharacters={roomTable.ruleCharacters}
					notesKey={key}
					{game}
					status={game ? room : undefined}
					{night}
					actions={game ? gameActions : undefined}
					session={game ? gameSession : undefined}
					notice={game && held.player ? notices : undefined}
					history={game ? townHistory : undefined}
					bind:tab
				/>{/await}{/key}
	{/if}
{/snippet}

<!-- The game screen's toolbar buttons: Message, Print and Share (PlayerScriptActions). -->
{#snippet gameActions()}
	<PlayerScriptActions
		{script}
		{version}
		share={shareable}
		room={inRoom}
		joined={joinedRoom}
		rules={roomTable.rules}
		game
	/>
{/snippet}

<!-- How was the game, once it ends (Trevor, 2026-12-23), and a slow game whose Storyteller is away. -->
{#snippet notices()}{#if held.player}<RateCard player={held.player} /><StandInCard
			player={held.player}
		/>{#if held.player.view?.followers === false}{#await import('#lib/features/room/FollowersCard.svelte') then { default: FollowersCard }}<FollowersCard
					player={held.player}
				/>{/await}{/if}{/if}{/snippet}

<!-- More's Session: a Local game's New game, and leaving the game, which asks first
     (LeaveGuard), as leaving from the drawer does. -->
{#snippet gameSession()}
	<ActionList title={t('room.pane.game')}>
		{#if localGame}<ActionRow
				icon="reset"
				label={t('player.local.newGame')}
				data-testid="local-new-game"
				onclick={() => (newGameOpen = true)}
			/>{/if}
		<!-- The game is over and people gather in the Room for the next one. -->
		{#if callRoom?.view?.lobby?.open}<ActionRow
				icon="room"
				label={t('room.session.back')}
				onclick={() => leaveWithoutAsking(toRoom)}
			/>{/if}
		{#if joinedRoom}<SwitchPlace code={joinedRoom} row />{/if}
		<ActionRow
			icon="leave"
			label={t('player.leaveGame')}
			data-testid="leave-game"
			onclick={() => void goto(resolve('/'))}
		/>
	</ActionList>
{/snippet}
<!-- The one room row, waiting here (hidden) only until a slot above takes it. -->
<!-- Not while the script failed to load: that page has no room row. -->
<div class="room-parking" hidden bind:this={rowParking}>
	{#if gameScreen || !error}<div class="room-row" bind:this={rowHeld}>
			{@render roomPart()}
		</div>{/if}
</div>
<JoinAsk player={callRoom} />
{#if callRoom && asksNeeds}
	{#await import('#lib/features/room/NeedsAsk.svelte') then { default: NeedsAsk }}<NeedsAsk
			code={callRoom?.code ?? ''}
			needs={callRoom?.view?.needs}
			files={callRoom?.ownFiles}
			art={callRoom?.view?.art}
		/>{/await}
{/if}
{#if gameCall.call}<CallAudio call={gameCall.call} /><TalkAskCard call={gameCall.call} /><RecordYou
		call={gameCall.call}
	/><StreamedYou call={gameCall.call} />{/if}
<CallSetup {gameCall} />

<!-- Overlays go beside the Page, not inside it. -->
<!-- Leaving the script asks first (Trevor, 2026-10-19), but a room's link, a typed code and a
     reload stay here: everything is already saved on the device. -->
<LeaveGuard
	when={!!script}
	title={t('player.leaveTitle')}
	body={t('player.leaveBody')}
	card={leaveCard}
	within={(url) =>
		url.pathname === resolve('/play') ||
		url.pathname.startsWith(resolve('/join-game')) ||
		url.pathname.startsWith('/join/')}
	unload={false}
	onLeft={() => {
		const view = held.player?.view;
		if (view?.gameId && !view.ended) noteMoment('left-early');
	}}
/>
<ConfirmDialog
	bind:open={newGameOpen}
	title={t('player.local.newGameTitle')}
	description={t('player.local.newGameBody')}
	danger
	onConfirm={() => void startNewLocalGame()}
>
	<Toggle
		label={t('modes.newGame.keepSeats')}
		checked={keepLocalSeats && localKeepable}
		disabled={!localKeepable}
		onChange={(on) => (keepLocalSeats = on)}
	/>
</ConfirmDialog>
<LazyDialog
	load={() => import('#lib/features/scripts/ScriptCheckDialog.svelte')}
	bind:open={checkOpen}
	play
	result={checking}
	source={checkingSource}
	onconfirm={(script, source) => void useScript(script, source)}
/>

<style>
	/* The room's row takes no box of its own: its parts sit where a slot is, as they did when
	   rendered there. */
	.room-slot,
	.room-row {
		display: contents;
	}
	.choose {
		display: grid;
		gap: var(--space-2);
		max-width: var(--measure);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.choose li {
		display: grid;
		gap: var(--space-2);
	}
	.choose :global(a),
	.choose :global(button) {
		width: 100%;
	}
	.muted {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
	/* The game screen fills the window, as the Storyteller's board does. */
	.game-screen {
		display: flex;
		flex-direction: column;
		min-height: var(--screen-height);
	}
</style>
