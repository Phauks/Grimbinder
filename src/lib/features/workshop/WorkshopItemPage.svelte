<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { loadScript } from '#lib/core/data/script.ts';
	import {
		workshopItemHref,
		type WorkshopItem,
		type WorkshopPage
	} from '#lib/core/workshop/workshop.ts';
	import { withIssue } from '#lib/core/workshop/workshop-issues.ts';
	import { managesItem } from '#lib/core/workshop/workshop-people.ts';
	import { AccountApiError } from '#lib/features/account/account-api.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { playScript } from '#lib/features/scripts/current-script.svelte.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Crumbs from '#lib/ui/layout/Crumbs.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import ItemFiles from './ItemFiles.svelte';
	import AuthorLink from './AuthorLink.svelte';
	import CollectDialog from './CollectDialog.svelte';
	import ItemFeedback from './ItemFeedback.svelte';
	import ItemIssues from './ItemIssues.svelte';
	import ItemNeeds from './ItemNeeds.svelte';
	import ItemPeople from './ItemPeople.svelte';
	import ItemReviews from './ItemReviews.svelte';
	import NewIssueDialog from './NewIssueDialog.svelte';
	import ReviewDialog from './ReviewDialog.svelte';
	import VersionList from './VersionList.svelte';
	import PictureHosts from './PictureHosts.svelte';
	import { KIND_PAGES } from './kinds/kind-pages.ts';
	import type { KindView } from './kinds/kind-view.ts';
	import ReplaceDialog from './ReplaceDialog.svelte';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import SharePanel from '#lib/ui/share/SharePanel.svelte';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import {
		downloadItem,
		fetchItemPage,
		setFavourite,
		setHidden,
		takeDown
	} from './workshop-api.ts';
	import {
		addDownload,
		libraryVersion,
		ReplaceError,
		unsubscribe
	} from './workshop-library.svelte.ts';
	import { countLabel, gameName, kindIcon, playersText, typeName } from './workshop-text.ts';

	/**
	 * One Workshop item's own page (Trevor, 2026-12-17: "every download ... should get it's own
	 * page, not just a modal"): Download and Play, its facts with the version apart from the last
	 * update, what it needs (downloaded with it unless switched off), and every version's notes.
	 */
	let { id }: { id: string } = $props();

	let page = $state.raw<WorkshopPage | undefined>();
	/** Why the page can't be shown; empty while it loads or once it has. */
	let problem = $state('');
	/** Overview, then what the item is made of and what changed (round 2, Trevor 2026-12-18). */
	type ItemTab = 'overview' | 'files' | 'reviews' | 'issues' | 'versions';
	let tab = $state<ItemTab>('overview');
	let withNeeds = $state(true);
	let busy = $state(false);
	let sharing = $state(false);
	/** Who works on it, for those who do. */
	let showPeople = $state(false);
	/** Whoever manages it or an admin takes it down, after typing its name. */
	let takingDown = $state(false);
	/** What a download would replace in the Library, until the person says it may. */
	let replacing = $state<string | undefined>();
	/** Writing a review, set to the Yes or No tapped to get there. */
	let reviewing = $state(false);
	let recommend = $state<boolean | undefined>();
	/** A new issue is being written. */
	let newIssue = $state(false);
	/** Adding it to one of the user's collections. */
	let collecting = $state(false);
	/** Update asks first, showing what changed since the version in the Library. */
	let updating = $state(false);

	/** The kind's own state and button, when it has one (`kinds/kind-pages.ts`). */
	let view = $state.raw<KindView | undefined>();

	onMount(() => {
		void (async () => {
			try {
				page = await fetchItemPage(id);
				if (!page) problem = t('workshop.gone');
				else {
					view = KIND_PAGES[page.item.kind].view?.();
					await view?.load(id, page.hidden);
				}
			} catch (e) {
				problem = errorMessage(e);
			}
		})();
	});

	onMount(() => () => view?.close?.());

	/** Gone for good; Search no longer lists it. */
	async function confirmTakeDown() {
		if (!page) return;
		busy = true;
		try {
			await takeDown(page.item.id);
			toast(t('workshop.takenDown', { name: page.item.name }));
			await goto(resolve('/scripts'));
		} catch (e) {
			toast(t('workshop.takeDownFailed'), errorMessage(e));
		} finally {
			busy = false;
		}
	}

	/** An admin hides it after a report, or shows it again (Trevor, 2026-12-18). */
	async function toggleHidden() {
		if (!page) return;
		const hidden = !page.hidden;
		busy = true;
		try {
			await setHidden(page.item.id, hidden);
			page = { ...page, hidden };
		} catch (e) {
			toast(t('workshop.takeDownFailed'), errorMessage(e));
		} finally {
			busy = false;
		}
	}

	const item = $derived(page?.item);
	/** Who accepted working on it; those still invited show only in the dialog. */
	const collaborators = $derived((page?.people ?? []).filter((person) => person.accepted));

	const have = $derived(item ? libraryVersion(item.id) : undefined);
	const current = $derived(item !== undefined && have === item.version);
	const tabs = $derived<{ value: ItemTab; label: string; count?: number }[]>([
		{ value: 'overview', label: t('workshop.overview') },
		{ value: 'files', label: t('workshop.files') },
		{ value: 'reviews', label: t('workshop.reviews'), count: page?.reviews.count },
		{ value: 'issues', label: t('workshop.issues'), count: page?.issues.open },
		{ value: 'versions', label: t('workshop.versions'), count: page?.versions.length }
	]);
	/** What it needs that isn't in the Library yet, as the newest versions go. */
	const missing = $derived((page?.needs ?? []).filter((n) => libraryVersion(n.id) === undefined));
	/** The versions newer than the Library's, newest first, for Update's What's new. */
	const newer = $derived(
		have === undefined ? [] : (page?.versions ?? []).filter((v) => v.version > have)
	);
	const playable = $derived(item !== undefined && KIND_PAGES[item.kind].playable === true);
	const kindPage = $derived(item && KIND_PAGES[item.kind]);
	/** A collection's own items always come with it; Needs lists only what those need. */
	const holds = (need: WorkshopItem) =>
		kindPage?.subscribes === true && item?.needs.includes(need.id) === true;

	/** The game it is for: one the app has, else a Workshop game it needs, else itself. */
	function itemGameName(game: string | undefined): string {
		return gameName(game, [...(page?.needs ?? []), ...(item ? [item] : [])]);
	}

	const date = (at: number) => intl.date(at, { dateStyle: 'medium' });

	/** Adds it, and what it needs unless switched off, to the Library: needs first. */
	async function download(replace = false): Promise<boolean> {
		if (!item || busy) return false;
		busy = true;
		try {
			for (const need of missing.filter((n) => withNeeds || holds(n))) {
				await addDownload(need.kind, await downloadItem(need.id), replace);
			}
			const got = await downloadItem(item.id);
			// A background keeps the settings changed on this page.
			const file = view?.fileForDownload ? view.fileForDownload(got.file) : got.file;
			await addDownload(item.kind, { ...got, file }, replace);
			page = page && { ...page, item: { ...item, downloads: item.downloads + 1 } };
			toast(kindPage?.subscribes ? t('workshop.subscribed') : t('workshop.downloaded'));
			return true;
		} catch (e) {
			if (e instanceof ReplaceError) replacing = e.existing;
			else toast(t('workshop.downloadFailed'), errorMessage(e));
			return false;
		} finally {
			busy = false;
		}
	}

	/** A script plays at once without saving; a mode or rule is added, then New game opens. */
	async function play() {
		if (!item) return;
		if (item.kind === 'script') {
			try {
				const { file, version } = await downloadItem(item.id);
				const script = loadScript(file, await loadOfficialData()).script;
				if (!script) throw new Error(t('workshop.notAScript'));
				playScript(script, { kind: 'workshop', id: item.id, workshopVersion: version });
			} catch (e) {
				toast(t('workshop.downloadFailed'), errorMessage(e));
				return;
			}
		} else if (!current && !(await download())) {
			return;
		}
		await goto(resolve('/new'));
	}

	async function toggleFavourite() {
		if (!page) return;
		if (account.status !== 'signed-in') {
			toast(t('workshop.favouriteSignIn'));
			return;
		}
		const on = !page.favourite;
		try {
			const { favourites } = await setFavourite(page.item.id, on);
			page = { ...page, favourite: on, item: { ...page.item, favourites } };
		} catch (e) {
			if (!(e instanceof AccountApiError && e.status === 401)) {
				toast(t('workshop.downloadFailed'), errorMessage(e));
			}
		}
	}

	function writeReview(answer?: boolean) {
		recommend = answer;
		reviewing = true;
	}

	const shareUrl = $derived(
		typeof location === 'undefined' ? undefined : `${location.origin}${workshopItemHref(id)}`
	);
