<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { savedFiles } from '#lib/features/game-designer/saved-files.ts';
	import { isEmptyDraft, modeDraft } from '#lib/features/game-designer/draft.svelte.ts';
	import { gameTalk } from '#lib/features/helper/helper-talk.svelte.ts';
	import type { TableGroup, TablePicture } from '#lib/core/tabletop-simulator/table-file.ts';
	import {
		characterKeys,
		gameFromTable,
		isUnfinished,
		tablePictures
	} from '#lib/core/tabletop-simulator/to-game.ts';
	import { opening } from '#lib/features/open-table/opening.svelte.ts';
	import { savedTables } from '#lib/features/open-table/saved-tables.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Columns from '#lib/ui/layout/Columns.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Meter from '#lib/ui/primitives/Meter.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import SortPicture from './SortPicture.svelte';
	import GetTable from './GetTable.svelte';
	import { needsSignIn } from '#lib/features/open-table/sheet.ts';
	import { copiedPictures } from './table-images.ts';
	import { tableImport } from './table-import.svelte.ts';
	import Picture from './TablePicture.svelte';

	/**
	 * A Tabletop Simulator table's cards laid out to be sorted into a game (Trevor, 2026-12-26,
	 * picked "A: Cards laid out"): choosing one opens what it is brought in as, beside the cards
	 * on a computer and over them elsewhere, and a whole deck can be set at once. Make draft
	 * opens the game in the Game designer, to finish what the table can't say.
	 */
	const beside = new MediaQuery('min-width: 56rem', true);

	const table = $derived(tableImport.table);
	const all = $derived(table ? tablePictures(table) : []);
	const characters = $derived(all.filter((p) => p.use === 'character'));
	const keys = $derived(characterKeys(all));
	const count = (use: TablePicture['use']) => all.filter((p) => p.use === use).length;
	const unfinished = $derived(all.filter((p) => isUnfinished(p, keys)));

	let chosen = $state<string>();
	const at = $derived(
		Math.max(
			0,
			all.findIndex((p) => p.key === chosen)
		)
	);
	const current = $derived(all[at]);
	let sheet = $state(false);
	let notesOpen = $state(false);

	/** Bringing in another while this one is being sorted. */
	let another = $state(false);
	let sorted = tableImport.table;
	$effect.pre(() => {
		if (tableImport.asked) another = true;
		if (tableImport.table === sorted) return;
		sorted = tableImport.table;
		another = false;
	});

	function choose(picture: TablePicture | undefined) {
		if (!picture) return;
		chosen = picture.key;
		if (!beside.current) sheet = true;
	}
	/** The next one that needs something, after the one that is open. */
	const nextUnfinished = () => choose(unfinished.find((p) => all.indexOf(p) > at) ?? unfinished[0]);

	const groupName = (group: TableGroup) => group.name || t(`table-import.group.${group.kind}`);
	const ALL = ['good', 'evil', 'reminder', 'out'] as const;
	type All = (typeof ALL)[number];
	const isAs = (p: TablePicture): All => (p.use === 'character' ? p.side : p.use);
	const allAs = ({ pictures }: TableGroup): All | undefined => {
		const first = isAs(pictures[0]);
		return pictures.every((p) => isAs(p) === first) ? first : undefined;
	};
	const setAll = ({ pictures }: TableGroup, as: All) =>
		tableImport.change(
			pictures,
			as === 'good' || as === 'evil' ? { use: 'character', side: as } : { use: as }
		);

	let replacing = $state(false);
	let making = $state(false);
	let copied = $state(0);

	void savedTables.load();
	async function keep() {
		const saved = tableImport.saved();
		try {
			if (saved) await savedTables.add(saved);
		} catch {
			toast(t('table-import.notKept'));
		}
	}

	const make = () => (isEmptyDraft(modeDraft.current) ? void draft() : (replacing = true));

	async function draft() {
		if (!table || making) return;
		making = true;
		copied = 0;
		try {
			const from = $state.snapshot(table);
			const wanted = $state.snapshot(characters);
			const images = await copiedPictures(wanted, (done) => (copied = done));
			const file = gameFromTable(from, images, {
				taken: savedFiles().map((saved) => saved.id),
				unnamed: (n) => t('table-import.numbered', { n })
			});
			gameTalk.clear();
			modeDraft.replace({ file });
			tableImport.made();
			const missing = wanted.length - images.size;
			await goto(resolve('/game-designer'));
			const gone = missing && t('table-import.noPictures', { count: missing });
			const more = needsSignIn(wanted.map(({ url }) => url)) ? t('table-import.signIn') : '';
			const next = [gone, more].filter(Boolean).join(' ') || t('table-import.madeLine');
			// Publishing the game would share the copies its characters now carry.
			toast(t('table-import.made'), images.size ? `${next} ${t('table-import.rights')}` : next);
		} finally {
			making = false;
		}
	}
