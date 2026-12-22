<script lang="ts">
	import { withNewTest } from '#lib/core/item-tests/edit-tests.ts';
	import type { ElectionParts } from '#lib/core/data/ruleset/read-election.ts';
	import { ELECTION_FORMS } from '#lib/core/item-tests/election-forms.ts';
	import { rawEntry, type RawEntry } from '#lib/core/item-tests/entry-forms.ts';
	import { isCheck } from '#lib/core/item-tests/format.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import BuilderTable from './BuilderTable.svelte';
	import type { PieceProps } from './designer-pieces.ts';
	import { modeDraft } from './draft.svelte.ts';
	import RoleBadge from './elections/RoleBadge.svelte';
	import JsonField from './JsonField.svelte';
	import { entryLine, gotText, playersOf } from './test-lines.ts';
	import { startingScript } from './test-table.ts';
	import TestDialog from './TestDialog.svelte';
	import TestEntryDialog from './TestEntryDialog.svelte';
	import TestPlayerDialog from './TestPlayerDialog.svelte';

	/**
	 * The game's own tests (M100; Trevor picked A, 2026-12-18: one test at a time beside the
	 * flowchart). A test seats its players, runs what happens in order, then checks what the
	 * app's rules make of it, each check passing or failing with what it got. Players, steps and
	 * checks are added with the button under each, and tapped to change; the tests file is below,
	 * for anything they don't ask. Run all tests plays every test on the file as it is now.
	 */
	let { designer }: PieceProps = $props();

	const tests = $derived(designer.tests?.tests ?? []);
	const results = $derived(designer.results);
	const at = $derived(designer.openAt);
	const test = $derived(tests[at]);
	const result = $derived(results?.[at]);
	const table = $derived(designer.table);
	const failedAt = $derived(new Map((result?.failures ?? []).map((f) => [f.step, f])));
	const unseated = $derived(result?.failures.find((f) => f.step === undefined));
	const passing = $derived(results?.filter((r) => r.outcome !== 'fail').length ?? 0);
	const problems = $derived(designer.testsParsed?.problems ?? []);

	/** The dialog on screen, made anew for each opening. */
	type Editing = { of: 'test' } | { of: 'player' | 'step' | 'check'; at?: number };
	let editing = $state.raw<Editing>();
	let open = $state(false);
	let opened = $state(0);
	function edit(what: Editing) {
		editing = what;
		opened += 1;
		open = true;
	}

	/** A new test that checks the game its script plays, for the author to build on. */
	function addTest() {
		const first = designer.election ? dealsCheck(designer.electionParts) : gameCheck();
		const names = new Set(tests.map((each) => each.name));
		let number = tests.length + 1;
		while (names.has(t('modes.tests.newName', { number }))) number++;
		const test = { name: t('modes.tests.newName', { number }), steps: [first] };
		const plays = designer.tableOf(undefined);
		// A game with characters of its own plays them, and one of elections has none; no script
		// is needed.
		const script =
			plays && !plays.election && !designer.cast.length
				? startingScript(designer.baseGame?.id, plays.ruleset)
				: undefined;
		modeDraft.setTests(withNewTest(designer.testsJson, test, script));
		designer.testAt = tests.length;
	}
	function gameCheck(): RawEntry {
		const game = designer.baseGame?.id ?? (designer.kind === 'game' ? designer.file.id : undefined);
		return { probe: 'script.game', is: typeof game === 'string' ? game : '' };
	}
	/** How many of its first role the smallest table is dealt. */
	function dealsCheck({ setup, types }: ElectionParts): RawEntry {
		const type = types[0]?.id ?? '';
		const count = setup.counts[setup.min]?.[type] ?? 0;
		return ELECTION_FORMS.checks.deals!.write({ players: setup.min, type, count });
	}
</script>

