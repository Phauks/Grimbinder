<script lang="ts">
	import { resolve } from '$app/paths';
	import { newsFilePath, paragraphs, type AdminNewsPost } from '#lib/core/news/news.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import DataTable from '#lib/ui/table/DataTable.svelte';
	import type { DataColumn } from '#lib/ui/table/data-column.ts';
	import { lengthText, whenLive } from './news-text.ts';

	/**
	 * Posts as rows from edge to edge, the Library's look (Trevor, 2026-12-27: "don't use cards,
	 * use full width like file manager"). `onEdit` is for the admins' posts that aren't live yet.
	 */
	interface Props {
		label: string;
		posts: readonly AdminNewsPost[];
		onEdit?: (post: AdminNewsPost) => void;
		testid: string;
	}
	let { label, posts, onEdit, testid }: Props = $props();

	type Column = 'title' | 'length' | 'at' | 'edit';
	const NO_FILTER = 'A short list with no filters.';
	const when = (post: AdminNewsPost) =>
		onEdit || post.at === null ? whenLive(post) : intl.date(post.at);
	const length = ({ video }: AdminNewsPost) => (video ? lengthText(video.seconds) : '');

	const columns = $derived<DataColumn<Column, AdminNewsPost>[]>([
		{
			id: 'title',
			label,
			rowHeader: true,
			flush: true,
			width: 'minmax(0, 1fr)',
			noFilter: NO_FILTER
		},
		{
			id: 'length',
			label: t('news.length'),
			align: 'end',
			wide: true,
			width: '5rem',
			noFilter: NO_FILTER
		},
		{
			id: 'at',
			label: onEdit ? t('news.goesLive') : t('news.posted'),
			align: 'end',
			wide: true,
			width: onEdit ? '12.5rem' : '10rem',
			noFilter: NO_FILTER
		},
		...(onEdit
			? [
					{
						id: 'edit' as const,
						label: t('news.edit'),
						hideLabel: true,
						flush: true,
						width: 'var(--tap-target)',
						noFilter: 'A button on each row.'
					}
				]
			: [])
	]);
</script>

<DataTable
	{label}
	{columns}
	rows={posts}
	key={(post) => post.id}
	controls={false}
	narrowHeader="labels"
	none={{ icon: 'news', text: t('none.news') }}
	{testid}
>
	{#snippet cell(post, column)}
		{#if column.id === 'title'}
			<a href={resolve('/news/[id]', { id: post.id })}>
				<span class="thumb">
					{#if post.picture}<img src={newsFilePath(post.picture)} alt="" loading="lazy" />
					{:else}<Icon name={post.video ? 'camera' : 'notes'} />{/if}
				</span>
				<span class="words">
					<span class="title">{post.title}</span>
					<span class="sub short">{[when(post), length(post)].filter(Boolean).join(' · ')}</span>
					<span class="sub long">{paragraphs(post.text)[0]}</span>
				</span>
			</a>
		{:else if column.id === 'length'}
			{length(post)}
		{:else if column.id === 'at'}
			{when(post)}
		{:else}
			<IconButton
				icon="edit"
				label={t('news.editNamed', { title: post.title })}
				onclick={() => onEdit?.(post)}
			/>
		{/if}
	{/snippet}
</DataTable>

<style>
	a {
		display: grid;
		grid-template-columns: calc(7 * var(--u)) minmax(0, 1fr);
		align-items: center;
		gap: var(--space-3);
		min-height: var(--tap-target);
		padding: var(--row-pad) 0;
		color: inherit;
		text-decoration: none;
	}
	.thumb {
		display: grid;
		place-items: center;
		aspect-ratio: 16 / 9;
		overflow: hidden;
		border-radius: var(--radius-sm);
		background: var(--surface);
		color: var(--on-surface-muted);
		--icon-size: calc(1.75 * var(--u));
	}
	img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.words {
		display: grid;
		gap: 0.15em;
		min-width: 0;
	}
	.title {
		display: -webkit-box;
		overflow: hidden;
		font-weight: 600;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
	}
	.sub {
		overflow: hidden;
		color: var(--on-surface-muted);
		font-size: 0.85rem;
		font-weight: var(--text-weight);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	/* The columns say the day and length once the table has room for them. */
	.long {
		display: none;
	}
	@container data-table (min-width: 40.01rem) {
		.short {
			display: none;
		}
		.long {
			display: block;
		}
	}
</style>
