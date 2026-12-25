<script lang="ts">
	import { onMount } from 'svelte';
	import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
	import {
		MAX_ISSUE_TEXT,
		type WorkshopIssue,
		type WorkshopIssueThread
	} from '#lib/core/workshop/workshop-issues.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import WaitingRows from '#lib/ui/layout/WaitingRows.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import AuthorLink from './AuthorLink.svelte';
	import NeedsUsername from './NeedsUsername.svelte';
	import PostHead from './PostHead.svelte';
	import { fetchIssue, removeFromIssue, replyToIssue, setIssueOpen } from './workshop-api.ts';
	import { sinceText } from './workshop-text.ts';

	/**
	 * One issue on a Workshop item with its replies, and a reply of your own. The item's author,
	 * whoever opened it and admins close it or open it again; people delete what they wrote.
	 * Mount it only while open.
	 */
	interface Props {
		open: boolean;
		item: WorkshopItem;
		n: number;
		title: string;
		/** The signed-in account is the item's author. */
		mine: boolean;
		/** The issue after a change, or undefined once it is deleted. */
		onChanged: (issue: WorkshopIssue | undefined) => void;
	}
	let { open = $bindable(), item, n, title, mine, onChanged }: Props = $props();

	let thread = $state.raw<WorkshopIssueThread | undefined>();
	let reply = $state('');
	let busy = $state(false);
	/** What Delete asks about: a reply's id, or the issue itself; kept while its dialog closes. */
	let deleting = $state<string | 'issue' | undefined>();
	let asking = $state(false);

	const named = $derived(Boolean(account.user?.username));
	const mayClose = $derived(mine || account.admin || (thread?.mine ?? false));

	async function change(what: () => Promise<WorkshopIssueThread>): Promise<boolean> {
		busy = true;
		try {
			thread = await what();
			onChanged(thread.issue);
			return true;
		} catch (e) {
			toast(t('workshop.issue.failed'), errorMessage(e));
			return false;
		} finally {
			busy = false;
		}
	}

	onMount(() => {
		void change(() => fetchIssue(item.id, n));
	});

	async function send() {
		if (await change(() => replyToIssue(item.id, n, reply.trim()))) reply = '';
	}

	async function confirmDelete() {
		const what = deleting;
		if (what === undefined) return;
		if (what !== 'issue') {
			await change(async () => {
				await removeFromIssue(item.id, n, what);
				return fetchIssue(item.id, n);
			});
			return;
		}
		busy = true;
		try {
			await removeFromIssue(item.id, n);
			onChanged(undefined);
			open = false;
		} catch (e) {
			toast(t('workshop.issue.failed'), errorMessage(e));
		} finally {
			busy = false;
		}
	}
</script>

{#snippet post(
	who: string,
	at: number,
	text: string,
	own: boolean,
	byAuthor: boolean,
	id: string | 'issue'
)}
	<PostHead>
		<AuthorLink name={who} />
		{#if byAuthor}<span class="author">{t('workshop.issue.byAuthor')}</span>{/if}
		<span class="muted">{sinceText(at)}</span>
		{#snippet tools()}
			{#if !own}
				<IconButton
					icon="flag"
					label={t('workshop.issue.report', { name: who })}
					onclick={() =>
						reportDialog.show({
							kind: 'workshop',
							title: t('workshop.issue.reportTitle', { n, item: item.name, name: who }),
							about: { kind: 'item', id: item.id }
						})}
				/>
			{/if}
			{#if own || account.admin}
				<DeleteButton
					label={id === 'issue'
						? t('workshop.issue.delete')
						: t('workshop.issue.deleteReply', { name: who })}
					disabled={busy}
					onclick={() => {
						deleting = id;
						asking = true;
					}}
				/>
			{/if}
		{/snippet}
	</PostHead>
	<p class="text">{text}</p>
{/snippet}

<Dialog bind:open {title} size="wide">
	<div class="thread" data-testid="workshop-issue">
		{#if thread}
			{@const shown = thread}
			<ol class="posts">
				<li>
					{@render post(shown.issue.author, shown.issue.at, shown.text, shown.mine, false, 'issue')}
				</li>
				{#each shown.replies as r (r.id)}
					<li>{@render post(r.author, r.at, r.text, r.mine, r.byAuthor, r.id)}</li>
				{/each}
			</ol>
		{:else}
			<WaitingRows label={t('workshop.loading')} rows={2} />
		{/if}
		<NeedsUsername
			signedOut={t('workshop.issue.needsAccount')}
			unnamed={t('workshop.issue.needsUsername')}
		/>
		<TextField
			label={t('workshop.issue.reply')}
			bind:value={reply}
			multiline
			rows={3}
			maxlength={MAX_ISSUE_TEXT}
			disabled={!thread || !named}
		/>
	</div>
	{#snippet actions()}
		<div class="actions">
			<Button
				icon={thread?.issue.open === false ? 'report' : 'check'}
				disabled={!thread || !mayClose || busy}
				onclick={() => void change(() => setIssueOpen(item.id, n, thread?.issue.open === false))}
				>{thread?.issue.open === false
					? t('workshop.issue.reopen')
					: t('workshop.issue.close')}</Button
			>
			<Button
				variant="accent"
				disabled={!thread || !named || busy || reply.trim() === ''}
				onclick={() => void send()}>{t('workshop.issue.send')}</Button
			>
		</div>
	{/snippet}
</Dialog>

<ConfirmDialog
	bind:open={asking}
	title={deleting === 'issue'
		? t('workshop.issue.deleteTitle')
		: t('workshop.issue.deleteReplyTitle')}
	description={deleting === 'issue'
		? t('workshop.issue.deleteText')
		: t('workshop.review.deleteText')}
	danger
	onConfirm={() => void confirmDelete()}
/>

<style>
	.thread {
		display: grid;
		gap: var(--space-3);
	}
	.posts {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.posts li {
		padding-block: var(--space-2);
		border-bottom: var(--card-border);
	}
	.author {
		padding: 0 0.5em;
		border: var(--card-border);
		border-color: var(--accent);
		border-radius: var(--radius-full);
		font-size: 0.8em;
	}
	.muted {
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
	.text {
		margin: 0;
		white-space: pre-line;
		overflow-wrap: anywhere;
	}
	.actions {
		display: flex;
		justify-content: flex-end;
		gap: var(--space-2);
	}
</style>
