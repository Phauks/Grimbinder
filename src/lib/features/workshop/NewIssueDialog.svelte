<script lang="ts">
	import { versionLabel } from '#lib/core/workshop/workshop-version.ts';
	import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
	import {
		MAX_ISSUE_TEXT,
		MAX_ISSUE_TITLE,
		type WorkshopIssueThread
	} from '#lib/core/workshop/workshop-issues.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import NeedsUsername from './NeedsUsername.svelte';
	import { openIssue } from './workshop-api.ts';

	/** Opens an issue on a Workshop item, for its author. Mount it only while open. */
	interface Props {
		open: boolean;
		item: WorkshopItem;
		/** The version it is about: the Library's, or the newest. */
		version: number;
		onOpened: (thread: WorkshopIssueThread) => void;
	}
	let { open = $bindable(), item, version, onOpened }: Props = $props();

	let title = $state('');
	let text = $state('');
	let busy = $state(false);
	const ok = $derived(
		Boolean(account.user?.username) && !busy && title.trim() !== '' && text.trim() !== ''
	);

	async function post() {
		if (!ok) return;
		busy = true;
		try {
			onOpened(await openIssue(item.id, { title: title.trim(), text: text.trim(), version }));
			open = false;
		} catch (e) {
			toast(t('workshop.issue.failed'), errorMessage(e));
		} finally {
			busy = false;
		}
	}
</script>

<Dialog bind:open title={t('workshop.issue.newTitle', { name: item.name })}>
	<div class="form">
		<NeedsUsername
			signedOut={t('workshop.issue.needsAccount')}
			unnamed={t('workshop.issue.needsUsername')}
		/>
		<TextField label={t('workshop.issue.title')} bind:value={title} maxlength={MAX_ISSUE_TITLE} />
		<TextField
			label={t('workshop.issue.text')}
			bind:value={text}
			multiline
			rows={5}
			maxlength={MAX_ISSUE_TEXT}
		/>
		<p class="note">
			{t('workshop.issue.note', { author: item.author, version: versionLabel(version) })}
		</p>
	</div>
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={() => void post()}
			disabled={!ok}
			confirmLabel={t('workshop.issue.post')}
		/>
	{/snippet}
</Dialog>

<style>
	.form {
		display: grid;
		gap: var(--space-3);
	}
	.note {
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
