<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { winnerOf, type PollDraft, type PollKind } from '#lib/core/polls/polls.ts';
	import { AccountApiError } from '#lib/features/account/account-api.ts';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import type { ScheduleStart } from '#lib/features/schedule/ScheduleDialog.svelte';
	import { gameNames } from '#lib/features/schedule/game-names.ts';
	import { dayText, whenText } from '#lib/features/schedule/schedule-text.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import {
		pollChat,
		type GroupPoll,
		type GroupSummary
	} from '#lib/core/protocol/groups/groups-protocol.ts';
	import { pollsApi } from './polls-api.ts';

	/**
	 * A group's polls (Trevor picked them as mocked, 2026-12-22), under Coming up on its page:
	 * switch on every answer that works for you, then schedule the night or game that won. Who
	 * posted one, or the group's owner, closes it, and deletes it once it ended.
	 */
	let { group }: { group: GroupSummary } = $props();
	const code = $derived(group.code);

	let polls = $state.raw<GroupPoll[]>();
	let posting = $state(false);
	let scheduling = $state(false);
	let start = $state.raw<ScheduleStart>({});
	/** The poll about to be closed or deleted, waiting for its confirmation. */
	let ending = $state.raw<GroupPoll>();
	let confirmOpen = $state(false);

	/** Counts what was asked, so an answer that a later one overtook is dropped. */
	let asked = 0;
	async function run(ask: () => Promise<GroupPoll[]>): Promise<boolean> {
		const turn = ++asked;
		try {
			const next = await ask();
			if (turn === asked) polls = next;
			return true;
		} catch (e) {
			if (!(e instanceof AccountApiError)) reportError(e, { area: 'friends', notify: false });
			toast(t('friends.failed'), e instanceof Error ? e.message : String(e));
			return false;
		}
	}

	// Again whenever the groups are read again, as when the app comes back to the front.
	$effect(() => {
		const { code: from } = group;
		const turn = ++asked;
		pollsApi.list(from).then(
			(next) => {
				if (turn === asked) polls = next;
			},
			() => {}
		);
	});

	/** Shown at once; the server's counts follow, and put it back if it was refused. */
	async function pick(poll: GroupPoll, answer: number, on: boolean): Promise<void> {
		const answers = poll.answers.map((one, i) =>
			i === answer ? { ...one, mine: on, picks: one.picks + (on ? 1 : -1) } : one
		);
		const did = (list: GroupPoll['answers']) => Number(list.some(({ mine }) => mine));
		const voted = poll.voted + did(answers) - did(poll.answers);
		polls = polls?.map((one) => (one.id === poll.id ? { ...one, answers, voted } : one));
		const from = code;
		if (!(await run(() => pollsApi.pick(from, poll.id, answer, on)))) {
			await run(() => pollsApi.list(from));
		}
	}

	const post = (draft: PollDraft) => run(() => pollsApi.post(code, draft));

	function answerText(kind: PollKind, value: string): string {
		if (kind === 'times') return whenText(Number(value));
		return kind === 'games' ? gameNames([value]) : value;
	}

	const posterOf = (poll: GroupPoll) => poll.by?.username ?? t('friends.noUsername');
	const lineOf = (poll: GroupPoll) =>
		t(poll.ended ? 'groups.polls.lineEnded' : 'groups.polls.line', {
			name: posterOf(poll),
			voted: poll.voted,
			members: group.members,
			when: whenText(poll.endsAt)
		});

	/** What Schedule starts from: the winning night, while it is ahead, or the winning game. */
	function startFrom(poll: GroupPoll): ScheduleStart | undefined {
		const value = winnerOf(poll)?.value;
		if (value === undefined) return undefined;
		if (poll.kind === 'games') return { games: [value] };
		return Number(value) > Date.now() ? { at: Number(value) } : undefined;
	}

	/** To the site's admins, who can delete the poll: they can't read a group's polls. */
	function report(poll: GroupPoll): void {
		const words = [poll.question, ...poll.answers.map(({ value }) => answerText(poll.kind, value))];
		reportDialog.show({
			kind: 'removal',
			title: t('reports.about.poll', { name: posterOf(poll) }),
			body: t('reports.about.pollText', { text: words.join('\n') }),
			message: { chat: pollChat(code), line: String(poll.id) }
		});
	}

	function confirmed(): void {
		const poll = ending;
		if (poll) void run(() => (poll.ended ? pollsApi.delete : pollsApi.end)(code, poll.id));
	}
