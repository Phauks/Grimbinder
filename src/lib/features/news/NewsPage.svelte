<script lang="ts">
	import { resolve } from '$app/paths';
	import { paragraphs, type AdminNewsPost } from '#lib/core/news/news.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { news } from './news.svelte.ts';
	import { dayText } from './news-text.ts';
	import NewsRows from './NewsRows.svelte';
	import NewsTrouble from './NewsTrouble.svelte';
	import NewsVideo from './NewsVideo.svelte';

	/**
	 * News (plan M211; Trevor, 2026-12-27, picked "A: Front page" with full-width rows): the newest
	 * post large, the earlier ones in rows under it. Admins see what isn't live yet above it, and
	 * write from here.
	 */
	const lead = $derived(news.live[0]);
	const earlier = $derived(news.live.slice(1));

	let editing = $state(false);
	let start = $state.raw<AdminNewsPost>();
	function write(post?: AdminNewsPost) {
		start = post;
		editing = true;
	}

	// Again once the account is known to be an admin's: the list then holds what isn't live.
	$effect(() => {
		void account.admin;
		void news.load();
	});
</script>

<svelte:head>
	<title>{t('news.title')}</title>
</svelte:head>

{#snippet actions()}
	<IconButton icon="add" label={t('news.new')} onclick={() => write()} />
{/snippet}

<Page title={t('news.title')} actions={account.admin ? actions : undefined} full>
	<div class="news">
		{#if !news.loaded}
			<NewsTrouble />
		{:else}
			{#if news.waiting.length}
				<NewsRows
					label={t('news.waiting')}
					posts={news.waiting}
					onEdit={write}
					testid="news-waiting"
				/>
			{/if}
			{#if lead}
				<article data-testid="news-lead">
					{#if lead.video}<NewsVideo post={{ ...lead, video: lead.video }} />{/if}
					<div class="words">
						<p class="day">{dayText(lead.at, 'long')}</p>
						<h2>{lead.title}</h2>
						<p>{paragraphs(lead.text)[0]}</p>
						<div>
							<Button href={resolve('/news/[id]', { id: lead.id })}>{t('news.readMore')}</Button>
						</div>
					</div>
				</article>
				{#if earlier.length}
					<NewsRows label={t('news.earlier')} posts={earlier} testid="news-earlier" />
				{/if}
			{:else}
				<NoneState icon="news" text={t('none.news')} fill />
			{/if}
		{/if}
	</div>
</Page>

{#if account.admin}
	{#await import('./NewsForm.svelte') then { default: NewsForm }}
		<NewsForm bind:open={editing} {start} />
	{/await}
{/if}

<style>
	.news {
		--table-edge: var(--page-gutter);
		display: grid;
		grid-template-columns: minmax(0, 1fr);
	}
	/* The video to the page's edges, its words beside it, and one line under both. */
	article {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		border-bottom: var(--card-border);
	}
	article:has(> :global([data-testid='news-video'])) {
		grid-template-columns: minmax(0, 1.75fr) minmax(0, 1fr);
		align-items: center;
	}
	.words {
		display: grid;
		gap: var(--space-3);
		max-width: var(--measure);
		padding: var(--space-5) var(--page-gutter);
	}
	h2,
	p {
		margin: 0;
	}
	h2 {
		color: var(--heading);
		font-size: 1.9rem;
		line-height: calc(1.15 * var(--line-spacing));
		text-wrap: balance;
		overflow-wrap: anywhere;
	}
	p {
		line-height: calc(1.5 * var(--line-spacing));
		white-space: pre-line;
		overflow-wrap: anywhere;
	}
	.day {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
	@media (max-width: 44rem) {
		article:has(> :global([data-testid='news-video'])) {
			grid-template-columns: minmax(0, 1fr);
		}
		.words {
			padding-block: var(--space-4);
		}
		h2 {
			font-size: 1.5rem;
		}
	}
</style>
