<script lang="ts">
	import type { DraftPerson } from '#lib/core/drafts/draft-protocol.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { friends } from '#lib/features/friends/friends.svelte.ts';
	import PersonAvatar from '#lib/features/friends/PersonAvatar.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { pinnedRow } from '#lib/ui/layout/pinned.ts';
	import WaitingRows from '#lib/ui/layout/WaitingRows.svelte';
	import { personColour } from './person-colour.ts';
	import { sharedDraft } from './shared-draft.svelte.ts';

	/**
	 * Everyone editing a shared draft now (plan M214, Trevor, 2026-12-27, layout B): their faces
	 * over How it plays, or in one row over the editor on a phone. Choosing one goes to the part
	 * they are in.
	 */
	interface Props {
		/** What a part of the editor is called. */
		sectionName: (id: string) => string | undefined;
		onGo: (section: string) => void;
		/** One row of small faces, on a phone. */
		row?: boolean;
	}
	let { sectionName, onGo, row = false }: Props = $props();

	const people = $derived(sharedDraft.people);
	const isYou = (person: DraftPerson) => person.id === sharedDraft.you;
	/** Your own picture, and a friend's: nobody else's is shown by their account. */
	const known = (person: DraftPerson) => ({
		username: person.name,
		icon: person.icon ?? null,
		id: isYou(person)
			? account.user?.id
			: friends.data?.friends.find(({ username }) => username === person.name)?.id
	});
	function label(person: DraftPerson): string {
		const section = person.section && sectionName(person.section);
		if (isYou(person)) return t('together.you', { name: person.name });
		return section ? t('together.goTo', { name: person.name, section }) : person.name;
	}
</script>

<section
	class:row
	aria-label={t('together.people')}
	data-testid="editing-now"
	{@attach row && pinnedRow}
>
	{#if sharedDraft.online}
		<ul>
			{#each people as person (person.id)}
				<li class="person-colour" style:--name-colour={personColour(person, people)}>
					<button
						type="button"
						aria-label={label(person)}
						disabled={!person.section}
						onclick={() => person.section && onGo(person.section)}
					>
						<span class="face"
							><span class="avatar"><PersonAvatar person={known(person)} /></span></span
						>
						{#if !row}<span class="name name-ink">{person.name}</span>{/if}
					</button>
				</li>
			{/each}
		</ul>
	{:else if sharedDraft.draft}
		<p>{t('together.offline')}</p>
	{:else}
		<WaitingRows label={t('together.opening')} rows={1} />
	{/if}
	{#if sharedDraft.reads}<p>{t('together.reads')}</p>{/if}
</section>

<style>
	section {
		display: grid;
		flex: none;
		align-content: center;
		gap: var(--space-2);
		/* As tall with faces as without, so nothing below moves when the connection drops. */
		min-block-size: 6.5rem;
		padding-block-end: var(--space-3);
		border-block-end: var(--card-border);
	}
	ul {
		display: flex;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		overflow-x: auto;
		list-style: none;
	}
	li {
		flex: 1;
		min-width: 3.5rem;
	}
	button {
		all: unset;
		box-sizing: border-box;
		display: grid;
		gap: var(--space-1);
		inline-size: 100%;
		min-block-size: var(--tap-target);
		cursor: pointer;
	}
	button:focus-visible {
		outline: 2px solid var(--accent); /* px-ok: focus ring */
		outline-offset: -2px; /* px-ok: focus ring */
	}
	.face {
		display: grid;
		place-items: center;
		block-size: 4.25rem;
		border-radius: var(--radius-md);
		border-block-end: calc(0.3 * var(--u)) solid var(--person-colour);
		background: var(--surface-selected);
	}
	.avatar {
		inline-size: 3.25rem;
		block-size: 3.25rem;
	}
	.name {
		overflow: hidden;
		text-align: center;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 0.8rem;
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
	}
	.row {
		position: sticky;
		top: 0;
		z-index: var(--z-pinned);
		min-block-size: calc(var(--tap-target) + 2 * var(--space-2));
		background: var(--pin-background, var(--surface-raised));
		padding: var(--space-2) var(--space-3);
	}
	.row li {
		flex: none;
		min-width: 0;
	}
	.row .face {
		inline-size: var(--tap-target);
		block-size: var(--tap-target);
		border: calc(0.25 * var(--u)) solid var(--person-colour);
		border-radius: 50%;
		overflow: hidden;
	}
	.row .avatar {
		inline-size: 100%;
		block-size: 100%;
	}
</style>
