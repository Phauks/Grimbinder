<script lang="ts">
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { loadScriptText, type LoadedScript } from '#lib/core/data/index.ts';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import ImportBox from '#lib/features/scripts/ImportBox.svelte';
	import OnlineScripts from '#lib/features/scripts/OnlineScripts.svelte';
	import ScriptCheckDialog from '#lib/features/scripts/ScriptCheckDialog.svelte';
	import ScriptName from '#lib/features/scripts/ScriptName.svelte';
	import { chooseScript, currentScript } from '#lib/features/scripts/current-script.svelte.ts';
	import { ScriptFetchError } from '#lib/features/scripts/script-fetch-error.ts';
	import { relaxJson } from '#lib/core/data/relaxed-json.ts';
	import { reloadSavedScript, type ScriptSource } from '#lib/features/scripts/saved-scripts.ts';
	import type { ScriptListing } from '#lib/features/scripts/script-providers.ts';
	import { libraryConnectors } from '#lib/features/scripts/library-connectors.svelte.ts';
	import { targetText } from '#lib/features/scripts/target-text.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import type { Imported } from '#lib/features/scripts/imported.ts';
	import AddConnectorsDialog from './AddConnectorsDialog.svelte';
	import { searchableScripts, type ScriptChoice } from './script-choices.svelte.ts';

	/**
	 * Choose a script (Trevor, 2026-11-06, option B of "Custom script picker"): one sheet for
	 * every custom script, wherever a script is chosen (New game, a mode's script, a room
	 * vote's choice, /play). Everywhere lists this device's scripts, the Workshop's and the
	 * connectors' as one list; a place narrows it (Trevor, 2026-12-28, "B · places down the
	 * side", with Add connectors under them). The places run down the side where there is room,
	 * else they are a drop-down. Import (link, JSON, Upload File, Take a Photo) is the + in its
	 * header. A script chosen online is saved to Recent, as Search saves it.
	 */
	interface Props {
		open?: boolean;
		/** The script chosen now, marked in the list. */
		value?: ScriptChoice;
		/** A script was picked: a base script's id, or a saved script's `recent:` or `profile:`. */
		onpick: (choice: ScriptChoice) => void;
		/** Something other than a script was imported from its header. */
		onimported?: (added: Imported) => void;
	}

	let { open = $bindable(false), value, onpick, onimported }: Props = $props();

	const EVERYWHERE = 'everywhere';
	const DEVICE = 'device';
	const WORKSHOP = 'workshop';
	/** How many of each kind Everywhere lists while nothing is typed. */
	const FIRST = 5;
	/** One of those, or a connector's item. */
	let place = $state<string>(EVERYWHERE);
	let term = $state('');
	let busy = $state(false);
	let adding = $state(false);
	let adder: ImportBox | undefined = $state();

	const places = $derived([
		{ value: EVERYWHERE, label: t('modes.scriptSheet.everywhere') },
		{ value: DEVICE, label: t('modes.scriptSheet.device') },
		{ value: WORKSHOP, label: t('scripts.sources.workshop') }
	]);
	const connectors = $derived(
		libraryConnectors.list.map((c) => ({ value: c.item, label: c.file.name }))
	);
	const placeOptions = $derived([
		...places,
		...connectors.map((c) => ({ ...c, group: t('modes.scriptSheet.connectors') }))
	]);

	// Each time it opens: everywhere, nothing typed.
	$effect.pre(() => {
		if (!open) return;
		place = EVERYWHERE;
		term = '';
	});

	const GROUPS = ['recent', 'library'] as const;
	const deviceScripts = $derived.by(() => {
		const typed = term.trim().toLowerCase();
		return searchableScripts().filter(
			(o) =>
				!typed ||
				o.label.toLowerCase().includes(typed) ||
				(o.author?.toLowerCase().includes(typed) ?? false)
		);
	});

	function finish(choice: ScriptChoice) {
		open = false;
		onpick(choice);
	}

	/** Saves the script to Recent, then picks it there. */
	async function save(script: LoadedScript, source: ScriptSource) {
		await chooseScript(script, source);
		const saved = currentScript.saved;
		if (saved) finish(`recent:${saved.scriptId}`);
	}

	let checkOpen = $state(false);
	let checking = $state.raw<{ result: ReturnType<typeof loadScriptText>; source: ScriptSource }>();

	/** An online script: fetched, checked as Search checks it, then saved and picked. */
	async function pickListing(listing: ScriptListing) {
		const target = listing.target;
		busy = true;
		try {
			const data = await loadOfficialData();
			if (target.kind === 'saved') {
				const script = reloadSavedScript(target.saved, data);
				if (script) await save(script, target.saved.source);
				return;
			}
			const fetched = await targetText(target);
			const result = loadScriptText(relaxJson(fetched.text), data);
			if (!result.script || result.problems.some((p) => p.severity !== 'info')) {
				checking = { result, source: fetched.source };
				checkOpen = true;
			} else await save(result.script, fetched.source);
		} catch (e) {
			// A refused link or a missing script is expected; anything else is a bug worth logging.
			if (!(e instanceof ScriptFetchError)) reportError(e, { area: 'scripts', notify: false });
			toast(t('scripts.add.failed'), errorMessage(e));
		} finally {
			busy = false;
		}
	}
