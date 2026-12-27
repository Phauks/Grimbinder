<script lang="ts">
	import { fetchWithTimeout, SLOW_FETCH_TIMEOUT_MS } from '#lib/ui/fetch.ts';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Placeholder from '#lib/ui/primitives/Placeholder.svelte';
	import SectionStack from '#lib/ui/layout/SectionStack.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import list from './libraries/list.json';
	import textsUrl from './libraries/texts.json?url';

	const groups = [
		{ id: 'website', title: t('shell.librariesWebsite'), libraries: list.website },
		{ id: 'apps', title: t('shell.librariesApps'), libraries: list.apps }
	];

	let shown = $state.raw(list.website[0]);
	let open = $state(false);
	/** Every licence, downloaded once the first is opened (0.6 MB, a tenth of it as sent). */
	let texts = $state.raw<readonly string[]>();
	let failed = $state(false);

	async function show(library: typeof shown) {
		shown = library;
		open = true;
		failed = false;
		if (texts) return;
		try {
			const answer = await fetchWithTimeout(textsUrl, { timeoutMs: SLOW_FETCH_TIMEOUT_MS });
			if (!answer.ok) throw new Error(`${textsUrl}: ${answer.status}`);
			texts = await answer.json();
		} catch {
			// Closing it and choosing one again tries again.
			failed = true;
		}
	}
</script>

<!-- The code libraries inside the website and the apps. Their licences ask for their text to go
     with them, so each opens it. `npm run licences` writes both files. -->
<SectionStack>
	{#each groups as group (group.id)}
		<Collapsible
			title={group.title}
			level={3}
			storageKey="credits-libraries-{group.id}"
			defaultOpen={false}
			count={group.libraries.length}
		>
			<ul>
				{#each group.libraries as library (library.name)}
					<li>
						<button type="button" onclick={() => show(library)}>
							<span class="name">{library.name}</span>
							<span class="licence">{library.licence}</span>
						</button>
					</li>
				{/each}
			</ul>
		</Collapsible>
	{/each}
</SectionStack>

<Dialog bind:open title={shown.name} size="wide">
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
	<a class="page" href={shown.page} target="_blank" rel="noopener">{t('shell.libraryPage')}</a>
	{#if texts}
		<p class="text">{texts[shown.text]}</p>
	{:else if failed}
		<NoneState icon="script" text={t('shell.libraryFailed')} />
	{:else}
		<p class="visually-hidden" role="status">{t('shell.libraryLoading')}</p>
		<Placeholder lines={12} />
	{/if}
</Dialog>

<style>
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li + li {
		border-top: 1px solid var(--border);
	}
	button {
		all: unset;
		box-sizing: border-box;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0 var(--space-2);
		width: 100%;
		min-height: var(--tap-target);
		cursor: pointer;
	}
	button:focus-visible {
		outline: 0.2em solid var(--focus);
		outline-offset: -0.2em;
	}
	.name {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.licence {
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
	.page {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap-target);
	}
	.text {
		margin: 0;
		font-size: 0.85rem;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
</style>
