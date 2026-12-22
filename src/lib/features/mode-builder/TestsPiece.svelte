<script lang="ts">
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
	import JsonField from './JsonField.svelte';
	import { entryLine, gotText, playersOf } from './test-lines.ts';

	/**
	 * The game's own tests (M100; Trevor picked A, 2026-12-18: one test at a time beside the
	 * flowchart). A test seats its players, runs what happens in order, then checks what the
	 * app's rules make of it, each check passing or failing with what it got. The tests file is
	 * written as a file below, as every part without a control of its own is; Run all tests
	 * plays every test on the file as it is now.
	 */
	let { designer }: PieceProps = $props();

	const tests = $derived(designer.tests?.tests ?? []);
	const results = $derived(designer.results);
	const at = $derived(designer.openAt);
	const test = $derived(tests[at]);
	const result = $derived(results?.[at]);
	const characters = $derived(designer.openCharacters);
	const failedAt = $derived(new Map((result?.failures ?? []).map((f) => [f.step, f])));
	const unseated = $derived(result?.failures.find((f) => f.step === undefined));
	const passing = $derived(results?.filter((r) => r.outcome !== 'fail').length ?? 0);
	const problems = $derived(designer.testsParsed?.problems ?? []);

	/** A new test that checks the game its script plays, for the author to build on. */
	function addTest() {
		const raw = designer.testsJson;
		const file =
			typeof raw === 'object' && raw !== null && !Array.isArray(raw)
				? (raw as Record<string, unknown>)
				: {};
		const list = Array.isArray(file.tests) ? file.tests : [];
		const game = designer.baseGame?.id ?? (designer.kind === 'game' ? designer.file.id : undefined);
		const next = {
			name: t('modes.tests.newName', { number: list.length + 1 }),
			steps: [{ probe: 'script.game', is: typeof game === 'string' && game ? game : '' }]
		};
		modeDraft.setTests({ ...file, tests: [...list, next] });
		designer.testAt = list.length;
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
			<IconButton icon="add" label={t('modes.tests.add')} onclick={addTest} />
		</div>

		{#if test}
			<h3>{t('modes.tests.players')}</h3>
			{#if test.cast?.length}
				<ul class="players">
					{#each playersOf(test, characters) as player, i (i)}
						<li>
							<CharacterPiece
								template="badge"
								characterId={player.id}
								character={player.character}
								playerName={player.name}
							/>
						</li>
					{/each}
				</ul>
			{:else}
				<NoneState />
			{/if}
			<h3>{t('modes.tests.happens')}</h3>
			{#if test.steps.some((e) => !isCheck(e))}
				<ol class="lines">
					{#each test.steps as entry, i (i)}
						{#if !isCheck(entry)}
							{@const failure = failedAt.get(i)}
							<li data-result={failure ? 'fail' : undefined}>
								{entryLine(entry, test, characters)}
								{#if failure}<small class="got">{failure.message}</small>{/if}
							</li>
						{/if}
					{/each}
				</ol>
			{:else}
				<NoneState />
			{/if}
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
							<span>
								{entryLine(entry, test, characters)}
								{#if failure}
									<small class="got">
										{failure.got === undefined
											? failure.message
											: t('modes.tests.got', { value: gotText(failure.got, test) })}
									</small>
								{/if}
							</span>
						</li>
					{/if}
				{/each}
			</ul>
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
				disabled={!designer.tests || !designer.data}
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
	.lines {
		display: grid;
		gap: var(--space-1);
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
		align-items: start;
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
		margin-top: var(--space-1);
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
