<script lang="ts">
	import { linkFacts, MAX_LINKS, parseLink, type ProfileLink } from '#lib/core/profile/links.ts';
	import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { stoppedWords } from '#lib/features/words/stopped-words.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';
	import { linkIcon, linkName } from './link-icon.ts';
	import LinkText from './LinkText.svelte';
	import { playerSettings } from './player-settings.svelte.ts';

	/**
	 * The player's pages on other sites in their Profile (Trevor, 2026-12-23), one row whatever
	 * they hold, and a dialog that adds and removes them. They paste an address and never name
	 * it: the site's name comes from the address. Links are only shown outside games, so they
	 * need an account.
	 */
	let open = $state(false);
	let links = $state.raw<readonly ProfileLink[]>([]);
	let typed = $state('');
	let problem = $state<'player.links.bad' | 'player.links.twice' | undefined>();
	const saved = $derived(playerSettings.current.links ?? []);
	const full = $derived(links.length >= MAX_LINKS);
	const changed = $derived(links.length !== saved.length || links.some((l, i) => l !== saved[i]));

	function begin() {
		links = saved;
		typed = '';
		problem = undefined;
		open = true;
	}

	/** Puts what was typed in the list; false, saying why, when it isn't a link to add. */
	function add(): boolean {
		const link = parseLink(typed);
		problem = !link ? 'player.links.bad' : links.includes(link) ? 'player.links.twice' : undefined;
		if (!link || problem) return false;
		links = [...links, link];
		typed = '';
		return true;
	}

	function save(event: SubmitEvent) {
		event.preventDefault();
		// An address still in the field counts as added; one that can't be is said, not lost.
		if (typed.trim() && !full && !add()) return;
		if (!links.every((link) => stoppedWords.allow(link))) return;
		playerSettings.update({ links: links.length ? [...links] : undefined });
		open = false;
		// The page is open to everyone already: links need 18 or over for that (core/ages.ts), and
		// stay with friends without it.
		if (links.length && playerSettings.current.publicProfile) void ensureAdult('profile-links');
	}
</script>

<SettingRow label={t('player.links')}>
	{#snippet control(labelId)}
		<span class="value">
			<span class="marks" data-testid="links-marks"
				>{#each saved as link (link)}{@const facts = linkFacts(link)}<Icon
						name={linkIcon(facts)}
						label={linkName(facts)}
					/>{:else}<NoneState inline />{/each}</span
			>
			<IconButton
				icon="edit"
				label={t('player.links.edit')}
				aria-haspopup="dialog"
				aria-describedby={labelId}
				onclick={async () => {
					if (await ensureSignedIn(t('player.signInToShare'))) begin();
				}}
			/>
		</span>
	{/snippet}
</SettingRow>

<Dialog bind:open title={t('player.links')}>
	<form onsubmit={save} data-testid="links-form">
		{#if links.length}
			<ul>
				{#each links as link (link)}
					<li>
						<LinkText {link} />
						<DeleteButton
							label={t('player.links.remove', { address: linkFacts(link).address })}
							onclick={() => (links = links.filter((other) => other !== link))}
						/>
					</li>
				{/each}
			</ul>
		{/if}
		<div class="add">
			<TextField
				label={t('player.links.paste')}
				inputmode="url"
				placeholder={t('player.links.example')}
				spellcheck={false}
				bind:value={typed}
				disabled={full}
				invalid={problem !== undefined}
				oninput={() => (problem = undefined)}
				oncommit={() => {
					if (typed.trim()) add();
					return false;
				}}
			/>
			<Button icon="add" disabled={full || !typed.trim()} onclick={add}
				>{t('player.links.add')}</Button
			>
		</div>
		<!-- One place for what is wrong and who sees them, so nothing moves. -->
		<p role="status" class:problem>
			{problem ? t(problem) : t('player.links.who', { max: MAX_LINKS })}
		</p>
		<ModalActions
			onCancel={() => (open = false)}
			submit
			disabled={!changed && (full || !typed.trim())}
			confirmLabel={t('common.save')}
		/>
	</form>
</Dialog>

<style>
	form {
		display: grid;
		gap: var(--space-3);
		min-width: 0;
	}
	.value {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: var(--space-2);
		min-width: 0;
	}
	.marks {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
	}
	.marks :global(.icon) {
		font-size: 1.35em;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: var(--tap-target);
		padding-block: var(--space-2);
	}
	li + li {
		border-top: 1px solid var(--border);
	}
	.add {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: end;
		gap: var(--space-2);
	}
	/* Room for the longer words, so a problem moves nothing. */
	p {
		min-height: 4.5em;
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
	.problem {
		color: var(--evil-text);
	}
</style>
