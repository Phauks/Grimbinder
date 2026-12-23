<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { closestPath } from '#lib/core/modes/builder.ts';
	import {
		gamePartsOf,
		GAME_MODES,
		clashes,
		STANDARD,
		wholeGamePartsOf,
		type AnyGameFile,
		type GameMode,
		type ModeSetup,
		type SpecialRule
	} from '#lib/core/modes/index.ts';
	import { gameSource } from '#lib/core/modes/game-copy.ts';
	import { setupModifierFor } from '#lib/core/rules/setup/setup-modifiers.ts';
	import { rulesetById } from '#lib/core/data/ruleset/index.ts';
	import { partsAsPlayed } from '#lib/core/data/ruleset/read.ts';
	import { useGameWords } from '#lib/features/reference/game-words.svelte.ts';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import { customModes } from '#lib/features/modes/custom-modes.svelte.ts';
	import { builtInRules, customRules } from '#lib/features/modes/custom-rules.svelte.ts';
	import { inDesigner } from '#lib/features/modes/designed-games.ts';
	import { customGames } from '#lib/features/modes/custom-games.svelte.ts';
	import { itemTests } from '#lib/features/modes/item-tests.svelte.ts';
	import { provideBuilderGame } from './builder-game.ts';
	import ModeInspectDialog from '#lib/features/modes/ModeInspectDialog.svelte';
	import ShareModeDialog from '#lib/features/modes/ShareModeDialog.svelte';
	import { modeFileText } from '#lib/features/modes/mode-share.ts';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import { REPORT_LIMITS } from '#lib/features/reports/reports-protocol.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { modeLabel } from '#lib/features/modes/labels.ts';
	import BuilderTools from '#lib/ui/builder/BuilderTools.svelte';
	import OpenSavedDialog from '#lib/ui/builder/OpenSavedDialog.svelte';
	import { fileNameFor } from '#lib/ui/download.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import ModeFormatGuide from '#lib/features/modes/ModeFormatGuide.svelte';
	import BuilderOutput from './BuilderOutput.svelte';
	import DesignerNav from './DesignerNav.svelte';
	import ElectionFlow from './elections/ElectionFlow.svelte';
	import GameFlow from './GameFlow.svelte';
	import NightFlow from './one-night/NightFlow.svelte';
	import RoundFlow from './rounds/RoundFlow.svelte';
	import { roundOf } from './rounds/round-screens.ts';
	import { ROUND, sectionOf as roundSectionOf } from './rounds/round-sections.ts';
	import WordFlow from './word-games/WordFlow.svelte';
	import { Designer } from './designer.svelte.ts';
	import { flowNotes } from './flow-notes.ts';
	import type { PlayedWith } from './flow-pages.ts';
	import { DESIGNER_PIECES, SETUP_PARTS } from './designer-pieces.ts';
	import type { GuideAt } from './guide-at.ts';
	import { isEmptyDraft, modeDraft } from './draft.svelte.ts';
	import { animationsOn } from '#lib/ui/animations.svelte.ts';

	/**
	 * The Game designer: make a game, a game mode or a special rule without writing JSON (Trevor,
	 * 2026-10-31: "an interactive mode creator that automatically builds and updates depending
	 * upon the actual framework of the modes"; 2026-12-18: a game designer, laid out for a
	 * computer). All three are one format, and the file's parts say which it is (Trevor,
	 * 2026-11-01: "One format, auto-labelled"), so there is nothing to pick.
	 *
	 * Three columns (Trevor, 2026-12-18: "nav on the left, details next to it, and the final
	 * product on the right"): the nav moves through the editor as one page; the editor holds
	 * every piece's settings (`designer-pieces.ts`), drawn from the format guide, so a part or
	 * field added to the format shows by itself; How it plays draws the game as a flowchart, with
	 * the output (problems, summary, JSON) beside it. The file is checked as it is edited, with
	 * the checker Import uses; Save keeps it on this device, where New game and Special rules
	 * list it, and Share sends it as a link.
	 */

	let guideOpen = $state(false);
	let guideAt = $state<GuideAt>();
	const designer = new Designer((at) => {
		guideAt = at;
		guideOpen = true;
	});
	onMount(() => {
		loadOfficialData()
			.then((data) => {
				designer.known = new Set(data.characters.map((c) => c.id));
				designer.data = data;
			})
			.catch((e) => reportError(e, { area: 'modes' }));
		openFromHash();
	});

	const draft = $derived(designer.draft);
	const file = $derived(designer.file);
	const kind = $derived(designer.kind);
	const built = $derived(designer.built);
	const shownIssues = $derived(designer.shownIssues);
	const baseGame = $derived(designer.baseGame);
	/** The file Save keeps: the game, while one of its modes or rules is open. */
	const whole = $derived(designer.whole);
	const wholeBuilt = $derived(designer.wholeBuilt);
	const name = $derived(designer.wholeName || t('common.none'));
	provideBuilderGame(() => ({
		id: designer.holder ? undefined : baseGame?.id,
		cast: designer.cast
	}));
	// Its characters' types in the game's own words, as on Choose characters.
	useGameWords(() => designer.ownRuleset ?? (baseGame && rulesetById(baseGame.id)));

	/** Every piece's sections, under its heading, in the editor's order. */
	const groups = $derived(
		DESIGNER_PIECES.map((piece) => ({
			id: piece.id,
			heading: piece.heading?.(designer),
			piece,
			sections: piece.sections(designer)
		}))
	);
	/** Where the file's tests fail, outlined on How it plays (M100). */
	const failedParts = $derived(new Set(designer.failures.flatMap((f) => f.parts)));
	/** The screens of a game played a round at a time, each of them a step of How it plays. */
	const screens = $derived(designer.round && roundOf(designer.round).screens);
	/** A part by its section's name, for a game the app runs, whose parts have no other. */
	const partName = (part: string) =>
		groups.flatMap((g) => g.sections).find((s) => designer.tableKind && s.id === `game.${part}`)
			?.label ??
		screens?.find((s) => s.id === part)?.title ??
		modeLabel('part', part);
	/** How the tests went, in one line over How it plays, while the file has tests. */
	const testsLine = $derived.by(() => {
		const count = designer.tests?.tests.length ?? 0;
		if (!count) return undefined;
		const results = designer.results;
		if (!results) return { text: t('modes.tests.notRun'), failing: false };
		const first = designer.failures[0];
		if (!first)
			return { text: t('modes.tests.allPass', { total: results.length }), failing: false };
		const part = first.parts[0];
		return {
			text: part
				? t('modes.tests.failsAt', { part: partName(part), test: first.test })
				: t('modes.tests.failsTest', { test: first.test }),
			failing: true
		};
	});
	/** How the game plays, from the file's game parts over its game's. */
	const flowParts = $derived(
		partsAsPlayed(
			kind === 'game'
				? { ...designer.gameParts, ...designer.triedTogether.game }
				: designer.gameParts,
			baseGame?.parts
		)
	);
	const showPlayers = (players: number) => (designer.players = players);
	/** The game's characters, or its game's, that change how many of each type are dealt. */
	const gameCast = $derived(
		baseGame && !designer.holder && designer.data
			? gameSource(baseGame.id, designer.data).map((source) => source.character)
			: designer.cast
	);
	const countChanges = $derived(
		gameCast.flatMap((character) => {
			const modifier = setupModifierFor(character);
			return modifier?.ops.length ? [{ character, summary: modifier.summary }] : [];
		})
	);
	/** Which steps the game's modes and rules being tried change (Trevor picked B, 2026-12-22). */
	const triedNotes = $derived(
		kind === 'game' ? flowNotes(designer.tried, designer.triedTogether.conflicts) : {}
	);
	const trying = $derived(
		kind === 'game'
			? {
					text: designer.tried.map((p) => p.name).join(', ') || t('common.none'),
					warn: designer.triedTogether.conflicts.length > 0
				}
			: undefined
	);
	const changedParts = $derived(
		new Set(
			baseGame
				? Object.keys(designer.gameParts)
				: [...Object.keys(triedNotes), ...Object.keys(designer.triedTogether.game ?? {})]
		)
	);
	/** What the game plays with, for the pages of How it plays (`flow-pages.ts`). */
	const playedWith = $derived.by((): PlayedWith => {
		const setup: ModeSetup =
			kind === 'game' ? designer.triedTogether.setup : (designer.setupParts as ModeSetup);
		const own = typeof file.name === 'string' ? file.name.trim() : '';
		return {
			cast: designer.cast,
			scripts: designer.scripts.map((s) => s.name).filter(Boolean),
			rules: kind === 'game' ? designer.held.map((h) => h.name).filter(Boolean) : [own || name],
			...(kind === 'game' ? {} : { game: designer.holder ? designer.wholeName : baseGame?.name }),
			assignment: setup.assignment?.kind,
			bluffs: setup.bluffs?.count
		};
	});
	/** The step of How it plays whose page is open, kept while the output is shown. */
	let openStep = $state<string>();
	const places = $derived(new Set(groups.flatMap((g) => g.sections.map((s) => s.id))));

	/**
	 * The app's own modes and rules this file conflicts with when played together, for the same
	 * game (Trevor, 2026-12-17: they stack, and the conflicts are shown); a whole game has none,
	 * and a mode or rule inside a game is up against the game's others.
	 */
	const fileClashes = $derived.by(() => {
		const pick = built;
		if (!pick || pick.kind === 'game') return [];
		if (designer.holder)
			return clashes(
				STANDARD,
				pick,
				designer.held.flatMap((h) => h.pick ?? [])
			);
		const others = [...GAME_MODES.filter((m) => m.id !== STANDARD.id), ...builtInRules()].filter(
			(o) => o.games.some((g) => pick.games.some((h) => h.id === g.id))
		);
		return clashes(STANDARD, pick, others);
	});

	/** What it was opened from, if it is one of this device's own. */
	const savedOne = $derived<GameMode | SpecialRule | AnyGameFile | undefined>(
		draft.editing
			? (customModes.list.find((m) => m.id === draft.editing) ??
					customRules.list.find((r) => r.id === draft.editing) ??
					customGames.all.find((g) => g.id === draft.editing))
			: undefined
	);
	/** A file's text without its revision stamp, which this device's saved copies leave off. */
	const unstampedText = (m: GameMode | SpecialRule | AnyGameFile) =>
		JSON.stringify(m, (key, value: unknown) => (key === 'revision' ? undefined : value));
	const isSaved = $derived(
		!!savedOne &&
			!!wholeBuilt &&
			unstampedText(savedOne) === unstampedText(wholeBuilt) &&
			JSON.stringify(itemTests.of(savedOne.id)) === JSON.stringify(draft.tests)
	);

	let openOpen = $state(false);
	let clearOpen = $state(false);
	let deleteOpen = $state(false);
	let inspectOpen = $state(false);
	let shareOpen = $state(false);
	let replacing = $state.raw<GameMode | SpecialRule | AnyGameFile>();
	let replaceOpen = $state(false);
	/**
	 * Narrow windows show one of these at a time; wide ones show the editor always, with How it
	 * plays or the output beside it.
	 */
	let tab = $state<'settings' | 'plays' | 'output'>('settings');
	const sideTab = $derived(tab === 'output' ? 'output' : 'plays');
	let settingsEl = $state<HTMLElement>();
	/** Whether the editor is hidden behind a tab (a narrow window). */
	const editorHidden = () => !settingsEl || settingsEl.offsetParent === null;
	const scrollBehavior = (): ScrollBehavior => (animationsOn() ? 'smooth' : 'instant');

	/** The section in view, which the nav marks and How it plays outlines. */
	let current = $state<string>('details');
	/** The parts the test in view plays through, marked while the Tests piece is in view. */
	const testedParts = $derived(new Set(current === 'tests' ? designer.testedParts : []));
	const currentPart = $derived(current.startsWith('game.') ? current.slice(5) : undefined);
	/** What the flowchart of a game the app runs needs besides the game. */
	const tableFlow = $derived({
		chosen: designer.players,
		onPlayers: showPlayers,
		current: currentPart,
		tested: testedParts,
		failed: failedParts,
		lines: testsLine && [
			{
				id: 'tests',
				icon: testsLine.failing ? ('warning' as const) : ('check' as const),
				...testsLine
			}
		]
	});
	$effect(() => {
		const root = settingsEl;
		if (!root || typeof IntersectionObserver === 'undefined') return;
		// Re-observed as the pieces' sections change.
		void groups;
		const seen: Record<string, boolean> = {};
		const observer = new IntersectionObserver(
			(entries) => {
				for (const e of entries)
					seen[(e.target as HTMLElement).dataset.section ?? ''] = e.isIntersecting;
				const first = [...root.querySelectorAll<HTMLElement>('[data-section]')].find(
					(el) => seen[el.dataset.section ?? '']
				);
				if (first?.dataset.section) current = first.dataset.section;
			},
			{ rootMargin: '-10% 0px -60% 0px' }
		);
		root.querySelectorAll('[data-section]').forEach((el) => observer.observe(el));
		return () => observer.disconnect();
	});

	/** From the nav or How it plays to a section, scrolled to its top. */
	async function go(id: string) {
		if (editorHidden()) {
			tab = 'settings';
			await tick();
		}
		const el = settingsEl?.querySelector<HTMLElement>(`[data-section="${CSS.escape(id)}"]`);
		if (!el) return;
		current = id;
		el.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
		el.focus({ preventScroll: true });
	}

	/** From the flowchart of a game played a round at a time: a screen of it, or its teams. */
	function pickRound(part: string) {
		if (screens?.some((s) => s.id === part)) {
			designer.screen = part;
			part = 'round';
		}
		// Where everyone plays for themselves there are no teams, only roles or the round.
		const at = [`game.${part}`, 'game.types', ROUND].find((id) =>
			groups.some((g) => g.sections.some((s) => s.id === id))
		);
		if (at) void go(at);
	}

	const outputLabel = $derived(
		shownIssues.length
			? t('modes.builder.outputProblems', { count: shownIssues.length })
			: t('modes.builder.output')
	);

	let flashTimer: ReturnType<typeof setTimeout> | undefined;
	/**
	 * From the output to the setting it is about (Trevor, 2026-11-01: "Allow clicking the items
	 * in the right area to move to those settings fast in the left side"): the nearest setting or
	 * card holding that path, scrolled to, outlined for a moment and focused.
	 */
	async function jump(path: string) {
		if (editorHidden()) {
			tab = 'settings';
			await tick();
		}
		// A problem in one of the game's modes or rules is shown in that one.
		const within = /^modesAndRules\[(\d+)\]\.?(.*)$/.exec(path);
		if (within && !designer.holder) {
			designer.open(Number(within[1]));
			await tick();
			path = within[2];
		}
		// A setting of a round is on the screen it belongs to, picked first.
		const screen = screens?.find((s) => roundSectionOf(path) === ROUND && s.holds.test(path));
		if (screen) {
			designer.screen = screen.id;
			path = ROUND;
			await tick();
		}
		const root = settingsEl;
		if (!root) return;
		const places = [...root.querySelectorAll<HTMLElement>('[data-path]')];
		const target =
			closestPath(
				path || 'id',
				places.map((el) => el.dataset.path ?? '')
			) ?? 'id';
		const el = places.find((p) => p.dataset.path === target);
		if (!el) return;
		el.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
		el.querySelector<HTMLElement>('input, textarea, button, [role="combobox"]')?.focus({
			preventScroll: true
		});
		root.querySelectorAll('[data-flash]').forEach((f) => f.removeAttribute('data-flash'));
		el.setAttribute('data-flash', '');
		clearTimeout(flashTimer);
		flashTimer = setTimeout(() => el.removeAttribute('data-flash'), 1500);
	}

	/** Opens one of the game's modes or rules on the designer, or goes back to the game. */
	async function openHeld(at: number | undefined) {
		designer.open(at);
		await tick();
		await go(at === undefined ? 'modesAndRules' : 'details');
	}

	function save(asNew = false) {
		if (!wholeBuilt) return;
		let value: GameMode | SpecialRule | AnyGameFile = wholeBuilt;
		if (asNew) {
			const ids = new Set(
				[...customModes.list, ...customRules.list, ...customGames.all].map((m) => m.id)
			);
			let n = 2;
			while (ids.has(`${wholeBuilt.id}-${n}`)) n++;
			value = { ...wholeBuilt, id: `${wholeBuilt.id}-${n}` };
		}
		const result =
			value.kind === 'special-rule'
				? customRules.add(value, designer.known)
				: value.kind === 'game'
					? customGames.add(value, designer.known)
					: customModes.add(JSON.stringify(value), designer.known);
		if (!result.ok) {
			// They are the game's, so they are shown on it.
			designer.open(undefined);
			designer.saveIssues = result.issues;
			tab = 'output';
			return;
		}
		designer.saveIssues = [];
		// The old copy goes when the id was changed on the builder, or when it changed kind, so
		// it moves between this device's games, modes and rules.
		if (draft.editing === value.id) {
			const kept = value.kind ?? 'game-mode';
			if (kept !== 'game-mode') customModes.remove(value.id);
			if (kept !== 'special-rule') customRules.remove(value.id);
			if (kept !== 'game') customGames.remove(value.id);
		} else if (draft.editing) removeSaved(draft.editing);
		// Its tests are kept beside it (M100), as a Workshop version keeps them.
		itemTests.set(value.id, draft.tests);
		modeDraft.replace({
			file: { ...value } as Record<string, unknown>,
			editing: value.id,
			...(draft.tests === undefined ? {} : { tests: draft.tests }),
			...(draft.inside === undefined ? {} : { inside: draft.inside })
		});
	}

	function removeSaved(id: string) {
		customModes.remove(id);
		customRules.remove(id);
		customGames.remove(id);
	}

	/** Every game, mode and rule: this device's own to edit, built-in ones to start a copy from. */
	const openable = $derived<(GameMode | SpecialRule | AnyGameFile)[]>([
		...customGames.all.filter(inDesigner),
		...customModes.list,
		...customRules.list,
		...GAME_MODES,
		...builtInRules()
	]);
	const isOwn = (m: GameMode | SpecialRule | AnyGameFile) =>
		customModes.list.includes(m as GameMode) ||
		customRules.list.includes(m as SpecialRule) ||
		customGames.all.includes(m as AnyGameFile);

	function choose(m: GameMode | SpecialRule | AnyGameFile) {
		openOpen = false;
		if (isEmptyDraft(draft)) openOne(m);
		else {
			replacing = m;
			replaceOpen = true;
		}
	}
	function openOne(m: GameMode | SpecialRule | AnyGameFile) {
		const copy = JSON.parse(modeFileText(m)) as Record<string, unknown>;
		const tests = isOwn(m) ? itemTests.of(m.id) : undefined;
		if (isOwn(m))
			modeDraft.replace({ file: copy, editing: m.id, ...(tests === undefined ? {} : { tests }) });
		else modeDraft.replace({ file: { ...copy, id: `${m.id}-copy` } });
	}

	/**
	 * Ask for something the format can't say yet (Trevor, 2026-11-01: "a button on the mode
	 * creation screen that allows you to submit a bug report to add certain mode functionality").
	 * Opens the one Report form as an enhancement request, with what is on the builder as its
	 * details so the request shows what was being made; the person can leave them out.
	 */
	function requestFeature() {
		const text = isEmptyDraft(draft) ? '' : JSON.stringify(file, null, 2);
		reportDialog.show({
			kind: 'enhancement',
			title: `${t('modes.builder.heading')}: `,
			details: text && text.length <= REPORT_LIMITS.details ? text : undefined
		});
	}

	/** `/build-mode#edit=<id>` opens one of this device's own (Special rules' and New game's Edit). */
	function openFromHash() {
		const id = new URLSearchParams(location.hash.slice(1)).get('edit');
		if (!id) return;
		history.replaceState(history.state, '', location.pathname);
		const own = [...customModes.list, ...customRules.list, ...customGames.all].find(
			(m) => m.id === id
		);
		if (own && own.id !== draft.editing) choose(own);
	}
