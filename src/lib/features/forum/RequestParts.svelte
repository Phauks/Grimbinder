<script lang="ts">
	import { account } from '#lib/features/account/account.svelte.ts';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import { REPORT_LIMITS } from '#lib/core/protocol/reports/reports-protocol.ts';
	import SentWith from '#lib/features/reports/SentWith.svelte';
	import NeedsUsername from '#lib/features/workshop/NeedsUsername.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import type { RequestDraft } from './request-draft.svelte.ts';

	/**
	 * The rest of a request's form, under its words: who can read it, what goes to the admins
	 * alone, and the way to report something harmful instead.
	 */
	interface Props {
		draft: RequestDraft;
		/** Closes the form, as the Report form takes its place. */
		onLeave: () => void;
	}
	let { draft, onLeave }: Props = $props();

	let looking = $state(false);
	const signedIn = $derived(account.status === 'signed-in');

	function reportInstead() {
		onLeave();
		reportDialog.show({ kind: 'removal' });
	}
</script>

<ChoiceGroup
	label={t('forum.visibility')}
	layout="joined"
	value={draft.private ? 'private' : 'public'}
	options={(['public', 'private'] as const).map((value) => ({
		value,
		label: t(`forum.visibility.${value}`)
	}))}
	disabled={!draft.canChoose}
	onChange={(value) => draft.setPrivate(value === 'private')}
/>
{#if !draft.private}
	<NeedsUsername signedOut={t('forum.signedOut')} unnamed={t('forum.needsUsername')} />
{/if}
<p data-testid="request-readers">
	{t(draft.private ? (signedIn ? 'forum.privateNote' : 'forum.outNote') : 'forum.public')}
	{#if !signedIn}{t('forum.visibilityOut')}{/if}
</p>
<section>
	<h3><Icon name="lock" />{t('forum.adminsOnly')}</h3>
	{#if !signedIn}
		<TextField
			label={t('reports.contact')}
			bind:value={draft.contact}
			maxlength={REPORT_LIMITS.contact}
		/>
	{/if}
	{#if draft.details}
		<Toggle
			label={t('reports.includeDetails')}
			checked={draft.sendsDetails}
			disabled={!draft.takesDetails}
			onChange={(on) => (draft.includeDetails = on)}
		/>
	{/if}
	{#if draft.script}
		<Toggle
			label={t('reports.includeScript')}
			checked={draft.includeScript}
			onChange={(on) => (draft.includeScript = on)}
		/>
	{/if}
	{#if draft.game}
		<Toggle
			label={t(draft.game === 'too-large' ? 'reports.gameTooLarge' : 'reports.includeGame')}
			checked={draft.sendsGame}
			disabled={draft.game === 'too-large'}
			onChange={(on) => (draft.includeGame = on)}
		/>
	{/if}
	<Button icon="info" align="start" onclick={() => (looking = true)}>{t('forum.appDetails')}</Button
	>
</section>
<p>
	{t('forum.harm')}
	<button type="button" class="link" onclick={reportInstead}>{t('forum.harmLink')}</button>
</p>

<Dialog bind:open={looking} title={t('forum.appDetails')}>
	<SentWith
		page={draft.page}
		build={draft.build}
		script={draft.script && { name: draft.script.name, on: draft.includeScript }}
		game={typeof draft.game === 'object'
			? { name: draft.game.name, on: draft.includeGame }
			: undefined}
		details={draft.details ? { text: draft.details, on: draft.sendsDetails } : undefined}
	/>
</Dialog>

<style>
	section {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-3);
		border: var(--card-border);
		border-radius: var(--radius-md);
	}
	h3 {
		display: flex;
		align-items: center;
		gap: 0.4em;
		margin: 0;
		font-size: 0.95rem;
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
	.link {
		min-height: var(--tap-target);
		padding: 0;
		border: 0;
		background: none;
		color: var(--heading);
		font: inherit;
		text-decoration: underline;
		text-underline-offset: 0.15em;
		cursor: pointer;
	}
</style>
