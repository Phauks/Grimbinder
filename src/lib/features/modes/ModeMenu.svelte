<script lang="ts">
	import { shownScriptName } from '#lib/features/scripts/shown-script.ts';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { Snippet } from 'svelte';
	import type { Game } from '#lib/core/model/index.ts';
	import {
		inPlayFor,
		STANDARD,
		withRules,
		type GameMode,
		type SpecialRule
	} from '#lib/core/modes/index.ts';
	import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
	import { setupComplete } from '#lib/core/rules/setup/bag-plan.ts';
	import * as gameClock from '#lib/core/rules/game-clock.ts';
	import { optionalRuleChoices } from '#lib/core/rules/optional-rules.ts';
	import { shownRoomCode } from '#lib/ui/streamer-mode.ts';
	import ConnectionFigures from '#lib/features/room/ConnectionFigures.svelte';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import { fromScript, scriptToJson } from '#lib/core/data/index.ts';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import { OpenGame } from '#lib/features/game/session.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { downloadJson, fileNameFor } from '#lib/ui/download.ts';
	import { campaignOf } from './campaigns.ts';
	import { findMode } from './custom-modes.svelte.ts';
	import { picksOf } from './game-mode.ts';
	import { modeOfRecord, readGameMode } from './game-mode-store.ts';
	import { seedInPlay } from './in-play.ts';
	import { scriptCharacters } from './script-characters.ts';
	import TokenNumbersDialog from './TokenNumbersDialog.svelte';
	import GameInfoSheet, { type GameInfo } from './GameInfoSheet.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import { hasSpectatorVote } from './specters.ts';
	import SpectersSheet from './SpectersSheet.svelte';
	import { townGroupOf } from './town-groups.ts';
	import { scriptVersion } from '#lib/features/player/player-script.ts';
	import { contextCharacters } from '#lib/features/characters/character-context.ts';
	import { playerCounts, ruleCharactersLine } from './players-line.ts';
	import { savedChoiceFor } from './script-choices.svelte.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import { sourcePage } from '#lib/features/scripts/saved-scripts.ts';

	/**
	 * The game's info and a game mode's own actions, on the board's script name (Trevor,
	 * 2026-10-18: one "Game modes" place for any special actions, not in the toolbar). Every
	 * game, Standard too, shows its script, author, version, Storyteller, mode and special
	 * rules (Trevor, 2026-10-19: "even in normal mode, to get the various info on the game").
	 * A mode adds its towns (picked as the towns page's Open town does), campaign, Specters
	 * vote, hidden characters or draft, and Inspect for the mode and each special rule.
	 */
	interface Props {
		game: Game;
		/** The script's name, which opens the menu; without it the menu is a sheet opened by `open` (the board's ⋯). */
		children?: Snippet;
		open?: boolean;
		/**
		 * The board's other lines, so Game info has all of them where the board can't
		 * show them (Trevor, 2026-10-23: "on mobile I can't see the join code or game time").
		 * When the game started and ended, for Game time.
		 */
		startedAt?: number;
		endedAt?: number;
		/** The night or day in play, as the corner shows it ("Setup", "Night 2", "Day 1"). */
		phase?: string;
		/** Spectators on the view-only link. */
		watcherCount?: number;
		/** Share, beside the join code; without it (a spectator's board) there is no join code. */
		onShare?: () => void;
	}

	let {
		game,
		children,
		open = $bindable(false),
		startedAt,
		endedAt,
		phase,
		watcherCount = 0,
		onShare
	}: Props = $props();
	const gameId = $derived(game.gameId);

	const group = $derived(townGroupOf(gameId));
	const record = $derived(readGameMode(gameId));
	/** The mode itself, when it isn't Standard. */
	const base = $derived.by(() => {
		const found = record ? modeOfRecord(record) : undefined;
		return found && found.id !== STANDARD.id ? found : undefined;
	});
	const rules = $derived(picksOf(game));
	/** The mode as it plays, with its rules; undefined for a Standard game with none. */
	const mode = $derived(base || rules.length ? withRules(base ?? STANDARD, rules) : undefined);
	let inspected = $state<GameMode | SpecialRule>();
	// The board's character lookup, to count the characters in play by type.
	const characters = contextCharacters();
	// The saved script the game started from: its name links its source page, and its version
	// shows when the game's own script names none (Trevor, backlog L14).
	const savedChoice = $derived(savedChoiceFor(game.script));
	const scriptPage = $derived(savedChoice?.source && sourcePage(savedChoice.source));
	const roomCode = $derived(roomHost().code);
	/** Game time ticks while the sheet is open, as the corner's does. */
	let clockNow = $state(Date.now());
	$effect(() => {
		if (!open || startedAt === undefined || endedAt !== undefined) return;
		clockNow = Date.now();
		const tick = setInterval(() => (clockNow = Date.now()), 1000);
		return () => clearInterval(tick);
	});
	const gameLength = $derived(
		startedAt === undefined
			? undefined
			: gameClock.formatGameLength(gameClock.gameLength(startedAt, clockNow, endedAt))
	);
	// Each character's optional rule, in play or not (Trevor, 2026-10-31).
	const optional = $derived.by(() => {
		const lookup = characters?.();
		if (!lookup) return { on: [], off: [] };
		const named = optionalRuleChoices(game, lookup).map((r) => ({
			...r,
			// eslint-disable-next-line grim/names-as-badges -- a Game info value is plain text, as the special rules row's names are
			name: lookup.get(r.characterId)?.name ?? r.characterId
		}));
		return {
			on: named.filter((r) => r.on).map((r) => r.name),
			off: named.filter((r) => !r.on).map((r) => r.name)
		};
	});
	const tokenLook = $derived(preferences.current.tokenAppearance);
	let numbersOpen = $state(false);
	const info = $derived<GameInfo>({
		script: shownScriptName(game.script),
		scriptPage,
		author: game.script.meta?.author,
		version: scriptVersion(undefined, game.script.meta) ?? savedChoice?.version,
		game: rulesetOf(game.script).name,
		storyteller: game.storytellerName,
		phase,
		// 0:00 until the first night, as on the board: Game phase says Setup (Trevor,
		// 2026-10-26: "game time should no longer say setup").
		gameTime: gameLength ?? (phase === t('day.setup') ? gameClock.formatGameLength(0) : undefined),
		watching: watcherCount,
		// Before a room opens it is None, and Share starts one; a spectator's board has none.
		joinCode: onShare ? (roomCode ? shownRoomCode(roomCode) : null) : undefined,
		players: playerCounts(game, characters?.()),
		// Not players, so on a line of their own (Trevor, 2026-10-20).
		ruleCharacters: ruleCharactersLine(game, characters?.()),
		rules: [
			{
				key: 'mode',
				label: t('modes.label'),
				value: (base ?? STANDARD).name,
				links: base ? [inspectLink(base)] : undefined
			},
			{ key: 'rules', label: t('modes.info.rules'), links: rules.map(inspectLink) },
			{
				key: 'optional-rules',
				label: t('modes.optionalRules'),
				value: optional.on.join(', ') || undefined,
				extra:
					optional.off.length > 0
						? t('modes.optionalRulesOff', { names: optional.off.join(', ') })
						: undefined
			}
		]
	});
	const campaign = $derived(campaignOf(gameId));
	const specters = $derived(hasSpectatorVote(game));
	const assignment = $derived(mode?.setup.assignment?.kind);
	const hidden = $derived(mode?.setup.pool?.kind === 'script-plus-hidden');
	/** The mode has buttons of its own at the foot. */
	const hasActions = $derived(
		!!group ||
			!!campaign ||
			specters ||
			hidden ||
			assignment === 'draft' ||
			assignment === 'choose-own'
	);
	let inspecting = $state(false);
	let spectating = $state(false);
	let towns = $state.raw<(OpenGame | undefined)[]>([]);

	$effect(() => {
		if (open) void loadTowns();
	});

	async function loadTowns() {
		if (!group) return;
		try {
			const data = await loadOfficialData();
			towns = await Promise.all(group.gameIds.map((id) => OpenGame.open(data, id)));
		} catch (e) {
			reportError(e, { area: 'grimoire' });
		}
	}

	function pick(town: OpenGame, i: number) {
		open = false;
		if (town.game.gameId === gameId) return;
		seedInPlay(
			town.game.gameId,
			town.game.seating.length,
			inPlayFor(findMode(group?.modeId ?? '') ?? STANDARD, i)
		);
		const id = town.game.gameId;
		void goto(
			setupComplete(town.game)
				? resolve('/game/[gameId]', { gameId: id })
				: resolve('/game/[gameId]/setup', { gameId: id })
		);
	}

	function inspect(item: GameMode | SpecialRule) {
		open = false;
		inspected = item;
		inspecting = true;
	}

	/** The mode and each rule open their whole Inspect when tapped (plan G5). */
	function inspectLink(item: GameMode | SpecialRule) {
		return {
			id: item.id,
			name: item.name,
			label: t('modes.inspect', { name: item.name }),
			onclick: () => inspect(item)
		};
	}

	/** The game's script as a file in TPI's format (Trevor, 2026-10-22, plan G3). */
	async function downloadScript() {
		try {
			const data = await loadOfficialData();
			const name = game.script.meta?.name ?? '';
			downloadJson(fileNameFor(name, 'script'), scriptToJson(fromScript(game.script, data).script));
		} catch (e) {
			reportError(e, { area: 'grimoire' });
		}
	}

	function go(path: Parameters<typeof goto>[0]) {
		open = false;
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- every caller passes a resolved path
		void goto(path);
	}
