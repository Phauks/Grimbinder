<script lang="ts">
	import { onMount } from 'svelte';
	import type { WorkshopPerson } from '#lib/core/workshop/workshop-people.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';
	import PeopleDialog from './PeopleDialog.svelte';
	import { answerInvitation, changeTeam, fetchTeam } from './workshop-api.ts';
	import { loadMine, myItems } from './workshop-publish.svelte.ts';

	/**
	 * The Account page's Team card (mockups-9, Trevor 2026-12-22, option A): who may publish as
	 * this account from their own, and the teams this account is on, each with Leave.
	 */
	const username = $derived(account.user?.username ?? '');

	let open = $state(false);
	let people = $state.raw<WorkshopPerson[]>([]);
	let busy = $state(false);
	let team = $state('');
	let leaving = $state(false);

	// Opened from inside the app, nothing has asked for the teams yet, or not since it joined one.
	onMount(() => void loadMine());

	async function show() {
		busy = true;
		try {
			people = await fetchTeam();
			open = true;
		} catch (e) {
			toast(t('workshop.people.failed'), errorMessage(e));
		} finally {
			busy = false;
		}
	}

	async function leave() {
		try {
			await answerInvitation({ accept: false, team });
			await loadMine();
		} catch (e) {
			toast(t('workshop.people.failed'), errorMessage(e));
		}
	}
</script>

<PageSection title={t('workshop.team.title')} card>
	<div class="rows">
		<SettingRow label={t('workshop.team.members')} description={t('workshop.team.line')}>
			<!-- A team is known by its username, so an account without one has none. -->
			{#snippet control()}<Button
					variant="quiet"
					disabled={busy || !username}
					onclick={() => void show()}>{t('workshop.team.members')}</Button
				>{/snippet}
		</SettingRow>
		{#each myItems.teams as name (name)}
			<SettingRow label={name} description={t('workshop.team.on', { name })}>
				{#snippet control()}<Button
						variant="quiet"
						aria-label={t('workshop.people.leaveLabel', { name })}
						onclick={() => {
							team = name;
							leaving = true;
						}}>{t('workshop.people.leave')}</Button
					>{/snippet}
			</SettingRow>
		{/each}
	</div>
</PageSection>

<PeopleDialog
	bind:open
	title={t('workshop.team.dialog', { name: username })}
	note={t('workshop.team.note', { name: username })}
	{people}
	role={t('workshop.people.member')}
	onChange={async (change) => {
		people = await changeTeam(change);
	}}
/>
<ConfirmDialog
	bind:open={leaving}
	title={t('workshop.people.leaveTitle', { name: team })}
	description={t('workshop.people.leaveText')}
	danger
	onConfirm={() => void leave()}
/>
