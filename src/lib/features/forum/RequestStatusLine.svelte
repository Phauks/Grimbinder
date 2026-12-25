<script lang="ts">
	import type { ForumPost, RequestStatus } from '#lib/core/forum/forum.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { statusOptions, writerName } from './forum-text.ts';
	import StatusPill from './StatusPill.svelte';

	/** Over a request: how far it is, which an admin changes here, and who can read it. */
	interface Props {
		post: ForumPost;
		busy: boolean;
		onStatus: (status: RequestStatus) => void;
	}
	let { post, busy, onStatus }: Props = $props();
</script>

{#if post.request}
	{@const { status } = post.request}
	<div class="status" data-testid="request-status">
		<span>{t('reports.status')}</span>
		{#if account.admin}
			<Select
				label={t('reports.status')}
				hideLabel
				value={status}
				options={statusOptions()}
				disabled={busy}
				onChange={onStatus}
			/>
		{:else}<StatusPill {status} />{/if}
		<span class="who">
			{#if post.request.private}<Icon name="lock" />{t('forum.isPrivate', {
					name: writerName(post.writer, post.request)
				})}{:else}<Icon name="forum" />{t('forum.isPublic')}{/if}
		</span>
	</div>
{/if}

<style>
	.status {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		margin-bottom: var(--space-2);
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
	.who {
		display: inline-flex;
		align-items: center;
		gap: 0.4em;
	}
</style>
