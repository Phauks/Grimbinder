<script lang="ts">
	import type { GameId } from '#lib/core/model/index.ts';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import { NEW_GAME_MAX_PLAYERS } from '#lib/features/setup/selection.svelte.ts';
	import { dealtRange, playerRange } from '#lib/core/data/ruleset/ports.ts';
	import { onMount, type Snippet } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import {
		fromScript,
		toScript,
		type Character,
		type GameData,
		type LoadedScript,
		type Script
	} from '#lib/core/data/index.ts';
	import { MAX_PLAYERS, MAX_SEATS, MIN_PLAYERS } from '#lib/core/engine/index.ts';
	import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
	import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
	import {
		bannedIn,
		campaignRule,
		modeCharacters,
		NO_RESTRICTIONS,
		STANDARD,
		standardFor,
		townSizes,
		withRules,
		combineRules,
		type GameMode,
		type StackedPick
	} from '#lib/core/modes/index.ts';
	import { loadOfficialData, officialData } from '#lib/features/characters/game-data.svelte.ts';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import { OpenGame } from '#lib/features/game/session.svelte.ts';
	import { currentScript, restoreScripts } from '#lib/features/scripts/current-script.svelte.ts';
	import PlayerCountSheet from '#lib/features/setup/PlayerCountSheet.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { watchRootFont } from '#lib/ui/root-font.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Columns from '#lib/ui/layout/Columns.svelte';
	import CreateGame from './CreateGame.svelte';
	import type { GameTab } from './game-tab.ts';
	import GameTabPanel from './GameTabPanel.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Panel from '#lib/ui/layout/Panel.svelte';
	import ModesAndRulesCard from './ModesAndRulesCard.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import CampaignChoice from './CampaignChoice.svelte';
	import ImportBoxLater from '#lib/features/scripts/ImportBoxLater.svelte';
	import type { ImportedForGame } from '#lib/features/scripts/imported.ts';
	import { findMode } from './custom-modes.svelte.ts';
	import DraftSettings from './DraftSettings.svelte';
	import { NEW_DRAFT, type DraftChoices } from './draft-choices.ts';
	import { findRule } from './custom-rules.svelte.ts';
	import { firstChoiceOf, mainScript, playedAs } from './game-choice.ts';
	import ModeAbout from './ModeAbout.svelte';
	import { modeFileFromHash } from './mode-share.ts';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import ModeValue from './ModeValue.svelte';
	import ScriptPicker from './ScriptPicker.svelte';
	import {
		loadLinkedScript,
		loadScriptChoice,
		firstGameScripts,
		scriptChoices,
		type ScriptChoice
	} from './script-choices.svelte.ts';
	import { campaigns } from './campaigns.ts';
	import { RulePicks } from './rule-picks.svelte.ts';
	import { continueCampaign, rulesScript, setupHref, startInMode, startTowns } from './start.ts';
	import { townGroup } from './town-groups.ts';
	import { townSetupHref } from './town-setup.ts';
	import { storytellerName } from '#lib/features/game/storyteller-name.svelte.ts';
	import { restoreChoices } from './kept-choices.ts';
	import { openedByBack, readDraft, saveDraft } from './new-game-draft.ts';
	import { sheetRules } from './sheet-rules.ts';
	import type ScriptPreview from './ScriptPreview.svelte';
	import { modeWins } from './how-to-win.ts';

	/**
	 * A game's Script tab and its Modes and rules tab on New game (Trevor, 2026-10-17: modes are
	 * their own area because they differ so much; plan M272: on tabs). Each mode shows only what it needs: a script where it plays one, a
	 * script per town where the Storyteller picks them, its own scripts where it has them, and
	 * none where it plays every character. Special rules stack on any mode, Standard too.
	 */
	interface Props {
		/** Standard's own sections, given what uses an import. */
		standard: Snippet<[(added: ImportedForGame) => void]>;
		/**
		 * Standard's Start game, given the chosen picks, the step that restates them, and the
		 * script as it is played (its own lines out while off).
		 */
		standardStart: Snippet<
			[readonly StackedPick[], (go: () => void) => void, (script: LoadedScript) => LoadedScript]
		>;
		/** A game was imported, or a script for Standard's own picker: New game plays it. */
		onimported: (added: ImportedForGame) => void;
		/** The script chosen, which stays as modes are picked and changed: `onimported` sets it. */
		script: ScriptChoice;
		/** The game in New game's Game drop-down, whose scripts a mode's own picker lists. */
		game: string;
		/** Standard's own player count, for the preview's Players breakdown. */
		standardPlayers: number;
		/**
		 * The first game mode picked, Standard when none; New game sets it when the room votes on
		 * the mode (Trevor, 2026-10-23).
		 */
		modeId?: string;
		/** The special rules chosen, in order; New game sets them when the room votes on them. */
		ruleIds?: string[];
		/** The tab of the game's page that is open; this draws two of them (GamePage). */
		tab: GameTab;
		/**
		 * A Local game (plan M55): Create game opens the mode's script on the player
		 * screen instead of the Storyteller's setup. Every setting stays (Trevor, 2026-11-06:
		 * "There is no difference between setup for a storyteller or player on the first
		 * screen"); a mode with no single script to open keeps Create game in place, but off.
		 */
		local?: (script: ScriptChoice) => void;
		/** A game made in the Game designer, picked in New game's Game drop-down: what is played. */
		ownGame?: Ruleset;
		/**
		 * Just before any game starts, given its player count: false holds the start (New game's
		 * Public games listing, until the Storyteller signs in or names it). `go` tries again.
		 */
		beforeStart?: (players: number, go: () => void) => boolean;
		/** The game was made, before its screens open; not told of several towns at once. */
		oncreated?: (gameId: GameId) => Promise<void>;
		/** The room the game starts in: a room's id, or false for None (New game's Room). */
		room?: string | false;
		/** New game is open over the Room, where Back from the game's setup returns. */
		inRoom?: boolean;
	}

	let {
		standard,
		standardStart,
		onimported,
		script,
		game,
		standardPlayers,
		modeId = $bindable(STANDARD.id),
		ruleIds = $bindable([]),
		tab,
		local,
		ownGame,
		beforeStart,
		oncreated,
		room,
		inRoom = false
	}: Props = $props();
	/**
	 * Starts the game. Modes and special rules are picked here in one dialog (Trevor, 2026-12-17:
	 * one framework, they stack); the rules can still change on Character selection (2026-10-29),
	 * where they are restated. A room vote's rules come with the game too.
	 */
	function startKeepingDraft(go: () => void) {
		const count = modeId === STANDARD.id ? standardPlayers : total;
		if (beforeStart && !beforeStart(count, () => startKeepingDraft(go))) return;
		// Kept so Back from the next step brings New game back as it is now (Trevor, 2026-10-23).
		saveDraft(
			{
				game,
				modeId,
				stackedModeIds,
				ruleIds,
				switchChoices: { ...picks.switches },
				...(picks.off ? { rulesOff: picks.off } : {}),
				banned: restrictions.banned,
				allowed: restrictions.allowed,
				...(picked !== undefined ? { modePlayers: picked } : {}),
				townScripts,
				townPlayers,
				draftChoices,
				fromRoom: inRoom,
				edition: script
			},
			true
		);
		go();
	}

	/**
	 * A shared mode link (mode-share.ts) opens Import holding its file, checked and confirmed
	 * like a pasted one. The hash is cleared so a refresh doesn't ask again.
	 */
	async function openSharedMode() {
		try {
			const file = await modeFileFromHash(location.hash);
			if (file === undefined) return;
			history.replaceState(history.state, '', location.pathname);
			importer?.open(file);
		} catch {
			history.replaceState(history.state, '', location.pathname);
			toast(t('modes.share.failed'));
		}
	}

	onMount(() => {
		void restoreScripts();
		void openSharedMode();
		if (!openedByBack()) return;
		const draft = readDraft();
		if (draft.modeId && findMode(draft.modeId)) modeId = draft.modeId;
		if (draft.stackedModeIds) stackedModeIds = draft.stackedModeIds.filter((id) => findMode(id));
		if (draft.ruleIds) ruleIds = draft.ruleIds.filter((id) => findRule(id));
		if (draft.switchChoices) picks.switches = draft.switchChoices;
		picks.off = draft.rulesOff;
		if (draft.banned || draft.allowed)
			restrictions = { banned: draft.banned ?? [], allowed: draft.allowed ?? [] };
		if (draft.modePlayers) picked = draft.modePlayers;
		if (draft.townScripts) townScripts = draft.townScripts;
		if (draft.townPlayers) townPlayers = draft.townPlayers;
		if (draft.draftChoices) draftChoices = draft.draftChoices;
	});

	/** From this wide, in rem, the script's settings and its preview fit side by side. */
	const BESIDE_REM = 42;
	const font = watchRootFont();
	let scriptWidth = $state(0);

	const storyteller = $derived(storytellerName.current);
	let importer = $state<ImportBoxLater>();
	let picking = $state(false);
	const mode = $derived<GameMode>(findMode(modeId) ?? STANDARD);
	/** The game modes picked after the first, each stacked on it like a rule. */
	let stackedModeIds = $state<string[]>([]);
	const stacked = $derived(
		stackedModeIds.flatMap((id) => (id === modeId ? [] : (findMode(id) ?? [])))
	);
	/** Every game mode picked, in order: the dialog's switches. */
	const modeIds = $derived([
		...(modeId === STANDARD.id ? [] : [modeId]),
		...stacked.map((m) => m.id)
	]);
	/**
	 * Standard's own screen unless a picked mode sets one of the parts a mode alone has (its
	 * setup sections: script, players, settings).
	 */
	const isStandard = $derived(modeIds.length === 0);
	/** The special rules on: the script's own, less those switched off, and the ones chosen here. */
	const picks = new RulePicks(() => ({
		// A campaign's next game keeps the last game's rules instead.
		scripts: continuing ? [] : previewBases,
		ruleset,
		ruleIds,
		setRuleIds: (ids) => (ruleIds = ids)
	}));
	/** What goes on top of the game's mode: the other modes picked, then the special rules. */
	const rules = $derived<StackedPick[]>([...stacked, ...picks.kept]);
	/** The mode as it plays, with the picks folded in. */
	const played = $derived(withRules(mode, rules));
	const conflicts = $derived(combineRules(mode, rules).conflicts);
	/** The picks' names on the button, Standard when there are none. */
	const pickedNames = $derived(
		[...(modeId === STANDARD.id ? [] : [mode]), ...stacked, ...picks.on]
			.map((p) => p.name)
			.join(', ') || t('modes.pickedNone')
	);
	const nameOf = (id: string) =>
		[mode, ...stacked, ...picks.on].find((p) => p.id === id)?.name ?? id;

	/**
	 * New game's game modes, picked in the dialog: the first is the game's, its settings
	 * start over when it changes.
	 */
	function pickModes(ids: string[]) {
		const lead = ids[0] ?? STANDARD.id;
		if (lead !== modeId) {
			modeId = lead;
			restrictions = NO_RESTRICTIONS;
			draftChoices = NEW_DRAFT;
			campaignId = 'new';
		}
		stackedModeIds = ids.slice(1);
	}
	/** Uses what was imported on this screen: a mode is picked, a rule turned on. */
	function use(added: ImportedForGame) {
		if (added.kind === 'mode') pickModes([...modeIds.filter((id) => id !== added.id), added.id]);
		else if (added.kind === 'rule') picks.add(added.id);
		else onimported(added);
	}
	/**
	 * Which scripts are played, and in how many towns, is the modes' alone: a special rule can't
	 * set either (`STACKING_SECTIONS`), and the script brings rules of its own.
	 */
	const modesSetup = $derived(withRules(mode, stacked).setup);
	const pool = $derived(modesSetup.pool);
	const towns = $derived(modesSetup.towns);
	let restrictions = $state(NO_RESTRICTIONS);
	let draftChoices = $state.raw<DraftChoices>(NEW_DRAFT);
	const draft = $derived(
		played.setup.assignment?.kind === 'draft' ? played.setup.assignment : undefined
	);
	/** The player count picked; none until one is, so each mode opens at its own (`opensAt`). */
	let picked = $state<number>();
	let starting = $state(false);
	let restricting = $state(false);
	let restrictPool = $state.raw<readonly Character[]>([]);

	const choices = $derived(scriptChoices());
	/** "by Author · vN" for a drop-down's line under the name, as ScriptByline words it. */
	const byline = (c: { author?: string; version?: string }) =>
		[
			c.author ? t('player.byAuthor', { author: c.author }) : undefined,
			c.version ? t('player.version', { version: c.version }) : undefined
		]
			.filter(Boolean)
			.join(' · ');

	/**
	 * A campaign mode (Flesh and Bone) asks which campaign: a new one starts from a script
	 * chosen here, an ongoing one plays one of its saved script versions, the latest unless
	 * changed (Trevor, 2026-10-18).
	 */
	const ongoing = $derived(
		campaignRule(mode) ? campaigns().filter((c) => c.modeId === mode.id) : []
	);
	let campaignId = $state('new');
	const continuing = $derived(ongoing.find((c) => c.campaignId === campaignId));
	let version = $state('');
	const versions = $derived(
		(continuing?.games ?? []).flatMap((g, i) =>
			g.script
				? [
						{
							value: String(i),
							label: `${t('modes.campaign.game', { number: i + 1 })} · ${g.script.meta?.name ?? ''}`
						}
					]
				: []
		)
	);
	const versionValue = $derived(
		versions.some((v) => v.value === version) ? version : (versions.at(-1)?.value ?? '')
	);
	/** Per-town picks, for a mode whose towns' scripts the Storyteller chooses. */
	let townScripts = $state<string[]>([]);
	/** A town's script: the one picked, else the first game's next one. */
	const townScript = (i: number): string =>
		townScripts[i] ?? firstGameScripts()[i]?.value ?? mainScript();
	const eachTown = <T,>(of: (i: number) => T): T[] =>
		Array.from({ length: towns?.count ?? 2 }, (_, i) => of(i));

	/** How the script is chosen for this mode. */
	const scriptKind = $derived(
		pool?.kind === 'all-characters'
			? 'none'
			: pool?.kind === 'per-town'
				? pool.scripts.length > 0
					? 'fixed'
					: 'per-town'
				: 'one'
	);
	// Separate towns each need a full game's players (5 to 15). One game goes up to 20, and
	// towns sharing their players up to the game's seat limit (Trevor, 2026-10-26).
	const split = $derived(towns && !towns.samePlayers ? towns.count : 1);
	// A game with no Travellers (Werewolf) starts within its own table (`ruleset` is below).
	const range = $derived.by(() => playerRange(ruleset, NEW_GAME_MAX_PLAYERS));
	const minPlayers = $derived(range.min * split);
	const maxPlayers = $derived(
		split > 1 ? MAX_PLAYERS * split : (towns?.count ?? 1) > 1 ? MAX_SEATS : range.max
	);
	/** A new game's usual 8, or fewer where the mode's own table is smaller (Teensyville: 6). */
	const opensAt = $derived.by(() => Math.min(8, dealtRange({ ...ruleset, ...played.game }).max));
	const total = $derived(Math.min(maxPlayers, Math.max(minPlayers, picked ?? opensAt)));
	/**
	 * Separate towns each set their own count, with the setup sheet once per town (Trevor,
	 * 2026-10-19: "show the player count setup twice to account for the two different
	 * towns"); they start as the total split evenly.
	 */
	let townPlayers = $state<number[]>([]);
	const sizes = $derived(
		split > 1
			? townSizes(total, split).map((even, i) =>
					Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, townPlayers[i] ?? even))
				)
			: undefined
	);
	/** Towns further apart than the mode allows: a warning, never a lock. */
	const counts = $derived(played.setup.counts);
	const uneven = $derived(
		sizes &&
			counts?.kind === 'per-town' &&
			Math.max(...sizes) - Math.min(...sizes) > counts.maxDifference
			? counts.maxDifference
			: undefined
	);
	const restrictedCount = $derived(bannedIn(played, restrictions).size);

	// ── The script preview (Trevor, 2026-10-22): always open, showing the script as the game
	// will play it, with the mode's and the special rules' changes. ──
	const data = $derived(officialData.current);
	/** A mode's own town scripts, which load from their links. */
	let fixedLoaded = $state.raw<LoadedScript[]>([]);
	$effect(() => {
		const links = pool?.kind === 'per-town' ? pool.scripts : [];
		const d = data;
		if (!d || links.length === 0) return;
		let current = true;
		Promise.all(links.map((link) => loadLinkedScript(link, d)))
			.then((loaded) => current && (fixedLoaded = loaded))
			.catch(() => current && (fixedLoaded = []));
		return () => (current = false);
	});
	/** The script the mode plays, or changes: the game's first where it plays every character. */
	const baseScript = $derived(scriptKind === 'none' ? (firstChoiceOf(game) ?? script) : script);
	const load = (choice: ScriptChoice, data: GameData) =>
		playedAs(loadScriptChoice(choice, data), ownGame);
	/** Each town's script as chosen, before the mode and rules change it. */
	const previewBases = $derived.by((): LoadedScript[] => {
		if (!data) return [];
		try {
			if (isStandard) return [load(script, data)];
			if (scriptKind === 'fixed') return fixedLoaded;
			if (scriptKind === 'per-town') return eachTown((i) => load(townScript(i), data));
			return [load(baseScript, data)];
		} catch {
			return [];
		}
	});
	/** The game played: the Game mode drop-down offers only modes for it (Trevor, 2026-12-17). */
	const ruleset = $derived(ownGame ?? rulesetOf(previewBases[0]));
	const previews = $derived.by((): LoadedScript[] => {
		if (!data) return [];
		const campaignScript: Script | undefined = continuing?.games[Number(versionValue)]?.script;
		const scripts = campaignScript
			? [campaignScript]
			: previewBases.map((loaded) =>
					rulesScript(played, toScript(picks.played(loaded)), loaded.characters, data, restrictions)
				);
		return scripts.map((s) => fromScript(s, data).script);
	});
	const wins = $derived(modeWins(mode, rules));
	/** Its code downloads beside the characters it draws, so the settings don't wait for it. */
	let Preview = $state.raw<typeof ScriptPreview>();
	onMount(() => {
		import('./ScriptPreview.svelte').then(
			(module) => (Preview = module.default),
			(e: unknown) => reportError(e, { area: 'scripts' })
		);
	});
	const previewPlayers = $derived(isStandard ? standardPlayers : (sizes?.[0] ?? total));

	async function loadScripts(data: GameData): Promise<LoadedScript[]> {
		if (pool?.kind === 'per-town' && pool.scripts.length > 0)
			return Promise.all(pool.scripts.map((link) => loadLinkedScript(link, data)));
		if (scriptKind === 'per-town') return eachTown((i) => load(townScript(i), data));
		return [load(baseScript, data)];
	}

	async function openRestricted() {
		try {
			const data = await loadOfficialData();
			const loaded = await loadScripts(data);
			const scriptCharacters = [
				...new Map(loaded.flatMap((l) => l.characters).map((c) => [c.id, c])).values()
			];
			restrictPool = modeCharacters(played, scriptCharacters, data.characters, {
				banned: [],
				allowed: [...(played.setup.restricted?.banned ?? [])]
			});
			restricting = true;
		} catch (e) {
			reportError(e, { area: 'grimoire' });
		}
	}

	async function start() {
		starting = true;
		try {
			const data = await loadOfficialData();
			const create = (s: Script, n: number) =>
				OpenGame.create(data, s, n, undefined, undefined, storyteller, { room });
			const script = continuing?.games[Number(versionValue)]?.script;
			if (continuing && script) {
				const latest = continuing.games.at(-1);
				const previous = latest ? await OpenGame.open(data, latest.gameId) : undefined;
				const open = await continueCampaign(
					{
						campaign: continuing,
						script,
						...(previous ? { latest: previous } : {}),
						create: (s) => create(s, previous?.game.seating.length ?? total)
					},
					(name, number) => t('modes.campaign.scriptName', { name, number })
				);
				await oncreated?.(open.game.gameId);
				await goto(setupHref(open.game.gameId));
				return;
			}
			const loaded = await loadScripts(data);
			if (towns && towns.count > 1) {
				const made: OpenGame[] = [];
				const groupId = await startTowns({
					modeId,
					rules,
					restrictions,
					data,
					scripts: loaded.map(picks.played),
					sizes: sizes ?? Array.from({ length: towns.count }, () => total),
					create: async (s, n) => {
						const open = await create(s, n);
						made.push(open);
						return open;
					}
				});
				saveDraft({ gameIds: made.map((open) => open.game.gameId) });
				await restoreChoices(made);
				// Straight into town 1's setup; each bag built opens the next (Trevor, 2026-10-18).
				const group = townGroup(groupId);
				if (group) await goto(townSetupHref(group, 0, sizes?.[0] ?? total));
				else await goto(resolve('/towns/[groupId]', { groupId }));
				return;
			}
			const open = await startInMode({
				modeId,
				rules,
				restrictions,
				data,
				loaded: picks.played(loaded[0]),
				...(draft
					? {
							...draftChoices,
							roleRecycling: draftChoices.roleRecycling ?? draft.recycleUnchosen,
							oneTypePerOffer: draftChoices.oneTypePerOffer ?? draft.oneTypePerOffer
						}
					: {}),
				create: (s) => create(s, total)
			});
			saveDraft({ gameIds: [open.game.gameId] });
			await restoreChoices([open]);
			await oncreated?.(open.game.gameId);
			await goto(setupHref(open.game.gameId));
		} catch (e) {
			reportError(e, { area: 'grimoire' });
		} finally {
			starting = false;
		}
	}
