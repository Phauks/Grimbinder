<script lang="ts">
	import {
		FIRST_VERSION,
		nextVersion,
		VERSION_UPDATES,
		versionLabel,
		type VersionUpdate
	} from '#lib/core/workshop/workshop-version.ts';
	import { FIRST_GAME } from '#lib/core/data/games/first-game.ts';
	import { needsNoStoryteller } from '#lib/features/modes/game-choice.ts';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import {
		MAX_ABOUT,
		MAX_NAME,
		MAX_NOTES,
		MAX_TAGS,
		tagsOf,
		type WorkshopKind,
		type WorkshopTag
	} from '#lib/core/workshop/workshop.ts';
	import { accountOf, type CreditedAccount } from '#lib/core/workshop/credited-accounts.ts';
	import type { PartCredits } from '#lib/core/workshop/item-credits.ts';
	import {
		aiUse,
		answeredParts,
		helperParts,
		type AiPart,
		type AiUse
	} from '#lib/core/workshop/workshop-ai.ts';
	import {
		currentLanguages,
		helperTranslated,
		DEFAULT_LANGUAGE,
		progress,
		type ItemLanguages
	} from '#lib/core/workshop/languages/item-languages.ts';
	import { itemTexts } from '#lib/core/workshop/languages/item-texts.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import {
		creditRows,
		creditsOf,
		peopleOn,
		type CreditRow
	} from '#lib/features/credits/credit-rows.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import { languageName } from '#lib/i18n/language-name.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Chip from '#lib/ui/primitives/Chip.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import type { WorkshopAccess } from '#lib/core/workshop/workshop-share.ts';
	import { accessOptions } from './access-text.ts';
	import { itemOfGame } from './game-item.ts';
	import AiUseField from './AiUseField.svelte';
	import { type ChosenPictures, picturesOf, scriptsLogo } from './item-pictures.ts';
	import NeedsUsername from './NeedsUsername.svelte';
	import NewerVersionDialog from './NewerVersionDialog.svelte';
	import PublishCredits from './PublishCredits.svelte';
	import PublishPictures from './PublishPictures.svelte';
	import type { PublishTests } from './publish-tests.ts';
	import { itemLanguages } from './workshop-downloads.svelte.ts';
	import {
		publishedFromHere,
		versionStartedFrom,
		workshopItemAt
	} from './workshop-library.svelte.ts';
	import {
		creditedAccounts,
		loadMine,
		myItems,
		NewerVersion,
		publishedItem,
		publishItem
	} from './workshop-publish.svelte.ts';
	import { noteMoment } from '#lib/features/surveys/moments.ts';

	/**
	 * Publishes a Library item to the Workshop for anyone to find and add (Trevor, 2026-12-17),
	 * or a new version of one already published
	 * from this device: name, description, tags from a fixed list, what's new, who can see
	 * it and whether a new version goes to its beta testers first (mockups-13, 2026-12-22). A new item may go up as a team the account is on (mockups-9, 2026-12-22).
	 * Needs an account with a username, since Search names the author. Mount
	 * it only while open.
	 */
	interface Props {
		open: boolean;
		kind: WorkshopKind;
		/**
		 * The Library item's key, so its next Publish is a new version of the same item; left out
		 * for a `draft`.
		 */
		itemKey?: string;
		/** The draft of item `from` edited with others, in no Library (plan M214). */
		draft?: {
			/** The version it holds everything of. */
			over: number;
			languages?: ItemLanguages;
			/** Published: the dialog closes and they go on editing. */
			onPublished: (version: number) => void;
		};
		/** The file as the Library would save it. */
		file: unknown;
		name: string;
		about?: string;
		/** The game it is for; left out for a game. */
		game?: string;
		/** The Workshop items it needs, which download with it. */
		needs?: string[];
		/** The Workshop item it was downloaded as, where its key doesn't tell (a script's). */
		from?: string;
		/** Its own tests file (M100), published with it. */
		tests?: unknown;
	}

	let {
		open = $bindable(),
		kind,
		itemKey,
		draft,
		file,
		name,
		about = '',
		game: forGame,
		needs: needed = [],
		from: downloadedAs,
		tests
	}: Props = $props();

	/** A Workshop game is named by its item, and comes with whatever is made for it. */
	const gameItem = $derived(forGame ? itemOfGame(forGame) : undefined);
	const game = $derived(gameItem ?? forGame);
	/** The app's own game is on every device, so nothing downloads it. */
	const needs = $derived(
		[...new Set([...needed, ...(gameItem ? [gameItem] : [])])].filter(
			(id) => id !== FIRST_GAME.item
		)
	);

	/** The team a new item goes up as; empty for the account itself. */
	let as = $state('');
	let title = $state('');
	let description = $state('');
	let notes = $state('');
	let tags = $state<WorkshopTag[]>([]);
	let access = $state<WorkshopAccess>('everyone');
	/** Whether AI was used, which every publish says (Trevor, 2026-12-22, mockups-14 A). */
	let use = $state<AiUse>();
	let made = $state<AiPart[]>([]);
	/** A new version may go to the item's beta testers alone until it is released. */
	let beta = $state(false);
	/** Who needs the new version, which its number says (Trevor, 2026-12-24, mockups-15). */
	let picked = $state<VersionUpdate>('everyone');
	/** A game with no Storyteller has nobody to update alone. */
	const noStoryteller = $derived(
		kind === 'game'
			? tags.includes('No Storyteller')
			: forGame !== undefined && needsNoStoryteller(forGame)
	);
	const update = $derived(picked === 'storyteller' && noStoryteller ? 'everyone' : picked);
	let busy = $state(false);
	/** Someone's newer version, which publishing would replace: asked about first. */
	let newer = $state.raw<NewerVersion>();
	let asksNewer = $state(false);
	/** Its logo and pictures (Trevor, 2026-12-24); a script's own logo comes along until taken out. */
	let chosen = $state.raw<ChosenPictures>({ pictures: [] });
	let reading = $state(false);
	/** Who is credited on each part, as last published until changed here (plan M210). */
	let credits = $state.raw<PartCredits[]>([]);
	/** Whose account each credited name is. */
	let accounts = $state.raw<readonly CreditedAccount[]>([]);
	let officialName = $state.raw<(id: string) => string | undefined>(() => undefined);
	const credited = $derived(
		creditRows({ kind, file, name: title.trim() || name, pictures: chosen }, credits, officialName)
	);
	/** Each row as it is now, the ones left with nobody too, so the file's own don't come back. */
	const everyPart = (rows: readonly CreditRow[]): PartCredits[] =>
		rows.map(({ place, people }) => ({ place, people }));

	/** A copy downloaded from the Workshop is a new version of it, for whoever works on it. */
	const from = $derived(downloadedAs ?? (itemKey && workshopItemAt(kind, itemKey)));
	const earlier = $derived(publishedItem(itemKey, from));
	const username = $derived(account.user?.username ?? '');
	/** Who Search names as its author. */
	const author = $derived(earlier?.author ?? (as || username));
	/** The kinds the Game designer makes, whose tests are published with them. */
	const hasTests = $derived(kind === 'game' || kind === 'game-mode' || kind === 'special-rule');
	let checked = $state.raw<PublishTests>();

	// Mounted when opened: the fields start from what was published last, once that is known.
	let ready = $state(false);
	onMount(() => {
		title = name;
		description = about;
		if (kind === 'art-pack') {
			void loadOfficialData().then(({ byId }) => (officialName = (id) => byId.get(id)?.name));
		}
		// The test runner loads only for a kind that has tests.
		const testing = hasTests
			? import('./publish-tests.ts')
					.then(({ testsToPublish }) => testsToPublish(file, tests))
					.then((result) => (checked = result))
					.catch((e: unknown) => {
						checked = { state: 'left-out', problem: errorMessage(e) };
						reportError(e, { area: 'workshop', notify: false });
					})
			: undefined;
		void Promise.all([loadMine(), testing]).then(() => {
			const last = publishedItem(itemKey, from);
			if (last) {
				title = last.name;
				description = last.about;
				tags = last.tags.filter((tag) => tagsOf(kind).includes(tag));
				access = last.access;
				if (last.ai) {
					use = aiUse(last.ai);
					made = last.ai.parts;
				}
			}
			if (byHelper.length && !last?.ai?.admin) {
				use = 'used';
				made = [...new Set([...made, ...byHelper])];
			}
			if (last?.credits) credits = last.credits;
			if (last) accounts = creditedAccounts(last.id);
			if (last?.pictures) chosen = picturesOf(last);
			else if (kind === 'script') void bringLogo();
			ready = true;
		});
	});

	async function bringLogo() {
		reading = true;
		const logo = await scriptsLogo(file);
		if (logo && !chosen.logo) chosen = { ...chosen, logo };
		reading = false;
	}

	/** Who sees an item is for whoever manages it; a collaborator's version leaves it. */
	const setsAccess = $derived(
		!earlier || earlier.author === username || myItems.teams.includes(earlier.author)
	);
	const was = $derived(earlier ? myItems.newest(earlier) : 0);

	/**
	 * What goes up of its Languages page (Trevor, 2026-12-23): the words that translate the item
	 * as it is now, so a description changed here leaves its translations behind.
	 */
	const texts = $derived(itemTexts(kind, { name: title.trim(), about: description.trim(), file }));
	const languages = $derived(
		currentLanguages(
			draft?.languages ??
				(itemKey === undefined ? undefined : itemLanguages.get(itemKey)) ?? {
					original: DEFAULT_LANGUAGE,
					words: {}
				},
			texts
		)
	);
	const inLanguages = $derived(
		intl.list([
			languageName(languages.original),
			...Object.entries(languages.words).map(([language, words]) => {
				const { checked, total } = progress(words, texts);
				return t('languages.listed', {
					language: languageName(language),
					progress: t('languages.checkedOf', { checked, total })
				});
			})
		])
	);

	/** What the Helper drafted of the file; else the words it translated. */
	const drafted = $derived(helperParts(file));
	const translated = $derived(helperTranslated(languages));
	const byHelper = $derived<AiPart[]>(drafted.length ? drafted : translated ? ['words'] : []);

	const signedIn = $derived(account.status === 'signed-in');
	const named = $derived(Boolean(account.user?.username));
	const ai = $derived(answeredParts(use, made));
	const ok = $derived(
		ready &&
			signedIn &&
			named &&
			!busy &&
			!reading &&
			title.trim().length > 0 &&
			notes.trim().length > 0 &&
			ai !== undefined
	);

	function toggle(tag: WorkshopTag) {
		tags = tags.includes(tag)
			? tags.filter((other) => other !== tag)
			: tags.length < MAX_TAGS
				? [...tags, tag]
				: tags;
	}

	/**
	 * An info token set is published under the name given here and its author's username, as the
	 * Storyteller's own cards are named "Your cards" on their device.
	 */
	function signedFile(file: unknown): unknown {
		if (kind !== 'info-tokens' || typeof file !== 'object' || file === null) return file;
		return { ...file, name: title.trim(), author };
	}

	/** The version this one replaces, as far as this device knows. */
	const startedFrom = () =>
		draft?.over ?? (earlier && ((itemKey && versionStartedFrom(earlier.id, itemKey)) || 0));

	async function publish(over = startedFrom()) {
		if (!ok || !ai) return;
		busy = true;
		try {
			const { id, version } = await publishItem(
				itemKey,
				{
					...(earlier ? { id: earlier.id } : {}),
					kind,
					name: title.trim(),
					about: description.trim(),
					...(game ? { game } : {}),
					tags,
					ai,
					notes: notes.trim(),
					access,
					...(earlier && beta ? { beta } : {}),
					...(over === undefined ? {} : { over }),
					update,
					needs,
					file: signedFile(file),
					languages,
					...(checked?.state === 'sent' ? { tests: checked.tests } : {}),
					pictures: {
						...(chosen.logo ? { logo: chosen.logo.sent } : {}),
						pictures: chosen.pictures.map((picture) => picture.sent)
					},
					credits: creditsOf(credited),
					// A part taken out since may have been someone's last credit.
					accounts: peopleOn(credited).flatMap(({ name }) => {
						const account = accountOf(accounts, name);
						return account ? [{ name, user: account.user }] : [];
					})
				},
				earlier ? undefined : as
			);
			// The Library's copy is this version now, so Updates doesn't offer it.
			if (id === from && !draft) publishedFromHere(id, version, earlier !== undefined && beta);
			open = false;
			toast(t('workshop.publish.done'));
			if (!earlier) noteMoment('published');
			if (draft) return draft.onPublished(version);
			await goto(resolve('/workshop/[id]', { id }));
		} catch (e) {
			if (e instanceof NewerVersion) {
				newer = e;
				asksNewer = true;
			} else toast(t('workshop.publish.failed'), errorMessage(e));
		} finally {
			busy = false;
		}
	}