</script>

{#snippet facts(i: WorkshopItem)}
	<dl class="facts">
		<dt>{t('workshop.fact.author')}</dt>
		<dd><AuthorLink name={i.author} /></dd>
		{#if collaborators.length}
			<dt>{t('workshop.people.title')}</dt>
			<dd data-testid="workshop-collaborators">
				{#each collaborators as { name }, index (name)}{index ? ', ' : ''}<AuthorLink
						{name}
					/>{/each}
			</dd>
		{/if}
		{#if i.kind !== 'game'}
			<dt>{t('workshop.fact.game')}</dt>
			<!-- A laurel or background fits any game. -->
			<dd>{i.game ? itemGameName(i.game) : t('workshop.playersAny')}</dd>
		{/if}
		{#if i.type !== undefined}
			<dt>{t('workshop.filter.type')}</dt>
			<dd>{typeName(i.game, i.type)}</dd>
		{/if}
		{#if i.count !== undefined}
			<dt>{countLabel(i.kind)}</dt>
			<dd class="num">{intl.number(i.count)}</dd>
		{/if}
		{#each (page && kindPage?.facts?.(page)) ?? [] as fact (fact.testid)}
			<dt>{fact.label}</dt>
			<dd class="num" data-testid={fact.testid}>{fact.value}</dd>
		{/each}
		{#if i.kind !== 'info-tokens'}
			<dt>{t('workshop.fact.players')}</dt>
			<dd>{playersText(i)}</dd>
		{/if}
		<dt>{t('workshop.fact.version')}</dt>
		<dd class="num" data-testid="workshop-version">{intl.number(i.version)}</dd>
		<dt>{t('workshop.fact.updated')}</dt>
		<dd>{date(i.updated)}</dd>
		<dt>{t('workshop.fact.published')}</dt>
		<dd>{date(i.published)}</dd>
		<dt>{t('workshop.fact.downloads')}</dt>
		<dd class="num" data-testid="workshop-downloads">{intl.number(i.downloads)}</dd>
		<dt>{t('workshop.fact.tags')}</dt>
		<dd>
			{#if i.tags.length === 0}
				<NoneState />
			{:else}
				<span class="tags">
					{#each i.tags as tag (tag)}<span class="tag">{tag}</span>{/each}
				</span>
			{/if}
		</dd>
	</dl>
{/snippet}

{#snippet panel(which: ItemTab)}
	{#if page}
		{@const shown = page}
		{#if which === 'files'}
			<ItemFiles item={shown.item} versions={shown.versions} hidden={shown.hidden} />
		{:else if which === 'reviews'}
			<ItemReviews
				item={shown.item}
				reviews={shown.reviews}
				mine={shown.role !== undefined}
				onWrite={writeReview}
				onChanged={(reviews) => (page = page && { ...page, reviews })}
			/>
		{:else if which === 'issues'}
			<ItemIssues
				item={shown.item}
				issues={shown.issues}
				mine={shown.role !== undefined}
				onNew={() => (newIssue = true)}
				onChanged={(issues) => (page = page && { ...page, issues })}
			/>
		{:else if which === 'versions'}
			<VersionList versions={shown.versions} testid="workshop-versions" full />
		{:else}
			{@const section = {
				id,
				item: shown.item,
				hidden: shown.hidden,
				view,
				needs: shown.needs
			}}
			{#if kindPage?.above}
				<kindPage.above {...section} />
			{/if}
			<PageSection title={t('workshop.about')}>
				{#if shown.item.about}
					<p class="about">{shown.item.about}</p>
				{:else}
					<NoneState />
				{/if}
			</PageSection>

			{#if kindPage?.below}
				<kindPage.below {...section} />
			{/if}

			<ItemNeeds needs={shown.needs.filter((n) => !holds(n))} bind:withNeeds />
			<PictureHosts {id} kind={shown.item.kind} hidden={shown.hidden} />
			{#if kindPage?.end}
				<kindPage.end {...section} />
			{/if}
		{/if}
	{/if}
{/snippet}

<Page title={item?.name ?? (problem ? t('workshop.gone') : t('workshop.loading'))}>
	{#snippet subtitle()}
		<!-- Always there, so the title doesn't move when the item arrives. -->
		<Crumbs crumbs={[{ label: t('scripts.heading'), href: resolve('/scripts') }]}>
			{#if item}
				<Icon name={kindIcon(item.kind)} />
				{t(`workshop.kind.${item.kind}`)}{item.kind === 'game' || !item.game
					? ''
					: ` · ${itemGameName(item.game)}`}
			{/if}
		</Crumbs>
	{/snippet}
	{#snippet actions()}
		<IconButton
			icon="share"
			label={t('workshop.share')}
			disabled={!page}
			onclick={() => (sharing = true)}
		/>
		<!-- Reports go to the admins' inbox, with this page's path (Trevor, 2026-12-18). -->
		<IconButton
			icon="flag"
			label={t('workshop.report')}
			disabled={!page}
			onclick={() =>
				reportDialog.show({ kind: 'workshop', title: item ? `${item.name}: ` : undefined })}
		/>
	{/snippet}
	{#snippet side()}
		<div class="side">
			<div class="buttons">
				{#if current && item && kindPage?.subscribes}
					<Button
						icon="check"
						aria-pressed="true"
						disabled={busy}
						onclick={() => {
							unsubscribe(item.id);
							toast(t('workshop.unsubscribed'));
						}}>{t('workshop.subscribed')}</Button
					>
				{:else if current}
					<Button icon="check" disabled>{t('workshop.inLibrary')}</Button>
				{:else}
					<Button
						icon="download"
						disabled={!item || busy || page?.hidden}
						onclick={() => (have === undefined ? void download() : (updating = true))}
					>
						{have === undefined || !item
							? kindPage?.subscribes
								? t('workshop.subscribe')
								: t('workshop.download')
							: t('workshop.update', { version: item.version })}
					</Button>
				{/if}
				{#if view}
					{@const own = view}
					<Button
						variant="accent"
						icon={own.icon}
						disabled={busy || !own.ready()}
						onclick={() => void own.act(async () => current || (await download()))}
						>{own.label()}</Button
					>
				{:else}
					<Button
						variant="accent"
						icon="quickPlay"
						disabled={!item || busy || !playable || page?.hidden}
						onclick={() => void play()}>{t('workshop.play')}</Button
					>
				{/if}
			</div>
			{#if item}{@render facts(item)}{/if}
			{#if page}
				<ItemFeedback
					{page}
					onReview={() => writeReview()}
					onFavourite={toggleFavourite}
					onCollect={() => (collecting = true)}
					onIssue={() => (newIssue = true)}
				/>
			{/if}
			{#if page && (page.role || account.admin)}
				<div class="manage" data-testid="workshop-manage">
					{#if page.role}
						<Button icon="accounts" onclick={() => (showPeople = true)}
							>{t('workshop.people.title')}</Button
						>
					{/if}
					{#if managesItem(page.role) || account.admin}
						<DeleteButton
							label={t('workshop.takeDownLabel', { name: page.item.name })}
							disabled={busy}
							onclick={() => (takingDown = true)}
						/>
					{/if}
					{#if account.admin}
						<Button
							icon={page.hidden ? 'show' : 'hide'}
							disabled={busy}
							onclick={() => void toggleHidden()}
							>{page.hidden ? t('workshop.unhide') : t('workshop.hide')}</Button
						>
					{/if}
				</div>
			{/if}
		</div>
	{/snippet}

	{#if problem}
		<NoneState>{problem}</NoneState>
	{:else if page}
		{#if page.hidden}
			<p class="hidden-note" data-testid="workshop-hidden">
				<Icon name="hide" />
				{t('workshop.hiddenNote')}
			</p>
		{/if}
		<Tabs bind:value={tab} {tabs} {panel} label={t('workshop.tabs')} />
	{/if}
</Page>

<ConfirmDialog
	bind:open={updating}
	title={t('workshop.updateTitle', { name: item?.name ?? '' })}
	description={t('workshop.updateBody', { version: have ?? 0 })}
	onConfirm={() => void download()}
>
	<VersionList versions={newer} testid="workshop-whats-new" />
</ConfirmDialog>

{#if page && reviewing}
	{@const shown = page}
	<ReviewDialog
		bind:open={reviewing}
		{id}
		name={shown.item.name}
		version={have ?? shown.item.version}
		mine={shown.reviews.mine}
		{recommend}
		onPosted={(reviews) => {
			page = { ...shown, reviews };
			tab = 'reviews';
		}}
	/>
{/if}

{#if page && newIssue}
	<NewIssueDialog
		bind:open={newIssue}
		item={page.item}
		version={have ?? page.item.version}
		onOpened={({ issue }) => {
			page = page && { ...page, issues: withIssue(page.issues, issue.n, issue) };
			tab = 'issues';
		}}
	/>
{/if}

{#if page}
	<ItemPeople bind:open={showPeople} {page} onChanged={(changed) => (page = changed)} />
{/if}

{#if item && collecting}
	<CollectDialog bind:open={collecting} {item} />
{/if}

<ReplaceDialog bind:name={replacing} onConfirm={() => void download(true)} />

<ConfirmDialog
	bind:open={takingDown}
	title={t('workshop.takeDownTitle', { name: item?.name ?? '' })}
	danger
	disabled={busy}
	confirmPhrase={item?.name ?? ''}
	description={t('workshop.takeDownText')}
	onConfirm={() => void confirmTakeDown()}
/>

<Dialog bind:open={sharing} title={t('workshop.shareTitle', { name: item?.name ?? '' })}>
	<SharePanel
		url={shareUrl}
		title={item?.name ?? ''}
		qrLabel={t('workshop.shareQr', { name: item?.name ?? '' })}
		pending={t('workshop.shareMaking')}
	/>
</Dialog>

<style>
	.manage {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	.hidden-note {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0 0 var(--space-3);
		color: var(--on-surface-muted);
	}
	.side {
		display: grid;
		gap: var(--space-3);
	}
	.buttons {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-2);
	}
	.facts {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: var(--space-2) var(--space-3);
		margin: 0;
	}
	.facts dt,
	.facts dd {
		align-self: center;
	}
	.facts dt {
		color: var(--on-surface-muted);
	}
	.facts dd {
		margin: 0;
	}
	.num {
		font-variant-numeric: tabular-nums;
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3em;
	}
	.tag {
		padding: 0.05em 0.55em;
		border-radius: var(--radius-full);
		border: var(--card-border);
		font-size: 0.85em;
		white-space: nowrap;
	}
	.about {
		margin: 0;
		white-space: pre-line;
	}
</style>