</script>

<svelte:window onpagehide={() => tableImport.flush()} />

{#snippet steps()}
	<IconButton
		icon="back"
		label={t('table-import.previous')}
		disabled={at === 0}
		onclick={() => (chosen = all[at - 1]?.key)}
	/>
	<IconButton
		icon="forward"
		label={t('table-import.next')}
		disabled={at >= all.length - 1}
		onclick={() => (chosen = all[at + 1]?.key)}
	/>
{/snippet}

{#snippet pane()}
	<div class="pane">
		<header>
			<h2>{current?.name || t('table-import.noName')}</h2>
			{@render steps()}
		</header>
		{#if current}<SortPicture picture={current} {characters} />{/if}
	</div>
{/snippet}

{#snippet bar()}
	<!-- Always there, so nothing moves once everything has a name. -->
	<Button variant="quiet" icon="warning" disabled={!unfinished.length} onclick={nextUnfinished}
		>{t('table-import.unfinished', { count: unfinished.length })}</Button
	>
	<Button
		icon="deal"
		disabled={!tableImport.layout}
		onclick={() => {
			const saved = tableImport.saved();
			if (!saved) return;
			const { leftOut, lostCards } = tableImport.layout ?? {};
			opening.send({ table: saved, leftOut, lostCards });
			void goto(resolve('/open-table'));
		}}>{t('table-import.toTable')}</Button
	>
	<Button variant="accent" icon="buildMode" disabled={!characters.length} onclick={make}
		>{t('table-import.make')}</Button
	>
{/snippet}

{#if table && !another}
	<Page
		crumbs={[{ label: t('table-import.from') }]}
		title={table.name || t('table-import.unnamed')}
		full
		fill
		toolbar={bar}
	>
		{#snippet subtitle()}<span data-testid="table-import-summary"
				>{[
					t('table-import.characters', { count: characters.length }),
					t('table-import.reminders', { count: count('reminder') }),
					t('table-import.out', { count: count('out') })
				].join(' · ')}</span
			>{/snippet}
		{#snippet actions()}
			<IconButton icon="add" label={t('table-import.another')} onclick={() => (another = true)} />
			<IconButton
				icon={tableImport.kept ? 'check' : 'save'}
				label={t(tableImport.kept ? 'table-import.kept' : 'open-table.save')}
				disabled={tableImport.kept || !tableImport.layout}
				onclick={() => void keep()}
			/>
			<IconButton
				icon="notes"
				label={t('table-import.notes')}
				disabled={!table.notes.length}
				onclick={() => (notesOpen = true)}
			/>
		{/snippet}
		<Columns
			template="minmax(0, 1fr) minmax(20rem, 27%)"
			on={beside.current}
			joined
			end={beside.current ? pane : undefined}
			endLabel={t('table-import.picture')}
		>
			<div class="groups" data-testid="table-import-groups">
				{#each table.groups as group, i (i)}
					<section style:--tiles={group.pictures.length}>
						<header>
							<h2>{groupName(group)}</h2>
							<CountBadge count={group.pictures.length} />
							<div class="all">
								<Select
									label={t('table-import.all', { group: groupName(group) })}
									hideLabel
									value={allAs(group)}
									placeholder={t('table-import.mixed')}
									options={ALL.map((value) => ({ value, label: t(`table-import.all.${value}`) }))}
									onChange={(as) => setAll(group, as)}
								/>
							</div>
						</header>
						<div class="cards">
							{#each group.pictures as picture (picture.key)}
								{@const out = picture.use === 'out'}
								<button
									type="button"
									class="tile"
									class:out
									class:on={beside.current && picture === current}
									aria-pressed={beside.current ? picture === current : undefined}
									onclick={() => choose(picture)}
								>
									<span class="face">
										<Picture {picture} />
										{#if picture.copies > 1}<span class="copies"
												><CountBadge count={picture.copies} times /></span
											>{/if}
									</span>
									<span class="name" class:missing={!out && isUnfinished(picture, keys)}
										>{picture.name || t(out ? 'table-import.leftOut' : 'table-import.noName')}</span
									>
								</button>
							{/each}
						</div>
					</section>
				{:else}
					<NoneState icon="uploadFile" text={t('table-import.noCards')} fill />
				{/each}
			</div>
		</Columns>
	</Page>
{:else}
	<GetTable onback={table ? () => (another = false) : undefined} />
{/if}

{#if current}
	<Dialog
		bind:open={() => sheet && !beside.current, (open) => (sheet = open)}
		title={current.name || t('table-import.noName')}
		size="full"
		headActions={steps}
	>
		<SortPicture picture={current} {characters} />
	</Dialog>
{/if}

<Dialog bind:open={notesOpen} title={t('table-import.notes')} size="full">
	{#each table?.notes ?? [] as note, i (i)}
		<section class="note">
			{#if note.title}<h3>{note.title}</h3>{/if}
			<p>{note.body}</p>
		</section>
	{/each}
</Dialog>

<Dialog
	open={making}
	title={t('table-import.making')}
	closeButton={false}
	beforeClose={() => false}
>
	<div class="making">
		<Meter have={copied} of={characters.length} />
		<p role="status">
			{t('table-import.makingLine', { done: copied, all: characters.length })}
		</p>
	</div>
</Dialog>

<ConfirmDialog
	bind:open={replacing}
	title={t('modes.builder.openReplace', { name: table?.name || t('table-import.unnamed') })}
	danger
	onConfirm={() => void draft()}
>
	<p>{t('modes.builder.openReplaceBody')}</p>
</ConfirmDialog>

<ConfirmDialog
	open={!!tableImport.waiting}
	title={t('table-import.replace', {
		name: tableImport.waiting?.name || t('table-import.unnamed')
	})}
	description={t('table-import.replaceLine', { name: table?.name || t('table-import.unnamed') })}
	danger
	onConfirm={() => tableImport.answer(true)}
	onCancel={() => tableImport.answer(false)}
/>

<style>
	h2 {
		margin: 0;
		font-size: var(--section-title-size);
	}
	.groups {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
		padding: var(--space-3) var(--space-4) var(--space-5);
	}
	/* A mod can have thousands of cards: a deck off the screen is not drawn or loaded. */
	section {
		content-visibility: auto;
		contain-intrinsic-size: auto 20rem;
	}
	section > header,
	.pane > header {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap-target);
		margin-bottom: var(--space-2);
	}
	section h2,
	.pane h2 {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.pane h2 {
		flex: 1;
	}
	.all {
		flex: none;
		width: 12rem;
		margin-inline-start: auto;
	}
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(7rem, 1fr));
		gap: var(--space-3);
	}
	.tile {
		display: grid;
		gap: var(--space-1);
		align-content: start;
		min-width: 0;
		padding: var(--space-1);
		border: 0;
		border-radius: var(--radius-md);
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	.tile.on {
		outline: 0.15rem solid var(--accent);
		/* Inside the tile: a deck cuts off what is drawn past its edge. */
		outline-offset: -0.15rem;
		background: var(--surface-hover);
	}
	.face {
		position: relative;
		display: block;
	}
	.out .face {
		opacity: 0.4;
		filter: grayscale(0.7);
	}
	.copies {
		position: absolute;
		right: var(--space-1);
		bottom: var(--space-1);
	}
	.name {
		overflow: hidden;
		text-align: center;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.out .name {
		color: var(--on-surface-muted);
	}
	.missing {
		color: var(--accent);
	}
	.pane {
		padding: var(--space-2) var(--space-4) var(--space-4);
	}
	.note p {
		margin: 0 0 var(--space-4);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.making {
		display: grid;
		gap: var(--space-2);
	}
	.making p {
		margin: 0;
	}
</style>
