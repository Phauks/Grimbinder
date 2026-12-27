<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import { jsonDiff } from '#lib/core/text/json-diff.ts';
	import { versionLabel } from '#lib/core/workshop/workshop-version.ts';
	import type { WorkshopDownload, WorkshopVersion } from '#lib/core/workshop/workshop.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import WaitingRows from '#lib/ui/layout/WaitingRows.svelte';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import FileCompare from '#lib/ui/primitives/FileCompare.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { fetchItemFile } from './workshop-api.ts';

	/**
	 * Two versions of a Workshop item compared line by line (plan M213). Only versions whose
	 * files are still kept are offered; looking isn't a download.
	 */
	interface Props {
		open?: boolean;
		id: string;
		/** The item's versions, newest first. */
		versions: readonly WorkshopVersion[];
		from: number;
		/** The other version; with `mine`, left out. */
		to?: number;
		/** A file still on this device, offered as "Your file" and compared first without `to`. */
		mine?: Pick<WorkshopDownload, 'file' | 'tests' | 'languages'>;
	}
	let { open = $bindable(false), id, versions, from, to, mine }: Props = $props();

	// As first asked for; the drop-downs change them.
	/** A version's number, or `mine`. */
	type Side = number | 'mine';
	// svelte-ignore state_referenced_locally
	let before = $state<Side>(from);
	// svelte-ignore state_referenced_locally
	let after = $state<Side>(to ?? 'mine');
	let changesOnly = $state(true);
	/** Two columns need the room. */
	const wide = new MediaQuery('min-width: 60rem', true);
	const sideBySide = $derived(wide.current && preferences.current.compareSideBySide);

	const named = (side: Side) =>
		side === 'mine'
			? t('workshop.compare.yours')
			: t('workshop.versionName', { version: versionLabel(side) });
	const options = $derived(
		[
			...(mine ? (['mine'] as const) : []),
			...versions.filter((v) => v.kept).map((v) => v.version)
		].map((side) => ({ value: String(side), label: named(side) }))
	);
	const side = (value: string): Side => (value === 'mine' ? value : Number(value));

	/** Each version's file, asked for once. */
	const fetched: Partial<Record<number, ReturnType<typeof fetchItemFile>>> = {};
	function load(version: Side) {
		if (version === 'mine') return Promise.resolve(mine!);
		let file = fetched[version];
		if (!file) {
			file = fetched[version] = fetchItemFile(id, version);
			// A failed one is asked for again next time.
			file.catch(() => delete fetched[version]);
		}
		return file;
	}
	const both = $derived(Promise.all([load(before), load(after)]));

	/** The file, and its tests and translations where they differ. */
	function sections([a, b]: Awaited<typeof both>, context: number) {
		return [
			{ title: '', diff: jsonDiff(a.file, b.file, context) },
			{
				title: t('workshop.compare.tests'),
				diff: jsonDiff(a.tests ?? {}, b.tests ?? {}, context)
			},
			{
				title: t('workshop.compare.words'),
				diff: jsonDiff(a.languages ?? {}, b.languages ?? {}, context)
			}
		].filter(({ diff }) => diff.changed + diff.added + diff.removed > 0);
	}
	const total = (list: ReturnType<typeof sections>) =>
		list.reduce(
			(sum, { diff }) => ({
				changed: sum.changed + diff.changed,
				added: sum.added + diff.added,
				removed: sum.removed + diff.removed
			}),
			{ changed: 0, added: 0, removed: 0 }
		);
</script>

<Dialog bind:open title={t('workshop.compare.title')} size="full">
	<div class="compare-versions">
		<div class="bar">
			<Select
				label={t('workshop.compare.from')}
				value={String(before)}
				{options}
				onChange={(value) => (before = side(value))}
			/>
			<Select
				label={t('workshop.compare.to')}
				value={String(after)}
				{options}
				onChange={(value) => (after = side(value))}
			/>
			<div class="switches">
				<Toggle
					label={t('workshop.compare.sideBySide')}
					checked={sideBySide}
					disabled={!wide.current}
					note={wide.current ? undefined : t('workshop.compare.narrow')}
					onChange={(on) => preferences.update({ compareSideBySide: on })}
				/>
				<Toggle
					label={t('workshop.compare.changesOnly')}
					checked={changesOnly}
					onChange={(on) => (changesOnly = on)}
				/>
			</div>
		</div>
		{#await both}
			<WaitingRows label={t('workshop.loading')} />
		{:then files}
			{@const list = sections(files, changesOnly ? 2 : Infinity)}
			{#if list.length === 0}
				<NoneState icon="changes" text={t('none.differences')} />
			{:else}
				<p class="counts">{t('workshop.compare.counts', total(list))}</p>
				{#each list as section (section.title)}
					{#if section.title}<h3>{section.title}</h3>{/if}
					<FileCompare
						rows={section.diff.rows}
						{sideBySide}
						beforeLabel={named(before)}
						afterLabel={named(after)}
						testid="workshop-compare"
					/>
				{/each}
			{/if}
		{:catch e}
			<NoneState text={errorMessage(e)} />
		{/await}
	</div>
</Dialog>

<style>
	.compare-versions {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: var(--space-3);
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: var(--space-3);
	}
	.switches {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
		margin-inline-start: auto;
	}
	.counts {
		margin: 0;
		color: var(--on-surface-muted);
	}
	h3 {
		margin: 0;
		font-size: 1em;
	}
</style>
