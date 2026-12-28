<script lang="ts">
	import { untrack } from 'svelte';
	import { convertScript, wayFor } from '#lib/core/converters/convert-script.ts';
	import { gameCharacterEntries } from '#lib/core/data/game-characters.ts';
	import type { GameData } from '#lib/core/data/index.ts';
	import { loadScript, type LoadedScript } from '#lib/core/data/index.ts';
	import { libraryConverters } from '#lib/features/converters/library-converters.svelte.ts';
	import PieceList from '#lib/features/converters/PieceList.svelte';
	import PairList from '#lib/features/converters/PairList.svelte';
	import { targetGame } from '#lib/features/converters/way-games.ts';
	import {
		workshopConverters,
		type SharedConverter
	} from '#lib/features/converters/workshop-converters.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import type { ScriptSource } from '#lib/features/scripts/saved-scripts.ts';
	import { downloadItem } from '#lib/features/workshop/workshop-api.ts';
	import { addDownload } from '#lib/features/workshop/workshop-library.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';

	/**
	 * Makes a script into the same one for another game (Trevor, 2026-12-24). What changes,
	 * stays and is left out is listed before Convert; the new script goes to `onconverted`, to be
	 * saved beside the old one as a variation of it. It uses a converter from the Library, else
	 * one from the Workshop, which Convert adds (Trevor, 2026-12-28).
	 */
	interface Props {
		open?: boolean;
		name: string;
		json: readonly unknown[];
		source: ScriptSource;
		data: GameData | undefined;
		onconverted: (script: LoadedScript, source: ScriptSource) => void;
		/** The new script is played at once, which the button says. */
		play?: boolean;
	}

	let {
		open = $bindable(false),
		name,
		json,
		source,
		data,
		onconverted,
		play = false
	}: Props = $props();

	const own = $derived(libraryConverters.list.filter((c) => wayFor(c, json)));
	/** The Workshop's, and the script they were found for. */
	let found = $state.raw<{ json: readonly unknown[]; list: SharedConverter[] }>();
	const shared = $derived(found?.json === json ? found.list : undefined);
	let failure = $state('');
	$effect(() => {
		if (!open || own.length > 0 || shared) return;
		const wanted = json;
		untrack(() => {
			failure = '';
			workshopConverters(wanted).then(
				(list) => (found = { json: wanted, list }),
				(e: unknown) => (failure = errorMessage(e))
			);
		});
	});

	const offered = $derived(
		own.length > 0
			? own.map((converter) => ({ key: converter.id, converter, item: undefined }))
			: (shared ?? []).map(({ item, converter }) => ({ key: item, converter, item }))
	);
	let picked = $state<string>();
	const chosen = $derived(offered.find((o) => o.key === picked) ?? offered[0]);
	/** Which way the script goes, by the game its characters are from. */
	const way = $derived(chosen && wayFor(chosen.converter, json));
	const game = $derived(way && targetGame(way.to));
	/** The game's characters a script may only name, so one with no partner still comes along. */
	const known = $derived(
		way?.from.id === undefined ? undefined : gameCharacterEntries(way.from.id)
	);
	const made = $derived(way && game ? convertScript(json, way, game, known) : undefined);
	let adding = $state(false);

	async function convert() {
		const script = made && data && loadScript(made.json, data).script;
		if (!script) return;
		const variationOf = { name, source, json: [...json] };
		const item = chosen?.item;
		if (item) {
			adding = true;
			try {
				await addDownload('converter', await downloadItem(item));
			} catch (e) {
				toast(t('workshop.downloadFailed'), errorMessage(e));
				return;
			} finally {
				adding = false;
			}
			// Cancelled while it was being added.
			if (!open) return;
		}
		open = false;
		onconverted(script, { kind: 'built', variationOf });
	}
</script>

<Dialog bind:open title={t('converters.title', { name })}>
	<div class="body" data-testid="convert-script">
		{#if chosen && way}
			{#if offered.length > 1}
				<Select
					label={t('converters.with')}
					value={chosen.key}
					options={offered.map((o) => ({ value: o.key, label: o.converter.name }))}
					onChange={(key) => (picked = key)}
				/>
			{/if}
			{#if chosen.item}
				<p class="why">{t('converters.adds', { name: chosen.converter.name })}</p>
			{/if}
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
		{:else if shared}
			<p>{t('scripts.check.unknown')}</p>
			<NoneState icon="convert" text={t('none.converters')} />
		{:else}
			<p role="status">{failure || t('workshop.loading')}</p>
		{/if}
	</div>
	{#snippet actions()}
		<ModalActions
			disabled={!made || !data || adding}
			confirmLabel={t(play ? 'converters.play' : 'converters.action')}
			confirmIcon="convert"
			onCancel={() => (open = false)}
			onConfirm={() => void convert()}
		/>
	{/snippet}
</Dialog>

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
