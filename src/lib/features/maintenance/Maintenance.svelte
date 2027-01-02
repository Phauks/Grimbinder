<script lang="ts">
	import { account } from '#lib/features/account/account.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { clock, daysAway } from './clock.ts';
	import { maintenance } from './maintenance.svelte.ts';
	import MaintenanceCard from './MaintenanceCard.svelte';
	import MaintenanceScreen from './MaintenanceScreen.svelte';

	/** What people see of maintenance: the message over the whole app, or a card in its corner. */
	interface Props {
		/** The message covers the page. */
		closed: boolean;
		/** A game's page is on screen (shell.ts `showsAppShell`). */
		gamePage: boolean;
	}

	let { closed, gamePage }: Props = $props();

	const plan = $derived(maintenance.plan);
	const back = $derived(plan?.backAt === undefined ? undefined : { time: clock(plan.backAt) });
	const words = $derived.by(() => {
		if (!plan || !maintenance.tells) return undefined;
		const pause = plan.games === 'pause';
		const soon = t(daysAway(plan.startsAt) ? 'maintenance.soonOn' : 'maintenance.soon', {
			time: clock(plan.startsAt)
		});
		if (!maintenance.playing) {
			// A game on this device alone goes on whatever the site does.
			if (maintenance.on || gamePage || account.admin) return undefined;
			return {
				title: soon,
				text: back ? t('maintenance.soonUntil', back) : t('maintenance.soonDetail')
			};
		}
		if (maintenance.on && pause) {
			return {
				title: t('maintenance.paused'),
				text: back ? t('maintenance.pausedUntil', back) : t('maintenance.pausedDetail')
			};
		}
		const title = maintenance.on ? t('maintenance.down') : soon;
		if (pause) {
			return {
				title,
				text: back ? t('maintenance.willPauseUntil', back) : t('maintenance.willPause')
			};
		}
		return { title, text: back ? t('maintenance.finishUntil', back) : t('maintenance.finish') };
	});
	/** Read once: said again only when something else is to be done about it. */
	const card = $derived(
		`${maintenance.playing ? 'game' : 'app'}-${maintenance.on ? 'on' : 'soon'}-${plan?.games}`
	);
</script>

{#if closed}
	<MaintenanceScreen />
{:else if words && !maintenance.hasSeen(card)}
	<MaintenanceCard {...words} onOk={() => maintenance.see(card)} />
{/if}
