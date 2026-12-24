<script lang="ts">
	import { versionLabel } from '#lib/core/workshop/workshop-version.ts';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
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
	import SignInSheet from '#lib/features/account/SignInSheet.svelte';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { modeItems } from '#lib/features/library/mode-items.ts';
	import { playFile } from '#lib/features/library/play-file.ts';
	import { playScript } from '#lib/features/scripts/current-script.svelte.ts';
	import { languageName } from '#lib/i18n/language-name.ts';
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
	import AiFact from './AiFact.svelte';
	import AuthorLink from './AuthorLink.svelte';
	import CollectDialog from './CollectDialog.svelte';
	import ItemFeedback from './ItemFeedback.svelte';
	import ItemIssues from './ItemIssues.svelte';
	import ItemNeeds from './ItemNeeds.svelte';
	import EnterCodeDialog from './EnterCodeDialog.svelte';
	import ItemPictures from './ItemPictures.svelte';
	import ItemPeople from './ItemPeople.svelte';
	import ItemReviews from './ItemReviews.svelte';
	import NewIssueDialog from './NewIssueDialog.svelte';
	import ReviewDialog from './ReviewDialog.svelte';
	import ShareDialog from './ShareDialog.svelte';
	import VersionList from './VersionList.svelte';
	import VersionSelect from './VersionSelect.svelte';
	import { codeInHash, itemLink } from './beta-link.ts';
	import PictureHosts from './PictureHosts.svelte';
	import { KIND_PAGES } from './kinds/kind-pages.ts';
	import type { KindView } from './kinds/kind-view.ts';
	import ReplaceDialog from './ReplaceDialog.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import SharePanel from '#lib/ui/share/SharePanel.svelte';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import {
		downloadItem,
		enterBetaCode,
		fetchItemPage,
		releaseVersion,
		setFavourite,
		setHidden,
		takeDown
	} from './workshop-api.ts';
	import { downloads } from './workshop-downloads.svelte.ts';
	import {
		addDownload,
		followsBeta,
		libraryVersion,
		ReplaceError,
		setFollowsBeta,
		unsubscribe
	} from './workshop-library.svelte.ts';
	import { gameName, typeName } from './workshop-names.ts';
	import { countLabel, kindIcon, playersText } from './workshop-text.ts';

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
	/** The Share window, for who manages it; everyone else gets its link and QR code. */
	let sharing = $state(false);
	let showLink = $state(false);
	/** Entering a beta code. */
	let entering = $state(false);
	/** Latest or its beta, once chosen here; until then as the Library's copy follows it. */
	let channel = $state<'latest' | 'beta'>();
	/** The beta version about to go to everyone. */
	let releasing = $state(0);
	let askRelease = $state(false);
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

	async function load() {
		try {
			const found = await fetchItemPage(id);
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
	/** The languages it is in, its own first; none when its author never said. */
	const languages = $derived(item?.languages ? languagesOf(item.languages) : []);
	let chosenLanguage = $state<string>();
	/** Read in the reader's own language when it is there, or the one they choose. */
	const language = $derived(
		chosenLanguage ?? readersLanguage(languages, navigator.languages) ?? languages[0]
	);
	const words = $derived(item && itemIn(item, language));
	/** Who accepted working on it; those still invited show only in the dialog. */
	const collaborators = $derived(
		(page?.people ?? []).filter((person) => person.accepted && person.role === 'collaborator')
	);
	const manages = $derived(managesItem(page?.role));

	const have = $derived(item ? libraryVersion(item.id) : undefined);
	const beta = $derived(channel === undefined ? followsBeta(id) : channel === 'beta');
	/** The version Download and Play get: the newest, or for a tester on it the newest beta. */
	const wanted = $derived(page ? newestFor(page, beta) : 0);
	const current = $derived(item !== undefined && have === wanted);
	const tabs = $derived<{ value: ItemTab; label: string; count?: number }[]>([
		{ value: 'overview', label: t('workshop.overview') },
		{ value: 'files', label: t('workshop.files') },
		{ value: 'reviews', label: t('workshop.reviews'), count: page?.reviews.count },
		{ value: 'issues', label: t('workshop.issues'), count: page?.issues.open },
		{ value: 'versions', label: t('workshop.versions'), count: page?.versions.length }
	]);
	/** What it needs that isn't in the Library yet, as the newest versions go. */
	const missing = $derived((page?.needs ?? []).filter((n) => libraryVersion(n.id) === undefined));
	/** The versions after the Library's, newest first, for Update's What's new. */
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

	/** The game it is for: one the app has, else a Workshop game it needs, else itself. */
	function itemGameName(game: string | undefined): string {
		return gameName(game, [...(page?.needs ?? []), ...(item ? [item] : [])]);
	}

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

	const date = (at: number) => intl.date(at, { dateStyle: 'medium' });

	/** Adds it, and what it needs unless switched off, to the Library: needs first. */
	async function download(replace = false): Promise<boolean> {
		if (!item || busy) return false;
		busy = true;
		try {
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

	let signIn = $state(false);
	async function toggleFavourite() {
		if (!page) return;
		if (account.status !== 'signed-in') {
			signIn = true;
			return;
		}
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

	function writeReview(answer?: boolean) {
		recommend = answer;
		reviewing = true;
	}

	const shareUrl = $derived(typeof location === 'undefined' ? undefined : itemLink(id));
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
		{#if manages || i.access !== 'everyone'}
			<dt>{t('workshop.access')}</dt>
			<dd data-testid="workshop-access">{t(`workshop.access.${i.access}`)}</dd>
		{/if}
		<dt>{t('languages.title')}</dt>
		<dd data-testid="workshop-languages">
			{#if languages.length}
				{intl.list(languages.map(languageName))}
			{:else}
				<NoneState inline />
			{/if}
		</dd>
		<dt>{t('workshop.fact.version')}</dt>
		<dd class="num" data-testid="workshop-version">{versionLabel(wanted)}</dd>
		<dt>{t('workshop.fact.updated')}</dt>
		<dd>{date(i.updated)}</dd>
		<dt>{t('workshop.fact.published')}</dt>
		<dd>{date(i.published)}</dd>
		<dt>{t('workshop.fact.downloads')}</dt>
		<dd class="num" data-testid="workshop-downloads">{intl.number(i.downloads)}</dd>
		<dt>{t('workshop.ai')}</dt>
		<dd>
			<AiFact
				item={i}
				mayChange={account.admin || (page?.role !== undefined && !i.ai?.admin)}
				onChanged={load}
			/>
		</dd>
		<dt>{t('workshop.fact.tags')}</dt>
		<dd>
			{#if i.tags.length === 0}
				<NoneState inline />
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
			<VersionList
				versions={shown.versions}
				testid="workshop-versions"
				latest={shown.item.version}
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
				<ItemPictures item={shown.item} />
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

<Page title={words?.name ?? (problem ? t('workshop.gone') : t('workshop.loading'))}>
	{#snippet lead()}
		{#if item?.logo}<img
				class="logo"
				src={picturePath(item.id, item.logo)}
				alt=""
				data-testid="workshop-logo"
			/>{/if}
	{/snippet}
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
			onclick={() => (manages ? (sharing = true) : (showLink = true))}
		/>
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
	{/snippet}
	{#snippet side()}
		<div class="side">
			<VersionSelect {page} {beta} onChange={follow} onEnterCode={() => (entering = true)} />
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
					{#if page.role === 'collaborator'}
						<Button icon="accounts" onclick={() => (showPeople = true)}
							>{t('workshop.people.title')}</Button
						>
					{/if}
					{#if manages || account.admin}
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
		<p class="problem" role="status">{problem}</p>
		{#if !page}
			<!-- A private one opens with its beta code. -->
			<Button onclick={() => (entering = true)}>{t('workshop.beta.enter')}</Button>
		{/if}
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
	description={t('workshop.updateBody', { version: versionLabel(have ?? 0) })}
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

{#if page?.role === 'collaborator'}
	<ItemPeople
		bind:open={showPeople}
		{page}
		onLeft={() => {
			page = undefined;
			void load();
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

<SignInSheet
	bind:open={signIn}
	reason={t('workshop.favouriteSignIn')}
	onSignedIn={() => void toggleFavourite()}
/>
<Dialog bind:open={showLink} title={t('workshop.shareTitle', { name: item?.name ?? '' })}>
	<SharePanel
		url={shareUrl}
		title={item?.name ?? ''}
		qrLabel={t('workshop.shareQr', { name: item?.name ?? '' })}
		pending={t('workshop.shareMaking')}
	/>
</Dialog>

<style>
	.logo {
		flex: none;
		height: 2.6rem;
		max-width: 6rem;
		margin-inline-end: var(--space-3);
		object-fit: contain;
	}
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
	.problem {
		margin: 0 0 var(--space-3);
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
