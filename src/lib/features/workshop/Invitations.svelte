<script lang="ts">
	import { resolve } from '$app/paths';
	import type { CreditRequest } from '#lib/core/workshop/credited-accounts.ts';
	import type { WorkshopInvitation } from '#lib/core/workshop/workshop-people.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { workName } from '#lib/features/credits/credit-text.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import TakeMeOffDialog from './TakeMeOffDialog.svelte';
	import { answerInvitation } from './workshop-api.ts';
	import { loadMine } from './workshop-publish.svelte.ts';

	/**
	 * Invitations to work on an item or join a team, on My items (mockups-9, Trevor 2026-12-22,
	 * option A), and to be credited on one with your account (2026-12-26, "They accept first, as
	 * drawn"): nobody's name shows on anything, or links to them, until they accept.
	 */
	let { invitations }: { invitations: readonly (WorkshopInvitation | CreditRequest)[] } = $props();

	let busy = $state(false);

	const keyOf = (invitation: WorkshopInvitation | CreditRequest) =>
		'item' in invitation
			? invitation.item.id
			: 'credit' in invitation
				? `credit:${invitation.credit.id}`
				: `team:${invitation.team}`;

	/** The credit whose name is about to be taken off. */
	let takingOff = $state.raw<CreditRequest['credit']>();
	let takeOffOpen = $state(false);

	async function answer(invitation: WorkshopInvitation | CreditRequest, accept: boolean) {
		await send(
			'item' in invitation
				? { accept, item: invitation.item.id }
				: 'credit' in invitation
					? { accept, credit: invitation.credit.id }
					: { accept, team: invitation.team }
		);
	}

	async function send(sent: Parameters<typeof answerInvitation>[0]) {
		busy = true;
		try {
			await answerInvitation(sent);
			await loadMine();
		} catch (e) {
			toast(t('workshop.invitations.failed'), errorMessage(e));
		} finally {
			busy = false;
		}
	}
</script>

<PageSection title={t('workshop.invitations')} count={invitations.length} card>
	<ul data-testid="workshop-invitations">
		{#each invitations as invitation (keyOf(invitation))}
			<li>
				{#if 'item' in invitation}
					<strong>{invitation.item.name}</strong>
					<p>
						{t('workshop.invitations.item', {
							name: invitation.from,
							kind: t(`workshop.kind.${invitation.item.kind}`).toLocaleLowerCase()
						})}
					</p>
				{:else if 'credit' in invitation}
					{@const { id, name, kind, as, works } = invitation.credit}
					<strong><a href={resolve('/workshop/[id]', { id })}>{name}</a></strong>
					<p>
						{t('credits.request', {
							name: invitation.from,
							as,
							kind: t(`workshop.kind.${kind}`).toLocaleLowerCase(),
							works: intl.list(works.map((work) => workName(work)))
						})}
					</p>
				{:else}
					<strong>{invitation.team}</strong>
					<p>{t('workshop.invitations.team', { name: invitation.team })}</p>
				{/if}
				<div class="answers">
					{#if 'credit' in invitation}
						<Button
							variant="quiet"
							disabled={busy}
							onclick={() => {
								takingOff = invitation.credit;
								takeOffOpen = true;
							}}>{t('credits.takeMeOff')}</Button
						>
					{/if}
					<Button variant="quiet" disabled={busy} onclick={() => void answer(invitation, false)}
						>{t('workshop.invitations.decline')}</Button
					>
					<Button icon="check" disabled={busy} onclick={() => void answer(invitation, true)}
						>{t('workshop.invitations.accept')}</Button
					>
				</div>
			</li>
		{/each}
	</ul>
</PageSection>

<TakeMeOffDialog
	bind:open={takeOffOpen}
	name={takingOff?.name ?? ''}
	onConfirm={() => {
		if (takingOff) void send({ credit: takingOff.id, accept: false, takeOff: true });
	}}
/>

<style>
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		padding-block: var(--space-3);
		overflow-wrap: anywhere;
	}
	li:first-child {
		padding-top: 0;
	}
	li:last-child {
		padding-bottom: 0;
	}
	strong {
		color: var(--heading);
	}
	p {
		margin: 0 0 var(--space-2);
		color: var(--on-surface-muted);
	}
	li + li {
		border-top: var(--card-border);
	}
	.answers {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--space-2);
	}
</style>
