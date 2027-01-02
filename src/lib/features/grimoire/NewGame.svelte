<script lang="ts">
	import { gameHostBy } from '#lib/features/modes/game-host.ts';
	import { onMount, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { toScript, type LoadedScript } from '#lib/core/data/index.ts';
	import {
		QUICK_PLAY_ID,
		quickPlayScript,
		restoreScripts
	} from '#lib/features/scripts/current-script.svelte.ts';
	import { loadOfficialData, officialData } from '#lib/features/characters/game-data.svelte.ts';
	import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
	import { useGameWords } from '#lib/features/reference/game-words.svelte.ts';
	import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
	import { MIN_PLAYERS } from '#lib/core/engine/index.ts';
	import { scriptMaxPlayers } from '#lib/core/rules/setup/teensyville.ts';
	import { gameStore } from '#lib/features/game/game-store.ts';
	import { OpenGame } from '#lib/features/game/session.svelte.ts';
	import { storytellerName } from '#lib/features/game/storyteller-name.svelte.ts';
	import CreateGame from '#lib/features/modes/CreateGame.svelte';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import GameModesPanel from '#lib/features/modes/GameModesPanel.svelte';
	import { setupHref, startInMode } from '#lib/features/modes/start.ts';
	import { NO_RESTRICTIONS, STANDARD, type StackedPick } from '#lib/core/modes/index.ts';
	import type { ImportedForGame } from '#lib/features/scripts/imported.ts';
	import ScriptPicker from '#lib/features/modes/ScriptPicker.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Panel from '#lib/ui/layout/Panel.svelte';
	import {
		loadScriptChoice,
		stillHere,
		scriptChoiceSource,
		type ScriptChoice
	} from '#lib/features/modes/script-choices.svelte.ts';
	import {
		setCreateSlot,
		useCreateSlot,
		type CreateAction
	} from '#lib/features/modes/create-game.ts';
	import GameAbout from '#lib/features/modes/GameAbout.svelte';
	import { everyGame } from '#lib/features/modes/game-finding.ts';
	import GameList from '#lib/features/modes/GameList.svelte';
	import GamePage from '#lib/features/modes/GamePage.svelte';
	import { tabIn, type GameTab } from '#lib/features/modes/game-tab.ts';
	import { listedItem } from '#lib/features/modes/game-pictures.svelte.ts';
	import GameTabPanel from '#lib/features/modes/GameTabPanel.svelte';
	import NewGameFoot from '#lib/features/modes/NewGameFoot.svelte';
	import { workshopList } from '#lib/features/workshop/workshop-list.svelte.ts';
	import ListAndPane from '#lib/ui/layout/ListAndPane.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { holdChoosing } from '#lib/features/room/choosing.ts';
	import { takeVotePick, type VotePick } from '#lib/features/room/vote-pick.ts';
	import { forgetChoices, restoreChoices } from '#lib/features/modes/kept-choices.ts';
	import {
		openedByBack,
		readDraft,
		saveDraft,
		skipDropped
	} from '#lib/features/modes/new-game-draft.ts';
	import {
		clearNextGame,
		lastGameSeats,
		readNextGame,
		sameName,
		setNextGame,
		withoutName,
		withoutNames,
		type NextGame
	} from '#lib/features/game/next-game.ts';
	import { isSideGame } from '#lib/features/game/side-games.ts';
	import type { LocalTown } from '#lib/core/town/local-town.ts';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { rooms } from '#lib/features/board/device-notes.ts';
	import type { Room } from '#lib/ui/seating/rooms.ts';
	import RoomPick from '#lib/features/room-map/RoomPick.svelte';
	import NewGamePace from '#lib/features/game-settings/NewGamePace.svelte';
	import { findMode } from '#lib/features/modes/custom-modes.svelte.ts';
	import NewGamePublic from '#lib/features/public-games/NewGamePublic.svelte';
	import { openScheduled, takeScheduledHash } from '#lib/features/schedule/scheduled-open.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import {
		firstChoiceOf,
		gameOfChoice,
		playedAs,
		gameFile,
		gameOptions,
		gameVersions,
		isScriptless,
		ownGameIdOf,
		carriedGame,
		ownGameValue,
		FIRST_AUTHORS,
		FIRST_CHOICE,
		mainScript,
		namedGame
	} from '#lib/features/modes/game-choice.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import {
		chooseVersion,
		chosenVersion,
		downloadedGame,
		heldVersions,
		workshopVersions,
		type VersionOption
	} from '#lib/features/workshop/game-versions.ts';
	import { tableGame } from '#lib/features/modes/table-games.ts';
	import TableGameCreate from '#lib/features/modes/TableGameCreate.svelte';

	interface Props {
		/** In a sheet over the board (Game info's New game): the seat count of the game it
		 *  replaces (next-game.ts). The layout, script preview included, is the same. */
		compact?: boolean;
		/** Chosen in the Room (features/lobby), over the people in it. */
		gathered?: {
			/** The people to seat, in order; none keeps the last game's seats. */
			names: (appRuns: boolean) => string[] | undefined;
			/** Everyone here has their own device. */
			devices: boolean;
			/** How many are here, for the games they are too few to play; 0 when it can't be known. */
			people: number;
			/**
			 * Whether the game can start with `runs` running it. One a person runs needs this device
			 * to be the Storyteller's (Trevor, 2026-12-22: Clocktower "could not be run by an
			 * automatic storyteller"): the Room asks, then calls `go`.
			 */
			ready: (runs: 'storyteller' | 'app', go: () => void) => boolean;
		};
	}
	let { compact = false, gathered }: Props = $props();
	// The Room does so itself, whether or not New game is open over it.
	if (untrack(() => !gathered)) skipDropped();

	/** Whether the vote played a script, which New game keeps over its draft. */
	function votedScript(voted: VotePick | undefined): boolean {
		return voted?.subject === 'script' || (voted?.subject === 'choice' && !!voted.script);
	}

	/** The game the vote named (Trevor, 2026-12-17: the room votes on the game too). */
	function votedGame(voted: VotePick | undefined): string | undefined {
		return voted?.subject === 'choice' || voted?.subject === 'rules' ? voted.game : undefined;
	}

	/** What the Storyteller played from the room vote, over what New game showed. */
	export function applyVote(voted: VotePick | undefined): void {
		if (voted?.subject === 'mode') modeId = voted.id;
		if (voted?.subject === 'rules') ruleIds = voted.ids;
		if (voted?.subject === 'script') edition = voted.id;
		if (voted?.subject === 'choice') {
			if (voted.script) edition = voted.script as ScriptChoice;
			if (voted.mode) modeId = voted.mode;
			if (voted.rules.length) ruleIds = voted.rules;
		}
		// What won is what a phone shows, not the list.
		if (voted) openGame();
		const named = votedGame(voted);
		// A game with no script named starts on its first script, as picking it on New game does.
		if (named) chooseGame(named);
		else if (votedScript(voted)) game = gameOfChoice(edition);
	}

	/**
	 * New game (its own screen, Trevor 2026-10-16): the script. The player count is Character
	 * selection's, beside the bag (Trevor, 2026-10-28: on both it was duplicative).
	 */
	onMount(() => {
		void restoreScripts();
		void loadOfficialData();
		// Each game's picture is its Workshop page's.
		void workshopList.load();
		// From a game, its seat count; Play on the Search page chooses that script.
		const carried = compact ? readNextGame()?.names.length : undefined;
		// New game's own screen offers the last game's seats (Trevor, 2026-12-13).
		if (compact) carriedNames = readNextGame()?.names;
		else void findLastSeats();
		const list = rooms.read();
		roomOptions = list.rooms;
		roomId = rooms.chosen()?.id ?? null;
		// A scheduled game's host pressed Open the game (plan M117): its room opens now, so
		// everyone going can join while the game is chosen.
		const scheduled = compact ? undefined : takeScheduledHash();
		if (scheduled) openScheduled(scheduled);
		// Played from the room vote's screen (Trevor, 2026-10-26), over what Back put back.
		const voted = takeVotePick();
		// What was chosen for a game Back dropped waits only for New game opened by it.
		const back = openedByBack();
		if (!back) forgetChoices();
		let drafted: string | undefined;
		applyVote(voted);
		if (carried) players = carried;
		// A script or game the vote played, even over a carried game (seat count only), is kept.
		else if (!votedScript(voted) && !votedGame(voted)) {
			if (quickPlayScript.takeRequest()) [edition, opened] = [`recent:${QUICK_PLAY_ID}`, true];
			// Back from the start flow puts New game back as it was (Trevor, 2026-10-23).
			else if (back) {
				opened = true;
				const draft = readDraft();
				if (draft.edition && stillHere(draft.edition)) edition = draft.edition as ScriptChoice;
				if (draft.players) players = draft.players;
				// Chosen as its line in the list is, so it starts on a script of its own.
				if (draft.game && (tableGame(draft.game) || stillHere(draft.game))) {
					drafted = draft.game;
					chooseGame(drafted);
				}
				// The players seated in the game Back dropped, offered by Keep seats as its last.
				if (draft.names?.some(Boolean))
					droppedSeats = { drop: false, names: draft.names.map((n) => n ?? undefined), at: 0 };
			}
		}
		game = votedGame(voted) ?? drafted ?? gameOfChoice(edition);
		// The room's phones see the Storyteller choosing the next script (plan R1).
		return holdChoosing();
	});
	let modeId = $state(STANDARD.id);
	/** The special rules chosen; the room vote's own when it played them (Trevor, 2026-10-26). */
	let ruleIds = $state<string[]>([]);
	/** `own:<game>:<script>`, `recent:<scriptId>` or `profile:<id>` (script-choices.svelte.ts). */
	let edition = $state<ScriptChoice>(mainScript());
	/**
	 * The game, first, above Host (Trevor, 2026-12-17: picked "New Game drop-down first", in
	 * the first row): one of the bundled games, whose collections the script picker then lists,
	 * or a game played on its own screen, which has its own setup in place of the script and
	 * game mode.
	 */
	let game = $state(FIRST_CHOICE);
	/** The game played on its own screen that is picked; none for a game with a board. */
	const table = $derived(tableGame(game));
	/** What the list is narrowed to. */
	let finding = $state(everyGame());
	/** The list and the game's page fit side by side; where not, one shows at a time. */
	let wide = $state(false);
	/** The game's page is open where only one fits. */
	let opened = $state(false);
	let tab = $state<GameTab>('about');
	/** A script's tabs stay chosen from one game with a script to another, to compare them. */
	const shownTab = $derived<GameTab>(table && tab !== 'settings' ? 'about' : tab);
	/** Opens the chosen game's page, on what it is. */
	function openGame() {
		if (!opened && !wide) tab = 'about';
		opened = true;
	}
	/** From the list, or a game like the one shown. */
	function showGame(next: string) {
		chooseGame(next);
		openGame();
	}
	// In a dialog, its foot has Create game and Room vote; on this screen's own page, this does.
	const inDialog = !!useCreateSlot();
	let create = $state.raw<CreateAction>();
	if (!inDialog) setCreateSlot((action) => (create = action));
	$effect(() => {
		const asked = inDialog ? undefined : tabIn(page.url.hash);
		if (asked) [tab, opened] = [asked, true];
	});
	const gameName = $derived(gameOptions().find((o) => o.value === game)?.label ?? game);
	/** A game downloaded from the Workshop: its item and the version this device holds. */
	const workshopGame = $derived.by(() => {
		const ref = ownGameIdOf(game);
		return ref === undefined ? undefined : downloadedGame(ref);
	});
	/** The versions the Workshop still keeps, once it answers. */
	let fetchedVersions = $state<VersionOption[] | undefined>();
	$effect(() => {
		const item = workshopGame;
		fetchedVersions = undefined;
		if (!item) return;
		let live = true;
		void workshopVersions(item.id, item.version).then((options) => {
			if (live) fetchedVersions = options;
		});
		return () => {
			live = false;
		};
	});
	const versions = $derived(
		workshopGame ? (fetchedVersions ?? heldVersions(workshopGame.version)) : gameVersions(game)
	);
	const versionValue = $derived(
		workshopGame ? chosenVersion(workshopGame.id, workshopGame.version) : versions[0]?.value
	);
	async function pickVersion(value: string) {
		if (!workshopGame) return;
		try {
			await chooseVersion(workshopGame.id, workshopGame.version, value);
		} catch (e) {
			toast(t('workshop.downloadFailed'), errorMessage(e));
		}
	}
	/** A game made in the Game designer: whatever script is chosen plays it, carrying it whole. */
	const ownGame = $derived(carriedGame(game));
	const playing = (loaded: LoadedScript): LoadedScript => playedAs(loaded, ownGame);
	function chooseGame(next: string) {
		game = next;
		if (isScriptless(next) || gameOfChoice(edition) === next) return;
		const first = firstChoiceOf(next);
		if (first) edition = first;
		// Another game's own script is no script of this one: one with none lists the first game's.
		else if (namedGame(edition) !== undefined) edition = mainScript();
	}
	/** Chooses a script; one made for a game in the Library brings that game with it. */
	function pickScript(next: ScriptChoice) {
		edition = next;
		// One that names no game plays the game chosen, as the first game's do for one without any.
		const lent = next.startsWith(FIRST_CHOICE) && firstChoiceOf(game) === undefined;
		if (!lent) game = namedGame(next) ?? game;
	}
	/** Plays what was imported here: a game, or a script on Standard's own picker. */
	function imported(added: ImportedForGame) {
		if (added.kind === 'game') chooseGame(ownGameValue(added.id));
		else if (added.kind === 'script') pickScript(added.choice);
	}
	/** The seats the game starts with: the game it replaces, or 8 until Character selection. */
	let players = $state<number | undefined>();
	let starting = $state(false);
	/**
	 * Who runs the game, above Game mode (Trevor, 2026-11-06). Local is a game with no
	 * Storyteller in the app (plan M55): the script opens on the player screen's Grim tab,
	 * where each phone keeps its own town. The screen is the same for both ("There is no
	 * difference between setup for a storyteller or player on the first screen"); only where
	 * Create game goes changes.
	 */
	let pickedHost = $state<'storyteller' | 'local' | 'app'>('storyteller');
	/**
	 * The game the chosen script plays: only a game that needs no Storyteller can have the app
	 * run it (Host: The app, Trevor 2026-12-17).
	 */
	const chosenScript = $derived.by(() => {
		const data = officialData.current;
		if (!data) return undefined;
		try {
			return playing(loadScriptChoice(edition, data));
		} catch {
			return undefined;
		}
	});
	const chosenGame = $derived(chosenScript && rulesetOf(chosenScript));
	const hostBy = $derived(gameHostBy(chosenGame));
	/**
	 * The Host in use: the one picked, or the one the chosen game needs instead (Trevor,
	 * 2026-12-22: who can run it is "a choice per game"). The pick comes back with a game it suits.
	 */
	const host = $derived(
		pickedHost === 'app' && hostBy === 'person'
			? 'storyteller'
			: pickedHost === 'storyteller' && hostBy === 'app'
				? 'app'
				: pickedHost
	);
	/** What the game says of itself in its file, and who its Workshop page says made it. */
	const file = $derived(gameFile(game));
	const authors = $derived(file?.authors ?? (game === FIRST_CHOICE ? FIRST_AUTHORS : []));
	const author = $derived(authors.map((each) => each.title).join(', ') || listedItem(game)?.author);
	// The script preview says the chosen game's own words (Villagers, not Townsfolk).
	useGameWords(() => chosenGame);
	/** New game's Public games section: not where a room is open, in the Room or over a board. */
	let publicSection = $state<NewGamePublic>();
	let pace = $state<NewGamePace>();

	/**
	 * Keep seats (Trevor, 2026-12-13: "allow storytellers to retain user seats in case ppl don't
	 * move", option A): the next game starts with the last one's seats and names, so phones sit
	 * where they sat. Over a game's board that is the game it replaces; on this screen, the
	 * Storyteller's last game here, or the last Local town for Local. On until turned
	 * off; with no named seat to keep it stays in place, off and disabled.
	 */
	let keepSeats = $state(true);
	/** As many names as fit beside the switch on a phone; the rest are counted. */
	const KEPT_SHOWN = 2;
	/** The Storyteller's last game's seats, on this screen. */
	let foundSeats = $state.raw<NextGame>();
	/** Those of the game Back dropped before it began, which come first. */
	let droppedSeats = $state.raw<NextGame>();
	const lastSeats = $derived(droppedSeats ?? foundSeats);
	/** The last Local town, on this screen. */
	let lastTown = $state.raw<LocalTown>();
	/** Over a game's board, the names of the game it replaces. */
	let carriedNames = $state.raw<(string | undefined)[]>();
	/** The game on its own screen whose last players this device has, once its store says so. */
	let tableNamed = $state.raw<{ id: string; names: readonly string[] }>();
	/**
	 * Reads everything each time, as canRoom does: the cards mount again when the picked game goes
	 * to or from its own screen, and Svelte 5.57 misses what a derived first reads while they do.
	 */
	const keptNames = $derived.by(() => {
		const from = {
			table: tableNamed?.id === table?.id ? tableNamed?.names : undefined,
			board: carriedNames,
			local: lastTown?.seats.map((s) => s.name),
			storyteller: lastSeats?.names
		};
		const local = host === 'local';
		const names = from[table ? 'table' : compact ? 'board' : local ? 'local' : 'storyteller'];
		// Whoever runs the game has no seat in it, even if they played in the last one.
		const runs = !table && host === 'storyteller' ? storytellerName.current : '';
		return (names ?? []).filter((name): name is string => !!name && !sameName(name, runs));
	});
	const canKeep = $derived(keptNames.length > 0);
	/** Chosen in the Room, its people take the seats (carrySeats), so no last names come along. */
	const roomSeats = $derived(
		!table && host !== 'local' && !!gathered?.names(host === 'app')?.length
	);
	$effect(() => {
		const picked = table;
		void picked?.seats?.().then(
			(seats) => {
				if (table === picked) tableNamed = { id: picked.id, names: [...seats.lastPlayers()] };
			},
			(e: unknown) => reportError(e, { area: 'grimoire', notify: false })
		);
	});
	const seatsKept = $derived(keepSeats && canKeep);

	/**
	 * Room (Trevor, 2026-12-19: several rooms): the new game starts in the room picked here,
	 * its seat spots and blockers, with each kept player back in their place, or in none.
	 * Picking one makes it the room offered first next time. Local has no room map, nor
	 * has a game on its own screen, so there it stays in place, None and disabled, as it does
	 * with no room built.
	 */
	let roomOptions = $state.raw<readonly Room[]>([]);
	let roomId = $state<string | null>(null);
	const canRoom = $derived([!table, roomOptions.length > 0, host !== 'local'].every(Boolean));
	const room = $derived<string | false>((canRoom && roomId) || false);
	function pickRoom(id: string | null) {
		roomId = id;
		rooms.choose(id);
	}

	/**
	 * Why each switch is off when it can't be used, beside it (Trevor, 2026-12-22, option B, after
	 * a tester asked "unusable toggles?"); none while it can be.
	 */
	const seatsOff = $derived.by(() => {
		if (canKeep) return undefined;
		if (table && !table.seats) return t('modes.newGame.notYet');
		return t(compact ? 'modes.newGame.noNames' : 'modes.newGame.noLastGame');
	});
	const publicOff = $derived.by(() => {
		if (table) return t('modes.newGame.notYet');
		return host === 'local' ? t('modes.newGame.oneDevice') : undefined;
	});

	const paceOff = $derived.by(() => {
		if (table) return t('modes.newGame.notYet');
		if (host === 'local') return t('modes.newGame.oneDevice');
		return findMode(modeId)?.setup.towns ? t('modes.pace.towns') : undefined;
	});

	async function findLastSeats() {
		try {
			// The player's notes and reminders come with it, so it isn't part of opening this screen.
			const { lastLocalTown } = await import('#lib/features/player/local-town.svelte.ts');
			lastTown = lastLocalTown();
			foundSeats = await lastGameSeats(gameStore(), isSideGame);
		} catch (e) {
			reportError(e, { area: 'grimoire', notify: false });
		}
	}

	const kept = (seats: NextGame) =>
		host === 'storyteller' ? withoutName(seats, storytellerName.current) : seats;
	/** The players for the game about to be created, as Keep seats says. */
	function carrySeats(): number | undefined {
		if (compact) {
			const next = readNextGame();
			if (next) setNextGame(seatsKept ? kept(next) : withoutNames(next));
			return undefined;
		}
		const here = gathered?.names(host === 'app');
		if (here?.length) {
			setNextGame({ drop: false, names: here, at: Date.now() });
			return Math.max(MIN_PLAYERS, here.length);
		}
		if (!seatsKept || !lastSeats) return undefined;
		setNextGame(kept(lastSeats));
		return lastSeats.names.length;
	}
	/** Each choice with the line that says when to use it, under Host and in its list. */
	const hostOptions = $derived([
		{
			value: 'storyteller' as const,
			label: t('player.local.storyteller'),
			disabled: hostBy === 'app',
			description: t('player.local.storytellerHint')
		},
		{
			value: 'local' as const,
			label: t('player.local.local'),
			description: t('player.local.localHint')
		},
		{
			value: 'app' as const,
			label: t('narrator.hostApp'),
			// Listed either way, so the list keeps its place whichever game is chosen.
			disabled: hostBy === 'person',
			description:
				hostBy === 'person' && chosenGame
					? t('narrator.hostAppNeedsGame', { game: chosenGame.name })
					: t('narrator.hostAppHint')
		}
	]);

	async function startPlayersOnly(choice: ScriptChoice = edition) {
		starting = true;
		saveDraft({ game, edition, players });
		try {
			const loaded = playing(loadScriptChoice(choice, await loadOfficialData()));
			const { openPlayersOnly } = await import('#lib/features/player/open-players-only.ts');
			await openPlayersOnly(loaded, scriptChoiceSource(choice), {
				fresh: true,
				...(seatsKept && lastTown ? { keepSeats: lastTown } : {})
			});
		} catch (e) {
			reportError(e, { area: 'grimoire' });
		} finally {
			starting = false;
		}
	}

	/** Create game, standard or a mode's: whether it may start now with `count` players. */
	function mayStart(count: number, go: () => void): boolean {
		if (gathered && host !== 'local' && !gathered.ready(host, go)) return false;
		if (publicSection && !publicSection.start(count)) return false;
		// A mode's game takes the people in the Room too; a standard one does as it starts.
		if ((gathered || droppedSeats) && host !== 'local' && modeId !== STANDARD.id) carrySeats();
		return true;
	}

	async function start(
		rules: readonly StackedPick[],
		asPlayed: (script: LoadedScript) => LoadedScript
	) {
		starting = true;
		saveDraft({ edition, players });
		try {
			const data = await loadOfficialData();
			const loaded = asPlayed(playing(loadScriptChoice(edition, data)));
			// The kept seats, else the default 8, or fewer for a script made for fewer
			// (Teensyville: 6).
			const count =
				carrySeats() ?? players ?? Math.min(8, scriptMaxPlayers(loaded.characters) ?? 8);
			const storyteller = storytellerName.current;
			if (rules.length) {
				// Special rules on a Standard game: kept beside the game, as a mode's are.
				const open = await startInMode({
					modeId: STANDARD.id,
					rules,
					restrictions: NO_RESTRICTIONS,
					data,
					loaded,
					create: (s) =>
						OpenGame.create(data, s, count, undefined, undefined, storyteller, { room })
				});
				saveDraft({ gameIds: [open.game.gameId] });
				await restoreChoices([open]);
				await pace?.start(open.game.gameId);
				await goto(setupHref(open.game.gameId));
				return;
			}
			const open = await OpenGame.create(
				data,
				toScript(loaded),
				count,
				undefined,
				undefined,
				storyteller,
				{ room }
			);
			saveDraft({ gameIds: [open.game.gameId] });
			await restoreChoices([open]);
			// The app runs it: its board is the narrator, never the grimoire.
			if (host === 'app') gameSettings.set(open.game.gameId, { narrated: true });
			else await pace?.start(open.game.gameId);
			// On to Character selection, where Game settings opens (Trevor, 2026-10-29).
			await goto(setupHref(open.game.gameId));
		} catch (e) {
			// A carry set here is the next game's only: none is left for a later one.
			if (!compact) clearNextGame();
			reportError(e, { area: 'grimoire' });
		} finally {
			starting = false;
		}
	}
