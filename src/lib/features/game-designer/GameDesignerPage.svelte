<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { closestPath } from '#lib/core/modes/builder.ts';
	import {
		gamePartsOf,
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
	import { customRules } from '#lib/features/modes/custom-rules.svelte.ts';
	import { customGames } from '#lib/features/modes/custom-games.svelte.ts';
	import { itemTests } from '#lib/features/modes/item-tests.svelte.ts';
	import { provideBuilderGame } from './builder-game.ts';
	import ModeInspectDialog from '#lib/features/modes/ModeInspectDialog.svelte';
	import ShareModeDialog from '#lib/features/modes/ShareModeDialog.svelte';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import { REPORT_LIMITS } from '#lib/core/protocol/reports/reports-protocol.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { modeLabel } from '#lib/features/modes/labels.ts';
	import BuilderTools from '#lib/ui/builder/BuilderTools.svelte';
	import { fileNameFor } from '#lib/ui/download.ts';
	import Columns from '#lib/ui/layout/Columns.svelte';
	import { watchRootFont } from '#lib/ui/root-font.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import { gameTalk, helperOn } from '#lib/features/helper/helper-talk.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import ModeFormatGuide from '#lib/features/modes/ModeFormatGuide.svelte';
	import BuilderOutput from './BuilderOutput.svelte';
	import DesignerNav from './DesignerNav.svelte';
	import GameFlow from './GameFlow.svelte';
	import GameHelper from './GameHelper.svelte';
	import OpenGameFile from './OpenGameFile.svelte';
	import { roundOf } from './rounds/round-screens.ts';
	import { ROUND, showScreen } from './rounds/round-sections.ts';
	import TableFlow from './table/TableFlow.svelte';
	import { Designer } from './designer.svelte.ts';
	import { flowNotes } from './flow-notes.ts';
	import type { PlayedWith } from './flow-pages.ts';
	import { DESIGNER_PIECES, SETUP_PARTS } from './designer-pieces.ts';
	import ChangesStrip from './steps/ChangesStrip.svelte';
	import { cardOf, stepAt, stepOfCard, stepSection, STEPS } from './steps/steps.ts';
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
	 * every piece's settings (`designer-pieces.ts`), its rules by step of play (`steps/steps.ts`),
	 * drawn from the format guide, so a field added to the format shows by itself; How it plays draws the game as a flowchart, with
	 * the output (problems, summary, JSON) beside it. The file is checked as it is edited, with
	 * the checker Import uses; Save keeps it on this device, where New game and Special rules
	 * list it, and Share sends it as a link.
	 */

	let guideOpen = $state(false);
	let guideAt = $state<string>();
	const designer = new Designer((section) => {
		guideAt = section;
		guideOpen = true;
	});
	onMount(() => {
		loadOfficialData()
			.then((data) => {
				designer.known = new Set(data.characters.map((c) => c.id));
				designer.data = data;
			})
			.catch((e) => reportError(e, { area: 'modes' }));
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
	const places = $derived(
		new Set<string>([
			...groups.flatMap((g) => g.sections.map((s) => s.id)),
			...(designer.tableKind ? [] : STEPS.flatMap((step) => step.cards))
		])
	);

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
		const others = customModes.list.filter(
			(o) =>
				o.id !== pick.id &&
				o.id !== draft.editing &&
				o.games.some((g) => pick.games.some((h) => h.id === g.id))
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
	/**
	 * Narrow windows show one of these at a time; wide ones show the editor always, with How it
	 * plays or the output beside it.
	 */
	let tab = $state<'settings' | 'plays' | 'output'>('settings');
	/** By the designer's own width: two columns from 40rem, all three past 64rem. */
	let width = $state(0);
	const rem = watchRootFont();
	const two = $derived(width > 40 * rem.current);
	const three = $derived(width > 64 * rem.current);
	/** The Helper is a tab of the side column where there is one, else a sheet. */
	let helperTab = $state(false);
	let helperOpen = $state(false);
	const sideTab = $derived(
		helperTab && three && helperOn() ? 'helper' : tab === 'output' ? 'output' : 'plays'
	);
	function showSide(next: 'plays' | 'helper' | 'output' = 'plays') {
		helperTab = next === 'helper';
		if (next !== 'helper') tab = next;
	}
	let settingsEl = $state<HTMLElement>();
	/** Whether the editor is hidden behind a tab (a narrow window). */
	const editorHidden = () => !settingsEl || settingsEl.offsetParent === null;
	const scrollBehavior = (): ScrollBehavior => (animationsOn() ? 'smooth' : 'instant');

	/** The section in view, which the nav marks and How it plays outlines. */
	let current = $state<string>('details');
	/** The parts the test in view plays through, marked while the Tests piece is in view. */
	const testedParts = $derived(new Set(current === 'tests' ? designer.testedParts : []));
	const currentPart = $derived(
		current.startsWith('game.') ? current.slice(5) : stepAt(current)?.flow
	);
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

	/** The step of play a place in the file is set at; none in a game the app runs. */
	const sectionOf = (path: string): string | undefined => {
		const card = designer.tableKind ? undefined : cardOf(path);
		return card && stepSection(stepOfCard(card)!.id);
	};

	/** From the nav or How it plays to a section, or to a rule's card on its step, at its top. */
	async function go(id: string) {
		if (editorHidden()) {
			tab = 'settings';
			await tick();
		}
		const step = sectionOf(id);
		const find = (selector: string) => settingsEl?.querySelector<HTMLElement>(selector);
		const el =
			(step && find(`[data-path="${CSS.escape(cardOf(id)!)}"]`)) ??
			find(`[data-section="${CSS.escape(step ?? id)}"]`);
		if (!el) return;
		current = step ?? id;
		el.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
		el.focus({ preventScroll: true });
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
	async function jump(path: string): Promise<void> {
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
		if (showScreen(designer, path)) {
			path = ROUND;
			await tick();
		}
		const root = settingsEl;
		if (!root) return;
		const places = [...root.querySelectorAll<HTMLElement>('[data-path]')];
		const at = (wanted: string) => {
			const target = closestPath(
				wanted,
				places.map((el) => el.dataset.path ?? '')
			);
			return places.find((p) => p.dataset.path === target);
		};
		const el = at(path || 'name');
		if (!el) {
			// A rule the file doesn't set has no card: its step, or the top.
			const step = sectionOf(path);
			if (step) return go(step);
			return path === 'name' ? undefined : jump('name');
		}
		// A card taller than the window is read from its top.
		const tall = el.offsetHeight > root.clientHeight / 2 || el.matches('.builder-card');
		el.scrollIntoView({ behavior: scrollBehavior(), block: tall ? 'start' : 'center' });
		// A card's first setting, not the button that takes it away.
		(el.querySelector('[data-settings]') ?? el)
			.querySelector<HTMLElement>('input, textarea, button, [role="combobox"]')
			?.focus({ preventScroll: true });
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
			showSide('output');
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
</script>

<Page title={t('modes.builder.heading')} full>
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
		>
			{#if helperOn() && !three}<IconButton
					icon="assistance"
					label={t('helper.title')}
					onclick={() => (helperOpen = true)}
				/>{/if}
		</BuilderTools>
	{/snippet}

	<ErrorBoundary area="modes">
		<div class="designer" data-testid="game-designer" data-tab={tab} bind:clientWidth={width}>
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
			<!-- Nav, editor and How it plays side by side, each scrolling on its own (How it plays
			     has room for a row of seven steps); narrower, the editor with its nav, or How it
			     plays, or the output, as the tabs say. -->
			<Columns
				template={three
					? '12rem minmax(0, 1fr) minmax(21rem, 27%)'
					: tab === 'settings'
						? '12rem minmax(0, 1fr)'
						: 'minmax(0, 1fr)'}
				on={two}
				joined
				start={three || tab === 'settings' ? nav : undefined}
				startCard
				end={plays}
				endLabel={t('modes.designer.plays')}
			>
				<div class="settings" bind:this={settingsEl}>
					{#if designer.kind !== 'game'}<ChangesStrip {designer} onGo={go} />{/if}
					{#each groups as group (group.id)}
						{#if group.heading && !group.piece.navOnly}
							<h2 class="group" data-testid="game-designer-group-{group.id}">
								{group.heading}
							</h2>
						{/if}
						{#each group.sections as section (section.id)}
							<div class="section" data-section={section.id} tabindex="-1">
								<group.piece.component {designer} {section} onOpen={openHeld} onJump={jump} />
							</div>
						{/each}
					{/each}
				</div>
			</Columns>
		</div>
	</ErrorBoundary>
</Page>

{#if helperOn() && !three}
	<BottomSheet bind:open={helperOpen} title={t('helper.title')}>
		<GameHelper onUsed={() => (helperOpen = false)} />
	</BottomSheet>
{/if}

{#snippet nav()}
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
			onProblems={() => showSide('output')}
		/>
	</div>
{/snippet}

{#snippet plays()}
	<div class="side">
		<div class="side-tabs">
			<Tabs
				dense
				bind:value={() => sideTab, showSide}
				label={t('modes.designer.plays')}
				tabs={[
					{ value: 'plays', label: t('modes.designer.plays') },
					...(helperOn() ? [{ value: 'helper' as const, label: t('helper.title') }] : []),
					{ value: 'output', label: outputLabel }
				]}
			>
				{#snippet panel()}{/snippet}
			</Tabs>
		</div>
		{#if sideTab === 'helper'}
			<GameHelper />
		{:else if sideTab === 'plays' && designer.tableKind}
			<TableFlow
				{designer}
				current={currentPart}
				onPick={go}
				{places}
				bind:open={openStep}
				tested={testedParts}
				failed={failedParts}
				{testsLine}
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
	</div>
{/snippet}

<ModeFormatGuide bind:open={guideOpen} at={guideAt} />

{#if built && built.kind !== 'game'}
	<ModeInspectDialog bind:open={inspectOpen} mode={built} />
{/if}
<ShareModeDialog
	bind:open={shareOpen}
	mode={isSaved && savedOne?.kind !== 'game' ? savedOne : undefined}
/>

<OpenGameFile bind:open={openOpen} />

<ConfirmDialog
	bind:open={clearOpen}
	title={t('modes.builder.clearTitle')}
	danger
	onConfirm={() => {
		gameTalk.clear();
		modeDraft.clear();
	}}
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
	/* Its tabs, then the columns in the room left. */
	.designer:has(:global([data-side-by-side])) {
		display: flex;
		flex-direction: column;
		min-height: 0;
	}
	.nav-col {
		display: flex;
		flex-direction: column;
		min-width: 0;
		min-height: 0;
	}
	.back {
		display: grid;
		padding: var(--space-2) var(--space-2) 0;
	}
	.side {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		min-width: 0;
		padding: var(--space-3);
		/* Room under the Helper's field, which is pinned to its foot. */
		--pin-below: var(--space-3);
	}
	.settings {
		display: grid;
		align-content: start;
		min-width: 0;
	}
	/* The sections follow each other down the column, each under its own header band. */
	.section > :global(.builder-card) {
		border: 0;
		border-bottom: var(--card-border);
		border-radius: 0;
		background: none;
	}
	.section,
	.section > :global(.builder-card) {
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
			padding-inline: var(--space-3);
		}
		.side-tabs {
			display: none;
		}
		/* How it plays or the output has the width to itself: no line at its edge. */
		:is([data-tab='plays'], [data-tab='output']) :global(.column) {
			--column-line: 0 none;
		}
		[data-tab='settings'] :global(.column:has(> .side)),
		[data-tab='plays'] :global(.column:has(> .settings)),
		[data-tab='output'] :global(.column:has(> .settings)) {
			display: none;
		}
	}
	/* A phone: the nav is a Go to drop-down over the editor. */
	@container designer (max-width: 40rem) {
		.nav-col {
			padding: var(--space-3);
		}
		.back {
			padding: 0 0 var(--space-2);
		}
	}
	/* Outlined for a moment where the output jumped to. */
	.settings :global([data-flash]) {
		outline: 2px solid var(--accent); /* px-ok: focus ring */
		outline-offset: 2px; /* px-ok: focus ring */
	}
	.group {
		margin: 0;
		padding: var(--space-4) var(--space-3) var(--space-2);
		font-size: 1rem;
	}
</style>
