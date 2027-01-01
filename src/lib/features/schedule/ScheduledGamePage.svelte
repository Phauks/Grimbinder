<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { ResolvedPathname } from '$app/types';
	import {
		SCHEDULE_HERE_FROM_MS,
		type ScheduleAccount,
		type ScheduleChange,
		type SchedulePerson,
		type ScheduleReminder,
		type ScheduleView
	} from '#lib/core/schedule/schedule.ts';
	import { calendarFile, googleCalendarUrl } from '#lib/core/schedule/calendar.ts';
	import { AccountApiError } from '#lib/features/account/account-api.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import FriendRows from '#lib/features/friends/FriendRows.svelte';
	import { schedulePush } from '#lib/features/friends/invite-push.svelte.ts';
	import { profileHref } from '#lib/features/friends/friend-links.ts';
	import ListingTags from '#lib/features/public-games/ListingTags.svelte';
	import { shownTags } from '#lib/core/sync/public-games.ts';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { downloadFile, fileNameFor } from '#lib/ui/download.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import SharePanel from '#lib/ui/share/SharePanel.svelte';
	import ReminderSelect from './ReminderSelect.svelte';
	import ScheduleDialog from './ScheduleDialog.svelte';
	import { hearOfGames, loadScheduled, scheduleApi, setReminder } from './schedule-api.ts';
	import { scheduledNewGameHref } from './scheduled-open.ts';
	import { gameNames } from './game-names.ts';
	import { nameOf, refusedText, visibilityText, whenText } from './schedule-text.ts';

	/**
	 * A scheduled game's own page (plan M117), shaped like a public game's: I'm going, the facts
	 * and who is going, for those the server tells (`peopleHidden`, `placeHidden`). Full, it has a waiting list, and anyone going or waiting may be reminded
	 * before it starts (plan M171). Near the time it says who has the page open (Here now); its host opens
	 * the game from New game, and everyone going can then join. With its host still needed,
	 * anyone signed in can take it.
	 */
	let { id }: { id: string } = $props();

	let game = $state<ScheduleView>();
	const tags = $derived(game ? shownTags({ listing: game }) : []);
	let missing = $state<'gone' | 'failed'>();
	let now = $state(Date.now());
	let busy = $state(false);
	/** Still finding out whether this device is signed in: a tap now would wrongly ask to sign in. */
	const checking = $derived(account.status === 'checking');
	let sharing = $state(false);
	let editing = $state(false);
	let cancelling = $state(false);

	async function load() {
		try {
			game = await loadScheduled(id);
			missing = game ? undefined : 'gone';
			now = Date.now();
		} catch {
			if (!game) missing = 'failed';
		}
	}

	/** Near the time, someone going says they have the page open. */
	function sayHere() {
		const role = game?.role;
		if (!game || (role !== 'going' && role !== 'host')) return;
		if (Date.now() < game.at - SCHEDULE_HERE_FROM_MS) return;
		// Read again at once, so this account shows as here.
		void scheduleApi
			.here(id)
			.then(load)
			.catch(() => {});
	}

	onMount(() => {
		void load().then(sayHere);
		const timer = setInterval(() => void load(), 20_000);
		const here = setInterval(sayHere, 60_000);
		return () => {
			clearInterval(timer);
			clearInterval(here);
		};
	});

	/** Runs a change, then reads the game again; says why when it is turned down. */
	async function change(run: () => Promise<ScheduleChange>, after?: () => void) {
		if (!(await ensureSignedIn(t('schedule.signInBody')))) return;
		busy = true;
		try {
			const answer = await run();
			if (!answer.ok) toast(refusedText(answer));
			else after?.();
			await load();
		} catch (e) {
			toast(e instanceof AccountApiError ? e.message : t('schedule.loadFailed'));
		} finally {
			busy = false;
		}
	}

	const role = $derived(game?.role);
	const started = $derived(!!game && now >= game.at);
	/** From a little before the start, Join is in place, ready for the host to open it. */
	const nearly = $derived(!!game && now >= game.at - SCHEDULE_HERE_FROM_MS);
	const here = $derived(game?.people.filter((p) => p.here).length ?? 0);
	const cancelled = $derived(!!game?.cancelled);
	/** No seat for someone new: every one is taken, or others wait for the next. */
	const full = $derived(!!game && (game.going >= game.seats || game.waiting.length > 0));

	function setGoing(on: boolean, wait = false) {
		return change(
			() => scheduleApi.going(id, on, wait),
			() => on && void hearOfGames().catch(() => {})
		);
	}

	function remind(minutes: ScheduleReminder) {
		return change(async () => {
			const answer = await setReminder(id, minutes);
			if (answer) return answer;
			if (!schedulePush.blocked) toast(t('friends.pushFailed'));
			return { ok: true, id };
		});
	}

	const calendarGame = () => ({ ...game!, url });
	const calendars = $derived([
		{
			value: 'google',
			label: t('schedule.calendarGoogle'),
			disabled: !game || cancelled,
			onSelect: () => window.open(googleCalendarUrl(calendarGame()), '_blank', 'noopener')
		},
		{
			value: 'file',
			label: t('schedule.calendarFile'),
			disabled: !game || cancelled,
			onSelect: () =>
				downloadFile(
					fileNameFor(game!.name, 'game', 'ics'),
					calendarFile(calendarGame(), Date.now()),
					'text/calendar'
				)
		}
	]);

	const startsText = $derived.by(() => {
		if (!game) return '';
		if (cancelled) return t('schedule.cancelled');
		if (!started) return whenText(game.at);
		return t(game.open ? 'schedule.startedOpen' : 'schedule.waitingForHost');
	});

	const url = $derived(
		globalThis.location ? new URL(resolve('/scheduled/[id]', { id }), location.href).href : ''
	);

	const joinTab = `${resolve('/join-game')}` as ResolvedPathname;

	const menuItems = $derived([
		...(game?.mine
			? [
					{ value: 'edit', label: t('schedule.edit'), onSelect: () => (editing = true) },
					{
						value: 'cancel',
						label: t('schedule.cancelGame'),
						onSelect: () => (cancelling = true)
					}
				]
			: []),
		...(role === 'host' && !cancelled
			? [
					{
						value: 'stop',
						label: t('schedule.stopHosting'),
						onSelect: () => void change(() => scheduleApi.host(id, false))
					}
				]
			: [])
	]);

	function cancelGame() {
		void change(
			() => scheduleApi.cancel(id),
			() => void goto(joinTab)
		);
	}
