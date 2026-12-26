<script lang="ts">
	import {
		MAX_MAINTENANCE_MESSAGE,
		STARTS_IN,
		TAKES,
		type MaintenanceRequest,
		type RunningGames
	} from '#lib/core/maintenance/maintenance.ts';
	import { clock } from '#lib/features/maintenance/clock.ts';
	import { maintenance } from '#lib/features/maintenance/maintenance.svelte.ts';
	import { listLiveGames } from '#lib/features/room/live-games-api.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import StatCards from '#lib/ui/layout/StatCards.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { actOnSite } from './act-api.ts';
	import type { SiteAction } from '#lib/core/protocol/admin/act-protocol.ts';

	/** Closes the site for a while, says when it should be back, and opens it again (M190). */

	const NOT_SURE = 'not-sure';
	const KEEP = 'keep';

	const plan = $derived(maintenance.plan);
	let starts = $state('15');
	/** Once it is planned, what was said stays until something else is chosen. */
	let takes = $derived(plan ? KEEP : '45');
	let games = $derived<RunningGames>(plan?.games ?? 'finish');
	let message = $derived(plan?.message ?? '');
	let asking = $state<'on' | 'off'>();
	let busy = $state(false);

	/** Online games with someone in them; undefined until counted. */
	let going = $state<number>();
	$effect(() => {
		listLiveGames().then(
			(list) => (going = list?.games.filter(({ phones, ended }) => phones > 0 && !ended).length),
			() => (going = undefined)
		);
	});

	const minutes = (count: number) =>
		count < 60
			? t('maintenance.minutes', { count })
			: t('maintenance.hours', { count: count / 60 });
	const startsWords = (count: number) =>
		count === 0
			? t('maintenance.now')
			: count === 60
				? t('maintenance.inHour')
				: t('maintenance.inMinutes', { count });
	const backWords = $derived(
		plan?.backAt === undefined
			? t('maintenance.notSure')
			: t('maintenance.until', { time: clock(plan.backAt) })
	);

	const confirmText = $derived(
		[
			starts === '0'
				? t('maintenance.askOnNow')
				: t('maintenance.askOnAt', { time: clock(Date.now() + Number(starts) * 60_000) }),
			t(games === 'pause' ? 'maintenance.askPause' : 'maintenance.askFinish')
		].join(' ')
	);

	async function send(action: SiteAction, done?: string) {
		busy = true;
		try {
			const asked = {
				startsIn: Number(starts),
				takes: takes === KEEP ? KEEP : takes === NOT_SURE ? null : Number(takes),
				games,
				message
			} as MaintenanceRequest;
			await actOnSite({ action, ...(action !== 'maintenance-off' && { maintenance: asked }) });
			// What was said is the plan's now, whether or not its other parts changed.
			takes = maintenance.plan ? KEEP : '45';
			if (done) toast(done);
		} catch (error) {
			toast(t('maintenance.failed'), error instanceof Error ? error.message : undefined);
		} finally {
			busy = false;
		}
	}
</script>

<PageSection
	title={t(
		maintenance.on ? 'maintenance.isOn' : plan ? 'maintenance.isPlanned' : 'maintenance.isOff'
	)}
>
	<div class="all" data-testid="maintenance-panel">
		{#if plan}
			<StatCards
				stats={[
					{
						label: t(maintenance.on ? 'maintenance.since' : 'maintenance.startsAt'),
						value: plan.startsAt ? clock(plan.startsAt) : t('maintenance.notSaid')
					},
					{
						label: t('maintenance.backAt'),
						value: plan.backAt === undefined ? t('maintenance.notSaid') : clock(plan.backAt)
					},
					{
						label: t('maintenance.going'),
						value: going === undefined ? t('server.usage.unknown') : intl.number(going)
					}
				]}
			/>
		{/if}
		<p class="muted">{t(maintenance.on ? 'maintenance.onHelp' : 'maintenance.offHelp')}</p>
		<div class="pair">
			{#if plan}
				<Select
					label={t('maintenance.starts')}
					value="set"
					disabled
					options={[
						{
							value: 'set',
							label: plan.startsAt ? clock(plan.startsAt) : t('maintenance.now')
						}
					]}
				/>
			{:else}
				<Select
					label={t('maintenance.starts')}
					value={starts}
					onChange={(value) => (starts = value)}
					options={STARTS_IN.map((count) => ({
						value: String(count),
						label: startsWords(count)
					}))}
				/>
			{/if}
			<Select
				label={t(maintenance.on ? 'maintenance.takesFromNow' : 'maintenance.takes')}
				value={takes}
				onChange={(value) => (takes = value)}
				options={[
					...(plan ? [{ value: KEEP, label: backWords }] : []),
					...TAKES.map((count) => ({ value: String(count), label: minutes(count) })),
					...(plan && plan.backAt === undefined
						? []
						: [{ value: NOT_SURE, label: t('maintenance.notSure') }])
				]}
			/>
		</div>
		<Select
			label={t('maintenance.games')}
			value={games}
			onChange={(value) => (games = value)}
			options={[
				{ value: 'finish', label: t('maintenance.letFinish') },
				{ value: 'pause', label: t('maintenance.pause') }
			]}
		/>
		<TextField
			label={t('maintenance.message')}
			multiline
			rows={3}
			maxlength={MAX_MAINTENANCE_MESSAGE}
			bind:value={message}
		/>
		<div class="buttons">
			{#if plan}
				<Button
					variant="quiet"
					disabled={busy}
					onclick={() => void send('maintenance-change', t('maintenance.saved'))}
					>{t('maintenance.save')}</Button
				>
				<Button variant="accent" disabled={busy} onclick={() => (asking = 'off')}
					>{t('maintenance.turnOff')}</Button
				>
			{:else}
				<Button variant="danger" disabled={busy} onclick={() => (asking = 'on')}
					>{t('maintenance.turnOn')}</Button
				>
			{/if}
		</div>
	</div>
</PageSection>

<ConfirmDialog
	bind:open={() => asking === 'on', (open) => (asking = open ? 'on' : undefined)}
	danger
	title={t('maintenance.askOn')}
	description={confirmText}
	onConfirm={() => void send('maintenance-on')}
/>
<ConfirmDialog
	bind:open={() => asking === 'off', (open) => (asking = open ? 'off' : undefined)}
	title={t('maintenance.askOff')}
	description={t('maintenance.askOffDetail')}
	onConfirm={() => void send('maintenance-off')}
/>

<style>
	.all {
		display: grid;
		gap: var(--space-4);
		max-width: calc(40 * var(--u));
	}
	.pair {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
		gap: var(--space-3);
	}
	p {
		margin: 0;
	}
	.muted {
		color: var(--on-surface-muted);
	}
	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
</style>
