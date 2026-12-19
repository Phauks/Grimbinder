<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { readAchievementSet, type AchievementSet } from '#lib/core/achievements/index.ts';
	import { readLaurelFile, type FrameId, type LaurelFile } from '#lib/core/frames/index.ts';
	import LaurelPreview from '#lib/features/laurels/LaurelPreview.svelte';
	import { laurelFrame } from '#lib/features/laurels/laurel-frame.ts';
	import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';
	import {
		readBackgroundFile,
		type BackgroundScene
	} from '#lib/core/backgrounds/background-file.ts';
	import { MOVING_BACKGROUNDS } from '#lib/core/backgrounds/moving.ts';
	import { STILL_BACKGROUNDS } from '#lib/core/backgrounds/still.ts';
	import { loadScript } from '#lib/core/data/script.ts';
	import { readSoundPack, type SoundPack } from '#lib/core/sound/sound-pack.ts';
	import { momentName } from '#lib/features/sound/sound-names.svelte.ts';
	import { soundPacks } from '#lib/features/sound/sound-packs.svelte.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import {
		workshopItemHref,
		type WorkshopItem,
		type WorkshopPage
	} from '#lib/core/workshop/workshop.ts';
	import { AccountApiError } from '#lib/features/account/account-api.ts';
	import AchievementList from '#lib/features/achievements/AchievementList.svelte';
	import { account } from '#lib/features/account/account.svelte.ts';
	import BackgroundParams from '#lib/features/board/BackgroundParams.svelte';
	import { saveBackground } from '#lib/features/board/backgrounds.ts';
	import BoardBackdrop from '#lib/features/board/BoardBackdrop.svelte';
	import { defaultBackground } from '#lib/features/board/default-background.svelte.ts';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { profileHref } from '#lib/features/friends/friend-links.ts';
	import { playScript } from '#lib/features/scripts/current-script.svelte.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import SharePanel from '#lib/ui/share/SharePanel.svelte';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import {
		downloadItem,
		fetchItemFile,
		fetchItemPage,
		setFavourite,
		setHidden,
		takeDown
	} from './workshop-api.ts';
	import { addDownload, libraryVersion } from './workshop-library.svelte.ts';
	import { gameName, KIND_ICON, playersText, typeName } from './workshop-text.ts';

	/**
	 * One Workshop item's own page (Trevor, 2026-12-17: "every download ... should get it's own
	 * page, not just a modal"): Download and Play, its facts with the version apart from the last
	 * update, what it needs (downloaded with it unless switched off), and every version's notes.
	 */
	let { id }: { id: string } = $props();

	let page = $state.raw<WorkshopPage | undefined>();
	/** Why the page can't be shown; empty while it loads or once it has. */
	let problem = $state('');
	let withNeeds = $state(true);
	let busy = $state(false);
	let sharing = $state(false);
	/** Its author or an admin takes it down, after typing its name. */
	let takingDown = $state(false);
	/** Update asks first, showing what changed since the version in the Library. */
	let updating = $state(false);

	/**
	 * A background's scene as this page shows it: its author's settings, then any changed here
	 * (Trevor, 2026-12-18: "if a background is customizable, then we should profer those
	 * controls in the store as well"), which Download and Use on the board keep.
	 */
	let scene = $state.raw<BackgroundScene | undefined>();
	/** A sound pack's recordings, each played here before downloading. */
	let sounds = $state.raw<SoundPack | undefined>();
	/** The recording playing here, by its sound's id. */
	let hearing = $state<string>();
	let player: HTMLAudioElement | undefined;
	/** Each recording's length, once its player has read it. */
	let lengths = $state<Record<string, string>>({});

	onMount(() => {
		void (async () => {
			try {
				page = await fetchItemPage(id);
				if (!page) problem = t('workshop.gone');
				else if (page.item.kind === 'background' && !page.hidden) {
					const read = readBackgroundFile((await fetchItemFile(id)).file);
					if (read.ok) scene = read.file.scene;
				} else if (page.item.kind === 'sound-pack' && !page.hidden) {
					const read = readSoundPack((await fetchItemFile(id)).file);
					if (read.ok) {
						sounds = read.pack;
						measure(read.pack);
					}
				} else if (page.item.kind === 'achievements') void loadAchievements(page.item.id);
				else if (page.item.kind === 'laurel') {
					const read = readLaurelFile((await fetchItemFile(id)).file);
					if (read.ok) laurel = read.laurel;
				}
			} catch (e) {
				problem = errorMessage(e);
			}
		})();
	});

	/** Reads each recording's length, as "0:07". */
	function measure(pack: SoundPack) {
		for (const sound of pack.sounds) {
			const probe = new Audio();
			probe.preload = 'metadata';
			probe.onloadedmetadata = () => {
				if (!Number.isFinite(probe.duration)) return;
				const seconds = Math.round(probe.duration);
				lengths = {
					...lengths,
					[sound.id]: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
				};
			};
			probe.src = sound.audio;
		}
	}

	/** Plays a recording on this device alone, at its volume, or stops the one playing. */
	function hear(soundId: string, audio: string) {
		player?.pause();
		if (hearing === soundId) {
			hearing = undefined;
			return;
		}
		player = new Audio(audio);
		player.volume = preferences.current.soundVolume;
		player.onended = () => (hearing = undefined);
		hearing = soundId;
		void player.play().catch(() => (hearing = undefined));
	}

	onMount(() => () => player?.pause());

	/**
	 * Puts each of the pack's sounds on the moment it names (Trevor picked A, 2026-12-18),
	 * downloading it first.
	 */
	async function useForMoments() {
		if (!item || !(current || (await download()))) return;
		await soundPacks.load();
		const pack = soundPacks.pack((sounds ?? { id: '' }).id) ?? sounds;
		if (!pack) return;
		soundPacks.useForMoments(pack);
		toast(t('workshop.usedForMoments'));
	}

	const sceneSet = $derived(
		scene && (scene.kind === 'moving' ? MOVING_BACKGROUNDS[scene.id] : STILL_BACKGROUNDS[scene.id])
	);

	/** Puts the background on every game's board without its own, with the settings shown. */
	async function useOnBoard() {
		if (!scene || !(current || (await download()))) return;
		try {
			await saveBackground('default', scene);
			// Read by synced settings, so the account keeps it too.
			defaultBackground.set(scene);
			toast(t('workshop.usedOnBoard'));
		} catch (e) {
			toast(t('workshop.downloadFailed'), errorMessage(e));
		}
	}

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

	/** A laurel's wreath, tried on round the player's own avatar (Trevor, 2026-12-18). */
	let laurel = $state.raw<LaurelFile | undefined>();
	let laurelPicked = $state<FrameId>();

	/** Makes it this player's laurel, in the colour and motion tried here, adding it first. */
	async function useAsLaurel() {
		if (!laurel || !(current || (await download()))) return;
		playerSettings.update({ frame: laurelFrame(laurel, laurelPicked) });
		toast(t('workshop.usedAsLaurel'));
	}

	/**
	 * An achievements set's own achievements, read from its file uncounted (Trevor, 2026-12-18),
	 * each with how it is earned as the app words it.
	 */
	let achievements = $state.raw<AchievementSet | undefined>();
	async function loadAchievements(itemId: string) {
		try {
			const read = readAchievementSet((await fetchItemFile(itemId)).file);
			if (read.ok) achievements = read.set;
		} catch {
			// The page still shows; the list stays empty.
		}
	}
	const have = $derived(item ? libraryVersion(item.id) : undefined);
	const current = $derived(item !== undefined && have === item.version);
	/** What it needs that isn't in the Library yet, as the newest versions go. */
	const missing = $derived((page?.needs ?? []).filter((n) => libraryVersion(n.id) === undefined));
	/** The versions newer than the Library's, newest first, for Update's What's new. */
	const newer = $derived(
		have === undefined ? [] : (page?.versions ?? []).filter((v) => v.version > have)
	);
	const playable = $derived(
		item?.kind === 'script' || item?.kind === 'game-mode' || item?.kind === 'special-rule'
	);

	/** The game it is for: one the app has, else a Workshop game it needs, else itself. */
	function itemGameName(game: string | undefined): string {
		return gameName(game, [...(page?.needs ?? []), ...(item ? [item] : [])]);
	}

	const date = (at: number) => intl.date(at, { dateStyle: 'medium' });

	/** Adds it, and what it needs unless switched off, to the Library: needs first. */
	async function download(): Promise<boolean> {
		if (!item || busy) return false;
		busy = true;
		try {
			for (const need of withNeeds ? missing : []) {
				await addDownload(need.kind, await downloadItem(need.id));
			}
			const got = await downloadItem(item.id);
			// A background keeps the settings changed on this page.
			const file =
				item.kind === 'background' && scene ? { ...(got.file as object), scene } : got.file;
			await addDownload(item.kind, { ...got, file });
			page = page && { ...page, item: { ...item, downloads: item.downloads + 1 } };
			toast(t('workshop.downloaded'));
			return true;
		} catch (e) {
			toast(t('workshop.downloadFailed'), errorMessage(e));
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

	const shareUrl = $derived(
		typeof location === 'undefined' ? undefined : `${location.origin}${workshopItemHref(id)}`
	);
</script>

{#snippet facts(i: WorkshopItem)}
	<dl class="facts">
		<dt>{t('workshop.fact.author')}</dt>
		<dd><a class="link" href={profileHref(i.author)}>{i.author}</a></dd>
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
			<dt>
				{i.kind === 'sound-pack'
					? t('workshop.fact.sounds')
					: i.kind === 'achievements'
						? t('achievements.title')
						: t('library.characters')}
			</dt>
			<dd class="num">{intl.number(i.count)}</dd>
		{/if}
		<dt>{t('workshop.fact.players')}</dt>
		<dd>{playersText(i)}</dd>
		<dt>{t('workshop.fact.version')}</dt>
		<dd class="num" data-testid="workshop-version">{intl.number(i.version)}</dd>
		<dt>{t('workshop.fact.updated')}</dt>
		<dd>{date(i.updated)}</dd>
		<dt>{t('workshop.fact.published')}</dt>
		<dd>{date(i.published)}</dd>
		<dt>{t('workshop.fact.downloads')}</dt>
		<dd class="num" data-testid="workshop-downloads">{intl.number(i.downloads)}</dd>
		<dt>{t('workshop.fact.favourites')}</dt>
		<dd class="num" data-testid="workshop-favourites">{intl.number(i.favourites)}</dd>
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

<Page title={item?.name ?? (problem ? t('workshop.gone') : t('workshop.loading'))}>
	{#snippet subtitle()}
		<!-- Always there, so the title doesn't move when the item arrives. -->
		<span class="sub">
			{#if item}
				<Icon name={KIND_ICON[item.kind]} />
				{t(`workshop.kind.${item.kind}`)}{item.kind === 'game' || !item.game
					? ''
					: ` · ${itemGameName(item.game)}`}
			{:else}
				&nbsp;
			{/if}
		</span>
	{/snippet}
	{#snippet actions()}
		<IconButton
			icon="favourite"
			label={page?.favourite ? t('workshop.unfavourite') : t('workshop.favourite')}
			aria-pressed={page?.favourite ?? false}
			disabled={!page}
			onclick={toggleFavourite}
		/>
		<IconButton
			icon="share"
			label={t('workshop.share')}
			disabled={!page}
			onclick={() => (sharing = true)}
		/>
		<!-- Reports go to the admins' inbox, with this page's path (Trevor, 2026-12-18). -->
		<IconButton
			icon="report"
			label={t('workshop.report')}
			disabled={!page}
			onclick={() =>
				reportDialog.show({ kind: 'workshop', title: item ? `${item.name}: ` : undefined })}
		/>
	{/snippet}
	{#snippet side()}
		<div class="side">
			<div class="buttons">
				{#if current}
					<Button icon="check" disabled>{t('workshop.inLibrary')}</Button>
				{:else}
					<Button
						icon="download"
						disabled={!item || busy || item.kind === 'game' || page?.hidden}
						onclick={() => (have === undefined ? void download() : (updating = true))}
					>
						{have === undefined || !item
							? t('workshop.download')
							: t('workshop.update', { version: item.version })}
					</Button>
				{/if}
				{#if item?.kind === 'laurel'}
					<Button
						variant="accent"
						icon="laurel"
						disabled={busy || !laurel}
						onclick={() => void useAsLaurel()}>{t('workshop.useAsLaurel')}</Button
					>
				{:else if item?.kind === 'sound-pack'}
					<Button
						variant="accent"
						icon="sound"
						disabled={busy || !sounds?.sounds.some((s) => s.moment)}
						onclick={() => void useForMoments()}>{t('workshop.useForMoments')}</Button
					>
				{:else if item?.kind === 'background'}
					<Button
						variant="accent"
						icon="boardSettings"
						disabled={busy || !scene}
						onclick={() => void useOnBoard()}>{t('workshop.useOnBoard')}</Button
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
			{#if page && (page.mine || account.admin)}
				<div class="manage" data-testid="workshop-manage">
					<DeleteButton
						label={t('workshop.takeDownLabel', { name: page.item.name })}
						disabled={busy}
						onclick={() => (takingDown = true)}
					/>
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
		{#if page.item.kind === 'background'}
			<PageSection title={t('workshop.preview')}>
				<div class="backdrop" data-testid="background-preview">
					{#if scene}
						<BoardBackdrop
							contained
							preset={scene.kind === 'preset' ? scene : undefined}
							moving={scene.kind === 'moving' ? scene : undefined}
						/>
					{/if}
				</div>
				{#if scene && sceneSet}
					{@const shown = scene}
					<BackgroundParams
						background={sceneSet}
						params={shown.params}
						onChange={(params) => (scene = { ...shown, params } as BackgroundScene)}
					/>
				{/if}
			</PageSection>
		{/if}
		{#if page.item.kind === 'laurel'}
			<PageSection title={t('workshop.preview')}>
				{#if laurel}
					<LaurelPreview {laurel} bind:picked={laurelPicked} />
				{:else}
					<NoneState />
				{/if}
			</PageSection>
		{/if}
		{#if page.item.kind === 'sound-pack'}
			<PageSection title={t('workshop.sounds')} count={sounds?.sounds.length ?? 0}>
				{#if !sounds}
					<NoneState />
				{:else}
					<ul class="rows" data-testid="sound-pack-sounds">
						{#each sounds.sounds as sound (sound.id)}
							<li class="row sound">
								<IconButton
									icon={hearing === sound.id ? 'soundStop' : 'soundPlay'}
									label={t(hearing === sound.id ? 'workshop.stopSound' : 'workshop.playSound', {
										name: sound.name
									})}
									onclick={() => hear(sound.id, sound.audio)}
								/>
								<span class="what">
									<span class="name">{sound.name}</span>
									<span class="muted"
										>{[sound.moment ? momentName(sound.moment) : '', lengths[sound.id] ?? '']
											.filter(Boolean)
											.join(' · ')}</span
									>
									<span class="muted"
										>{[sound.licence ?? '', sound.credit ?? ''].filter(Boolean).join(' · ')}</span
									>
								</span>
							</li>
						{/each}
					</ul>
				{/if}
			</PageSection>
		{/if}
		<PageSection title={t('workshop.about')}>
			{#if page.item.about}
				<p class="about">{page.item.about}</p>
			{:else}
				<NoneState />
			{/if}
		</PageSection>

		{#if page.item.kind === 'achievements'}
			<PageSection title={t('achievements.title')} count={page.item.count}>
				{#if achievements}
					<AchievementList set={achievements} />
				{:else}
					<NoneState />
				{/if}
			</PageSection>
		{/if}

		<PageSection title={t('workshop.needs')} count={page.needs.length}>
			{#if page.needs.length === 0}
				<NoneState />
			{:else}
				<ul class="rows" data-testid="workshop-needs">
					{#each page.needs as need (need.id)}
						{@const there = libraryVersion(need.id) !== undefined}
						<li class="row">
							<span class="icon"><Icon name={KIND_ICON[need.kind]} /></span>
							<a class="what" href={resolve('/workshop/[id]', { id: need.id })}>
								<span class="name">{need.name}</span>
								<span class="muted">{t(`workshop.kind.${need.kind}`)} · {need.author}</span>
							</a>
							<span class="state" class:have={there}>
								{#if there}
									<Icon name="check" />
									{t('workshop.inLibrary')}
								{:else if withNeeds}
									<Icon name="download" />
									{t('workshop.needsWith')}
								{:else}
									{t('workshop.needsSkipped')}
								{/if}
							</span>
						</li>
					{/each}
				</ul>
				<Toggle
					label={t('workshop.needsAll')}
					checked={withNeeds}
					disabled={missing.length === 0}
					onChange={(on) => (withNeeds = on)}
				/>
			{/if}
		</PageSection>

		<PageSection title={t('workshop.versions')} count={page.versions.length}>
			<ol class="rows" data-testid="workshop-versions">
				{#each page.versions as version, index (version.version)}
					<li class="version">
						<span class="vname">
							{t('workshop.versionName', { version: version.version })}
							{#if index === 0}<span class="latest">{t('workshop.latest')}</span>{/if}
						</span>
						<span class="muted">{date(version.at)}</span>
						<span class="notes">{version.notes}</span>
						{#if version.checksum}
							<span class="muted checksum" data-testid="workshop-checksum">
								{t('workshop.checksum')}
								<code>{version.checksum.replace(/^sha256-/, '')}</code>
							</span>
						{/if}
					</li>
				{/each}
			</ol>
		</PageSection>
	{/if}
</Page>

<ConfirmDialog
	bind:open={updating}
	title={t('workshop.updateTitle', { name: item?.name ?? '' })}
	onConfirm={() => void download()}
>
	<p class="what-new">{t('workshop.updateBody', { version: have ?? 0 })}</p>
	<ol class="rows" data-testid="workshop-whats-new">
		{#each newer as version (version.version)}
			<li class="version">
				<span class="vname">{t('workshop.versionName', { version: version.version })}</span>
				<span class="muted">{date(version.at)}</span>
				<span class="notes">{version.notes}</span>
			</li>
		{/each}
	</ol>
</ConfirmDialog>

<ConfirmDialog
	bind:open={takingDown}
	title={t('workshop.takeDownTitle', { name: item?.name ?? '' })}
	danger
	disabled={busy}
	confirmPhrase={item?.name ?? ''}
	onConfirm={() => void confirmTakeDown()}
>
	<p>{t('workshop.takeDownText')}</p>
</ConfirmDialog>

<Dialog bind:open={sharing} title={t('workshop.shareTitle', { name: item?.name ?? '' })}>
	<SharePanel
		url={shareUrl}
		title={item?.name ?? ''}
		qrLabel={t('workshop.shareQr', { name: item?.name ?? '' })}
		pending={t('workshop.shareMaking')}
	/>
</Dialog>

<style>
	.sub {
		display: inline-flex;
		align-items: center;
		gap: 0.35em;
		color: var(--on-surface-muted);
	}
	.link {
		color: var(--accent-text, var(--accent));
		text-decoration: underline;
		text-underline-offset: 0.15em;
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
	.what-new {
		margin: 0 0 var(--space-2);
	}
	.about {
		margin: 0;
		max-width: 60ch;
		white-space: pre-line;
	}
	.rows {
		list-style: none;
		margin: 0 0 var(--space-2);
		padding: 0;
		display: grid;
	}
	.row {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-3);
		min-height: var(--tap-target);
		padding-block: var(--space-2);
		border-bottom: var(--card-border);
	}
	.icon {
		font-size: 1.4em;
		color: var(--heading);
	}
	.what {
		color: inherit;
		text-decoration: none;
		display: flex;
		flex-direction: column;
		min-width: 0;
		line-height: 1.3;
	}
	.name {
		color: var(--heading);
		letter-spacing: 0.04em;
		text-decoration: none;
	}
	.muted {
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
	.state {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
		color: var(--on-surface-muted);
		white-space: nowrap;
	}
	.state.have {
		color: var(--on-surface);
	}
	.version {
		display: grid;
		grid-template-columns: auto 1fr;
		column-gap: var(--space-3);
		padding-block: var(--space-2);
		border-bottom: var(--card-border);
	}
	.vname {
		color: var(--heading);
		letter-spacing: 0.04em;
		display: inline-flex;
		gap: var(--space-2);
		align-items: center;
	}
	.latest {
		padding: 0 0.5em;
		border-radius: var(--radius-full);
		border: var(--card-border);
		border-color: var(--accent);
		color: var(--on-surface);
		font-size: 0.8em;
		letter-spacing: 0;
	}
	.backdrop {
		position: relative;
		width: 100%;
		aspect-ratio: 3 / 2;
		overflow: hidden;
		border-radius: var(--radius-md);
		isolation: isolate;
		background: var(--surface-sunken, var(--surface));
	}
	.notes,
	.checksum {
		grid-column: 1 / -1;
	}
	.checksum code {
		font-family: var(--font-code);
		font-size: 0.85em;
		overflow-wrap: anywhere;
	}
</style>
