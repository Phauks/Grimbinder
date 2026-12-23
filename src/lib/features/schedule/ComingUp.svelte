<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { PUBLIC_VISIBILITY, type ScheduleSummary } from '#lib/core/schedule/schedule.ts';
	import { AccountApiError } from '#lib/features/account/account-api.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import FriendRows from '#lib/features/friends/FriendRows.svelte';
	import SignInSheet from '#lib/features/account/SignInSheet.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import { groupScheduled, myScheduled, publicScheduled, scheduleApi } from './schedule-api.ts';
	import { refusedText, rowText, whenText } from './schedule-text.ts';

	/**
	 * Coming up (plan M117): games scheduled ahead, soonest first, each opening its own page,
	 * with a Going switch, or Open for its host, and + Schedule. `mine` is the games this account
	 * posted, hosts or goes to (Join game's Private tab); `public` the ones anyone may see (its
	 * Public tab); a group's code, that group's.
	 */
	let {
		list,
		level = 3
	}: {
		list: 'mine' | 'public' | { group: string };
		/** Its heading's level: 2 on a group's page, beside the group's other sections. */
		level?: 2 | 3;
	} = $props();

	/** Which list it is, as one value, so a group refreshed with the same code reads nothing again. */
	const key = $derived(typeof list === 'string' ? list : `group:${list.group}`);

	let games = $state<ScheduleSummary[]>();
	let scheduling = $state(false);
	let signIn = $state(false);
	/** What was tapped before signing in, done once they have. */
	let afterSignIn: (() => void) | undefined;
	function askSignIn(then: () => void) {
		afterSignIn = then;
		signIn = true;
	}
	/** Rows whose Going is being changed. */
	let busy = $state<Record<string, boolean>>({});

	const signedIn = $derived(account.status === 'signed-in');
	/** Still finding out whether this device is signed in: a tap now would wrongly ask to sign in. */
	const checking = $derived(account.status === 'checking');

	async function load() {
		try {
			if (list === 'public') games = await publicScheduled();
			else if (account.status !== 'signed-in') games = [];
			else if (list === 'mine') games = await myScheduled();
			else games = await groupScheduled(list.group);
		} catch {
			games ??= [];
		}
	}

	// On showing, and again on signing in or out, which changes what is shown.
	$effect(() => {
		void account.status;
		void key;
		untrack(() => void load());
	});

	function schedule() {
		if (!signedIn) askSignIn(schedule);
		else scheduling = true;
	}

	async function going(game: ScheduleSummary, on: boolean) {
		if (!signedIn) {
			askSignIn(() => void going(game, on));
			return;
		}
		busy[game.id] = true;
		try {
			const answer = await scheduleApi.going(game.id, on);
			if (!answer.ok) toast(refusedText(answer));
			await load();
		} catch (e) {
			toast(e instanceof AccountApiError ? e.message : t('schedule.loadFailed'));
		} finally {
			busy[game.id] = false;
		}
	}

	const page = (id: string) => resolve('/scheduled/[id]', { id });
	const shownIn = $derived(
		list === 'public' ? PUBLIC_VISIBILITY : list === 'mine' ? undefined : list.group
	);
</script>

{#snippet label(game: ScheduleSummary)}
	<span class="when">{whenText(game.at)}</span>
	<a class="title" href={page(game.id)}>{game.name}</a>
	<span class="from">{rowText(game)}</span>
{/snippet}

{#snippet actions(game: ScheduleSummary)}
	{#if game.role === 'host'}
		<Button href={page(game.id)}>{t('schedule.open')}</Button>
	{:else}
		<Toggle
			label={t(game.role === 'waiting' ? 'schedule.waitingList' : 'schedule.going')}
			checked={game.role === 'going' || game.role === 'waiting'}
			disabled={checking ||
				busy[game.id] ||
				(game.role !== 'going' && game.role !== 'waiting' && game.going >= game.seats)}
			onChange={(on) => void going(game, on)}
		/>
	{/if}
{/snippet}

<PageSection title={t('schedule.comingUp')} {level} count={games?.length}>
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

<LazyDialog
	load={() => import('./ScheduleDialog.svelte')}
	bind:open={scheduling}
	{shownIn}
	onSaved={(id) => void goto(page(id))}
/>
<SignInSheet
	bind:open={signIn}
	reason={t('schedule.signInBody')}
	onSignedIn={() => afterSignIn?.()}
/>

<style>
	.when,
	.title,
	.from {
		display: block;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.when {
		color: var(--heading);
		font-size: 0.85rem;
		font-weight: 600;
	}
	.title {
		color: inherit;
		text-decoration: none;
	}
	.from {
		color: var(--on-surface-muted);
		font-weight: var(--text-weight);
		font-size: 0.85rem;
	}
</style>
