<script lang="ts">
	import { versionLabel } from '#lib/core/workshop/workshop-version.ts';
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { loadScript } from '#lib/core/data/script.ts';
	import { newestFor, type WorkshopItem, type WorkshopPage } from '#lib/core/workshop/workshop.ts';
	import {
		directionOf,
		itemIn,
		languagesOf,
		readersLanguage
	} from '#lib/core/workshop/languages/item-languages.ts';
	import { withIssue } from '#lib/core/workshop/workshop-issues.ts';
	import { picturePath } from '#lib/core/workshop/workshop-pictures.ts';
	import { managesItem } from '#lib/core/workshop/workshop-people.ts';
	import { AccountApiError } from '#lib/features/account/account-api.ts';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import { draftHash } from '#lib/features/drafts/draft-link.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { modeItems } from '#lib/features/library/mode-items.ts';
	import { playFile } from '#lib/features/library/play-file.ts';
	import { playScript } from '#lib/features/scripts/current-script.svelte.ts';
	import { languageName } from '#lib/i18n/language-name.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Crumbs from '#lib/ui/layout/Crumbs.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import WaitingRows from '#lib/ui/layout/WaitingRows.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import ItemAdmin from './ItemAdmin.svelte';
	import ItemFiles from './ItemFiles.svelte';
	import CollectDialog from './CollectDialog.svelte';
	import ItemLinkDialog from './ItemLinkDialog.svelte';
	import ItemFacts from './ItemFacts.svelte';
	import ItemFeedback from './ItemFeedback.svelte';
	import ItemIssues from './ItemIssues.svelte';
	import ItemNeeds from './ItemNeeds.svelte';
	import WorkshopNumbers from './WorkshopNumbers.svelte';
	import EnterCodeDialog from './EnterCodeDialog.svelte';
	import ItemCredits from './ItemCredits.svelte';
	import ItemGallery from './ItemGallery.svelte';
	import ItemReviews from './ItemReviews.svelte';
	import ItemWaiting from './ItemWaiting.svelte';
	import NewIssueDialog from './NewIssueDialog.svelte';
	import ReviewDialog from './ReviewDialog.svelte';
	import ShareDialog from './ShareDialog.svelte';
	import VersionList from './VersionList.svelte';
	import CompareDialog from './CompareDialog.svelte';
	import VersionSelect from './VersionSelect.svelte';
	import { codeInHash } from './beta-link.ts';
	import PictureHosts from './PictureHosts.svelte';
	import { KIND_PAGES } from './kinds/kind-pages.ts';
	import type { KindView } from './kinds/kind-view.ts';
	import { finishRemoval, putBack } from './library-removal.svelte.ts';
	import LibrarySwitch from './LibrarySwitch.svelte';
	import ReplaceDialog from './ReplaceDialog.svelte';
	import Placeholder from '#lib/ui/primitives/Placeholder.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import {
		downloadItem,
		enterBetaCode,
		fetchItemPage,
		releaseVersion,
		setFavourite
	} from './workshop-api.ts';
	import { workshopBlocked } from './workshop-blocked.svelte.ts';
	import { downloads } from './workshop-downloads.svelte.ts';
	import {
		addDownload,
		followsBeta,
		libraryVersion,
		ReplaceError,
		setFollowsBeta
	} from './workshop-library.svelte.ts';
	import { knownItem } from './known-items.ts';
	import { workshopList } from './workshop-list.svelte.ts';
	import { gameName } from './workshop-names.ts';
	import { searchHref, searchKindIn, type SearchKind } from './search-kind.ts';
	import { cantReview, kindIcon } from './workshop-text.ts';

	/**
	 * One Workshop item's own page (Trevor, 2026-12-17: "every download ... should get it's own
	 * page, not just a modal"): Download and Play, its facts with the version apart from the last
	 * update, what it needs (downloaded with it unless switched off), and every version's notes.
	 * While it loads it has its shape already, under a title that says what the page is (Trevor,
	 * 2026-12-25: "always have the header so ppl know what the page is while it loads").
	 */
	let { id }: { id: string } = $props();

	let page = $state.raw<WorkshopPage | undefined>();
	/** Its author is someone you block, and you asked to see it anyway. */
	let showBlocked = $state(false);
	/** Why the page can't be shown; empty while it loads or once it has. */
	let problem = $state('');
	/**
	 * Overview, what changed with each version's files, then what people say (Trevor, 2026-12-28).
	 * Statistics and Manage are buttons by the title, for who works on it and the app's admins.
	 */
	type ItemTab = 'overview' | 'versions' | 'reviews' | 'issues';
	let tab = $state<ItemTab>('overview');
	let seeingNumbers = $state(false);
	let managing = $state(false);
	/** The version whose files are on show. */
	let filesOf = $state(0);
	let seeingFiles = $state(false);
	/**
	 * The page as Manage and View files last had it: their windows outlive it for a moment when
	 * it goes (leaving an item reloads the page), and must still have something to read.
	 */
	let kept: WorkshopPage | undefined;
	const held = $derived.by(() => {
		if (page) kept = page;
		return kept;
	});
	/** A phone's row has no room for the tabs' counts. */
	const narrow = new MediaQuery('max-width: 40rem');
	let withNeeds = $state(true);
	let busy = $state(false);
	/** The Share window, for who manages it; everyone else gets its link and QR code. */
	let sharing = $state(false);
	let showLink = $state(false);
	/** Asked first, as the others see the draft while it is typed. */
	let startingTogether = $state(false);
	/** Entering a beta code. */
	let entering = $state(false);
	/** Latest or its beta, once chosen here; until then as the Library's copy follows it. */
	let channel = $state<'latest' | 'beta'>();
	/** The beta version about to go to everyone. */
	let releasing = $state(0);
	let askRelease = $state(false);
	/** What a download would replace in the Library, until the person says it may. */
	let replacing = $state<string | undefined>();
	/** Writing a review, set to the Yes or No tapped to get there. */
	let reviewing = $state(false);
	/** The kind Search showed when the item was opened from it, for the way back. */
	let searched = $state<SearchKind>('all');
	afterNavigate(({ from }) => {
		if (from?.url.pathname === resolve('/scripts')) searched = searchKindIn(from.url.hash);
	});
	let recommend = $state<boolean | undefined>();
	/** A new issue is being written. */
	let newIssue = $state(false);
	/** Adding it to one of the user's collections. */
	let collecting = $state(false);
	/** Update asks first, showing what changed since the version in the Library. */
	let updating = $state(false);
	/** The files compared, from there. */
	let seeingChanges = $state(false);
	/** Takes it out of the Library again, asking first when something else there needs it. */
	let library = $state<LibrarySwitch>();

	/** The kind's own state and button, when it has one (`kinds/kind-pages.ts`). */
	let view = $state.raw<KindView | undefined>();

	async function load() {
		try {
			const [found] = await Promise.all([fetchItemPage(id), workshopBlocked.load()]);
			page = found;
			problem = found ? '' : t('workshop.notHere');
			if (found && !view) {
				view = KIND_PAGES[found.item.kind].view?.();
				await view?.load(id, found.hidden);
			}
		} catch (e) {
			problem = errorMessage(e);
		}
	}

	/** A beta link enters its code first, then leaves the address without it. */
	async function enterFromLink(code: string) {
		history.replaceState(history.state, '', location.pathname);
		try {
			if (await enterBetaCode(id, code)) channel = 'beta';
			else toast(t('workshop.beta.wrong'));
		} catch (e) {
			toast(t('workshop.beta.wrong'), errorMessage(e));
		}
	}

	onMount(() => {
		void (async () => {
			const code = codeInHash(location.hash);
			if (code) await enterFromLink(code);
			await load();
		})();
	});

	onMount(() => () => view?.close?.());

	/** The item: what the list it was opened from says of it, until its page is here. */
	const item = $derived(page?.item ?? (problem ? undefined : knownItem(id)));
	/** The languages it is in, its own first; none when its author never said. */
	const languages = $derived(item?.languages ? languagesOf(item.languages) : []);
	let chosenLanguage = $state<string>();
	/** Read in the reader's own language when it is there, or the one they choose. */
	const language = $derived(
		chosenLanguage ?? readersLanguage(languages, navigator.languages) ?? languages[0]
	);
	const words = $derived(item && itemIn(item, language));
	const manages = $derived(managesItem(page?.role));
	const administers = $derived(page !== undefined && (page.role !== undefined || account.admin));

	const have = $derived(item ? libraryVersion(item.id) : undefined);
	const beta = $derived(channel === undefined ? followsBeta(id) : channel === 'beta');
	/** The version Download and Play get: the newest, or for a tester on it the newest beta. */
	const wanted = $derived(page ? newestFor(page, beta) : (item?.version ?? 0));
	const current = $derived(item !== undefined && have === wanted);
	const tabs = $derived<{ value: ItemTab; label: string; count?: number }[]>(
		[
			{ value: 'overview' as const, label: t('workshop.overview') },
			{ value: 'versions' as const, label: t('workshop.versions'), count: page?.versions.length },
			{ value: 'reviews' as const, label: t('workshop.reviews'), count: page?.reviews.count },
			{ value: 'issues' as const, label: t('workshop.issues'), count: page?.issues.open }
		].map((one) => (narrow.current ? { value: one.value, label: one.label } : one))
	);
	/** What it needs that isn't in the Library yet, as the newest versions go. */
	const missing = $derived((page?.needs ?? []).filter((n) => libraryVersion(n.id) === undefined));
	/** The versions after the Library's, newest first, for Update's list. */
	const newer = $derived(
		have === undefined
			? []
			: (page?.versions ?? []).filter((v) => v.version > have && v.version <= wanted)
	);
	const playable = $derived(item !== undefined && KIND_PAGES[item.kind].playable === true);
	const kindPage = $derived(item && KIND_PAGES[item.kind]);
	/** A collection's own items always come with it; Needs lists only what those need. */
	const holds = (need: WorkshopItem) =>
		kindPage?.subscribes === true && item?.needs.includes(need.id) === true;

	/**
	 * The game it is for: one the app has, else a Workshop game it needs, else itself. Empty
	 * while the page that names it loads.
	 */
	function itemGameName(game: string | undefined): string {
		const near = [...(page?.needs ?? []), ...(item ? [item] : []), ...workshopList.games];
		const name = gameName(game, near);
		return !page && name === game ? '' : name;
	}
	const title = $derived(words?.name ?? (problem ? t('workshop.gone') : t('workshop.itemPage')));
	const gameWords = $derived(
		item && item.kind !== 'game' && item.game ? itemGameName(item.game) : ''
	);

	/** Switches between Latest and the beta; the Library's copy follows it once it is that version. */
	function follow(next: boolean) {
		channel = next ? 'beta' : 'latest';
		if (page && libraryVersion(id) === newestFor(page, next)) setFollowsBeta(id, next);
	}

	/** The newest version's file is asked for as such, so one published since comes at once. */
	const getFile = (i: WorkshopItem) =>
		downloadItem(i.id, wanted === i.version ? undefined : wanted);

	async function release() {
		busy = true;
		try {
			await releaseVersion(id, releasing);
			await load();
			toast(t('workshop.released', { version: versionLabel(releasing) }));
		} catch (e) {
			toast(t('workshop.takeDownFailed'), errorMessage(e));
		} finally {
			busy = false;
		}
	}

	/** Adds it, and what it needs unless switched off, to the Library: needs first. */
	async function download(replace = false): Promise<boolean> {
		if (!item || busy) return false;
		// Taken out a moment ago, with its Undo still up: this is that Undo.
		if (putBack(item.id)) return true;
		busy = true;
		try {
			await finishRemoval();
			for (const need of missing.filter((n) => withNeeds || holds(n))) {
				await addDownload(need.kind, await downloadItem(need.id), replace);
			}
			const got = await getFile(item);
			// A background keeps the settings changed on this page.
			const file = view?.fileForDownload ? view.fileForDownload(got.file) : got.file;
			await addDownload(item.kind, { ...got, file }, replace);
			setFollowsBeta(item.id, beta);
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

	/** A script plays at once without saving; a game, mode or rule is added, then New game opens with it chosen. */
	async function play() {
		if (!item) return;
		if (item.kind === 'script') {
			try {
				const { file, version } = await getFile(item);
				const script = loadScript(file, await loadOfficialData()).script;
				if (!script) throw new Error(t('workshop.notAScript'));
				playScript(script, { kind: 'workshop', id: item.id, workshopVersion: version });
				await goto(resolve('/new'));
			} catch (e) {
				toast(t('workshop.downloadFailed'), errorMessage(e));
			}
			return;
		}
		const { id: itemId, kind } = item;
		if (!current && !(await download())) return;
		const ref = downloads.get(itemId)?.ref;
		const added = modeItems().find(
			(i) => i.mode.id === ref && (i.mode.kind ?? 'game-mode') === kind
		);
		if (added) await playFile(added.mode);
	}

	/** One that isn't public shows to the people added to it. */
	async function signInToSee() {
		if (await ensureSignedIn(t('workshop.sharedSignIn'))) void load();
	}
	async function toggleFavourite() {
		if (!page) return;
		if (!(await ensureSignedIn(t('workshop.favouriteSignIn'))) || !page) return;
		const on = !page.favourite;
		try {
			const { favourites } = await setFavourite(page.item.id, on);
			page = { ...page, favourite: on, item: { ...page.item, favourites } };
		} catch (e) {
			if (!(e instanceof AccountApiError && e.status === 401)) {
				toast(t('workshop.favouriteFailed'), errorMessage(e));
			}
		}
	}

	/** Signs the person in first, then opens the review or says why they can't write one. */
	async function writeReview(answer?: boolean) {
		if (account.status !== 'signed-in') {
			if (!(await ensureSignedIn(t('workshop.review.needsAccount')))) return;
			// Who they are says whether they work on it, and which review is theirs.
			await load();
		}
		if (!page) return;
		const cant = cantReview(page);
		if (cant) {
			toast(t('workshop.review.cantTitle'), cant);
			return;
		}
		recommend = answer;
		reviewing = true;
	}
</script>

{#snippet panel(which: ItemTab)}
	{#if page}
		{@const shown = page}
		{#if which === 'reviews'}
			<ItemReviews
				item={shown.item}
				reviews={shown.reviews}
				cant={cantReview(shown)}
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
			<VersionList
				versions={shown.versions}
				testid="workshop-versions"
				latest={shown.item.version}
				compare={id}
				hidden={shown.hidden}
				onFiles={(version) => {
					filesOf = version;
					seeingFiles = true;
				}}
				onRelease={shown.role
					? (version) => {
							releasing = version;
							askRelease = true;
						}
					: undefined}
			/>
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
			<PageSection
				title={t('workshop.about')}
				aside={languages.length > 1 ? inLanguage : undefined}
			>
				{#if words?.about}
					<p class="about" lang={language} dir={language ? directionOf(language) : undefined}>
						{words.about}
					</p>
				{:else}
					<NoneState icon="info" text={t('none.about')} />
				{/if}
			</PageSection>
			<ItemCredits
				item={shown.item}
				hidden={shown.hidden}
				accounts={shown.credited}
				you={shown.creditsYou === true}
				onChanged={load}
			/>

			{#if kindPage?.below}
				<kindPage.below {...section} />
			{/if}

			<ItemNeeds needs={shown.needs.filter((n) => !holds(n))} bind:withNeeds />
			<PictureHosts {id} kind={shown.item.kind} hidden={shown.hidden} />
			{#if kindPage?.end}
				<kindPage.end {...section} />
			{/if}
		{/if}
	{:else if which === 'overview'}
		<ItemWaiting {item} about={words?.about} />
	{:else}
		<WaitingRows label={t('workshop.loading')} />
	{/if}
{/snippet}

{#snippet preview()}
	{#if page && kindPage?.preview}
		<kindPage.preview {id} item={page.item} hidden={page.hidden} {view} needs={page.needs} />
	{:else}
		<Placeholder lines={8} />
	{/if}
{/snippet}

{#snippet inLanguage()}
	<Select
		label={t('languages.title')}
		hideLabel
		value={language}
		options={languages.map((tag) => ({ value: tag, label: languageName(tag) }))}
		onChange={(tag) => (chosenLanguage = tag)}
		testid="workshop-language"
	/>
{/snippet}

<svelte:head><title>{title}</title></svelte:head>

<Page {title}>
	{#snippet subtitle()}
		<!-- Always there, so the title doesn't move when the item arrives. -->
		<Crumbs crumbs={[{ label: t('scripts.heading'), href: searchHref(searched) }]}>
			{#if item}
				<Icon name={kindIcon(item.kind)} />
				{t(`workshop.kind.${item.kind}`)}{gameWords && ` · ${gameWords}`}
			{:else if !problem}
				<!-- The Workshop's icon, so the byline is as tall as the kind's will make it. -->
				<Icon name="publish" />
				<Placeholder width="7rem" />
			{/if}
		</Crumbs>
	{/snippet}
	{#snippet actions()}
		<IconButton
			icon="share"
			label={t('workshop.share')}
			disabled={!page}
			onclick={() => (manages ? (sharing = true) : (showLink = true))}
		/>
		{#if administers}
			<IconButton
				icon="charts"
				label={t('workshop.numbers')}
				onclick={() => (seeingNumbers = true)}
			/>
			<IconButton icon="settings" label={t('workshop.manage')} onclick={() => (managing = true)} />
		{:else}
			<!-- Reports go to the admins' inbox, with this page's path (Trevor, 2026-12-18). -->
			<IconButton
				icon="flag"
				label={t('workshop.report')}
				disabled={!page}
				onclick={() =>
					reportDialog.show({
						kind: 'workshop',
						title: item ? `${item.name}: ` : undefined,
						about: item && { kind: 'item', id: item.id }
					})}
			/>
		{/if}
	{/snippet}

	{#if problem}
		<p class="problem" role="status">{problem}</p>
		{#if !page}
			<!-- A private one opens with its beta code. -->
			<Button onclick={() => (entering = true)}>{t('workshop.beta.enter')}</Button>
			{#if account.status === 'signed-out'}
				<Button icon="account" onclick={signInToSee}>{t('account.signIn.title')}</Button>
			{/if}
		{/if}
	{:else}
		<!--
			A computer: the gallery and tabs, with the logo, Play and the facts in a column at the
			right (Trevor, 2026-12-28, picked "C" and "that logo can show above the top right").
			Narrower: one column, the logo and gallery first, then Play, the tabs and the facts.
		-->
		<div class="layout">
			<div class="side">
				{#if item?.logo}<img
						class="logo"
						src={picturePath(item.id, item.logo)}
						alt=""
						data-testid="workshop-logo"
					/>{/if}
				<div class="get">
					<VersionSelect {page} {beta} onChange={follow} onEnterCode={() => (entering = true)} />
					<div class="buttons">
						{#if current && item}
							<Button
								icon="check"
								aria-pressed="true"
								title={t('workshop.removeItem')}
								disabled={busy}
								onclick={() => library?.remove(item)}
								>{t(kindPage?.subscribes ? 'workshop.subscribed' : 'workshop.inLibrary')}</Button
							>
						{:else}
							<Button
								icon="download"
								disabled={!page || busy || page.hidden}
								onclick={() => (newer.length ? (updating = true) : void download())}
							>
								{have === undefined || !item
									? kindPage?.subscribes
										? t('workshop.subscribe')
										: t('workshop.download')
									: t(have > wanted ? 'workshop.getVersion' : 'workshop.update', {
											version: versionLabel(wanted)
										})}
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
								disabled={!page || busy || !playable || page.hidden}
								onclick={() => void play()}>{t('workshop.play')}</Button
							>
						{/if}
					</div>
					{#if page?.together}
						<Button icon="edit" onclick={() => (startingTogether = true)}
							>{t('together.edit')}</Button
						>
					{/if}
					<ItemFeedback
						{page}
						{item}
						onFavourite={toggleFavourite}
						onCollect={() => (collecting = true)}
					/>
				</div>
				<div class="about-item">
					<ItemFacts {page} {item} {wanted} {languages} gameNameOf={itemGameName} />
				</div>
			</div>
			<div class="main">
				{#if page?.hidden}
					<p class="hidden-note" data-testid="workshop-hidden">
						<Icon name="hide" />
						{t('workshop.hiddenNote')}
					</p>
				{/if}
				{#if workshopBlocked.item(id) && !showBlocked}
					<div class="blocked" data-testid="workshop-blocked">
						<p>{t('workshop.blocked')}</p>
						<Button onclick={() => (showBlocked = true)}>{t('workshop.blocked.show')}</Button>
					</div>
				{:else}
					{#if item}
						<div class="slides">
							<ItemGallery
								{item}
								accounts={page?.credited}
								preview={kindPage?.preview ? preview : undefined}
							/>
						</div>
					{/if}
					<div class="tabs">
						<Tabs
							bind:value={tab}
							{tabs}
							{panel}
							label={t('workshop.tabs')}
							dense={narrow.current}
						/>
					</div>
				{/if}
			</div>
		</div>
	{/if}
</Page>

{#if held && administers}
	<Dialog bind:open={seeingNumbers} title={t('workshop.numbers')} size="full">
		{#if seeingNumbers}<WorkshopNumbers {id} />{/if}
	</Dialog>
	<Dialog bind:open={managing} title={t('workshop.manage')} size="wide">
		<ItemAdmin
			page={held}
			onHidden={(hidden) => (page = page && { ...page, hidden })}
			onPicked={(picked) => (page = page && { ...page, item: { ...page.item, picked } })}
			onChanged={load}
			onLeft={() => {
				managing = false;
				tab = 'overview';
				page = undefined;
				void load();
			}}
		/>
	</Dialog>
{/if}

{#if held && filesOf}
	<ItemFiles item={held.item} version={filesOf} bind:open={seeingFiles} />
{/if}

<ConfirmDialog
	bind:open={startingTogether}
	title={t('together.startTitle', { name: item?.name ?? '' })}
	description={t('together.startText')}
	onConfirm={() => {
		// The path is resolved; which item goes in the hash, which never reaches the server.
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		void goto(`${resolve('/build-game')}${draftHash(id)}`);
	}}
/>
<ConfirmDialog
	bind:open={updating}
	title={t('workshop.updateTitle', { name: item?.name ?? '' })}
	description={t('workshop.updateBody', { version: versionLabel(have ?? 0) })}
	onConfirm={() => void download()}
>
	<VersionList versions={newer} testid="workshop-whats-new" />
	<!-- Off when the Library's version has no file left to compare with. -->
	<Button
		variant="quiet"
		icon="changes"
		disabled={!page?.versions.some((v) => v.version === have && v.kept)}
		onclick={() => (seeingChanges = true)}>{t('workshop.compare.seeChanges')}</Button
	>
</ConfirmDialog>

{#if page && seeingChanges && have !== undefined}
	<CompareDialog bind:open={seeingChanges} {id} versions={page.versions} from={have} to={wanted} />
{/if}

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

{#if page && manages}
	<ShareDialog
		bind:open={sharing}
		{page}
		onChanged={(changed) => (page = changed)}
		onQrCode={() => (showLink = true)}
	/>
{/if}

{#if entering}
	<EnterCodeDialog
		bind:open={entering}
		{id}
		onEntered={() => {
			channel = 'beta';
			void load();
		}}
	/>
{/if}

<ConfirmDialog
	bind:open={askRelease}
	title={t('workshop.releaseTitle', { version: versionLabel(releasing) })}
	description={t('workshop.releaseText')}
	disabled={busy}
	onConfirm={() => void release()}
/>

{#if item && collecting}
	<CollectDialog bind:open={collecting} {item} />
{/if}

<LibrarySwitch bind:this={library} />
<ReplaceDialog bind:name={replacing} onConfirm={() => void download(true)} />

<ItemLinkDialog bind:open={showLink} {id} name={item?.name ?? ''} />

<style>
	.layout {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
	}
	/* One column: the two columns' own boxes step aside, so their parts can take turns. */
	.side,
	.main {
		display: contents;
	}
	.logo {
		order: 1;
		justify-self: center;
		width: 100%;
		height: calc(5 * var(--u));
		object-fit: contain;
	}
	.hidden-note,
	.blocked,
	.slides {
		order: 2;
	}
	.get {
		order: 3;
	}
	.tabs {
		order: 4;
	}
	.about-item {
		order: 5;
	}
	.layout > * > * {
		min-width: 0;
	}
	@media (min-width: 75rem) {
		.layout {
			grid-template-columns: minmax(0, 1fr) calc(20 * var(--u));
			align-items: start;
			column-gap: var(--space-5);
		}
		.side,
		.main {
			display: grid;
			grid-template-columns: minmax(0, 1fr);
			align-content: start;
			gap: var(--space-4);
			grid-row: 1;
		}
		/* The column stays beside whatever is read under the gallery. */
		.side {
			grid-column: 2;
			position: sticky;
			top: var(--space-4);
			max-height: calc(var(--screen-height) - var(--space-5));
			overflow-y: auto;
		}
		.main {
			grid-column: 1;
		}
		.logo {
			height: calc(8 * var(--u));
		}
	}
	.blocked {
		display: grid;
		gap: var(--space-2);
		justify-items: start;
	}
	.hidden-note {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
		color: var(--on-surface-muted);
	}
	.problem {
		margin: 0 0 var(--space-3);
	}
	.get {
		display: grid;
		gap: var(--space-2);
	}
	.buttons {
		display: grid;
		/* Side by side while both fit, else one under the other. */
		grid-template-columns: repeat(auto-fit, minmax(calc(10 * var(--u)), 1fr));
		gap: var(--space-2);
	}
	.about {
		margin: 0;
		white-space: pre-line;
	}
</style>
