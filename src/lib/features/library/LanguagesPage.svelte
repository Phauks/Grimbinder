<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import type { GameData } from '#lib/core/data/index.ts';
	import { asksNeeded } from '#lib/core/helper/translate.ts';
	import { HELPER_ASKS } from '#lib/core/payments/plans.ts';
	import {
		DEFAULT_LANGUAGE,
		directionOf,
		fingerprint,
		type ItemLanguages,
		LANGUAGES,
		MAX_LANGUAGES,
		MAX_TRANSLATION,
		progress,
		translationOf,
		type Translation,
		withLanguage,
		withTranslation
	} from '#lib/core/workshop/languages/item-languages.ts';
	import { itemTexts, type ItemText } from '#lib/core/workshop/languages/item-texts.ts';
	import { MAX_ABOUT, MAX_NAME } from '#lib/core/workshop/workshop.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { characterArt } from '#lib/features/art/art-packs.svelte.ts';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import { helperOn } from '#lib/features/helper/helper-talk.svelte.ts';
	import { libraryBackgrounds } from '#lib/features/board/library-backgrounds.svelte.ts';
	import { nominationClocks } from '#lib/features/nomination-clock/nomination-clocks.svelte.ts';
	import { restoreScripts } from '#lib/features/scripts/current-script.svelte.ts';
	import { itemLanguages } from '#lib/features/workshop/workshop-downloads.svelte.ts';
	import { workshopItemAt } from '#lib/features/workshop/workshop-library.svelte.ts';
	import { loadMine, publishedItem } from '#lib/features/workshop/workshop-publish.svelte.ts';
	import { languageChoices, languageName } from '#lib/i18n/language-name.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Crumbs from '#lib/ui/layout/Crumbs.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Panel from '#lib/ui/layout/Panel.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Spinner from '#lib/ui/primitives/Spinner.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import TickButton from '#lib/ui/primitives/TickButton.svelte';
	import { helperWords } from './helper-words.svelte.ts';
	import { fieldLabel, partTitle } from './language-text.ts';
	import { LibraryContents } from './library-contents.svelte.ts';
	import { sharedItem } from './shared-item.ts';

	/**
	 * A Library item's words in other languages, side by side with its own (Trevor, 2026-12-24,
	 * picked "A: One Languages page"): the same page for every kind of item, with a tick for each
	 * text someone has checked. Kept on this device as it is typed; Publish sends it.
	 */
	let { itemKey }: { itemKey: string } = $props();

	let data = $state.raw<GameData>();
	let loaded = $state(false);
	onMount(() => {
		void Promise.all([
			loadOfficialData().then((d) => (data = d)),
			restoreScripts(),
			characterArt.load(),
			nominationClocks.load(),
			libraryBackgrounds.load()
		])
			.catch((e: unknown) => reportError(e, { area: 'library', notify: false }))
			.finally(() => (loaded = true));
		// The name and description it is published under are the ones people read.
		void loadMine();
	});

	const contents = new LibraryContents(() => data);
	const item = $derived(sharedItem(itemKey, contents));
	const texts = $derived.by(() => {
		if (!item) return [];
		const live = publishedItem(itemKey, item.from ?? workshopItemAt(item.kind, itemKey));
		return itemTexts(item.kind, {
			name: live?.name ?? item.name,
			about: live?.about ?? item.about,
			file: item.file
		});
	});

	const NONE: ItemLanguages = { original: DEFAULT_LANGUAGE, words: {} };
	/** As changed here; written to the device a moment after the last key, and on leaving. */
	let changed = $state.raw<ItemLanguages>();
	const languages = $derived(changed ?? itemLanguages.get(itemKey) ?? NONE);
	let timer: ReturnType<typeof setTimeout> | undefined;
	function store() {
		clearTimeout(timer);
		if (!changed) return;
		itemLanguages.set(itemKey, changed);
		changed = undefined;
	}
	function change(next: ItemLanguages) {
		changed = next;
		clearTimeout(timer);
		// The Helper's words join what is stored, so what is typed meanwhile is stored at once.
		if (helperWords.busy) store();
		else timer = setTimeout(store, 400);
	}
	onMount(() => {
		addEventListener('pagehide', store);
		return () => {
			removeEventListener('pagehide', store);
			store();
		};
	});

	const started = $derived(Object.keys(languages.words));
	let picked = $state<string>();
	/** The language on the right: the one chosen, else the first one started. */
	const language = $derived(
		picked !== undefined && picked !== languages.original ? picked : started[0]
	);
	const words = $derived(language === undefined ? undefined : languages.words[language]);
	const done = $derived(progress(words, texts));

	const choices = $derived.by(() => {
		const all = languageChoices([...new Set([...LANGUAGES, ...started])]).filter(
			({ value }) => value !== languages.original
		);
		const mine = all.filter(({ value }) => started.includes(value));
		const more = all.filter(({ value }) => !started.includes(value));
		return [
			...mine.map((choice) => {
				const { checked, total } = progress(languages.words[choice.value], texts);
				return {
					...choice,
					description: t('languages.checkedOf', { checked, total }),
					group: t('languages.groupAdded')
				};
			}),
			...more.map((choice) => ({
				...choice,
				group: t('languages.groupMore'),
				disabled: started.length >= MAX_LANGUAGES
			}))
		];
	});
	/** A language with words here can't also be the one it is written in. */
	const originals = $derived(
		languageChoices([...new Set([...LANGUAGES, languages.original])]).map((choice) => ({
			...choice,
			disabled: started.includes(choice.value)
		}))
	);

	/** Not checked yet: the places listed when it was chosen, so none leaves while it is typed in. */
	let open = $state.raw<ReadonlySet<string>>();
	function show(which: 'all' | 'open') {
		open =
			which === 'all'
				? undefined
				: new Set(
						texts.filter((text) => !translationOf(words, text)?.checked).map(({ place }) => place)
					);
	}
	function choose(next: string) {
		picked = next;
		open = undefined;
	}

	const parts = $derived.by(() => {
		const shown = open ? texts.filter(({ place }) => open?.has(place)) : texts;
		return [...new Set(shown.map(({ part }) => part))].map((part) => ({
			part,
			lines: shown.filter((text) => text.part === part)
		}));
	});

	/** What is typed for a text, even for an original that has changed since. */
	const typed = (text: ItemText): Translation | undefined =>
		translationOf(words, text) ?? words?.[text.place];

	function setWord(text: ItemText, next: Translation | undefined) {
		if (language === undefined) return;
		// A language emptied again stays on screen.
		picked = language;
		change(withTranslation(languages, language, text.place, next));
	}
	/** A person's change to the Helper's words doesn't make them all theirs. */
	const byHelper = (now: Translation | undefined) => (now?.helper ? { helper: true as const } : {});
	/** Someone wrote it, so it is checked until they say otherwise. */
	const write = (text: ItemText, value: string) =>
		setWord(
			text,
			value.trim()
				? { text: value, of: fingerprint(text.text), checked: true, ...byHelper(typed(text)) }
				: undefined
		);
	function tick(text: ItemText, checked: boolean) {
		const now = typed(text);
		if (!now) return;
		// Checked against the original as it is now.
		const of = checked ? fingerprint(text.text) : now.of;
		const next = { text: now.text, of, ...byHelper(now) };
		setWord(text, checked ? { ...next, checked } : next);
	}

	/** The Helper fills what is empty (Trevor, 2026-12-24); for Pro, as the rest of it is. */
	const helper = $derived(helperOn());
	$effect(() => {
		if (helper && account.user?.id) void helperWords.load();
	});
	const status = $derived(helperWords.status);
	const asks = $derived(language === undefined ? 0 : asksNeeded(languages, language, texts));
	const translating = $derived(
		helperWords.busy?.itemKey === itemKey && helperWords.busy.language === language
	);
	const canTranslate = $derived(
		!helperWords.busy && !!status?.allowed && asks > 0 && asks <= status.left
	);
	const helperNote = $derived.by(() => {
		if (helperWords.problem) return helperWords.problem;
		if (translating) return t('languages.helper.busy');
		const left = status?.left ?? 0;
		if (!status || !asks) return t('languages.helper.note');
		if (asks > left) return t('languages.helper.tooFew', { count: asks, left, most: HELPER_ASKS });
		return t('languages.helper.takes', { count: asks, left });
	});
	function translate() {
		if (language === undefined || !canTranslate) return;
		store();
		void helperWords.translate(itemKey, language, texts);
	}

	/** A sentence gets a field that grows; a name gets one line. */
	const isLong = ({ text }: ItemText) => text.length > 40 || text.includes('\n');
	const longest = ({ place }: ItemText) =>
		place === 'name' ? MAX_NAME : place === 'about' ? MAX_ABOUT : MAX_TRANSLATION;

	let removing = $state(false);
	function remove() {
		if (language === undefined) return;
		change(withLanguage(languages, language, {}));
		picked = undefined;
		open = undefined;
	}