</script>

{#snippet placeButton(option: { value: string; label: string })}
	<button
		type="button"
		class="row place"
		aria-pressed={place === option.value}
		onclick={() => (place = option.value)}
	>
		{option.label}
	</button>
{/snippet}

{#snippet addConnectors()}
	<Button variant="quiet" icon="add" aria-haspopup="dialog" onclick={() => (adding = true)}>
		{t('modes.scriptSheet.addConnectors')}
	</Button>
{/snippet}

{#snippet device()}
	{#each GROUPS as group (group)}
		{@const rows = deviceScripts.filter((o) => o.group === group)}
		{@const short = place === EVERYWHERE && !term.trim() ? rows.slice(0, FIRST) : rows}
		{#if rows.length > 0}
			<section aria-label={t(`modes.scriptSearch.${group}`)}>
				<h3>{t(`modes.scriptSearch.${group}`)}</h3>
				<ul class="rows">
					{#each short as option (option.value)}
						<li>
							<button
								type="button"
								class="row"
								aria-pressed={option.value === value}
								onclick={() => finish(option.value)}
							>
								<ScriptName name={option.label} logoRoom={false}>
									{#snippet sub()}{[
											option.author ? t('player.byAuthor', { author: option.author }) : undefined,
											option.version ? t('player.version', { version: option.version }) : undefined
										]
											.filter(Boolean)
											.join(' · ')}{/snippet}
								</ScriptName>
							</button>
						</li>
					{/each}
				</ul>
				{#if short.length < rows.length}
					<Button variant="quiet" onclick={() => (place = DEVICE)}>
						{t('scripts.online.showAll', { count: rows.length })}
					</Button>
				{/if}
			</section>
		{/if}
	{/each}
{/snippet}

{#snippet online(source: string)}
	{#key source}
		<OnlineScripts
			{source}
			{term}
			disabled={busy}
			first={source === WORKSHOP && place === EVERYWHERE ? FIRST : undefined}
			onall={() => (place = WORKSHOP)}
			onpick={(l) => void pickListing(l)}
		/>
	{/key}
{/snippet}

<BottomSheet bind:open title={t('modes.scriptSheet.title')} height="85dvh" wide>
	{#snippet actions()}
		<IconButton icon="add" label={t('scripts.import.title')} onclick={() => adder?.open()} />
	{/snippet}
	<div class="sheet" data-testid="script-sheet">
		<div class="split">
			<nav class="side" aria-label={t('modes.scriptSheet.where')}>
				{#each places as option (option.value)}
					{@render placeButton(option)}
				{/each}
				<h3>{t('modes.scriptSheet.connectors')}</h3>
				{#each connectors as option (option.value)}
					{@render placeButton(option)}
				{/each}
				{@render addConnectors()}
			</nav>
			<div class="found">
				<div class="find">
					<span class="where">
						<Select
							label={t('modes.scriptSheet.where')}
							hideLabel
							value={place}
							options={placeOptions}
							onChange={(v) => (place = v)}
						/>
					</span>
					<SearchField
						bind:value={term}
						label={t('modes.scriptSearch.label')}
						placeholder={t('modes.scriptSearch.placeholder')}
						testid="script-sheet-search"
					/>
				</div>
				{#if place === EVERYWHERE}
					{@render device()}
					<section aria-label={t('scripts.sources.workshop')}>
						<h3>{t('scripts.sources.workshop')}</h3>
						{@render online(WORKSHOP)}
					</section>
					<section
						class:bare={connectors.length === 0}
						aria-label={t('modes.scriptSheet.connectors')}
					>
						<h3>{t('modes.scriptSheet.connectors')}</h3>
						<span class="add">{@render addConnectors()}</span>
						{#if connectors.length > 0}{@render online('connectors')}{/if}
					</section>
				{:else if place === DEVICE}
					{#if deviceScripts.length === 0}
						<NoneState icon="script" text={t('none.scripts')} />
					{/if}
					{@render device()}
				{:else}
					{@render online(place)}
				{/if}
			</div>
		</div>
	</div>
</BottomSheet>

<AddConnectorsDialog bind:open={adding} />
<!-- Beside the sheet, so its dialogs stay open as the sheet closes on a pick. -->
<ImportBox
	bind:this={adder}
	button={false}
	onadded={(added) => {
		open = false;
		onimported?.(added);
	}}
	onsaved={() => {
		const saved = currentScript.saved;
		if (saved) finish(`recent:${saved.scriptId}`);
	}}
/>
<ScriptCheckDialog
	bind:open={checkOpen}
	play
	result={checking?.result}
	source={checking?.source}
	onconfirm={(script, source) => void save(script, source)}
/>

<style>
	.sheet {
		container: script-chooser / inline-size;
		min-width: 0;
	}
	.split,
	.found,
	.side,
	section {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: var(--space-2);
		min-width: 0;
	}
	section {
		gap: 0;
	}
	section > :global(button),
	.add {
		justify-self: start;
	}
	.add {
		margin-block: var(--space-1);
	}
	.side {
		display: none;
	}
	.find {
		display: flex;
		gap: var(--space-2);
		align-items: center;
		min-width: 0;
	}
	.where {
		flex: 0 0 auto;
		width: calc(11 * var(--u));
		max-width: 45%;
	}
	.find > :global(:last-child) {
		flex: 1;
		min-width: 0;
	}
	/* Room for the places down the side, which then hold Add connectors too. */
	@container script-chooser (min-width: 40rem) {
		.split {
			grid-template-columns: calc(11 * var(--u)) minmax(0, 1fr);
			gap: var(--space-4);
		}
		.side {
			display: grid;
			position: sticky;
			top: 0;
			align-self: start;
			gap: var(--space-1);
		}
		.side > :global(button:last-child) {
			justify-self: start;
		}
		.where,
		.add,
		section.bare {
			display: none;
		}
	}
	h3 {
		margin: 0;
		padding-inline: var(--space-2);
		font-family: var(--font-control);
		font-size: 0.8rem;
		color: var(--on-surface-muted);
	}
	.rows {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.row {
		display: flex;
		align-items: center;
		width: 100%;
		min-height: var(--tap-target);
		padding: var(--space-1) var(--space-2);
		border: 1px solid transparent; /* px-ok: hairline border */
		border-radius: var(--card-radius);
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
		touch-action: manipulation;
	}
	.row:hover {
		background: var(--choice-background);
	}
	.row[aria-pressed='true'] {
		border-color: var(--choice-selected-border);
	}
	.row:focus-visible {
		outline: 3px solid var(--focus); /* px-ok: focus ring */
		outline-offset: -3px; /* px-ok: focus ring */
	}
	.place {
		overflow-wrap: anywhere;
	}
</style>
