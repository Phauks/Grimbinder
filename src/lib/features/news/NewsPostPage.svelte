<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { paragraphs } from '#lib/core/news/news.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Crumbs from '#lib/ui/layout/Crumbs.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import WebText from '#lib/ui/primitives/WebText.svelte';
	import SharePanel from '#lib/ui/share/SharePanel.svelte';
	import { news } from './news.svelte.ts';
	import { dayText, whenLive } from './news-text.ts';
	import NewsTrouble from './NewsTrouble.svelte';
	import NewsVideo from './NewsVideo.svelte';

	/** One news post, with its video; an admin opens those that aren't live here too. */
	let { id }: { id: string } = $props();

	const live = $derived(news.live.find((post) => post.id === id));
	const post = $derived(live ?? news.waiting.find((each) => each.id === id));
	const title = $derived(post?.title ?? t('news.title'));

	let sharing = $state(false);
	let editing = $state(false);
	let asking = $state(false);

	$effect(() => {
		void account.admin;
		void news.load();
	});

	async function remove() {
		try {
			await news.remove(id);
			await goto(resolve('/news'), { replaceState: true });
		} catch (e) {
			toast(t('news.failedDelete'), errorMessage(e));
		}
	}
</script>

<svelte:head>
	<title>{title}</title>
</svelte:head>

{#snippet subtitle()}
	<Crumbs crumbs={[{ label: t('news.title'), href: resolve('/news') }]}
		>{#if live}{dayText(live.at, 'long')}{:else if post}{post.at === null
				? t('news.draft')
				: t('news.goesLiveAt', { when: whenLive(post) })}{/if}</Crumbs
	>
{/snippet}
{#snippet actions()}
	<IconButton
		icon="share"
		label={t('news.share')}
		disabled={!live}
		onclick={() => (sharing = true)}
	/>
{/snippet}

<Page
	{title}
	{subtitle}
	{actions}
	more={account.admin && post
		? [
				{ value: 'edit', label: t('news.edit'), icon: 'edit', onSelect: () => (editing = true) },
				{
					value: 'delete',
					label: t('news.delete'),
					icon: 'remove',
					divider: true,
					onSelect: () => (asking = true)
				}
			]
		: undefined}
	full
>
	{#if !news.loaded}
		<NewsTrouble />
	{:else if !post}
		<div class="gone">
			<p>{t('news.gone')}</p>
			<Button href={resolve('/news')}>{t('news.toNews')}</Button>
		</div>
	{:else}
		<article>
			{#if post.video}
				{#key post.video.file}<NewsVideo post={{ ...post, video: post.video }} fill />{/key}
			{/if}
			<div class="words">
				{#each paragraphs(post.text) as paragraph, i (i)}<p><WebText text={paragraph} /></p>{/each}
			</div>
		</article>
	{/if}
</Page>

<Dialog bind:open={sharing} title={t('news.shareTitle')}>
	<SharePanel
		url={`${location.origin}${resolve('/news/[id]', { id })}`}
		{title}
		qrLabel={t('news.qr')}
		pending={t('news.loading')}
	/>
</Dialog>
{#if account.admin}
	{#await import('./NewsForm.svelte') then { default: NewsForm }}
		<NewsForm bind:open={editing} start={post} />
	{/await}
	<ConfirmDialog
		bind:open={asking}
		title={t('news.deleteTitle')}
		description={t('news.deleteText')}
		danger
		onConfirm={() => void remove()}
	/>
{/if}

<style>
	.words {
		display: grid;
		gap: var(--space-3);
		max-width: calc(var(--measure) + 2 * var(--page-gutter));
		padding: var(--space-5) var(--page-gutter);
		font-size: 1.05rem;
	}
	p {
		margin: 0;
		line-height: calc(1.55 * var(--line-spacing));
		white-space: pre-line;
		overflow-wrap: anywhere;
	}
	.gone {
		display: grid;
		justify-items: start;
		gap: var(--space-3);
		padding: var(--space-4) var(--page-gutter);
	}
</style>
