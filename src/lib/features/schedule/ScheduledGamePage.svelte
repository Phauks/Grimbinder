<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { ResolvedPathname } from '$app/types';
	import {
		clashingGame,
		SCHEDULE_HERE_FROM_MS,
		MAX_SCHEDULE_COHOSTS,
		scheduleCoverPath,
		type ScheduleAccount,
		type ScheduleChange,
		type SchedulePerson,
		type ScheduleReminder,
		type ScheduleSummary,
		type ScheduleView
	} from '#lib/core/schedule/schedule.ts';
	import { calendarFile, googleCalendarUrl } from '#lib/core/schedule/calendar.ts';
	import { AccountApiError } from '#lib/features/account/account-api.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import FriendRows from '#lib/features/friends/FriendRows.svelte';
	import { schedulePush } from '#lib/features/friends/invite-push.svelte.ts';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import { profileHref } from '#lib/features/friends/friend-links.ts';
	import { friends } from '#lib/features/friends/friends.svelte.ts';
	import ListingTags from '#lib/features/public-games/ListingTags.svelte';
	import { shownTags } from '#lib/core/sync/public-games.ts';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { downloadFile, fileNameFor } from '#lib/ui/download.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import SharePanel from '#lib/ui/share/SharePanel.svelte';
	import { answerOf, answerOptions, giveAnswer, type Answer } from './answers.ts';
	import ReminderSelect from './ReminderSelect.svelte';
	import ScheduleDialog from './ScheduleDialog.svelte';
	import ClashConfirm from './ClashConfirm.svelte';
	import { loadScheduled, myScheduled, scheduleApi, setReminder } from './schedule-api.ts';
	import { scheduledNewGameHref } from './scheduled-open.ts';
	import { gameNames } from './game-names.ts';
	import { nameOf, refusedText, visibilityText, whenText } from './schedule-text.ts';

	/**
	 * A scheduled game's own page (plan M117), shaped like a public game's: your answer, the
	 * facts and who is going, for those the server tells (`peopleHidden`, `placeHidden`). Full,
	 * it has a waiting list, and anyone going or waiting may be reminded before it starts (plan
	 * M171). Near the time it says who has the page open (Here now); its host opens the game from
	 * New game, and everyone going can then join. With its host still needed, anyone signed in can
	 * take it. Its poster picks co-hosts from those going, who can change it and open it too (plan
	 * M240).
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
	const chosen = $derived(answerOf(role));
	/** A cancelled game only lets an answer be taken back. */
	const answers = $derived(
		answerOptions(role, full).map((option) => ({
			...option,
			disabled: cancelled && option.value !== chosen
		}))
	);

	/** Your own games, for warning of a clash (plan M242). */
	let mine = $state<ScheduleSummary[]>([]);
	/** Done once your own games are read, or couldn't be: saying Going waits for it. */
	let mineRead: Promise<void> = Promise.resolve();
	$effect(() => {
		if (account.status !== 'signed-in') {
			mine = [];
			return;
		}
		untrack(() => {
			void friends.load();
			mineRead = myScheduled()
				.then((games) => void (mine = games))
				.catch(() => {});
		});
	});
	const clash = $derived(game ? clashingGame(game, mine) : undefined);
	let askingClash = $state(false);

	const give = (value: Answer | '') => change(() => giveAnswer(id, value, full));
	async function answer(value: Answer | '') {
		if (value === 'going') {
			busy = true;
			await mineRead;
			busy = false;
			if (clash) {
				askingClash = true;
				return;
			}
		}
		await give(value);
	}

	const friendIds = $derived(new Set(friends.data?.friends.map((each) => each.id)));
	/** Friends first, then everyone else in the order they joined. */
	const people = $derived(
		[...(game?.people ?? [])].sort(
			(a, b) => Number(friendIds.has(b.id)) - Number(friendIds.has(a.id))
		)
	);
	const friendsGoing = $derived(people.filter((p) => friendIds.has(p.id)).length);

	const cohosts = $derived(new Set(game?.cohosts.map((each) => each.id)));
	/** Co-hosts a repeating game moved on without: still running it, so still shown. */
	const idle = $derived(
		game?.cohosts.filter((each) => !game?.people.some((p) => p.id === each.id)) ?? []
	);
	const setCohost = (person: string, on: boolean) =>
		change(() => scheduleApi.cohost(id, person, on));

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
		...(game?.mine || game?.cohost
			? [{ value: 'edit', label: t('schedule.edit'), onSelect: () => (editing = true) }]
			: []),
		...(game?.mine
			? [
					{
						value: 'cancel',
						label: t('schedule.cancelGame'),
						onSelect: () => (cancelling = true)
					}
				]
			: []),
		...(game?.cohost && account.user
			? [
					{
						value: 'stop-cohosting',
						label: t('schedule.stopCohosting'),
						onSelect: () => void setCohost(account.user!.id, false)
					}
				]
			: []),
		...(game?.cover && game.admin && !game.mine
			? [
					{
						value: 'remove-cover',
						label: t('schedule.removeCover'),
						onSelect: () => void change(() => scheduleApi.cover(id, null))
					}
				]
			: []),
		// Anyone but its poster may report it, signed in or not.
		...(game && !game.mine
			? [
					{
						value: 'report',
						label: t('schedule.report'),
						onSelect: () =>
							reportDialog.show({
								kind: 'removal',
								title: `${game!.name}: `,
								about: { kind: 'scheduled', id }
							})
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
	<span class="muted">
		{[
			p.id === game?.host?.id ? t('schedule.host') : cohosts.has(p.id) && t('schedule.cohost'),
			friendIds.has(p.id) && t('schedule.friend'),
			nearly && p.here && p.id !== game?.host?.id && t('schedule.hereNow')
		]
			.filter(Boolean)
			.join(' · ')}
	</span>
{/snippet}

{#snippet personActions(p: SchedulePerson)}
	{#if game?.picksPlace && game.place}{@render placeSwitch(p)}{/if}
	{#if p.id !== game?.host?.id && p.id !== game?.postedBy.id}
		<Menu
			label={t('schedule.personActions', { name: p.username ?? t('schedule.noUsername') })}
			items={cohosts.has(p.id)
				? [
						{
							value: 'remove',
							label: t('schedule.removeCohost'),
							onSelect: () => void setCohost(p.id, false)
						}
					]
				: [
						{
							value: 'make',
							label: t('schedule.makeCohost'),
							disabled: cohosts.size >= MAX_SCHEDULE_COHOSTS,
							onSelect: () => void setCohost(p.id, true)
						}
					]}
		/>
	{/if}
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

{#snippet cohostActions(p: ScheduleAccount)}
	<Menu
		label={t('schedule.personActions', { name: nameOf(p) })}
		items={[
			{
				value: 'remove',
				label: t('schedule.removeCohost'),
				onSelect: () => void setCohost(p.id, false)
			}
		]}
	/>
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
				{#if (game.cohost || game.mine) && role !== 'host' && !game.room && !cancelled}
					<Button icon="grimoire" href={scheduledNewGameHref(id)} data-testid="scheduled-open"
						>{t('schedule.openGame')}</Button
					>
				{/if}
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
					<div class="answer">
						<ChoiceGroup
							label={t('schedule.answer')}
							hideLabel
							layout="joined"
							clearable
							value={chosen}
							options={answers}
							disabled={checking || busy}
							testid="scheduled-going"
							onChange={(value) => answer(value as Answer | '')}
						/>
						<span class="muted note">
							{game.waitingPlace
								? t('schedule.yourPlace', { place: game.waitingPlace })
								: t('schedule.declinedNote')}
						</span>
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
						role === 'declined' ||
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
		{#if game.cover}
			<figure class="cover" data-testid="scheduled-cover">
				<img src={scheduleCoverPath(id, game.cover)} alt={t('schedule.cover')} />
				{#if game.coverHeld}<figcaption class="muted">{t('pictures.waiting')}</figcaption>{/if}
			</figure>
		{/if}
		<PageSection title={t('schedule.going')}>
			{#snippet aside()}<span class="muted" data-testid="scheduled-count"
					>{[
						friendsGoing && t('schedule.friends', { count: friendsGoing }),
						nearly
							? t('schedule.hereGoing', { here, going: game!.going })
							: t('schedule.goingOf', { going: game!.going, seats: game!.seats })
					]
						.filter(Boolean)
						.join(' · ')}</span
				>{/snippet}
			{#if game.people.length}
				<FriendRows
					items={people}
					key={(p) => p.id}
					testid="scheduled-people"
					none={{ icon: 'players', text: t('none.players') }}
					person={(p) => p}
					label={person}
					actions={game.mine ? personActions : undefined}
				/>
			{:else}<NoneState
					icon="players"
					text={t(game.peopleHidden ? 'schedule.peopleGoing' : 'none.players')}
				/>{/if}
		</PageSection>
		{#if idle.length}
			<PageSection title={t('schedule.cohosts')}>
				<FriendRows
					items={idle}
					key={(p) => p.id}
					testid="scheduled-cohosts"
					none={{ icon: 'players', text: t('none.players') }}
					person={(p) => p}
					label={waiter}
					actions={game.mine ? cohostActions : undefined}
				/>
			</PageSection>
		{/if}
		{#if game.maybe.length}
			<PageSection title={t('schedule.maybe')} count={game.maybe.length}>
				<FriendRows
					items={game.maybe}
					key={(p) => p.id}
					testid="scheduled-maybe"
					none={{ icon: 'players', text: t('none.players') }}
					person={(p) => p}
					label={waiter}
				/>
			</PageSection>
		{/if}
		{#if game.declined?.length}
			<PageSection title={t('schedule.declined')} count={game.declined.length}>
				<FriendRows
					items={game.declined}
					key={(p) => p.id}
					testid="scheduled-declined"
					none={{ icon: 'players', text: t('none.players') }}
					person={(p) => p}
					label={waiter}
				/>
			</PageSection>
		{/if}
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
<ClashConfirm bind:open={askingClash} {clash} onConfirm={() => void give('going')} />
{#if game?.mine || game?.cohost}
	<ScheduleDialog bind:open={editing} editing={game} onSaved={() => void load()} />
{/if}
{#if game?.mine}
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
	/* Its shape is kept while it loads, and with an image that never comes. */
	.cover {
		margin: 0;
		max-inline-size: 32rem;
	}
	.cover img {
		display: block;
		width: 100%;
		aspect-ratio: 16 / 9;
		object-fit: cover;
		border-radius: var(--radius-md);
		background: var(--artwork-ground);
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
	.answer {
		display: grid;
		gap: var(--space-1);
	}
	.note {
		font-size: 0.85rem;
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