</script>

<Page
	title={t('languages.title')}
	more={[
		{
			value: 'remove',
			label: t('languages.remove', { language: language ? languageName(language) : '' }),
			icon: 'remove',
			disabled: !words,
			onSelect: () => (removing = true)
		}
	]}
>
	{#snippet subtitle()}
		<Crumbs crumbs={[{ label: t('library.heading'), href: resolve('/library') }]}>
			{#if item}{texts[0]?.text ?? item.name}{/if}
		</Crumbs>
	{/snippet}
	{#if loaded && !item}
		<NoneState icon="library" text={itemKey ? t('languages.gone') : t('none.open')} fill />
	{:else if item}
		<div class="bar" class:four={helper}>
			<Select
				label={t('languages.original')}
				value={languages.original}
				options={originals}
				onChange={(original) => change({ ...languages, original })}
			/>
			<Select
				label={t('languages.language')}
				value={language}
				options={choices}
				placeholder={t('languages.choose')}
				attention={language === undefined}
				onChange={choose}
				testid="languages-language"
			/>
			<Select
				label={t('languages.show')}
				value={open ? 'open' : 'all'}
				options={[
					{ value: 'all', label: t('languages.showAll') },
					{ value: 'open', label: t('languages.showOpen') }
				]}
				disabled={language === undefined}
				onChange={show}
				testid="languages-show"
			/>
			{#if helper}
				<Button
					variant="accent"
					icon="assistance"
					disabled={!canTranslate}
					onclick={translate}
					data-testid="languages-translate">{t('languages.helper.translate')}</Button
				>
				<p class="helper muted" role="status" data-testid="languages-helper">
					{#if status && !status.allowed}
						{t('languages.helper.pro')}
						<a href={resolve('/plans')}>{t('helper.pro.plans')}</a>
					{:else}
						{#if translating}<Spinner />{/if}
						{helperNote}
					{/if}
				</p>
			{/if}
		</div>
		<Panel>
			<div class="cols">
				<span class="wide">{languageName(languages.original)}</span>
				<span
					>{language ? `${languageName(language)} · ` : ''}<span data-testid="languages-progress"
						>{t('languages.checkedOf', { checked: done.checked, total: done.total })}</span
					></span
				>
				<span class="wide tick">{t('languages.checked')}</span>
			</div>
			{#each parts as { part, lines } (part)}
				<PageSection title={partTitle(lines[0])} card>
					{#each lines as line (line.place)}
						{@const label = fieldLabel(line)}
						{@const now = typed(line)}
						<div class="line" data-testid="languages-line">
							<div class="own">
								<span class="muted">{label}</span>
								<p lang={languages.original} dir={directionOf(languages.original)}>{line.text}</p>
							</div>
							<div class="to" lang={language} dir={language ? directionOf(language) : undefined}>
								<TextField
									label={language
										? t('languages.inLanguage', { field: label, language: languageName(language) })
										: label}
									hideLabel
									multiline={isLong(line)}
									autogrow={isLong(line)}
									rows={1}
									maxlength={longest(line)}
									disabled={language === undefined}
									value={now?.text ?? ''}
									oninput={(value) => write(line, value)}
								/>
								{#if now && !translationOf(words, line)}
									<span class="muted" lang={undefined}>{t('languages.changed')}</span>
								{:else if now?.helper}
									<span class="muted by" lang={undefined}
										><Icon name="assistance" /> {t('languages.helper.by')}</span
									>
								{/if}
							</div>
							<TickButton
								label={t('languages.checked')}
								checked={translationOf(words, line)?.checked === true}
								disabled={!now}
								onChange={(checked) => tick(line, checked)}
							/>
						</div>
					{/each}
				</PageSection>
			{:else}
				<NoneState icon="check" text={t('none.toCheck')} />
			{/each}
		</Panel>
	{/if}
</Page>

<ConfirmDialog
	bind:open={removing}
	title={t('languages.removeTitle', { language: language ? languageName(language) : '' })}
	danger
	onConfirm={remove}
>
	<p>{t('languages.removeBody', { language: language ? languageName(language) : '' })}</p>
</ConfirmDialog>

<style>
	.muted {
		color: var(--on-surface-muted);
		font-size: var(--text-sm);
	}
	.bar {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--space-3);
		align-items: end;
		margin-bottom: var(--space-3);
	}
	.bar.four {
		grid-template-columns: repeat(3, minmax(0, 1fr)) auto;
	}
	/* Room for its longest line, so nothing moves as it changes. */
	.helper {
		grid-column: 1 / -1;
		min-height: 1lh;
		margin: 0;
	}
	.by {
		display: flex;
		align-items: center;
		gap: var(--space-1);
	}
	.cols,
	.line {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) calc(var(--u) * 5);
		gap: var(--space-2) var(--space-4);
		align-items: center;
	}
	.cols {
		padding: var(--space-3) var(--panel-inset, var(--space-4));
		color: var(--on-surface-muted);
	}
	.tick {
		text-align: center;
	}
	.line {
		padding-block: var(--space-2);
	}
	.line > :global(button) {
		justify-self: center;
	}
	.own p {
		margin: 0;
		overflow-wrap: anywhere;
		white-space: pre-line;
	}
	.to {
		display: grid;
		gap: var(--space-1);
	}
	@media (max-width: 48rem) {
		.bar,
		.bar.four {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		}
		.four > :global(:nth-child(4)) {
			grid-column: 1 / -1;
		}
		.helper {
			min-height: 3lh;
		}
		.bar > :global(:first-child) {
			grid-column: 1 / -1;
		}
		.cols,
		.line {
			grid-template-columns: minmax(0, 1fr) auto;
		}
		.wide {
			display: none;
		}
		.own {
			grid-column: 1 / -1;
		}
	}
</style>