</script>

<!-- The script, and how it reads beside it where there is room, under it on a phone (Trevor,
	2026-10-22), each scrolling on its own. -->
<GameTabPanel
	label={t('modes.script')}
	shown={tab === 'script'}
	testid="script-tab"
	bind:width={scriptWidth}
>
	<Columns
		template="minmax(14rem, 1fr) minmax(0, 2fr)"
		on={scriptWidth >= BESIDE_REM * font.current}
		end={preview}
		endLabel={t('modes.preview')}
		endTestid="script-preview"
		endCard
	>
		<Panel first>
			{#if isStandard}
				{@render standard(use)}
			{:else if continuing}
				<!-- The campaign's saved version is its script, chosen with the campaign. -->
				<PageSection title={t('modes.script')} card>
					<p class="muted">{versions.find((v) => v.value === versionValue)?.label}</p>
				</PageSection>
			{:else}
				<PageSection title={t('modes.script')} card>
					{#if scriptKind === 'one'}
						<ScriptPicker
							label={t('modes.script')}
							value={script}
							onChange={(choice) => onimported({ kind: 'script', choice })}
							{game}
							onimported={use}
							list
						/>
					{:else if scriptKind === 'per-town'}
						{#each eachTown((i) => i) as i (i)}
							<Select
								label={t('modes.townScript', { number: i + 1 })}
								value={townScript(i)}
								options={choices.map((c) => ({
									value: c.value,
									label: c.label,
									...(c.author || c.version ? { description: byline(c) } : {})
								}))}
								onChange={(v) => (townScripts = eachTown((j) => (j === i ? v : townScript(j))))}
							/>
						{/each}
					{:else if scriptKind === 'fixed' && pool?.kind === 'per-town'}
						<dl class="fixed">
							{#each pool.scripts as link, i (link.url)}
								<dt>{t('modes.townScript', { number: i + 1 })}</dt>
								<dd><ModeValue field="script" value={link} /></dd>
							{/each}
						</dl>
					{:else}
						<p class="muted">{t('modes.everyCharacter')}</p>
					{/if}
				</PageSection>
			{/if}
		</Panel>
	</Columns>
</GameTabPanel>

<GameTabPanel label={t('modes.modesAndRules')} shown={tab === 'rules'} testid="rules-tab">
	<div class="modes">
		<Panel first>
			<ModesAndRulesCard
				names={pickedNames}
				count={modeIds.length + picks.ids.length}
				{conflicts}
				{nameOf}
				onopen={() => (picking = true)}
			>
				<!-- Every mode's About, Standard's too (Trevor, 2026-10-18): Standard names the game. -->
				<ModeAbout mode={isStandard ? standardFor(ruleset) : mode} compact />
			</ModesAndRulesCard>

			{#if !isStandard}
				<div data-testid="mode-settings">
					<PageSection title={t('modes.settings')} card>
						<CampaignChoice
							{ongoing}
							bind:campaignId
							modeName={mode.name}
							versions={continuing ? versions : undefined}
							version={versionValue}
							onVersion={(v) => (version = v)}
						/>
						{#if draft}
							<DraftSettings {draft} bind:choices={draftChoices} />
						{/if}
						<div class="setting">
							<Button variant="field" icon="restricted" onclick={openRestricted}>
								{t('modes.restrictedButton')}
								<CountBadge count={restrictedCount} />
							</Button>
							<p class="description">{t('modes.restrictedHint')}</p>
						</div>
					</PageSection>
				</div>

				<!-- The same count and setup sheet as Standard (Trevor, 2026-10-18), once per town
				when the towns have their own players. -->
				{#if sizes}
					{#each sizes as count, i (i)}
						<PlayerCountSheet
							players={count}
							min={MIN_PLAYERS}
							max={MAX_PLAYERS}
							title={t('modes.townSheet', { number: i + 1 })}
							storageKey={`setup:sheet:town-${i + 1}`}
							testid={`town-${i + 1}-player-count`}
							onChange={(n) => (townPlayers[i] = n)}
						/>
					{/each}
				{:else}
					<PlayerCountSheet
						players={total}
						min={minPlayers}
						max={maxPlayers}
						onChange={(n) => (picked = n)}
					/>
				{/if}
			{/if}
		</Panel>

		{#if sizes && !isStandard}
			<!-- The warning's line is kept, so the page doesn't move when it shows. -->
			<p
				class="warn"
				class:shown={uneven !== undefined}
				role="status"
				data-testid="town-sizes-warning"
			>
				{t('modes.townsUneven', { count: uneven ?? 0 })}
			</p>
		{/if}
	</div>
</GameTabPanel>

{#if isStandard}{@render standardStart(rules, startKeepingDraft, picks.played)}{:else}
	<CreateGame
		disabled={starting || (!!local && scriptKind !== 'one')}
		onclick={() => (local ? local(script) : startKeepingDraft(start))}
	/>
{/if}

<!-- Always open, never collapsed; it scrolls on its own beside the settings. -->
{#snippet preview()}
	<div class="preview">
		<PageSection title={t('modes.preview')} card scroll>
			{#if Preview && previews.length}
				<Preview
					scripts={previews}
					players={previewPlayers}
					{ruleset}
					rules={sheetRules(mode, rules)}
					modeWins={wins}
				/>
			{:else}
				<p class="muted" aria-busy="true">{t('scripts.details.loading')}</p>
			{/if}
		</PageSection>
	</div>
{/snippet}

<LazyDialog
	load={() => import('./SpecialRulesDialog.svelte')}
	soon
	bind:open={picking}
	{mode}
	modes={stacked}
	modePicks={{ ids: modeIds, onChange: pickModes }}
	{ruleset}
	fromScript={picks.brought}
	ruleIds={picks.ids}
	onChange={picks.pick}
	choices={picks.switches}
	onSwitch={(c) => (picks.switches = c)}
	onadd={() => importer?.open()}
/>
<ImportBoxLater
	bind:this={importer}
	guide
	onsaved={() => {
		const saved = currentScript.saved;
		if (saved) use({ kind: 'script', choice: `recent:${saved.scriptId}` });
	}}
	onadded={use}
/>
<LazyDialog
	load={() => import('./RestrictedDialog.svelte')}
	bind:open={restricting}
	{mode}
	characters={restrictPool}
	{restrictions}
	onChange={(next) => (restrictions = next)}
/>

<style>
	/* Each setting has its description under it, always there (Trevor, 2026-10-19). */
	.setting {
		display: grid;
		gap: var(--space-1);
		padding-block: var(--space-3);
		/* The thin line between settings, as SettingRow draws it; none under the heading. */
		border-top: 1px solid var(--border);
	}
	.setting:first-child {
		border-top: 0;
	}
	.description {
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
	.modes {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: var(--space-4);
	}
	/* Rows of the preview are ruled apart, as stacked rows are elsewhere (Trevor, 2026-10-22). */
	.preview :global(li.character) {
		padding-top: var(--space-2);
		border-top: 1px solid var(--border);
	}
	/* Its card is the column's own (Columns' endCard). */
	.preview {
		display: contents;
	}
	.fixed {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		gap: var(--space-1) var(--space-3);
		margin: 0;
	}
	.fixed dd {
		margin: 0;
	}
	.muted,
	.fixed dt {
		margin: 0;
		color: var(--on-surface-muted);
	}
	.warn {
		margin: 0;
		color: var(--evil-text);
		visibility: hidden;
	}
	.warn.shown {
		visibility: visible;
	}
</style>
