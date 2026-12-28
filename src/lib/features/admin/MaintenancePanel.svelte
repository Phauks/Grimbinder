<script lang="ts">
	import {
		MAX_MAINTENANCE_DAYS_AHEAD,
		MAX_MAINTENANCE_MESSAGE,
		STARTS_IN,
		TAKES,
		TELL_APP_MS,
		TELL_GAME_MS,
		type MaintenanceRequest,
		type RunningGames
	} from '#lib/core/maintenance/maintenance.ts';
	import { clock } from '#lib/features/maintenance/clock.ts';
	import { maintenance } from '#lib/features/maintenance/maintenance.svelte.ts';
	import { listLiveGames } from '#lib/features/room/live-games-api.ts';
	import {
		dayKey,
		partsOf,
		scheduleTimes,
		startOf,
		TIME_STEP_MINUTES,
		tomorrowAt
	} from '#lib/features/schedule/schedule-when.ts';
	import { timeText } from '#lib/features/schedule/schedule-text.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import StatCards from '#lib/ui/layout/StatCards.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import DateField from '#lib/ui/primitives/DateField.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { actOnSite } from './act-api.ts';
	import type { SiteAction } from '#lib/core/protocol/admin/act-protocol.ts';

	/** Closes the site for a while, now or at a time set ahead, and opens it again (M190). */

	const NOT_SURE = 'not-sure';
	const KEEP = 'keep';
	const ON_DATE = 'date';
	const MINUTE_MS = 60_000;
	const DAY_MS = 24 * 60 * MINUTE_MS;

	const plan = $derived(maintenance.plan);
	/** Once it is planned, what was said stays until something else is chosen. */
	let starts = $derived(plan ? KEEP : '15');
	let takes = $derived(plan ? KEEP : '45');
	let games = $derived<RunningGames>(plan?.games ?? 'finish');
	let message = $derived(plan?.message ?? '');
	let asking = $state<'on' | 'off'>();
	let busy = $state(false);

	let now = $state(Date.now());
	$effect(() => {
		const timer = setInterval(() => (now = Date.now()), 30_000);
		return () => clearInterval(timer);
	});

	/** The date and time to start at: those it is scheduled for, until others are chosen. */
	let when = $derived(
		partsOf(
			plan && !maintenance.on && plan.startsAt % (TIME_STEP_MINUTES * MINUTE_MS) === 0
				? plan.startsAt
				: tomorrowAt(4, Date.now())
		)
	);
	/** The times of `day` still ahead. */
	const timesOf = (day: string) =>
		day ? scheduleTimes().filter((each) => startOf(day, each) > now) : [];
	const times = $derived(timesOf(when.day));
	function chooseDay(day: string) {
		const ahead = timesOf(day);
		const kept = !ahead.length || ahead.includes(when.minutes);
		when = { day, minutes: kept ? when.minutes : ahead[0] };
	}

	/** When it starts as chosen here; undefined while the date and time make no time ahead. */
	const startsAt = $derived.by(() => {
		if (starts === KEEP) return plan?.startsAt;
		if (starts !== ON_DATE) return now + Number(starts) * MINUTE_MS;
		return times.includes(when.minutes) ? startOf(when.day, when.minutes) : undefined;
	});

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
	/** What was said before, moved along with the start. */
	const backWords = $derived(
		plan?.backAt === undefined
			? t('maintenance.notSure')
			: t('maintenance.until', {
					time: clock(plan.backAt + (startsAt ?? plan.startsAt) - plan.startsAt)
				})
	);

	function startText(at: number): string {
		if (starts !== ON_DATE) return t('maintenance.askOnAt', { time: clock(at) });
		return t('maintenance.askOnDate', {
			day: intl.date(at, { weekday: 'long', day: 'numeric', month: 'long' }),
			time: intl.date(at, { hour: 'numeric', minute: '2-digit' })
		});
	}
	function toldText(ahead: number): string {
		if (ahead <= TELL_GAME_MS) return t('maintenance.askTellNow');
		return t(ahead <= TELL_APP_MS ? 'maintenance.askTellSoon' : 'maintenance.askTellLater');
	}
	const confirmText = $derived(
		[
			...(starts === '0' || startsAt === undefined
				? [t('maintenance.askOnNow')]
				: [startText(startsAt), toldText(startsAt - now)]),
			t(games === 'pause' ? 'maintenance.askPause' : 'maintenance.askFinish'),
			t('maintenance.askUntilOff')
		].join(' ')
	);

	async function send(action: SiteAction, done?: string) {
		busy = true;
		try {
			const asked = {
				starts: starts === KEEP ? KEEP : starts === ON_DATE ? { at: startsAt } : Number(starts),
				takes: takes === KEEP ? KEEP : takes === NOT_SURE ? null : Number(takes),
				games,
				message
			} as MaintenanceRequest;
			await actOnSite({ action, ...(action !== 'maintenance-off' && { maintenance: asked }) });
			// What was said is the plan's now, whether or not its other parts changed.
			starts = maintenance.plan ? KEEP : '15';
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
		<Select
			label={t('maintenance.starts')}
			value={starts}
			disabled={maintenance.on}
			onChange={(value) => (starts = value)}
			options={[
				...(plan
					? [{ value: KEEP, label: plan.startsAt ? clock(plan.startsAt) : t('maintenance.now') }]
					: []),
				...STARTS_IN.map((count) => ({ value: String(count), label: startsWords(count) })),
				{ value: ON_DATE, label: t('maintenance.onDate') }
			]}
		/>
		<div class="pair">
			<DateField
				label={t('maintenance.date')}
				value={when.day}
				min={dayKey(new Date(now + TIME_STEP_MINUTES * MINUTE_MS))}
				max={dayKey(new Date(now + (MAX_MAINTENANCE_DAYS_AHEAD - 1) * DAY_MS))}
				disabled={maintenance.on || starts !== ON_DATE}
				onChange={chooseDay}
			/>
			<Select
				label={t('maintenance.time')}
				value={String(when.minutes)}
				disabled={maintenance.on || starts !== ON_DATE}
				onChange={(value) => (when = { ...when, minutes: Number(value) })}
				options={times.map((each) => ({ value: String(each), label: timeText(each) }))}
			/>
		</div>
		<div class="pair">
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
			<Select
				label={t('maintenance.games')}
				value={games}
				onChange={(value) => (games = value)}
				options={[
					{ value: 'finish', label: t('maintenance.letFinish') },
					{ value: 'pause', label: t('maintenance.pause') }
				]}
			/>
		</div>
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
					disabled={busy || startsAt === undefined}
					onclick={() =>
						starts === KEEP
							? void send('maintenance-change', t('maintenance.saved'))
							: (asking = 'on')}>{t('maintenance.save')}</Button
				>
				<Button variant="accent" disabled={busy} onclick={() => (asking = 'off')}
					>{t('maintenance.turnOff')}</Button
				>
			{:else}
				<Button
					variant="danger"
					disabled={busy || startsAt === undefined}
					onclick={() => (asking = 'on')}
					>{t(starts === ON_DATE ? 'maintenance.schedule' : 'maintenance.turnOn')}</Button
				>
			{/if}
		</div>
	</div>
</PageSection>

<ConfirmDialog
	bind:open={() => asking === 'on', (open) => (asking = open ? 'on' : undefined)}
	danger
	title={t(
		plan
			? 'maintenance.askMove'
			: starts === ON_DATE
				? 'maintenance.askSchedule'
				: 'maintenance.askOn'
	)}
	description={confirmText}
	onConfirm={() =>
		void (plan ? send('maintenance-change', t('maintenance.saved')) : send('maintenance-on'))}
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
