<script lang="ts">
	import { versionLabel } from '#lib/core/workshop/workshop-version.ts';
	import { untrack } from 'svelte';
	import {
		MAX_REVIEW,
		type WorkshopReview,
		type WorkshopReviews
	} from '#lib/core/workshop/workshop-reviews.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import NeedsUsername from './NeedsUsername.svelte';
	import { postReview } from './workshop-api.ts';

	/**
	 * Writes the account's one review of a Workshop item, or edits it (round 2, approved by
	 * Trevor 2026-12-18). Mount it only while open. Posting needs an account with a username,
	 * since the review names who wrote it.
	 */
	interface Props {
		open: boolean;
		id: string;
		name: string;
		/** The version it is about: the Library's, or the newest. */
		version: number;
		/** The review being edited, if there is one. */
		mine?: WorkshopReview;
		/** What was tapped to get here, Yes or No. */
		recommend?: boolean;
		onPosted: (reviews: WorkshopReviews) => void;
	}
	let { open = $bindable(), id, name, version, mine, recommend = true, onPosted }: Props = $props();

	let verdict = $state<'yes' | 'no'>(
		untrack(() => ((mine?.recommend ?? recommend) ? 'yes' : 'no'))
	);
	let text = $state(untrack(() => mine?.text ?? ''));
	let busy = $state(false);

	const signedIn = $derived(account.status === 'signed-in');
	const named = $derived(Boolean(account.user?.username));
	const ok = $derived(signedIn && named && !busy && text.trim().length > 0);

	async function post() {
		if (!ok) return;
		busy = true;
		try {
			onPosted(await postReview(id, { recommend: verdict === 'yes', text: text.trim(), version }));
			open = false;
		} catch (e) {
			toast(t('workshop.review.failed'), errorMessage(e));
		} finally {
			busy = false;
		}
	}
</script>

<Dialog bind:open title={t('workshop.review.title', { name })}>
	<div class="form">
		<NeedsUsername
			signedOut={t('workshop.review.needsAccount')}
			unnamed={t('workshop.review.needsUsername')}
		/>
		<!-- eslint-disable-next-line grim/dropdown-choice -- as in the mockup Trevor approved (2026-12-18): both answers show at once -->
		<ChoiceGroup
			label={t('workshop.review.question')}
			layout="joined"
			value={verdict}
			options={[
				{ value: 'yes', label: t('workshop.review.yes') },
				{ value: 'no', label: t('workshop.review.no') }
			]}
			onChange={(value) => (verdict = value)}
		/>
		<TextField
			label={t('workshop.review.text')}
			bind:value={text}
			multiline
			rows={5}
			maxlength={MAX_REVIEW}
		/>
		<p class="note">{t('workshop.review.note', { version: versionLabel(version) })}</p>
	</div>
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={() => void post()}
			disabled={!ok}
			confirmLabel={mine ? t('common.save') : t('workshop.review.post')}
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
