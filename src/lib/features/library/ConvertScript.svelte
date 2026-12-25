<script lang="ts">
	import { convertScript, wayFor } from '#lib/core/converters/convert-script.ts';
	import type { GameData } from '#lib/core/data/index.ts';
	import { loadScript } from '#lib/core/data/index.ts';
	import { libraryConverters } from '#lib/features/converters/library-converters.svelte.ts';
	import PieceList from '#lib/features/converters/PieceList.svelte';
	import PairList from '#lib/features/converters/PairList.svelte';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import { targetGame } from '#lib/features/converters/way-games.ts';
	import { chooseScript, currentScript } from '#lib/features/scripts/current-script.svelte.ts';
	import type { ScriptSource } from '#lib/features/scripts/saved-scripts.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { libraryKey } from './library-labels.ts';

	/**
	 * Makes a script into the same one for another game, with a converter from the Library
	 * (Trevor, 2026-12-24). What changes, stays and is left out is listed before Convert; the
	 * new script is saved beside the old one, as a variation of it.
	 */
	interface Props {
		open?: boolean;
		name: string;
		json: unknown[];
		source: ScriptSource;
		data: GameData | undefined;
		/** The new script's Library key, to open it. */
		onconverted?: (key: string) => void;
	}

	let { open = $bindable(false), name, json, source, data, onconverted }: Props = $props();

	const offered = $derived(libraryConverters.list.filter((c) => wayFor(c, json)));
	let picked = $state<string>();
	const converter = $derived(offered.find((c) => c.id === picked) ?? offered[0]);
	/** Which way the script goes, by the game its characters are from. */
	const way = $derived(converter && wayFor(converter, json));
	const game = $derived(way && targetGame(way.to));
	const made = $derived(way && game ? convertScript(json, way, game) : undefined);

	async function convert() {
		if (!made || !data) return;
		open = false;
		try {
			const loaded = loadScript(made.json, data).script;
			if (!loaded) return;
			await chooseScript(loaded, { kind: 'built', variationOf: { name, source, json } });
			const saved = currentScript.saved;
			if (saved && saved.scriptId !== 'unsaved') onconverted?.(libraryKey({ json: saved.json }));
		} catch (e) {
			reportError(e, { area: 'library' });
		}
	}
</script>

{#if converter && way}
	<Dialog bind:open title={t('converters.title', { name })}>
		<div class="body" data-testid="convert-script">
			<Select
				label={t('converters.with')}
				value={converter.id}
				options={offered.map((c) => ({ value: c.id, label: c.name }))}
				onChange={(id) => (picked = id)}
			/>
			{#if made}
				{#if made.leftOut.length}
					<section data-testid="convert-left-out">
						<h3>{t('converters.leftOut')}</h3>
						<PieceList {way} characters={made.leftOut} />
						<p class="why">{t('converters.leftOutWhy', { game: way.to.name })}</p>
					</section>
				{/if}
				{#if made.kept.length}
					<section data-testid="convert-kept">
						<h3>{t('converters.kept')}</h3>
						<PieceList {way} characters={made.kept} />
						<p class="why">{t('converters.keptWhy', { game: way.to.name })}</p>
					</section>
				{/if}
				<section>
					<h3>{t('converters.changed')}</h3>
					<PairList {way} pairs={made.changed} />
				</section>
			{:else}
				<p role="status">{t('converters.needsGame', { game: way.to.name })}</p>
			{/if}
		</div>
		{#snippet actions()}
			<ModalActions
				disabled={!made || !data}
				confirmLabel={t('converters.action')}
				confirmIcon="convert"
				onCancel={() => (open = false)}
				onConfirm={() => void convert()}
			/>
		{/snippet}
	</Dialog>
{/if}

<style>
	.body {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
	}
	h3 {
		margin: 0 0 var(--space-1);
		font-size: 1em;
		color: var(--heading);
	}
	p {
		margin: 0;
	}
	.why {
		color: var(--on-surface-muted);
	}
</style>
