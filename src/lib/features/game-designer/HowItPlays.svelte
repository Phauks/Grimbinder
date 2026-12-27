<script lang="ts">
	import { partsAsPlayed } from '#lib/core/data/ruleset/read.ts';
	import { gameSource } from '#lib/core/modes/game-copy.ts';
	import type { ModeSetup } from '#lib/core/modes/index.ts';
	import { setupModifierFor } from '#lib/core/rules/setup/setup-modifiers.ts';
	import { modeLabel } from '#lib/features/modes/labels.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { Designer } from './designer.svelte.ts';
	import { flowNotes } from './flow-notes.ts';
	import type { PlayedWith } from './flow-pages.ts';
	import GameFlow from './GameFlow.svelte';
	import { roundOf } from './rounds/round-screens.ts';
	import TableFlow from './table/TableFlow.svelte';

	/** How it plays, beside the editor: the game drawn from the file, with its tests on it. */
	interface Props {
		designer: Designer;
		/** The editor's sections. */
		sections: readonly { id: string; label: string }[];
		/** What the file is called. */
		name: string;
		/** The Tests piece is in view. */
		testing: boolean;
		/** The part in view in the editor. */
		current: string | undefined;
		/** The parts that have a place in the editor. */
		places: ReadonlySet<string>;
		onPick: (id: string) => void;
		/** The step whose page is open. */
		open: string | undefined;
	}
	let {
		designer,
		sections,
		name,
		testing,
		current,
		places,
		onPick,
		open = $bindable()
	}: Props = $props();

	const file = $derived(designer.file);
	const kind = $derived(designer.kind);
	const baseGame = $derived(designer.baseGame);
	/** Where the file's tests fail, outlined on How it plays (M100). */
	const failedParts = $derived(new Set(designer.failures.flatMap((f) => f.parts)));
	/** The screens of a game played a round at a time, each of them a step of How it plays. */
	const screens = $derived(designer.round && roundOf(designer.round).screens);
	/** A part by its section's name, for a game the app runs, whose parts have no other. */
	const partName = (part: string) =>
		sections.find((s) => designer.tableKind && s.id === `game.${part}`)?.label ??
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
	/** The parts the test in view plays through, marked while the Tests piece is in view. */
	const testedParts = $derived(new Set(testing ? designer.testedParts : []));
</script>

{#if designer.tableKind}
	<TableFlow
		{designer}
		{current}
		{onPick}
		{places}
		bind:open
		tested={testedParts}
		failed={failedParts}
		{testsLine}
	/>
{:else}
	<GameFlow
		parts={flowParts}
		chosen={designer.players}
		onPlayers={showPlayers}
		changes={countChanges}
		held={playedWith}
		bind:open
		changed={changedParts}
		{current}
		{onPick}
		{places}
		tested={testedParts}
		failed={failedParts}
		{testsLine}
		{trying}
		notes={triedNotes}
	/>
{/if}