</script>

<Dialog
	bind:open
	title={earlier
		? t('workshop.publish.newVersion', { name })
		: t('workshop.publish.title', { name })}
>
	{#snippet headActions()}
		<IconButton
			icon="fileGuide"
			label={t('workshop.guide.title')}
			href={resolve('/workshop/file-guide/[kind]', { kind })}
		/>
	{/snippet}
	<div class="form">
		<NeedsUsername
			signedOut={t('workshop.publish.needsAccount')}
			unnamed={t('workshop.publish.needsUsername')}
		/>
		{#if myItems.teams.length || (earlier && earlier.author !== username)}
			<!-- A new version stays its owner's; only a new item chooses. -->
			<Select
				label={t('workshop.publish.as')}
				value={earlier ? earlier.author : as || username}
				options={(earlier ? [earlier.author] : [username, ...myItems.teams]).map((name) => ({
					value: name,
					label: name
				}))}
				disabled={earlier !== undefined}
				onChange={(name) => (as = name === username ? '' : name)}
			/>
		{/if}
		<TextField label={t('workshop.publish.name')} bind:value={title} maxlength={MAX_NAME} />
		<TextField
			label={t('workshop.publish.about')}
			bind:value={description}
			multiline
			rows={3}
			maxlength={MAX_ABOUT}
		/>
		<PublishPictures bind:chosen bind:reading />
		<PublishCredits
			rows={credited}
			{accounts}
			disabled={!ready || reading}
			onChange={(rows, whose) => {
				credits = everyPart(rows);
				accounts = whose;
			}}
		/>
		<fieldset class="tags">
			<legend>{t('workshop.fact.tags')}</legend>
			<div class="chips">
				{#each tagsOf(kind) as tag (tag)}
					<Chip pressed={tags.includes(tag)} onclick={() => toggle(tag)}>{tag}</Chip>
				{:else}
					<NoneState icon="tag" text={t('none.tags')} />
				{/each}
			</div>
		</fieldset>
		<!-- An admin's correction stays through new versions. -->
		<AiUseField
			bind:use
			bind:made
			disabled={earlier?.ai?.admin}
			{byHelper}
			helperLine={drafted.length
				? t('workshop.ai.helperDrafted')
				: translated
					? t('workshop.ai.helper')
					: undefined}
		/>
		<TextField
			label={t('workshop.publish.notes')}
			bind:value={notes}
			multiline
			rows={2}
			maxlength={MAX_NOTES}
		/>
		<dl class="fact" data-testid="publish-languages">
			<dt>{t('languages.title')}</dt>
			<dd>{inLanguages}</dd>
		</dl>
		{#if hasTests}
			<!-- How its own tests did; a failing one never stops a publish (M100). -->
			<dl class="fact" data-testid="publish-tests">
				<dt>{t('workshop.publish.tests')}</dt>
				<dd>
					{#if checked?.state === 'sent'}
						{t('workshop.publish.testsPass', { count: checked.passing, total: checked.total })}
					{:else if checked?.state === 'left-out'}
						{checked.problem
							? t('workshop.publish.testsUnread', { problem: checked.problem })
							: t('workshop.publish.testsTooLarge')}
					{:else}
						<NoneState inline />
					{/if}
				</dd>
			</dl>
		{/if}
		<div class="two">
			<Select
				label={t('workshop.access')}
				value={access}
				options={accessOptions()}
				disabled={!setsAccess}
				onChange={(value) => (access = value)}
			/>
			<!-- The first version is there for everyone who can see it. -->
			<Select
				label={t('workshop.publish.releaseTo')}
				value={beta ? 'beta' : 'all'}
				options={[
					{ value: 'all', label: t('workshop.publish.toAll') },
					{
						value: 'beta',
						label: t('workshop.publish.toBeta'),
						description: t('workshop.publish.toBetaNote')
					}
				]}
				disabled={!earlier}
				onChange={(value) => (beta = value === 'beta')}
			/>
		</div>
		{#if earlier}
			<fieldset class="tags" data-testid="publish-update">
				<legend>{t('workshop.publish.who')}</legend>
				<ChoiceGroup
					label={t('workshop.publish.who')}
					hideLabel
					layout="list"
					value={update}
					options={VERSION_UPDATES.map((value) => ({
						value,
						label: t(`workshop.publish.who.${value}`),
						disabled: value === 'storyteller' && noStoryteller
					}))}
					onChange={(value) => (picked = value)}
				>
					{#snippet item({ value, label })}
						<span class="who"
							><span>{label}</span><span class="next">{versionLabel(nextVersion(was, value))}</span
							></span
						>
					{/snippet}
				</ChoiceGroup>
				<p class="version">{t(`workshop.publish.whoNote.${update}`)}</p>
			</fieldset>
		{/if}
		<p class="version">
			{earlier
				? t('workshop.publish.versionNext', {
						version: versionLabel(nextVersion(was, update)),
						was: versionLabel(was)
					})
				: t('workshop.versionName', { version: versionLabel(FIRST_VERSION) })}
		</p>
	</div>
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={() => void publish()}
			disabled={!ok}
			confirmLabel={t('workshop.publish.confirm')}
		/>
	{/snippet}
</Dialog>

{#if newer && earlier}
	<NewerVersionDialog
		bind:open={asksNewer}
		id={earlier.id}
		{newer}
		mine={{
			file: signedFile(file),
			languages,
			...(checked?.state === 'sent' ? { tests: checked.tests } : {})
		}}
		onConfirm={() => void publish(newer?.newest)}
	/>
{/if}

<style>
	.form {
		display: grid;
		gap: var(--space-3);
	}
	.two {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(calc(var(--u) * 14), 1fr));
		gap: var(--space-3);
	}
	.tags {
		border: 0;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--space-2);
	}
	.tags legend {
		padding: 0;
		margin-bottom: var(--space-2);
		color: var(--on-surface-muted);
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.fact {
		display: flex;
		gap: var(--space-2);
		margin: 0;
	}
	.fact dt {
		color: var(--on-surface-muted);
	}
	.fact dd {
		margin: 0;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.who {
		display: flex;
		justify-content: space-between;
		gap: var(--space-3);
		width: 100%;
	}
	.next {
		font-variant-numeric: tabular-nums;
		color: var(--on-surface-muted);
	}
	.version {
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
