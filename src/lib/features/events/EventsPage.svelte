<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import {
		EVENT_TYPES,
		matchesEvent,
		type EventType,
		type EventWhere,
		type WaitingEvent
	} from '#lib/core/events/events.ts';
	import { calendarFile, googleCalendarUrl } from '#lib/core/schedule/calendar.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import { t, intl } from '#lib/i18n/locale.svelte.ts';
	import { downloadFile, fileNameFor } from '#lib/ui/download.ts';
	import ListAndPane from '#lib/ui/layout/ListAndPane.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Menu, { type MenuEntry } from '#lib/ui/primitives/Menu.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import SharePanel from '#lib/ui/share/SharePanel.svelte';
	import EventDetail from './EventDetail.svelte';
	import EventRows from './EventRows.svelte';
	import { countryText, monthOf, placeText } from './event-text.ts';
	import { events, isWaiting, type ListedEvent } from './events.svelte.ts';

	/**
	 * Events (plan M229; Trevor, 2026-12-31, picked "B": the list with the chosen event beside
	 * it): by month, the next first. Where only one fits, an event has the page to itself. What
	 * waits for a check is above the months, for the admins and for whoever suggested it.
	 */
	let { id }: { id?: string } = $props();

	let wide = $state(true);
	let asked = $state('');
	let where = $state<EventWhere>('all');
	let type = $state<EventType | 'all'>('all');

	const found = $derived(events.list.filter((event) => matchesEvent(event, asked, where, type)));
	const months = $derived([...Map.groupBy(found, monthOf)]);
	const countries = $derived(
		[...new Set(events.list.flatMap(({ place }) => place?.country ?? []))]
			.map((value) => ({ value, label: countryText(value) }))
			.sort((a, b) => intl.compare(a.label, b.label))
	);
	/** Beside the list something is always open: the next one, until another is chosen. */
	const event = $derived(id ? events.find(id) : wide ? (found[0] ?? events.waiting[0]) : undefined);
	/** An admin is told who suggested each, and anyone else has only their own here. */
	const isMine = (event: ListedEvent) =>
		isWaiting(event) && (!account.admin || event.by === account.user?.username);
	/** Those whose turn it is to act, and those that wait for somebody else's yes. */
	const turns = $derived(
		Map.groupBy(events.waiting, (event) =>
			event.edited ? (isMine(event) ? 'approve' : 'unapproved') : 'check'
		)
	);
	const TURNS = $derived([
		['approve', t('events.toApprove')],
		['check', t(account.admin ? 'events.toCheck' : 'events.yours')],
		['unapproved', t('events.unapproved')]
	] as const);
	/** It has the page to itself. */
	const alone = $derived(!wide && id !== undefined);

	let form = $state<{ start?: ListedEvent }>();
	let writing = $state(false);
	let sharing = $state(false);
	let asking = $state(false);
	let busy = $state(false);

	// Again once the account is known: the list then has what it may see waiting.
	$effect(() => {
		void account.user?.id;
		void account.admin;
		void events.load();
	});

	async function write(start?: ListedEvent) {
		if (!(await ensureSignedIn(t('events.signIn')))) return;
		form = { start };
		writing = true;
	}

	async function act(change: () => Promise<void>, failed: string) {
		busy = true;
		try {
			await change();
		} catch (e) {
			toast(failed, errorMessage(e));
		} finally {
			busy = false;
		}
	}
	const add = (event: WaitingEvent) =>
		act(async () => {
			const { id } = event;
			await events.add(event);
			await goto(resolve('/events/[id]', { id }), { replaceState: true });
		}, t('events.failedAdd'));
	const approve = (event: WaitingEvent) =>
		act(() => events.approve(event), t('events.failedApprove'));
	const remove = ({ id }: ListedEvent) =>
		act(async () => {
			await events.remove(id);
			await goto(resolve('/events'), { replaceState: true });
		}, t('events.failedDelete'));

	const urlOf = (event: ListedEvent) =>
		`${location.origin}${resolve('/events/[id]', { id: event.id })}`;
	const entryOf = (event: ListedEvent) => ({
		...event,
		place: event.place ? placeText(event.place) : '',
		url: urlOf(event)
	});
	const calendars = $derived<MenuEntry[]>([
		{
			value: 'google',
			label: t('schedule.calendarGoogle'),
			disabled: !event,
			onSelect: () => window.open(googleCalendarUrl(entryOf(event!)), '_blank', 'noopener')
		},
		{
			value: 'file',
			label: t('schedule.calendarFile'),
			disabled: !event,
			onSelect: () =>
				downloadFile(
					fileNameFor(event!.name, 'event', 'ics'),
					calendarFile(entryOf(event!), Date.now()),
					'text/calendar'
				)
		}
	]);
	const more = $derived<MenuEntry[]>(
		account.admin
			? [
					{
						value: 'edit',
						label: t('events.edit'),
						icon: 'edit',
						onSelect: () => void write(event)
					},
					{
						value: 'delete',
						label: t('events.delete'),
						icon: 'remove',
						divider: true,
						danger: true,
						onSelect: () => (asking = true)
					}
				]
			: [
					{
						value: 'report',
						label: t('events.report'),
						icon: 'flag',
						onSelect: () =>
							reportDialog.show({
								kind: 'removal',
								title: `${event!.name}: `,
								about: { kind: 'event', id: event!.id }
							})
					}
				]
	);
</script>