</script>

<!-- Each group of settings is one card, its heading inside (Trevor, 2026-12-17: option A,
     "Cards"; 2026-12-18: Host its own card), the same cards for every game so each gets the
     same things (Trevor, 2026-12-19: "these items on the new game screen should not disappear
     for each game"). A row a game can't do yet stays in place, off and disabled, as for Local.
     Host and Visibility aren't over a game's board: that sheet starts the Storyteller's next
     game. The Room has its own Visibility (RoomVisibility, plan M268). -->
{#snippet who()}
	{#if !compact}
		<!-- Who runs the game, a drop-down as Game mode's (Trevor, 2026-10-18: "a dropdown, not
		     buttons"), in the settings' column (Trevor, 2026-11-06). The app runs every
		     game played on its own screen, so there the choice is shown, fixed. -->
		<PageSection title={t('player.local.host')} card>
			<div class="host">
				<Select
					label={t('player.local.host')}
					hideLabel
					value={table ? 'app' : host}
					options={hostOptions}
					disabled={!!table}
					onChange={(v) => (pickedHost = v)}
				/>
				<!-- When to use each (Trevor, 2026-11-06, wording A picked 2026-11-08); its two
				     lines are kept, so nothing below moves when the choice changes. -->
				<p class="host-hint" data-testid="host-hint">
					{#if table}
						{t('modes.newGame.appRuns', { game: table.name })}
					{:else}
						{hostOptions.find((o) => o.value === host)?.description}
					{/if}
				</p>
			</div>
		</PageSection>
	{/if}
	<PageSection title={t('modes.players')} card>
		<Toggle
			label={t('modes.newGame.keepSeats')}
			checked={seatsKept}
			disabled={!canKeep}
			note={!canKeep ? seatsOff : roomSeats ? undefined : keptSeats}
			onChange={(on) => (keepSeats = on)}
		/>
		<RoomPick rooms={roomOptions} value={room || null} disabled={!canRoom} onChange={pickRoom} />
	</PageSection>
{/snippet}

{#snippet how()}
	{#if !compact}<NewGamePace bind:this={pace} ruleset={chosenGame} off={paceOff} />{/if}
	{#if !compact && !gathered}<NewGamePublic bind:this={publicSection} off={publicOff} />{/if}
{/snippet}

<!-- Whose names Keep seats brings (Trevor, 2026-12-23): a leftover name shows before the game. -->
{#snippet keptSeats()}
	<span class="kept" data-testid="kept-names">
		{#each keptNames.slice(0, KEPT_SHOWN) as name, i (i)}<PlayerBadge {name} />{/each}
		{#if keptNames.length > KEPT_SHOWN}<span class="kept-more"
				>+{keptNames.length - KEPT_SHOWN}</span
			>{/if}
	</span>
{/snippet}

{#snippet games()}
	<GameList {game} bind:finding people={gathered?.people} alone={!wide} onChoose={showGame} />
{/snippet}

<!-- The page's title is the route's (Page), or the dialog's; this is its content: the games, and
     the chosen one's page beside them (plan M272). -->
<section class:own={!inDialog}>
	<div class="both">
		<ListAndPane bind:wide open={opened} testid="new-game" list={games}>
			<!-- Kept behind a phone's list, so what is chosen on it can start from there. -->
			<div class="page" hidden={!wide && !opened}>
				<GamePage
					{game}
					name={gameName}
					{author}
					bind:tab={() => shownTab, (next) => (tab = next)}
					scripted={!table}
					onback={wide ? undefined : () => (opened = false)}
				>
					<GameTabPanel
						label={t('modes.gamePage.about')}
						shown={shownTab === 'about'}
						testid="about-tab"
					>
						<GameAbout
							{game}
							about={file?.about}
							authors={authors.filter((each) => each.url)}
							sources={file?.sources ?? []}
							ruleset={table ? undefined : chosenGame}
							script={table ? undefined : chosenScript?.name}
							{versions}
							version={versionValue}
							onVersion={pickVersion}
							onChoose={showGame}
						/>
					</GameTabPanel>
					<GameTabPanel
						label={t('modes.gamePage.settings')}
						shown={shownTab === 'settings'}
						testid="settings-tab"
					>
						<Panel first second={compact ? undefined : how}>{@render who()}</Panel>
					</GameTabPanel>
					{#if table}
						<!-- The game's own details come on its own screen (Trevor, 2026-12-18: "select
						     what game to [play], not the details yet"). -->
						<TableGameCreate
							game={table}
							keepSeats={seatsKept}
							ownDevices={gathered?.devices}
							onstart={() => saveDraft({ game, edition, fromRoom: !!gathered }, true)}
						/>
					{:else}
						<GameModesPanel
							tab={shownTab}
							script={edition}
							{game}
							standardPlayers={(!compact && seatsKept ? lastSeats?.names.length : undefined) ??
								players ??
								8}
							bind:modeId
							bind:ruleIds
							local={host === 'local' ? (choice) => void startPlayersOnly(choice) : undefined}
							{ownGame}
							beforeStart={mayStart}
							oncreated={async (gameId) => pace?.start(gameId)}
							{room}
							inRoom={!!gathered}
							onimported={imported}
						>
							{#snippet standard(use)}
								<!-- The base three, then any other script by search (Trevor, 2026-10-19). -->
								<PageSection title={t('modes.script')} card>
									<ScriptPicker
										label={t('modes.script')}
										value={edition}
										onChange={pickScript}
										{game}
										onimported={use}
										list
									/>
								</PageSection>
							{/snippet}
							{#snippet standardStart(rules, begin, asPlayed)}
								<CreateGame
									disabled={starting}
									onclick={() =>
										host === 'local'
											? void startPlayersOnly()
											: begin(() => start(rules, asPlayed))}
								/>
							{/snippet}
						</GameModesPanel>
					{/if}
				</GamePage>
			</div>
		</ListAndPane>
	</div>
	{#if !inDialog}<div class="foot"><NewGameFoot {create} /></div>{/if}
</section>

<style>
	.kept {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: var(--space-1);
		min-width: 0;
	}
	.kept-more {
		flex: none;
	}
	.host {
		display: grid;
		gap: var(--space-1);
	}
	.host-hint {
		margin: 0;
		min-height: 2lh;
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
	section {
		flex: 1;
		display: grid;
		grid-template: minmax(0, 1fr) auto / minmax(0, 1fr);
		min-height: 0;
	}
	/* In a dialog, out to its edges, its parts bringing their own room. */
	section:not(.own) {
		margin-inline: calc(-1 * var(--space-4));
		border-block: var(--card-border);
	}
	.both {
		min-height: 0;
	}
	.page {
		display: grid;
		grid-template: minmax(0, 1fr) / minmax(0, 1fr);
		min-height: 0;
	}
	.page[hidden] {
		display: none;
	}
	.foot {
		display: flex;
		padding: var(--space-2) var(--space-4);
		border-top: var(--card-border);
	}
</style>
