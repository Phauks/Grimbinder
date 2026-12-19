<script lang="ts">
	import { onMount, tick } from 'svelte';
	import {
		buildParts,
		closestPath,
		fileKind,
		GAME_GUIDE_SECTIONS,
		GAME_MODES,
		gamePartsOf,
		parseModeOrRule,
		setAt,
		clashes,
		splitIssue,
		SPECIAL_RULES,
		STANDARD,
		topFields,
		wholeGamePartsOf,
		type GameFile,
		type GameMode,
		type SpecialRule
	} from '#lib/core/modes/index.ts';
	import { ALL_RULESETS, rulesetById } from '#lib/core/data/ruleset/index.ts';
	import { useGameWords } from '#lib/features/reference/game-words.svelte.ts';
	import type { CharacterId } from '#lib/core/data/index.ts';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import { customModes } from '#lib/features/modes/custom-modes.svelte.ts';
	import { customRules } from '#lib/features/modes/custom-rules.svelte.ts';
	import { customGames } from '#lib/features/modes/custom-games.svelte.ts';
	import { provideBuilderGame } from './builder-game.ts';
	import ModeInspectDialog from '#lib/features/modes/ModeInspectDialog.svelte';
	import ShareModeDialog from '#lib/features/modes/ShareModeDialog.svelte';
	import { modeFileText } from '#lib/features/modes/mode-share.ts';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import { REPORT_LIMITS } from '#lib/features/reports/reports-protocol.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BuilderTools from '#lib/ui/builder/BuilderTools.svelte';
	import OpenSavedDialog from '#lib/ui/builder/OpenSavedDialog.svelte';
	import { fileNameFor } from '#lib/ui/download.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import ModeFormatGuide from '#lib/features/modes/ModeFormatGuide.svelte';
	import BuilderField from './BuilderField.svelte';
	import BuilderOutput from './BuilderOutput.svelte';
	import BuilderPart from './BuilderPart.svelte';
	import BuilderTable from './BuilderTable.svelte';
	import BuilderRow from './BuilderRow.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import type { GuideAt } from './guide-at.ts';
	import { isEmptyDraft, modeDraft } from './draft.svelte.ts';
	import { animationsOn } from '#lib/ui/animations.svelte.ts';

	/**
	 * Make a game mode or special rule without writing JSON (Trevor, 2026-10-31: "an interactive
	 * mode creator that automatically builds and updates depending upon the actual framework of
	 * the modes"). Both are one format, and the file's parts say which it is (Trevor, 2026-11-01:
	 * "One format, auto-labelled"), so there is nothing to pick. The whole form is drawn from the format guide (core/modes/builder.ts), so a
	 * part or field added to the format shows here by itself. The file is checked as it is
	 * edited, with the checker Add mode uses; Save keeps it with the modes and rules added on
	 * this device, where New game and Special rules list it, and Share sends it as a link.
	 */

	let known = $state.raw<ReadonlySet<CharacterId>>();
	onMount(() => {
		loadOfficialData()
			.then((data) => (known = new Set(data.characters.map((c) => c.id))))
			.catch((e) => reportError(e, { area: 'modes' }));
		openFromHash();
	});

	const draft = $derived(modeDraft.current);
	const file = $derived(draft.file);
	const kind = $derived(fileKind(file));
	const groups = buildParts();
	const parts = [...groups.any, ...groups.wholeGame];
	const partsValue = $derived(
		typeof file.setup === 'object' && file.setup !== null
			? (file.setup as Record<string, unknown>)
			: {}
	);
	const parsed = $derived(parseModeOrRule(file, known));
	const built = $derived<GameMode | SpecialRule | GameFile | undefined>(
		parsed.ok
			? 'mode' in parsed
				? parsed.mode
				: 'rule' in parsed
					? parsed.rule
					: parsed.game
			: undefined
	);

	/**
	 * The app's own modes and rules this file conflicts with when played together, for the same
	 * game (Trevor, 2026-12-17: they stack, and the conflicts are shown); a whole game has none.
	 */
	const fileClashes = $derived.by(() => {
		const pick = built;
		if (!pick || pick.kind === 'game') return [];
		const others = [...GAME_MODES.filter((m) => m.id !== STANDARD.id), ...SPECIAL_RULES].filter(
			(o) => o.games.some((g) => pick.games.some((h) => h.id === g.id))
		);
		return clashes(STANDARD, pick, others);
	});

	/**
	 * The game the file is for (Trevor picked one form with a Game drop-down, 2026-12-17): a game
	 * the app plays, whose parts show beside the file's, or none, when the file is a game of its
	 * own.
	 */
	type BaseGame = { id: string; name: string; version: number; parts: Record<string, unknown> };
	const games: BaseGame[] = ALL_RULESETS.map((r) => ({
		id: r.id,
		name: r.name,
		version: r.version,
		parts: r
	}));
	/** The option for a game of one's own. */
	const NEW_GAME = 'new-game';
	/** Fields only a game of one's own has. */
	const GAME_ONLY = new Set(['version', 'categories']);
	// A rule's group and token make it a Fabled or Loric (M103); a mode or game has neither.
	const RULE_ONLY = new Set(['group', 'token']);
	const shownTop = (name: string) =>
		name !== 'games' &&
		(!GAME_ONLY.has(name) || kind === 'game') &&
		(!RULE_ONLY.has(name) || kind === 'special-rule');
	const firstGame = $derived(
		Array.isArray(file.games) && typeof file.games[0] === 'object' && file.games[0] !== null
			? (file.games[0] as { id?: unknown }).id
			: undefined
	);
	const baseGame = $derived(kind === 'game' ? undefined : games.find((g) => g.id === firstGame));
	const gameChoice = $derived(kind === 'game' ? NEW_GAME : baseGame?.id);
	provideBuilderGame(() => baseGame?.id);
	// Its characters' types in the game's own words, as on Choose characters.
	useGameWords(() => (baseGame ? rulesetById(baseGame.id) : undefined));
	const gameOptions = $derived([
		...games.map((g) => ({
			value: g.id,
			label: g.name,
			description: t('modes.builder.gameVersion', { version: g.version })
		})),
		{
			value: NEW_GAME,
			label: t('modes.builder.newGame'),
			description: t('modes.builder.newGameAbout')
		}
	]);
	const gameParts = $derived(
		typeof file.game === 'object' && file.game !== null
			? (file.game as Record<string, unknown>)
			: {}
	);
	function chooseGame(id: string) {
		let next: Record<string, unknown> = { ...file };
		if (id === NEW_GAME) {
			delete next.games;
			next = { ...next, game: next.game ?? {}, version: next.version ?? 1 };
		} else {
			const game = games.find((g) => g.id === id);
			if (!game) return;
			delete next.version;
			next.games = [{ id: game.id, version: game.version }];
		}
		modeDraft.setFile(next);
	}
	/** One part of the game set, or left to the game (an empty `game` is left out of a mode). */
	function setGamePart(part: string, value: unknown) {
		const next = setAt(file, ['game', part], value) as Record<string, unknown>;
		const game = next.game as Record<string, unknown> | undefined;
		if (kind !== 'game' && game && Object.keys(game).length === 0) delete next.game;
		modeDraft.setFile(next);
	}
	const issues = $derived(parsed.ok ? [] : parsed.issues);
	const name = $derived(typeof file.name === 'string' && file.name ? file.name : t('common.none'));

	/** What it was opened from, if it is one of this device's own. */
	const savedOne = $derived<GameMode | SpecialRule | GameFile | undefined>(
		draft.editing
			? (customModes.list.find((m) => m.id === draft.editing) ??
					customRules.list.find((r) => r.id === draft.editing) ??
					customGames.list.find((g) => g.id === draft.editing))
			: undefined
	);
	/** A file's text without its revision stamp, which this device's saved copies leave off. */
	const unstampedText = (m: GameMode | SpecialRule | GameFile) =>
		JSON.stringify(m, (key, value: unknown) => (key === 'revision' ? undefined : value));
	const isSaved = $derived(
		!!savedOne && !!built && unstampedText(savedOne) === unstampedText(built)
	);

	let openOpen = $state(false);
	let clearOpen = $state(false);
	let deleteOpen = $state(false);
	let inspectOpen = $state(false);
	let shareOpen = $state(false);
	let replacing = $state.raw<GameMode | SpecialRule | GameFile>();
	let replaceOpen = $state(false);
	let saveIssues = $state<string[]>([]);

	/** Save's own problems first, then the checker's. */
	const shownIssues = $derived([...saveIssues, ...issues.filter((i) => !saveIssues.includes(i))]);
	function problemsIn(part: string, root: 'setup' | 'game' = 'setup') {
		const at = `${root}.${part}`;
		return shownIssues.filter((i) => {
			const { path } = splitIssue(i);
			return path === at || path.startsWith(`${at}.`) || path.startsWith(`${at}[`);
		}).length;
	}

	let tab = $state<'settings' | 'output'>('settings');
	let settingsEl = $state<HTMLElement>();
	let flashTimer: ReturnType<typeof setTimeout> | undefined;
	/**
	 * From the output to the setting it is about (Trevor, 2026-11-01: "Allow clicking the items
	 * in the right area to move to those settings fast in the left side"): the nearest row or
	 * table holding that path, scrolled to, outlined for a moment and focused.
	 */
	async function jump(path: string) {
		tab = 'settings';
		await tick();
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
		el.scrollIntoView({ behavior: animationsOn() ? 'smooth' : 'instant', block: 'center' });
		el.querySelector<HTMLElement>('input, textarea, button, [role="combobox"]')?.focus({
			preventScroll: true
		});
		root.querySelectorAll('[data-flash]').forEach((f) => f.removeAttribute('data-flash'));
		el.setAttribute('data-flash', '');
		clearTimeout(flashTimer);
		flashTimer = setTimeout(() => el.removeAttribute('data-flash'), 1500);
	}

	let guideOpen = $state(false);
	let guideAt = $state<GuideAt>();
	function guide(at: GuideAt) {
		guideAt = at;
		guideOpen = true;
	}

	function set(path: readonly (string | number)[], value: unknown) {
		modeDraft.setFile(setAt(file, path, value) as Record<string, unknown>);
	}

	function save(asNew = false) {
		if (!built) return;
		let value: GameMode | SpecialRule | GameFile = built;
		if (asNew) {
			const ids = new Set(
				[...customModes.list, ...customRules.list, ...customGames.list].map((m) => m.id)
			);
			let n = 2;
			while (ids.has(`${built.id}-${n}`)) n++;
			value = { ...built, id: `${built.id}-${n}` };
		}
		const result =
			value.kind === 'special-rule'
				? customRules.add(value, known)
				: value.kind === 'game'
					? customGames.add(value, known)
					: customModes.add(JSON.stringify(value), known);
		if (!result.ok) {
			saveIssues = result.issues;
			tab = 'output';
			return;
		}
		saveIssues = [];
		// The old copy goes when the id was changed on the builder, or when it changed kind, so
		// it moves between this device's games, modes and rules.
		if (draft.editing === value.id) {
			const kept = value.kind ?? 'game-mode';
			if (kept !== 'game-mode') customModes.remove(value.id);
			if (kept !== 'special-rule') customRules.remove(value.id);
			if (kept !== 'game') customGames.remove(value.id);
		} else if (draft.editing) removeSaved(draft.editing);
		modeDraft.replace({ file: { ...value } as Record<string, unknown>, editing: value.id });
	}

	function removeSaved(id: string) {
		customModes.remove(id);
		customRules.remove(id);
		customGames.remove(id);
	}

	/** Every game, mode and rule: this device's own to edit, built-in ones to start a copy from. */
	const openable = $derived<(GameMode | SpecialRule | GameFile)[]>([
		...customGames.list,
		...customModes.list,
		...customRules.list,
		...GAME_MODES,
		...SPECIAL_RULES
	]);
	const isOwn = (m: GameMode | SpecialRule | GameFile) =>
		customModes.list.includes(m as GameMode) ||
		customRules.list.includes(m as SpecialRule) ||
		customGames.list.includes(m as GameFile);

	function choose(m: GameMode | SpecialRule | GameFile) {
		openOpen = false;
		if (isEmptyDraft(draft)) openOne(m);
		else {
			replacing = m;
			replaceOpen = true;
		}
	}
	function openOne(m: GameMode | SpecialRule | GameFile) {
		const copy = JSON.parse(modeFileText(m)) as Record<string, unknown>;
		if (isOwn(m)) modeDraft.replace({ file: copy, editing: m.id });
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
		const own = [...customModes.list, ...customRules.list, ...customGames.list].find(
			(m) => m.id === id
		);
		if (own && own.id !== draft.editing) choose(own);
	}