<svelte:head>
	{#if id && event}<title>{event.name}</title>{/if}
</svelte:head>

{#snippet toolbar()}
	<SearchField
		label={t('events.search')}
		placeholder={wide ? t('events.search') : t('events.searchShort')}
		bind:value={asked}
	/>
	<Select
		label={t('events.type')}
		hideLabel
		value={type}
		options={[
			{ value: 'all', label: t('events.allTypes') },
			...EVENT_TYPES.map((value) => ({ value, label: t(`events.types.${value}`) }))
		]}
		onChange={(value) => (type = value)}
		testid="events-type"
	/>
	<Select
		label={t('events.where')}
		hideLabel
		value={where}
		options={[
			{ value: 'all', label: t('events.everywhere') },
			{ value: 'online', label: t('events.online') },
			...countries
		]}
		onChange={(value) => (where = value)}
		testid="events-where"
	/>
{/snippet}
{#snippet tools()}
	<Menu
		icon="calendarAdd"
		label={t('schedule.calendar')}
		items={calendars}
		disabled={!event}
		triggerAttrs={{ 'data-testid': 'event-calendar' }}
	/>
	<IconButton
		icon="share"
		label={t('events.share')}
		disabled={!event || isWaiting(event)}
		onclick={() => (sharing = true)}
	/>
{/snippet}
{#snippet toolsAndMore()}
	{@render tools()}
	<Menu label={t('common.more')} items={more} disabled={!event || isWaiting(event)} />
{/snippet}
{#snippet actions()}
	{#if alone}{@render tools()}{:else}
		<IconButton
			icon="add"
			label={t(account.admin ? 'events.addNew' : 'events.suggest')}
			onclick={() => void write()}
		/>
	{/if}
{/snippet}
{#snippet decide()}
	{#if event}
		<div class="decide">
			<Button variant="quiet" disabled={busy} onclick={() => void remove(event)}
				>{t(account.admin ? 'events.decline' : 'events.withdraw')}</Button
			>
			<Button variant="quiet" disabled={busy} onclick={() => void write(event)}
				>{t('events.edit')}</Button
			>
			{#if isWaiting(event) && event.edited && isMine(event)}
				<Button disabled={busy} onclick={() => void approve(event)}>{t('events.approve')}</Button>
			{:else if account.admin && isWaiting(event)}
				<Button disabled={busy || event.edited !== undefined} onclick={() => void add(event)}
					>{t('events.add')}</Button
				>
			{/if}
		</div>
	{/if}
{/snippet}
{#snippet list()}
	<div class="list" data-testid="events-list" {@attach moreGlow}>
		{#if !events.loaded}
			<div class="trouble">
				<p>{t(events.failed ? 'events.failed' : 'events.loading')}</p>
				{#if events.failed}
					<Button icon="refresh" onclick={() => void events.load()}>{t('errors.tryAgain')}</Button>
				{/if}
			</div>
		{:else}
			{#each TURNS as [turn, label] (turn)}
				{@const held = turns.get(turn)}
				{#if held}
					<EventRows {label} events={held} current={event?.id} testid="events-{turn}" />
				{/if}
			{/each}
			{#each months as [month, held] (month)}
				<EventRows label={month} events={held} current={event?.id} />
			{:else}
				<NoneState icon="events" text={t('none.events')} fill />
			{/each}
		{/if}
	</div>
{/snippet}

<Page
	at={alone ? undefined : '/events'}
	title={event?.name ?? t('events.title')}
	crumbs={alone ? [{ label: t('events.title'), href: resolve('/events') }] : undefined}
	toolbar={alone ? undefined : toolbar}
	{actions}
	more={alone && event && !isWaiting(event) ? more : undefined}
	full
	fill
>
	<ListAndPane bind:wide open={id !== undefined} testid="events" {list}>
		{#if wide || alone}
			<div class="pane" {@attach moreGlow}>
				{#if event}
					<EventDetail
						{event}
						admin={account.admin}
						mine={isMine(event)}
						named={wide}
						tools={wide ? toolsAndMore : undefined}
						{decide}
					/>
				{:else if id && events.loaded}
					<div class="trouble">
						<p>{t('events.gone')}</p>
						<Button href={resolve('/events')}>{t('events.all')}</Button>
					</div>
				{:else if alone}
					<div class="trouble">
						<p>{t(events.failed ? 'events.failed' : 'events.loading')}</p>
					</div>
				{/if}
			</div>
		{/if}
	</ListAndPane>
</Page>

<Dialog bind:open={sharing} title={t('events.shareTitle')}>
	{#if event}
		<SharePanel
			url={urlOf(event)}
			title={event.name}
			qrLabel={t('events.qr')}
			pending={t('events.loading')}
		/>
	{/if}
</Dialog>
{#if event}
	<ConfirmDialog
		bind:open={asking}
		title={t('events.deleteTitle', { name: event.name })}
		description={t('events.deleteText')}
		danger
		onConfirm={() => void remove(event)}
	/>
{/if}
{#if form}
	{#await import('./EventForm.svelte') then { default: EventForm }}
		<EventForm
			bind:open={writing}
			start={form.start}
			onSaved={(saved) => void goto(resolve('/events/[id]', { id: saved }))}
		/>
	{/await}
{/if}

<style>
	.list,
	.pane {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		min-height: 0;
		overflow-y: auto;
	}
	.decide {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.trouble {
		display: grid;
		justify-items: start;
		gap: var(--space-3);
		padding: var(--space-4) var(--page-gutter);
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
