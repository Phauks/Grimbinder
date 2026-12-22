<script lang="ts">
	import type { WorkshopPage } from '#lib/core/workshop/workshop.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import PeopleDialog from './PeopleDialog.svelte';
	import { answerInvitation } from './workshop-api.ts';

	/**
	 * An item's Collaborators dialog (mockups-9, Trevor 2026-12-22, option A), for a collaborator:
	 * who works on it, and leaving. Whoever manages the item has them in its Share window.
	 */
	interface Props {
		open: boolean;
		page: WorkshopPage;
		onLeft: () => void;
	}
	let { open = $bindable(), page, onLeft }: Props = $props();

	const item = $derived(page.item);
	let leaving = $state(false);

	async function leave() {
		try {
			await answerInvitation({ accept: false, item: item.id });
			open = false;
			onLeft();
		} catch (e) {
			toast(t('workshop.people.failed'), errorMessage(e));
		}
	}
</script>

<PeopleDialog
	bind:open
	title={t('workshop.people.title')}
	note={t('workshop.people.note')}
	people={page.people}
	role={t('workshop.role.collaborator')}
	owner={item.author}
	onLeave={() => (leaving = true)}
/>

<ConfirmDialog
	bind:open={leaving}
	title={t('workshop.people.leaveTitle', { name: item.name })}
	description={t('workshop.people.leaveText')}
	danger
	onConfirm={() => void leave()}
/>
