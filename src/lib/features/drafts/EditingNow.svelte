<script lang="ts">
	import type { DraftPerson } from '#lib/core/drafts/draft-protocol.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { friends } from '#lib/features/friends/friends.svelte.ts';
	import PersonAvatar from '#lib/features/friends/PersonAvatar.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { pinnedRow } from '#lib/ui/layout/pinned.ts';
	import WaitingRows from '#lib/ui/layout/WaitingRows.svelte';
	import BesideCall from '#lib/features/voice-channels/BesideCall.svelte';
	import { channelNow } from '#lib/features/voice-channels/channel-now.svelte.ts';
	import { facesByName } from '#lib/features/voice-channels/faces-by-name.ts';
	import { facesShown } from '#lib/features/voice-channels/faces-shown.svelte.ts';
	import { showPicture } from '#lib/features/voice/show-picture.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { personColour } from './person-colour.ts';
	import { sharedDraft } from './shared-draft.svelte.ts';

	/**
	 * Everyone editing a shared draft now (plan M214, Trevor, 2026-12-27, layout B): their faces
	 * over How it plays, or in one row over the editor on a phone. Choosing one goes to the part
	 * they are in. Whoever is in the voice channel this device is in has a mark, their camera and
	 * a green frame while they talk; which channel that is, or Start a call, is below (plan M215).
	 */
	interface Props {
		/** The item, and its name as the draft has it. */
		item: string;
		name: string;
		/** What a part of the editor is called. */
		sectionName: (id: string) => string | undefined;
		onGo: (section: string) => void;
		/** One row of small faces, on a phone. */
		row?: boolean;
	}
	let { item, name, sectionName, onGo, row = false }: Props = $props();

	const people = $derived(sharedDraft.people);
	const inCall = $derived(facesByName(channelNow.call));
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
	<div class="who">
		{#if sharedDraft.online}
			<ul>
				{#each people as person (person.id)}
					{@const face = inCall.get(person.name)}
					<li class="person-colour" style:--name-colour={personColour(person, people)}>
						<button
							type="button"
							aria-label={label(person)}
							disabled={!person.section}
							onclick={() => person.section && onGo(person.section)}
						>
							<span
								class="face"
								data-in-call={!!face || undefined}
								data-speaking={face?.speaking || undefined}
								{@attach face && !face.you && facesShown.face(face.id)}
							>
								{#if face?.video}
									<!-- Never their sound: that plays once, from CallAudio. -->
									<video
										muted
										autoplay
										playsinline
										class:mirror={face.mirrored}
										{@attach showPicture(face.video)}
									></video>
								{:else}<span class="avatar"><PersonAvatar person={known(person)} /></span>{/if}
								{#if face && !row}<span class="mark"><Icon name="sound" /></span>{/if}
							</span>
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
	</div>
	<BesideCall {item} {name} editing={people.map((person) => person.name)} small={row} />
</section>

<style>
	section {
		display: grid;
		flex: none;
		gap: var(--space-2);
		padding-block-end: var(--space-3);
		border-block-end: var(--card-border);
	}
	.who {
		display: grid;
		align-content: center;
		gap: var(--space-2);
		min-inline-size: 0;
		/* As tall with faces as without, so nothing below moves when the connection drops. */
		min-block-size: 5.75rem;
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
		position: relative;
		display: grid;
		place-items: center;
		overflow: hidden;
		block-size: 4.25rem;
		border-radius: var(--radius-md);
		border-block-end: calc(0.3 * var(--u)) solid var(--person-colour);
		background: var(--surface-selected);
	}
	video {
		position: absolute;
		inset: 0;
		inline-size: 100%;
		block-size: 100%;
		object-fit: cover;
	}
	.mirror {
		transform: scaleX(-1);
	}
	/* Talking: the call's own green frame, over the picture. */
	.face[data-speaking]::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		box-shadow: inset 0 0 0 calc(0.25 * var(--u)) var(--call-speaking);
	}
	.mark {
		position: absolute;
		inset: auto var(--space-1) var(--space-1) auto;
		display: grid;
		padding: 0.15rem;
		border-radius: 50%;
		background: var(--surface);
		color: var(--call-speaking);
		font-size: 0.8rem;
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
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		min-block-size: calc(var(--tap-target) + 2 * var(--space-2));
		background: var(--pin-background, var(--surface-raised));
		padding: var(--space-2) var(--space-3);
	}
	.row .who {
		min-block-size: 0;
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
	}
	.row .avatar {
		inline-size: 100%;
		block-size: 100%;
	}
</style>
