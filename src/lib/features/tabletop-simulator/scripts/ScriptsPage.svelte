<script lang="ts">
	import { onMount } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { ScriptStep } from '#lib/core/tabletop-simulator/scripts/outline.ts';
	import {
		tableScripts,
		type ScriptAction,
		type TableScript
	} from '#lib/core/tabletop-simulator/scripts/script-list.ts';
	import { text } from '#lib/core/tabletop-simulator/save-json.ts';
	import { importedJson, keptScripts } from '#lib/features/open-table/kept-scripts.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { copyText } from '#lib/ui/clipboard.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Columns from '#lib/ui/layout/Columns.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import BackButton from '#lib/ui/primitives/BackButton.svelte';
	import CodeLines from '#lib/ui/primitives/CodeLines.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import Spinner from '#lib/ui/primitives/Spinner.svelte';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import { luaLines } from './lua-pieces.ts';
	import ScriptSteps from './ScriptSteps.svelte';
	import { actionWords, ownerWords } from './script-words.ts';

	/**
	 * The scripts of an imported Tabletop Simulator game, to learn how it was made (Trevor,
	 * 2027-01-02, picked "B: Steps first"): every button and everything that runs by itself,
	 * what the chosen one does step by step, and its code. Only read, never run or changed
	 * here. It reads the file this device keeps: the one being imported, or with `#table=` and its
	 * id in the address the one of that open table.
	 */
	const fromTable = $derived(new URLSearchParams(page.url.hash.slice(1)).get('table'));
	/** Room for the list, the steps and the code side by side. */
	const beside = new MediaQuery('min-width: 64rem', true);

	interface Row {
		script: TableScript;
		/** None for the row of a whole script, where nothing in it starts by itself. */
		action?: ScriptAction;
		label: string;
	}
	let scripts = $state.raw<TableScript[]>();
	let name = $state('');
	onMount(async () => {
		const json = fromTable ? (await keptScripts(fromTable))?.source.json : await importedJson();
		name = text(json?.SaveName);
		scripts = json ? tableScripts(json) : [];
	});

	const groups = $derived(
		(scripts ?? []).map((script) => ({
			script,
			rows: script.actions.length
				? script.actions.map((action): Row => ({ script, action, label: actionWords(action) }))
				: [{ script, label: t('table-import.scripts.whole') } as Row]
		}))
	);

	let term = $state('');
	/** The code a row leads to, its functions' alone. */
	function codeOf({ script, action }: Row): string {
		if (!action) return script.code;
		const lines = script.code.split('\n');
		return script.parts
			.filter((part) => action.part.through.includes(part.name))
			.map(({ line, end }) => lines.slice(line - 1, end).join('\n'))
			.join('\n');
	}
	const found = $derived.by(() => {
		const wanted = term.trim().toLowerCase();
		if (!wanted) return groups;
		const has = (words: string) => words.toLowerCase().includes(wanted);
		return groups
			.map(({ script, rows }) => ({
				script,
				rows: has(ownerWords(script))
					? rows
					: rows.filter((row) => has(row.label) || has(codeOf(row)))
			}))
			.filter(({ rows }) => rows.length);
	});

	let picked = $state.raw<Row>();
	let step = $state.raw<ScriptStep>();
	let tab = $state<'steps' | 'code'>('steps');
	/** Beside the list something is always open; where only one fits, once it is chosen. */
	const row = $derived(picked ?? (beside.current ? groups[0]?.rows[0] : undefined));
	const script = $derived(row?.script);
	const lines = $derived(script ? luaLines(script.code) : []);
	const lit = $derived.by(() => {
		const part = step?.part ? script?.parts.find((each) => each.name === step?.part) : undefined;
		if (step && !part) return { from: step.line, to: step.line };
		const shown = part ?? row?.action?.part;
		return shown && { from: shown.line, to: shown.end };
	});

	function open(next: Row) {
		picked = next;
		step = undefined;
		tab = 'steps';
	}
	function choose(next: ScriptStep) {
		step = next;
		tab = 'code';
	}
	const crumb = $derived(
		fromTable
			? { label: t('open-table.title'), href: resolve('/open-table') }
			: { label: name || t('table-import.unnamed'), href: resolve('/import-table') }
	);
</script>

