<script lang="ts">
	import type { WorkshopInvitation } from '#lib/core/workshop/workshop-people.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { answerInvitation } from './workshop-api.ts';
	import { loadMine } from './workshop-publish.svelte.ts';

	/**
	 * Invitations to work on an item or join a team, on My items (mockups-9, Trevor 2026-12-22,
	 * option A): nobody's name shows on anything until they accept.
	 */
	let { invitations }: { invitations: readonly WorkshopInvitation[] } = $props();

	let busy = $state(false);

	async function answer(invitation: WorkshopInvitation, accept: boolean) {
		busy = true;
		try {
			await answerInvitation(
				'item' in invitation
					? { accept, item: invitation.item.id }
					: { accept, team: invitation.team }
			);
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
		{#each invitations as invitation ('item' in invitation ? invitation.item.id : `team:${invitation.team}`)}
			<li>
				{#if 'item' in invitation}
					<strong>{invitation.item.name}</strong>
					<p>
						{t('workshop.invitations.item', {
							name: invitation.from,
							kind: t(`workshop.kind.${invitation.item.kind}`).toLocaleLowerCase()
						})}
					</p>
				{:else}
					<strong>{invitation.team}</strong>
					<p>{t('workshop.invitations.team', { name: invitation.team })}</p>
				{/if}
				<div class="answers">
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
		justify-content: flex-end;
		gap: var(--space-2);
	}
</style>