<BuilderTable path="tests" testid="designer-tests">
	{#snippet head()}
		<span class="head">
			<span>{t('modes.tests.title')}</span>
			<span class="status" data-testid="tests-status">
				{#if !tests.length}
					<NoneState />
				{:else if results}
					{t('modes.tests.passing', { count: passing, total: results.length })}
				{:else}
					{t('modes.tests.notRun')}
				{/if}
			</span>
		</span>
	{/snippet}
	<div class="body">
		<div class="pick">
			<Select
				label={t('modes.tests.test')}
				hideLabel
				value={tests.length ? String(at) : undefined}
				placeholder={t('common.none')}
				disabled={!tests.length}
				options={tests.map((each, i) => ({ value: String(i), label: each.name }))}
				onChange={(v) => (designer.testAt = Number(v))}
				testid="tests-pick"
			/>
			<IconButton
				icon="edit"
				label={t('modes.tests.editTest')}
				disabled={!test}
				onclick={() => edit({ of: 'test' })}
			/>
			<IconButton icon="add" label={t('modes.tests.add')} onclick={addTest} />
		</div>

		{#if test}
			<h3>{t('modes.tests.players')}</h3>
			{#if test.cast?.length}
				<ul class="players">
					{#each playersOf(test, table) as player, i (i)}
						<li>
							<button type="button" class="player" onclick={() => edit({ of: 'player', at: i })}>
								{#if table?.election}
									<RoleBadge game={table.election} role={player.id} player={player.name} />
								{:else}
									<CharacterPiece
										template="badge"
										interactive={false}
										characterId={player.id}
										character={player.character}
										playerName={player.name}
									/>
								{/if}
							</button>
						</li>
					{/each}
				</ul>
			{:else}
				<NoneState />
			{/if}
			<div class="add">
				<Button variant="field" icon="add" disabled={!table} onclick={() => edit({ of: 'player' })}>
					{t('modes.tests.addPlayer')}
				</Button>
			</div>
			<h3>{t('modes.tests.happens')}</h3>
			{#if test.steps.some((e) => !isCheck(e))}
				<ol class="lines">
					{#each test.steps as entry, i (i)}
						{#if !isCheck(entry)}
							{@const failure = failedAt.get(i)}
							<li data-result={failure ? 'fail' : undefined}>
								<button type="button" class="line" onclick={() => edit({ of: 'step', at: i })}>
									{entryLine(rawEntry(entry), test, table)}
									{#if failure}<small class="got">{failure.message}</small>{/if}
								</button>
							</li>
						{/if}
					{/each}
				</ol>
			{:else}
				<NoneState />
			{/if}
			<div class="add">
				<Button
					variant="field"
					icon="add"
					disabled={!table || !test.cast?.length}
					onclick={() => edit({ of: 'step' })}
				>
					{t('modes.tests.addStep')}
				</Button>
			</div>
			<h3>{t('modes.tests.then')}</h3>
			<ul class="lines checks" data-testid="tests-checks">
				{#each test.steps as entry, i (i)}
					{#if isCheck(entry)}
						{@const failure = failedAt.get(i)}
						{@const outcome = !result ? undefined : failure ? result.outcome : 'pass'}
						<li data-result={outcome}>
							<span class="mark">
								{#if outcome === 'pass'}
									<Icon name="check" label={t('modes.tests.passes')} />
								{:else if outcome === 'waits'}
									<Icon name="timer" label={t('modes.tests.waits')} />
								{:else if outcome === 'fail'}
									<Icon name="warning" label={t('modes.tests.fails')} />
								{/if}
							</span>
							<button type="button" class="line" onclick={() => edit({ of: 'check', at: i })}>
								{entryLine(rawEntry(entry), test, table)}
								{#if failure}
									<small class="got">
										{failure.got === undefined
											? failure.message
											: t('modes.tests.got', {
													value: gotText(rawEntry(entry), failure.got, test, table)
												})}
									</small>
								{/if}
							</button>
						</li>
					{/if}
				{/each}
			</ul>
			<div class="add">
				<Button variant="field" icon="add" disabled={!table} onclick={() => edit({ of: 'check' })}>
					{t('modes.tests.addCheck')}
				</Button>
			</div>
			{#if unseated}
				<p class="got" data-result="fail">
					{t('modes.tests.didNotRun', { reason: unseated.message })}
				</p>
			{/if}
		{/if}

		<div class="run">
			<Button
				variant="accent"
				icon="refresh"
				disabled={!designer.canRunTests}
				onclick={() => designer.runTests()}
				data-testid="tests-run"
			>
				{t('modes.tests.run')}
			</Button>
		</div>

		<h3>{t('modes.tests.file')}</h3>
		<div class="file">
			<JsonField
				label={t('modes.tests.title')}
				value={designer.testsJson}
				rows={6}
				onChange={(v) => modeDraft.setTests(v)}
			/>
		</div>
		{#if problems.length}
			<div class="problems" role="status">
				<p>{t('modes.tests.cantRead')}</p>
				<ul>
					{#each problems as problem, i (i)}<li>{problem}</li>{/each}
				</ul>
			</div>
		{/if}
	</div>
</BuilderTable>

{#if editing && test && table}
	{#key opened}
		{#if editing.of === 'test'}
			<TestDialog bind:open {designer} {test} />
		{:else if editing.of === 'player'}
			<TestPlayerDialog bind:open {designer} {test} {table} at={editing.at} />
		{:else}
			<TestEntryDialog bind:open {designer} {test} {table} kind={editing.of} at={editing.at} />
		{/if}
	{/key}
{/if}

<style>
	.head {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: var(--space-2);
	}
	.status {
		font-weight: var(--text-weight);
		color: var(--on-surface-muted);
	}
	/* One column across the card, not one of its settings' cells. */
	.body {
		grid-column: 1 / -1;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
		min-width: 0;
	}
	.pick {
		display: flex;
		gap: var(--space-2);
		align-items: center;
	}
	.pick > :global(:first-child) {
		flex: 1;
		min-width: 0;
	}
	h3 {
		margin: var(--space-1) 0 0;
		font-size: 0.8rem;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--on-surface-muted);
	}
	.players {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	/* A player, step or check opens the form it was added with. */
	.player,
	.line {
		min-height: var(--tap-target);
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
		touch-action: manipulation;
	}
	.line {
		width: 100%;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.line:hover {
		text-decoration: underline;
	}
	.add {
		display: flex;
	}
	.lines {
		display: grid;
		margin: 0;
		padding-inline-start: 1.4em;
		overflow-wrap: anywhere;
	}
	.checks {
		padding: 0;
		list-style: none;
	}
	.checks li {
		display: flex;
		gap: var(--space-2);
		align-items: center;
	}
	.mark {
		flex: none;
		width: 1.2em;
	}
	[data-result='fail'] {
		color: var(--danger-edge);
	}
	.got {
		display: block;
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
	.run {
		display: flex;
		margin-top: var(--space-3);
	}
	.file {
		display: grid;
		min-width: 0;
	}
	.file :global(textarea) {
		width: 100%;
		box-sizing: border-box;
	}
	.problems {
		color: var(--accent);
	}
	.problems p,
	.problems ul {
		margin: 0;
	}
</style>
