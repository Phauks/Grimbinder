<script lang="ts">
	import type { WorkshopPage } from '#lib/core/workshop/workshop.ts';
	import { managesItem } from '#lib/core/workshop/workshop-people.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import PeopleDialog from './PeopleDialog.svelte';
	import { answerInvitation, changePeople } from './workshop-api.ts';

	/**
	 * An item's Collaborators dialog (mockups-9, Trevor 2026-12-22, option A), for whoever works
	 * on it: its owner and their team invite and remove people, its owner hands it over, and a
	 * collaborator may leave.
	 */
	interface Props {
		open: boolean;
		page: WorkshopPage;
		onChanged: (page: WorkshopPage) => void;
	}
	let { open = $bindable(), page, onChanged }: Props = $props();

	const item = $derived(page.item);
	let next = $state('');
	let handingOver = $state(false);
	let leaving = $state(false);

	async function handOver() {
		try {
			const people = await changePeople(item.id, { action: 'hand-over', name: next });
			onChanged({ ...page, item: { ...item, author: next }, people, role: 'collaborator' });
			toast(t('workshop.people.handedOver', { item: item.name, name: next }));
		} catch (e) {
			toast(t('workshop.people.failed'), errorMessage(e));
		}
	}

	async function leave() {
		try {
			await answerInvitation({ accept: false, item: item.id });
			const you = account.user?.username?.toLowerCase();
			open = false;
			onChanged({
				...page,
				people: page.people.filter((person) => person.name.toLowerCase() !== you),
				role: undefined
			});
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
	role={t('workshop.people.collaborator')}
	owner={item.author}
	onChange={managesItem(page.role)
		? async (change) => onChanged({ ...page, people: await changePeople(item.id, change) })
		: undefined}
	onHandOver={page.role === 'owner'
		? (name) => {
				next = name;
				handingOver = true;
			}
		: undefined}
	onLeave={page.role === 'collaborator' ? () => (leaving = true) : undefined}
/>

<ConfirmDialog
	bind:open={handingOver}
	title={t('workshop.people.handOverTitle', { item: item.name, name: next })}
	description={t('workshop.people.handOverText', { name: next })}
	danger
	onConfirm={() => void handOver()}
/>
<ConfirmDialog
	bind:open={leaving}
	title={t('workshop.people.leaveTitle', { name: item.name })}
	description={t('workshop.people.leaveText')}
	danger
	onConfirm={() => void leave()}
/>