</script>

{#snippet person(p: SchedulePerson)}
	<span class="name">{p.username ?? t('schedule.noUsername')}</span>
	{#if p.id === game?.host?.id}<span class="muted">{t('schedule.host')}</span>
	{:else if nearly && p.here}<span class="muted">{t('schedule.hereNow')}</span>{/if}
{/snippet}

<!-- Where the poster picks who sees the place, each other person going has the switch. -->
{#snippet placeSwitch(p: SchedulePerson)}
	{#if game?.mine && game.picksPlace && game.place && p.id !== game.postedBy.id}
		<Toggle
			label={t('schedule.seesPlace')}
			checked={!!p.seesPlace}
			disabled={busy}
			onChange={(on) => change(() => scheduleApi.place(id, p.id, on))}
		/>
	{/if}
{/snippet}

{#snippet waiter(p: ScheduleAccount)}
	<span class="name">{nameOf(p)}</span>
{/snippet}

{#snippet account_(person: ScheduleAccount | null)}
	{#if person?.username}<a class="link" href={profileHref(person.username)}>{person.username}</a
		>{:else}{nameOf(person)}{/if}
{/snippet}

<Page title={game?.name ?? t('schedule.comingUp')} more={menuItems}>
	{#snippet subtitle()}
		{#if game}<span class="muted">{gameNames(game.games)}</span>{/if}
	{/snippet}
	{#snippet actions()}
		<Menu
			icon="calendarAdd"
			label={t('schedule.calendar')}
			items={calendars}
			triggerAttrs={{ 'data-testid': 'scheduled-calendar' }}
		/>
		<IconButton
			icon="share"
			label={t('schedule.share')}
			disabled={!game}
			onclick={() => (sharing = true)}
		/>
	{/snippet}
	{#snippet side()}
		{#if game}
			<div class="side">
				{#if role === 'host'}
					<Button
						variant="accent"
						icon="grimoire"
						href={cancelled ? undefined : scheduledNewGameHref(id)}
						disabled={cancelled}
						data-testid="scheduled-open">{t('schedule.openGame')}</Button
					>
				{:else}
					{#if nearly || game.room}
						<Button
							variant="accent"
							icon="join"
							disabled={!game.room}
							data-testid="scheduled-join"
							onclick={() => game?.room && void goto(resolve('/join/[code]', { code: game.room }))}
							>{t('schedule.join')}</Button
						>
					{/if}
					<div class="going" data-testid="scheduled-going">
						{#if role === 'waiting' || (full && role !== 'going')}
							<Toggle
								label={t('schedule.waitingList')}
								note={game.waitingPlace
									? t('schedule.yourPlace', { place: game.waitingPlace })
									: undefined}
								checked={role === 'waiting'}
								disabled={checking || busy}
								onChange={(on) => setGoing(on, true)}
							/>
						{:else}
							<Toggle
								label={t('schedule.imGoing')}
								checked={role === 'going'}
								disabled={checking || busy || (cancelled && role !== 'going')}
								onChange={(on) => setGoing(on)}
							/>
						{/if}
					</div>
					{#if !game.host && !cancelled}
						<Button
							icon="grimoire"
							disabled={checking || busy}
							data-testid="scheduled-be-host"
							onclick={() => void change(() => scheduleApi.host(id, true))}
							>{t('schedule.beHost')}</Button
						>
					{/if}
				{/if}
				<ReminderSelect
					label={t('schedule.remind')}
					testid="scheduled-remind"
					value={game.remind}
					at={game.at}
					{now}
					disabled={checking ||
						busy ||
						cancelled ||
						role === 'not' ||
						role === 'signed-out' ||
						(!!schedulePush.blocked && !game.remind)}
					onChange={remind}
				/>
				<dl class="facts">
					<dt>{t('schedule.starts')}</dt>
					<dd>{startsText}</dd>
					{#if game.repeats !== 'never'}<dt>{t('schedule.repeats')}</dt>
						<dd>{t(`schedule.repeat.${game.repeats}`)}</dd>{/if}
					<dt>{t('schedule.host')}</dt>
					<dd>
						{#if game.host}{@render account_(game.host)}{:else}<span class="muted"
								>{t('schedule.needed')}</span
							>{/if}
					</dd>
					<dt>{t('schedule.games')}</dt>
					<dd>{gameNames(game.games)}</dd>
					<dt>{t('schedule.location')}</dt>
					<dd>
						{[t(`schedule.location.${game.location}`), game.place].filter(Boolean).join(', ')}
						{#if game.placeHidden}<span class="muted hidden-place"
								>{t(game.picksPlace ? 'schedule.placePicked' : 'schedule.placeGoing')}</span
							>{/if}
					</dd>
					<dt>{t('schedule.visibility')}</dt>
					<dd>{visibilityText(game)}</dd>
					{#if game.postedBy.id !== game.host?.id}<dt>{t('schedule.postedBy')}</dt>
						<dd>{@render account_(game.postedBy)}</dd>{/if}
				</dl>
			</div>
		{/if}
	{/snippet}
	{#if missing}
		<NoneState text={t(missing === 'gone' ? 'schedule.gone' : 'schedule.loadFailed')} />
	{:else if game}
		<PageSection title={t('schedule.going')}>
			{#snippet aside()}<span class="muted" data-testid="scheduled-count"
					>{nearly
						? t('schedule.hereGoing', { here, going: game!.going })
						: t('schedule.goingOf', { going: game!.going, seats: game!.seats })}</span
				>{/snippet}
			{#if game.people.length}
				<FriendRows
					items={game.people}
					key={(p) => p.id}
					testid="scheduled-people"
					none={{ icon: 'players', text: t('none.players') }}
					person={(p) => p}
					label={person}
					actions={game.mine && game.picksPlace && game.place ? placeSwitch : undefined}
				/>
			{:else}<NoneState
					icon="players"
					text={t(game.peopleHidden ? 'schedule.peopleGoing' : 'none.players')}
				/>{/if}
		</PageSection>
		{#if game.waiting.length}
			<PageSection title={t('schedule.waiting')} count={game.waiting.length}>
				<FriendRows
					items={game.waiting}
					key={(p) => p.id}
					testid="scheduled-waiting"
					none={{ icon: 'players', text: t('none.players') }}
					person={(p) => p}
					label={waiter}
				/>
			</PageSection>
		{/if}
		<PageSection title={t('schedule.about')}>
			{#if game.about}<p class="about">{game.about}</p>{/if}
			{#if tags.length}<ListingTags {tags} />{/if}
			{#if !game.about && !tags.length}<NoneState icon="info" text={t('none.about')} />{/if}
		</PageSection>
	{/if}
</Page>

<Dialog bind:open={sharing} title={t('schedule.share')}>
	<SharePanel
		{url}
		title={game?.name ?? t('schedule.comingUp')}
		qrLabel={t('room.qrLabel')}
		pending=""
	/>
</Dialog>
{#if game?.mine}
	<ScheduleDialog bind:open={editing} editing={game} onSaved={() => void load()} />
	<ConfirmDialog
		bind:open={cancelling}
		title={t('schedule.cancelAsk')}
		description={t('schedule.cancelBody')}
		danger
		onConfirm={cancelGame}
	/>
{/if}

<style>
	.muted {
		color: var(--on-surface-muted);
	}
	.name {
		display: block;
	}
	.hidden-place {
		display: block;
	}
	.side {
		display: grid;
		gap: var(--space-4);
	}
	.going {
		padding: var(--space-2) var(--space-3);
		border: 0.0625rem solid var(--border);
		border-radius: var(--radius-md);
	}
	.facts {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: var(--space-2) var(--space-4);
		margin: 0;
	}
	dt {
		color: var(--on-surface-muted);
	}
	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.link {
		color: var(--accent-text, var(--accent));
		text-decoration: underline;
		text-underline-offset: 0.15em;
	}
	.about {
		margin: 0 0 var(--space-2);
		max-inline-size: 60ch;
		line-height: calc(1.45 * var(--line-spacing));
		white-space: pre-line;
	}
</style>