</script>

{#snippet actions()}
	{#if group}
		{#each group.gameIds as id, i (id)}
			{@const town = towns[i]}
			<Button
				variant="quiet"
				icon={id === gameId ? 'check' : undefined}
				disabled={!town}
				aria-current={id === gameId ? 'page' : undefined}
				onclick={() => town && pick(town, i)}
			>
				{t('modes.towns.townScript', {
					number: i + 1,
					script: town?.game.script.meta?.name ?? t('common.none')
				})}
			</Button>
		{/each}
		<Button
			variant="quiet"
			icon="grimoire"
			onclick={() => go(resolve('/towns/[groupId]', { groupId: group.groupId }))}
		>
			{t('modes.towns.all')}
		</Button>
	{/if}
	{#if campaign}
		<Button
			variant="quiet"
			icon="history"
			onclick={() => go(resolve('/campaigns/[campaignId]', { campaignId: campaign.campaignId }))}
		>
			{t('library.campaignOpen')}
		</Button>
	{/if}
	{#if specters}
		<Button
			variant="quiet"
			icon="vote"
			onclick={() => {
				open = false;
				spectating = true;
			}}
		>
			{t('modes.specters.menu')}
		</Button>
	{/if}
	{#if hidden}
		<!-- A gear, as it opens settings for the rules; the shuffle read as "randomise" (Trevor, 2026-10-25). -->
		<Button
			variant="quiet"
			icon="settings"
			onclick={() => go(resolve('/game/[gameId]/extras', { gameId }))}
		>
			{t('modes.extras.title')}
		</Button>
	{/if}
	{#if assignment === 'draft' || assignment === 'choose-own'}
		<Button
			variant="quiet"
			icon="bag"
			onclick={() => go(resolve('/game/[gameId]/deal', { gameId }))}
		>
			{t('modes.deal.menu')}
		</Button>
	{/if}
{/snippet}
{#snippet connection()}<ConnectionFigures ping={roomHost().roundTrip} />{/snippet}
<!-- What the numbers on the tokens mean, while Theme shows any (Trevor, 2026-12-22). -->
<GameInfoSheet
	bind:open
	{info}
	{children}
	onDownload={() => void downloadScript()}
	{onShare}
	connection={onShare && roomCode ? connection : undefined}
	onTokens={tokenLook.nightBadges ? () => (numbersOpen = true) : undefined}
	footer={hasActions ? actions : undefined}
/>
<TokenNumbersDialog
	bind:open={numbersOpen}
	characters={numbersOpen ? scriptCharacters(game.script, characters?.()) : []}
/>
{#if inspected}<LazyDialog
		load={() => import('./ModeInspectDialog.svelte')}
		bind:open={inspecting}
		mode={inspected}
	/>{/if}
{#if specters && mode}<SpectersSheet bind:open={spectating} {game} {mode} />{/if}
