<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import {
		clashingGame,
		PUBLIC_VISIBILITY,
		type ScheduleSummary
	} from '#lib/core/schedule/schedule.ts';
	import { AccountApiError } from '#lib/features/account/account-api.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import FriendRows from '#lib/features/friends/FriendRows.svelte';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import { answerOf, answerOptions, giveAnswer, type Answer } from './answers.ts';
	import ClashConfirm from './ClashConfirm.svelte';
	import { groupScheduled, myScheduled, publicScheduled } from './schedule-api.ts';
	import { refusedText, rowText, whenText } from './schedule-text.ts';

	/**
	 * Coming up (plan M117): games scheduled ahead, soonest first, each opening its own page,
	 * with your answer, or Open for its host, and + Schedule. `mine` is the games this account
	 * posted, hosts or has answered (Join game's Private tab); `public` the ones anyone may see (its
	 * Public tab); a group's code, that group's.
	 */
	let {
		list
	}: {
		list: 'mine' | 'public' | { group: string };
	} = $props();

	/** Which list it is, as one value, so a group refreshed with the same code reads nothing again. */
	const key = $derived(typeof list === 'string' ? list : `group:${list.group}`);

	let games = $state<ScheduleSummary[]>();
	/** Your own games, for warning of a clash in a list of other people's (plan M242). */
	let mine = $state<ScheduleSummary[]>([]);
	/** An answer waiting while you're asked about a clash. */
	let asking = $state<{ game: ScheduleSummary; value: Answer; clash: ScheduleSummary }>();
	let askingOpen = $state(false);
	let scheduling = $state(false);
	/** Rows whose answer is being changed. */
	let busy = $state<Record<string, boolean>>({});

	/** Still finding out whether this device is signed in: a tap now would wrongly ask to sign in. */
	const checking = $derived(account.status === 'checking');

	async function read() {
		try {
			if (list === 'public') games = await publicScheduled();
			else if (account.status !== 'signed-in') games = [];
			else if (list === 'mine') games = await myScheduled();
			else games = await groupScheduled(list.group);
		} catch {
			games ??= [];
		}
		if (list !== 'mine')
			mine = account.status === 'signed-in' ? await myScheduled().catch(() => mine) : [];
	}

	/** The last reading of the lists: saying Going waits for it, as your own games come last. */
	let reading: Promise<void> = Promise.resolve();
	const load = () => (reading = read());

	const own = $derived(list === 'mine' ? (games ?? []) : mine);

	// On showing, and again on signing in or out, which changes what is shown.
	$effect(() => {
		void account.status;
		void key;
		untrack(() => void load());
	});

	async function schedule() {
		if (await ensureSignedIn(t('schedule.signInBody'))) scheduling = true;
	}

	/** Taking an answer back is listed once there is one. */
	function options(game: ScheduleSummary) {
		const full = game.going >= game.seats;
		// A row has less room than the page: the waiting list goes by a short name.
		const list = answerOptions(game.role, full, 'schedule.waitlist').map((option) =>
			option.value === 'declined' ? { ...option, description: t('schedule.declinedHint') } : option
		);
		return answerOf(game.role) ? [...list, { value: '', label: t('schedule.noAnswer') }] : list;
	}

	async function answer(game: ScheduleSummary, value: Answer | '', asked = false) {
		if (!(await ensureSignedIn(t('schedule.signInBody')))) return;
		busy[game.id] = true;
		try {
			if (value === 'going' && !asked) {
				await reading;
				const clash = clashingGame(game, own);
				if (clash) {
					asking = { game, value, clash };
					askingOpen = true;
					return;
				}
			}
			const full = game.role !== 'going' && game.going >= game.seats;
			const change = await giveAnswer(game.id, value, full);
			if (!change.ok) toast(refusedText(change));
			await load();
		} catch (e) {
			toast(e instanceof AccountApiError ? e.message : t('schedule.loadFailed'));
		} finally {
			busy[game.id] = false;
		}
	}

	/** As wide as the longest answer, so a row never moves on a pick. */
	const ANSWER_CHARS = 8;

	const page = (id: string) => resolve('/scheduled/[id]', { id });
	const shownIn = $derived(
		list === 'public' ? PUBLIC_VISIBILITY : list === 'mine' ? undefined : list.group
	);
</script>

{#snippet label(game: ScheduleSummary)}
	{@const clash = clashingGame(game, own)}
	<span class="when">{whenText(game.at)}</span>
	<!-- The mark goes by the name, so the time has the room on a phone. -->
	<span class="title">
		{#if clash}
			<span class="clash" data-testid="schedule-clash">
				<Icon name="warning" label={t('schedule.clash.mark', { name: clash.name })} />
			</span>
		{/if}
		<a href={page(game.id)}>{game.name}</a>
	</span>
	<span class="from">
		<!-- First, so a long host name never cuts it off. -->
		{#if game.friends}
			<span class="friends">{t('schedule.friends', { count: game.friends })} ·</span>
		{/if}
		{rowText(game)}
	</span>
{/snippet}

{#snippet actions(game: ScheduleSummary)}
	{#if game.role === 'host'}
		<Button href={page(game.id)}>{t('schedule.open')}</Button>
	{:else}
		<Select
			label={t('schedule.answerLabel', { name: game.name })}
			hideLabel
			placeholder={t('schedule.answerShort')}
			value={answerOf(game.role) || undefined}
			options={options(game)}
			disabled={checking || busy[game.id]}
			chars={ANSWER_CHARS}
			listFitsTrigger={false}
			testid="coming-up-answer"
			onChange={(value) => answer(game, value as Answer | '')}
		/>
	{/if}
{/snippet}

<PageSection title={t('schedule.comingUp')} count={games?.length}>
	{#snippet aside()}
		<Button
			variant="quiet"
			icon="add"
			onclick={schedule}
			disabled={checking}
			data-testid="schedule-game">{t('schedule.schedule')}</Button
		>
	{/snippet}
	{#if games?.length}
		<FriendRows
			items={games}
			key={(game) => game.id}
			testid="coming-up"
			none={{ icon: 'timer', text: t('none.games') }}
			person={(game) => game.host}
			{label}
			{actions}
		/>
	{:else}
		<NoneState icon="timer" text={t('none.games')} />
	{/if}
</PageSection>

<ClashConfirm
	bind:open={askingOpen}
	clash={asking?.clash}
	onConfirm={() => asking && void answer(asking.game, asking.value, true)}
/>

<LazyDialog
	load={() => import('./ScheduleDialog.svelte')}
	bind:open={scheduling}
	{shownIn}
	onSaved={(id) => void goto(page(id))}
/>

<style>
	.title,
	.from {
		display: block;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	/* Two lines on a phone, so the time is never cut off. */
	.when {
		display: block;
		color: var(--heading);
		font-size: 0.85rem;
		font-weight: 600;
	}
	.clash {
		color: var(--danger);
	}
	.friends {
		color: var(--heading);
	}
	.title {
		display: flex;
		/* The link is a finger tall, its name at the top. */
		align-items: flex-start;
		gap: var(--space-1);
	}
	.title a {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		color: inherit;
		text-decoration: none;
	}
	.from {
		color: var(--on-surface-muted);
		font-weight: var(--text-weight);
		font-size: 0.85rem;
	}
</style>
