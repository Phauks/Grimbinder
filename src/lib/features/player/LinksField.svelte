<script lang="ts">
	import { linkFacts, MAX_LINKS, parseLink, type ProfileLink } from '#lib/core/profile/links.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import LinkText from './LinkText.svelte';

	/**
	 * A list of links that adds and removes them (a profile's, an event's). A person pastes an
	 * address and never names it: the site's name comes from the address.
	 */
	interface Props {
		links: readonly ProfileLink[];
		/** What is in the field, not in the list yet. */
		typed: string;
		/** Said under the field while nothing is wrong. */
		note: string;
	}
	let { links = $bindable(), typed = $bindable(), note }: Props = $props();

	let problem = $state<'player.links.bad' | 'player.links.twice' | undefined>();
	const full = $derived(links.length >= MAX_LINKS);

	/** Puts what was typed in the list; false, saying why, when it isn't a link to add. */
	function add(): boolean {
		const link = parseLink(typed);
		problem = !link ? 'player.links.bad' : links.includes(link) ? 'player.links.twice' : undefined;
		if (!link || problem) return false;
		links = [...links, link];
		typed = '';
		return true;
	}

	/** Before saving: an address still in the field counts as added; one that can't be is said. */
	export function settle(): boolean {
		return !typed.trim() || full || add();
	}
</script>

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
	<Button icon="add" disabled={full || !typed.trim()} onclick={add}>{t('player.links.add')}</Button>
</div>
<!-- One place for what is wrong and the note, so nothing moves. -->
<p role="status" class:problem>{problem ? t(problem) : note}</p>

<style>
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