{#snippet list()}
	<div class="find">
		<SearchField
			label={t('table-import.scripts.search')}
			placeholder={t('table-import.scripts.search')}
			bind:value={term}
			testid="scripts-search"
		/>
	</div>
	<div data-testid="scripts-list">
		{#each found as { script: of, rows } (of)}
			<section>
				<h2>
					<span>{ownerWords(of)}</span>
					<span class="muted"
						>{#if of.pieces > 1}{t('table-import.scripts.pieces', { count: of.pieces })} ·
						{/if}{t('table-import.scripts.lines', { count: of.lines })}</span
					>
				</h2>
				<ul>
					{#each rows as each (each.action ?? of)}
						<li>
							<button
								type="button"
								class="row"
								aria-current={row && row.script === of && row.action === each.action
									? 'true'
									: undefined}
								onclick={() => open(each)}
							>
								<Icon name={!each.action ? 'script' : each.action.press ? 'quickPlay' : 'timer'} />
								<span>{each.label}</span>
							</button>
						</li>
					{/each}
				</ul>
			</section>
		{:else}
			<NoneState icon="search" text={t('none.matches')} />
		{/each}
	</div>
{/snippet}

{#snippet heading()}
	{#if row && script}
		<header>
			{#if !beside.current}<BackButton
					label={t('table-import.scripts.back')}
					hideLabel
					onclick={() => (picked = undefined)}
				/>{/if}
			<div>
				<h2>{row.label}</h2>
				<p class="muted">{ownerWords(script)}</p>
			</div>
		</header>
	{/if}
{/snippet}
{#snippet steps()}
	{#if script}<ScriptSteps {script} part={row?.action?.part} chosen={step} onchoose={choose} />{/if}
{/snippet}
{#snippet code()}
	<CodeLines
		{lines}
		{lit}
		marked={script?.idle}
		label={t('table-import.scripts.code')}
		testid="script-code"
	/>
{/snippet}

<Page crumbs={[crumb]} full fill>
	{#snippet actions()}
		<IconButton
			icon="copy"
			label={t('table-import.scripts.copy')}
			disabled={!script}
			onclick={() => script && void copyText(script.code)}
		/>
	{/snippet}
	{#if !scripts}
		<Spinner label={t('table-import.scripts')} />
	{:else if !scripts.length}
		<NoneState fill icon="script" text={t('none.scripts')} testid="scripts-none" />
	{:else if beside.current}
		<Columns
			template="minmax(14rem, 17rem) minmax(18rem, 26rem) minmax(0, 1fr)"
			on
			joined
			start={list}
			end={code}
		>
			<div class="steps">{@render heading()}{@render steps()}</div>
		</Columns>
	{:else if !row}
		<Columns template="minmax(0, 1fr)" on joined>{@render list()}</Columns>
	{:else}
		<div class="one">
			{@render heading()}
			<Tabs
				bind:value={tab}
				tabs={[
					{ value: 'steps', label: t('table-import.scripts.steps') },
					{ value: 'code', label: t('table-import.scripts.code') }
				]}
			/>
			{#key tab}
				<Columns template="minmax(0, 1fr)" on joined>
					{#if tab === 'code'}{@render code()}{:else}<div class="steps">{@render steps()}</div>{/if}
				</Columns>
			{/key}
		</div>
	{/if}
</Page>

<style>
	h2,
	p,
	ul {
		margin: 0;
	}
	ul {
		padding: 0;
		list-style: none;
	}
	.find {
		padding: var(--space-3);
	}
	section h2 {
		display: flex;
		justify-content: space-between;
		gap: var(--space-2);
		padding: var(--space-3) var(--space-3) var(--space-1);
		color: var(--on-surface-muted);
		font-size: 0.9rem;
		overflow-wrap: anywhere;
	}
	section h2 .muted {
		flex: none;
	}
	.muted {
		color: var(--on-surface-muted);
		font-size: 0.85rem;
		font-weight: var(--text-weight);
	}
	.row {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: var(--space-3);
		width: 100%;
		min-height: var(--tap-target);
		padding: var(--space-2) var(--space-3);
		border: 0;
		border-inline-start: calc(0.25 * var(--space-2)) solid transparent;
		background: none;
		color: inherit;
		font: inherit;
		font-weight: 600;
		text-align: start;
		overflow-wrap: anywhere;
		cursor: pointer;
	}
	.row[aria-current] {
		border-color: var(--accent);
		background: var(--surface-hover);
	}
	header {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding-bottom: var(--space-3);
	}
	header h2 {
		font-size: var(--section-title-size);
	}
	.steps {
		padding: var(--space-3) var(--space-4);
	}
	/* The name and the tabs stay while what they show scrolls under them. */
	.one {
		display: grid;
		grid-template: auto auto minmax(0, 1fr) / minmax(0, 1fr);
		min-height: 0;
	}
	.one header {
		padding: var(--space-2) var(--space-3);
	}
</style>