</script>

<PageSection title={t('groups.polls.title')}>
	{#snippet aside()}
		<Button variant="quiet" icon="add" onclick={() => (posting = true)} data-testid="new-poll"
			>{t('groups.polls.new')}</Button
		>
	{/snippet}
	{#if polls?.length}
		<ul class="polls" data-testid="group-polls">
			{#each polls as poll (poll.id)}
				{@const most = winnerOf(poll)?.picks}
				<li class="poll" data-testid="poll">
					<div>
						<h3>{poll.question}</h3>
						<p class="muted">{lineOf(poll)}</p>
					</div>
					<ul class="answers">
						{#each poll.answers as answer, i (answer.value)}
							<li>
								<div
									class="fill"
									style:inline-size="{(answer.picks / Math.max(poll.voted, 1)) * 100}%"
									data-most={answer.picks === most ? '' : undefined}
								></div>
								<div class="pick">
									<Toggle
										label={answerText(poll.kind, answer.value)}
										checked={answer.mine}
										disabled={poll.ended}
										onChange={(on) => void pick(poll, i, on)}
									/>
								</div>
								<CountBadge count={answer.picks} testid="poll-picks" />
							</li>
						{/each}
					</ul>
					<div class="foot">
						<IconButton icon="flag" label={t('reports.content')} onclick={() => report(poll)} />
						{#if poll.mayEnd && poll.ended}
							<DeleteButton
								label={t('groups.polls.delete')}
								onclick={() => {
									ending = poll;
									confirmOpen = true;
								}}
							/>
						{:else if poll.mayEnd}
							<Button
								variant="quiet"
								onclick={() => {
									ending = poll;
									confirmOpen = true;
								}}>{t('groups.polls.close')}</Button
							>
						{/if}
						{#if poll.kind !== 'words'}
							{@const from = startFrom(poll)}
							<Button
								icon="add"
								disabled={!from}
								onclick={() => {
									start = from ?? {};
									scheduling = true;
								}}
								>{from
									? t('groups.polls.schedule', {
											what: from.at ? dayText(new Date(from.at)) : gameNames(from.games ?? [])
										})
									: t('schedule.schedule')}</Button
							>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
		<p class="muted">{t('groups.polls.counts')}</p>
	{:else}
		<NoneState testid="group-polls-none" icon="charts" text={t('none.polls')} />
	{/if}
</PageSection>

<LazyDialog load={() => import('./NewPollDialog.svelte')} bind:open={posting} onPost={post} />
<LazyDialog
	load={() => import('#lib/features/schedule/ScheduleDialog.svelte')}
	bind:open={scheduling}
	shownIn={code}
	{start}
	onSaved={(id: string) => void goto(resolve('/scheduled/[id]', { id }))}
/>
<ConfirmDialog
	bind:open={confirmOpen}
	danger={ending?.ended}
	title={t(ending?.ended ? 'groups.polls.confirmDelete' : 'groups.polls.confirmClose')}
	description={t(
		ending?.ended ? 'groups.polls.confirmDeleteText' : 'groups.polls.confirmCloseText'
	)}
	onConfirm={confirmed}
/>

<style>
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}
	.polls {
		gap: var(--space-5);
	}
	.poll {
		display: grid;
		gap: var(--space-3);
	}
	h3 {
		margin: 0;
		font-size: 1rem;
		overflow-wrap: anywhere;
	}
	.muted {
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
	.answers {
		gap: var(--space-2);
	}
	.answers li {
		position: relative;
		overflow: hidden;
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding-inline: var(--space-3);
		border: var(--card-border);
		border-radius: var(--radius-md);
	}
	.fill {
		position: absolute;
		inset-block: 0;
		inset-inline-start: 0;
		background: var(--on-surface);
		opacity: 0.06;
	}
	.fill[data-most] {
		background: var(--heading);
		opacity: 0.18;
	}
	.pick {
		position: relative;
		flex: 1;
		min-inline-size: 0;
		overflow-wrap: anywhere;
	}
	.foot {
		display: flex;
		justify-content: flex-end;
		align-items: center;
		gap: var(--space-2);
		flex-wrap: wrap;
	}
</style>