</script>

<svelte:window onhashchange={openFromHash} />

<Page title={t('modes.builder.heading')}>
	{#snippet actions()}
		<BuilderTools
			save={{
				ready: !!built,
				saved: isSaved,
				editing: !!savedOne,
				onSave: () => save(),
				onSaveNew: () => save(true)
			}}
			openLabel={t('modes.builder.open')}
			onOpen={() => (openOpen = true)}
			downloadLabel={t('modes.builder.download')}
			downloadDisabled={!built}
			json={built ?? file}
			fileName={fileNameFor(name, 'mode')}
			jsonTitle={name}
			clearLabel={savedOne ? t('modes.builder.delete') : t('modes.builder.clear')}
			clearDisabled={!savedOne && isEmptyDraft(draft)}
			onClear={() => (savedOne ? (deleteOpen = true) : (clearOpen = true))}
		>
			<!-- Shares what is saved, so the link always matches a file on this device. -->
			<IconButton
				icon="share"
				label={t('modes.shareFile', { name })}
				disabled={!isSaved || kind === 'game'}
				onclick={() => (shareOpen = true)}
			/>
		</BuilderTools>
	{/snippet}

	<ErrorBoundary area="modes">
		<!-- Settings on the left, output on the right (Trevor picked layout B, 2026-11-01); on a
		     phone, Settings and Output tabs. All in the coding font, with no small caps. -->
		<div class="builder code-font" data-testid="mode-builder" data-tab={tab}>
			<div class="tabs">
				<Tabs
					bind:value={tab}
					label={t('modes.builder.heading')}
					tabs={[
						{ value: 'settings', label: t('modes.builder.settings') },
						{
							value: 'output',
							label: shownIssues.length
								? t('modes.builder.outputProblems', { count: shownIssues.length })
								: t('modes.builder.output')
						}
					]}
				>
					{#snippet panel()}{/snippet}
				</Tabs>
			</div>
			<div class="cols">
				<div class="settings" bind:this={settingsEl}>
					<BuilderTable path="details">
						{#snippet head()}{t('modes.builder.details')}{/snippet}
						<BuilderRow
							label={t('modes.builder.game')}
							name="games"
							path="games"
							field="games"
							labelId="builder-game"
							onGuide={() => guide({ section: 'top', field: 'games' })}
						>
							<Select
								label={t('modes.builder.game')}
								labelledBy="builder-game"
								value={gameChoice}
								options={gameOptions}
								placeholder={t('common.none')}
								onChange={chooseGame}
							/>
						</BuilderRow>
						{#each topFields().filter((f) => shownTop(f.name)) as field (field.name)}
							<BuilderField
								{field}
								parent="file"
								path={field.name}
								value={file[field.name]}
								onChange={(v) => set([field.name], v)}
								onGuide={() => guide({ section: 'top', field: field.name })}
							/>
						{/each}
					</BuilderTable>
					<h2 class="group" data-testid="mode-builder-group-game">
						{baseGame
							? t('modes.builder.parts.gameOf', { game: baseGame.name })
							: t('modes.builder.parts.game')}
					</h2>
					{#each GAME_GUIDE_SECTIONS as part (part.part)}
						<BuilderPart
							{part}
							root="game"
							value={gameParts[part.part]}
							base={baseGame
								? { value: baseGame.parts[part.part], game: baseGame.name }
								: undefined}
							problems={problemsIn(part.part, 'game')}
							onChange={(v) => setGamePart(part.part, v)}
							onGuide={guide}
						/>
					{/each}
					{#each [{ key: 'any', list: groups.any }, { key: 'wholeGame', list: groups.wholeGame }] as const as group (group.key)}
						<h2 class="group" data-testid="mode-builder-group-{group.key}">
							{t(`modes.builder.parts.${group.key}`)}
						</h2>
						{#each group.list as part (part.part)}
							<BuilderPart
								{part}
								value={partsValue[part.part]}
								problems={problemsIn(part.part)}
								onChange={(v) => set(['setup', part.part], v)}
								onGuide={guide}
							/>
						{/each}
					{/each}
				</div>
				<aside class="output" aria-label={t('modes.builder.output')}>
					<BuilderOutput
						{kind}
						because={[...wholeGamePartsOf(file), ...gamePartsOf(file)]}
						version={typeof file.version === 'number' ? file.version : undefined}
						{file}
						sections={parts}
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
	.builder {
		container: builder-page / inline-size;
		font-size: 0.9rem;
	}
	.cols {
		display: grid;
		grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
		gap: var(--space-4);
		align-items: start;
	}
	.settings {
		container: builder / inline-size;
		display: grid;
		gap: var(--space-3);
		min-width: 0;
	}
	/* The output stays in view while the settings scroll. */
	.output {
		position: sticky;
		top: var(--space-3);
		max-height: calc(100dvh - var(--space-6));
		overflow-y: auto;
		min-width: 0;
	}
	.tabs {
		display: none;
	}
	/* Narrow: one column at a time, chosen by the tabs. */
	@container builder-page (max-width: 48rem) {
		.tabs {
			display: block;
			margin-bottom: var(--space-2);
		}
		.cols {
			grid-template-columns: minmax(0, 1fr);
		}
		.output {
			position: static;
			max-height: none;
		}
		[data-tab='settings'] .output,
		[data-tab='output'] .settings {
			display: none;
		}
	}
	/* Outlined for a moment where the output jumped to. */
	.settings :global([data-flash]),
	.settings :global(tr[data-flash] > *) {
		outline: 2px solid var(--accent); /* px-ok: focus ring */
		outline-offset: -2px; /* px-ok: focus ring */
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