</script>

<svelte:window onhashchange={openFromHash} />

<Page title={t('modes.builder.heading')} wide>
	{#snippet actions()}
		<BuilderTools
			save={{
				ready: !!wholeBuilt,
				saved: isSaved,
				editing: !!savedOne,
				onSave: () => save(),
				onSaveNew: () => save(true)
			}}
			openLabel={t('modes.builder.open')}
			onOpen={() => (openOpen = true)}
			downloadLabel={t('modes.builder.download')}
			downloadDisabled={!wholeBuilt}
			json={wholeBuilt ?? whole}
			fileName={fileNameFor(name, 'mode')}
			jsonTitle={name}
			clearLabel={savedOne ? t('modes.builder.delete') : t('modes.builder.clear')}
			clearDisabled={!savedOne && isEmptyDraft(draft)}
			onClear={() => (savedOne ? (deleteOpen = true) : (clearOpen = true))}
			more={[
				// Shares what is saved, so the link always matches a file on this device. In ⋯,
				// so the title keeps its one row on a phone.
				{
					value: 'share',
					label: t('modes.shareFile', { name }),
					icon: 'share',
					disabled: !isSaved || savedOne?.kind === 'game',
					onSelect: () => (shareOpen = true)
				}
			]}
		/>
	{/snippet}

	<ErrorBoundary area="modes">
		<div class="designer" data-testid="mode-builder" data-tab={tab}>
			<div class="tabs">
				<Tabs
					bind:value={tab}
					label={t('modes.builder.heading')}
					tabs={[
						{ value: 'settings', label: t('modes.builder.settings') },
						{ value: 'plays', label: t('modes.designer.plays') },
						{ value: 'output', label: outputLabel }
					]}
				>
					{#snippet panel()}{/snippet}
				</Tabs>
			</div>
			<div class="cols">
				<div class="nav-col">
					{#if designer.holder}
						<div class="back">
							<Button
								variant="field"
								icon="back"
								data-testid="designer-back"
								onclick={() => openHeld(undefined)}
							>
								{t('modes.contents.backTo', { name })}
								{#if designer.issuesElsewhere > 0}
									<CountBadge count={designer.issuesElsewhere} warn />
								{/if}
							</Button>
						</div>
					{/if}
					<DesignerNav
						groups={groups.map((g) => ({ id: g.id, heading: g.heading, sections: g.sections }))}
						{current}
						onGo={go}
						problems={shownIssues.length}
						onProblems={() => (tab = 'output')}
					/>
				</div>
				<div class="settings" bind:this={settingsEl}>
					{#each groups as group (group.id)}
						{#if group.heading}
							<h2 class="group" data-testid="mode-builder-group-{group.id}">
								{group.heading}
							</h2>
						{/if}
						{#each group.sections as section (section.id)}
							<div
								class="section"
								class:code-font={section.code}
								data-section={section.id}
								tabindex="-1"
							>
								<group.piece.component {designer} {section} onOpen={openHeld} />
							</div>
						{/each}
					{/each}
				</div>
				<aside class="side" aria-label={t('modes.designer.plays')}>
					<div class="side-tabs">
						<Tabs
							bind:value={() => sideTab, (v) => (tab = v ?? 'plays')}
							label={t('modes.designer.plays')}
							tabs={[
								{ value: 'plays', label: t('modes.designer.plays') },
								{ value: 'output', label: outputLabel }
							]}
						>
							{#snippet panel()}{/snippet}
						</Tabs>
					</div>
					{#if sideTab === 'plays' && designer.tableKind?.id === 'election'}
						<ElectionFlow
							game={designer.electionParts}
							{...tableFlow}
							bind:open={openStep}
							onPick={go}
							{places}
						/>
					{:else if sideTab === 'plays' && designer.tableKind?.id === 'word'}
						<WordFlow
							game={designer.wordParts}
							{...tableFlow}
							onPick={(part) => void go(`game.${part}`)}
						/>
					{:else if sideTab === 'plays' && designer.round}
						<RoundFlow
							round={designer.round}
							screen={designer.screen}
							{...tableFlow}
							onPick={pickRound}
						/>
					{:else if sideTab === 'plays' && designer.tableKind}
						<NightFlow
							game={designer.nightParts}
							{...tableFlow}
							bind:open={openStep}
							onPick={go}
							{places}
						/>
					{:else if sideTab === 'plays'}
						<GameFlow
							parts={flowParts}
							chosen={designer.players}
							onPlayers={showPlayers}
							changes={countChanges}
							held={playedWith}
							bind:open={openStep}
							changed={changedParts}
							current={currentPart}
							onPick={go}
							{places}
							tested={testedParts}
							failed={failedParts}
							{testsLine}
							{trying}
							notes={triedNotes}
						/>
					{:else}
						<div class="code-font">
							<BuilderOutput
								{kind}
								because={[...wholeGamePartsOf(file), ...gamePartsOf(file)]}
								version={typeof file.version === 'number' ? file.version : undefined}
								{file}
								sections={SETUP_PARTS}
								issues={shownIssues}
								clashes={fileClashes}
								onJump={jump}
							>
								{#snippet actions()}
									<Button
										variant="field"
										icon="info"
										disabled={!built || built.kind === 'game'}
										onclick={() => (inspectOpen = true)}
									>
										{t('modes.builder.inspect')}
									</Button>
									<Button variant="field" icon="report" onclick={requestFeature}>
										{t('modes.builder.request')}
									</Button>
								{/snippet}
							</BuilderOutput>
						</div>
					{/if}
				</aside>
			</div>
		</div>
	</ErrorBoundary>
</Page>

<ModeFormatGuide bind:open={guideOpen} at={guideAt} />

{#if built && built.kind !== 'game'}
	<ModeInspectDialog bind:open={inspectOpen} mode={built} />
{/if}
<ShareModeDialog
	bind:open={shareOpen}
	mode={isSaved && savedOne?.kind !== 'game' ? savedOne : undefined}
/>

<OpenSavedDialog
	bind:open={openOpen}
	title={t('modes.builder.openTitle')}
	items={openable}
	key={(m) => `${m.kind ?? 'game-mode'}:${m.id}:${isOwn(m) ? 'own' : 'built-in'}`}
	onChoose={choose}
	search={{
		label: t('modes.builder.search'),
		matches: (m, words) => words.every((w) => m.name.toLocaleLowerCase().includes(w))
	}}
	testid="saved-modes"
>
	{#snippet row(m)}
		<span class="open-row">
			<span>{m.name}</span>
			<span class="muted"
				>{t(`modes.builder.makes.${m.kind ?? 'game-mode'}`)}{isOwn(m)
					? ''
					: ` · ${t('modes.builder.builtIn')}`}</span
			>
		</span>
	{/snippet}
</OpenSavedDialog>

<ConfirmDialog
	bind:open={replaceOpen}
	title={t('modes.builder.openReplace', { name: replacing?.name ?? '' })}
	danger
	onConfirm={() => replacing && openOne(replacing)}
>
	<p>{t('modes.builder.openReplaceBody')}</p>
</ConfirmDialog>

<ConfirmDialog
	bind:open={clearOpen}
	title={t('modes.builder.clearTitle')}
	danger
	onConfirm={() => modeDraft.clear()}
/>

<ConfirmDialog
	bind:open={deleteOpen}
	title={t('modes.builder.deleteTitle', { name })}
	danger
	onConfirm={() => {
		if (draft.editing) removeSaved(draft.editing);
		modeDraft.setEditing(undefined);
	}}
/>

<style>
	.designer {
		container: designer / inline-size;
		font-size: 0.9rem;
	}
	/* Wide: nav, editor and How it plays side by side, each scrolling on its own. How it plays has
	   room for a row of seven steps. */
	.cols {
		display: grid;
		grid-template-columns: 12rem minmax(0, 1fr) minmax(21rem, 27%);
		gap: var(--space-3);
		align-items: start;
	}
	.nav-col,
	.side {
		position: sticky;
		top: var(--space-3);
		display: flex;
		flex-direction: column;
		max-height: calc(100dvh - var(--app-top, 0rem) - var(--space-6));
		min-width: 0;
	}
	.back {
		display: grid;
		margin-bottom: var(--space-2);
	}
	.side {
		gap: var(--space-2);
		overflow-y: auto;
		padding: var(--space-3);
		border: 1px solid var(--border); /* px-ok: hairline */
		border-radius: var(--radius-sm);
		background: var(--surface);
	}
	.settings {
		display: grid;
		gap: var(--space-3);
		min-width: 0;
	}
	.section {
		scroll-margin-top: var(--space-3);
		outline: none;
	}
	.tabs {
		display: none;
	}
	/* Narrower: the editor with its nav, or How it plays, or the output, chosen by the tabs. */
	@container designer (max-width: 64rem) {
		.tabs {
			display: block;
			margin-bottom: var(--space-2);
		}
		.side-tabs {
			display: none;
		}
		.cols {
			grid-template-columns: 12rem minmax(0, 1fr);
		}
		.side {
			position: static;
			grid-column: 1 / -1;
			max-height: none;
			padding: 0;
			border: 0;
			background: none;
		}
		[data-tab='settings'] .side,
		[data-tab='plays'] :is(.nav-col, .settings),
		[data-tab='output'] :is(.nav-col, .settings) {
			display: none;
		}
	}
	/* A phone: the nav is a Go to drop-down over the editor. */
	@container designer (max-width: 40rem) {
		.cols {
			grid-template-columns: minmax(0, 1fr);
		}
		.nav-col {
			position: static;
			max-height: none;
		}
	}
	/* Outlined for a moment where the output jumped to. */
	.settings :global([data-flash]) {
		outline: 2px solid var(--accent); /* px-ok: focus ring */
		outline-offset: 2px; /* px-ok: focus ring */
	}
	.group {
		margin: var(--space-2) 0 0;
		font-size: 1rem;
	}
	.open-row {
		display: grid;
	}
	.muted {
		color: var(--on-surface-muted);
	}
</style>
