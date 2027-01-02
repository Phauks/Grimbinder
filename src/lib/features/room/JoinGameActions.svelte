<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { ResolvedPathname } from '$app/types';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import ScheduleNew from '#lib/features/schedule/ScheduleNew.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';

	/**
	 * Join game's own buttons, in its bar (plan M273): hearing of public games, and putting one on
	 * the list, now or ahead. A phone has no room for their names, so the last two share a +.
	 */
	const wide = new MediaQuery('min-width: 62rem', true);
	/** Still finding out who is signed in: a press now would wrongly ask to sign in. */
	const checking = $derived(account.status === 'checking');
	/** New game with its Public games listing on. */
	const hostHref = `${resolve('/new-game')}#public` as ResolvedPathname;

	let scheduling = $state<ScheduleNew>();
	const schedule = () => void scheduling?.start();

	let alerts = $state(false);
	/** Alerts are the account's, so they ask for one first. */
	async function openAlerts() {
		if (await ensureSignedIn(t('public-games.alerts.signIn'))) alerts = true;
	}
</script>

<IconButton
	icon="alerts"
	label={t('public-games.alerts')}
	disabled={checking}
	data-testid="game-alerts"
	onclick={openAlerts}
/>
{#if wide.current}
	<IconButton
		icon="timer"
		label={t('schedule.scheduleGame')}
		short={t('schedule.schedule')}
		disabled={checking}
		data-testid="schedule-game"
		onclick={schedule}
	/>
	<IconButton icon="add" label={t('public-games.host')} href={hostHref} />
{:else}
	<Menu
		icon="add"
		label={t('public-games.hostOrSchedule')}
		triggerAttrs={{ 'data-testid': 'host-or-schedule' }}
		items={[
			{
				value: 'host',
				label: t('public-games.host'),
				// eslint-disable-next-line svelte/no-navigation-without-resolve -- hostHref is resolved
				onSelect: () => void goto(hostHref)
			},
			{
				value: 'schedule',
				label: t('schedule.scheduleGame'),
				disabled: checking,
				onSelect: schedule
			}
		]}
	/>
{/if}

<ScheduleNew bind:this={scheduling} />
<LazyDialog
	load={() => import('#lib/features/public-games/GameAlertsDialog.svelte')}
	bind:open={alerts}
/>
