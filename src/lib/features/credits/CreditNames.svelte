<script lang="ts">
	import { creditLink } from '#lib/core/data/credits.ts';
	import { profileHref } from '#lib/features/friends/friend-links.ts';
	import { intl } from '#lib/i18n/locale.svelte.ts';

	/**
	 * People's names in a sentence, each to their profile when they accepted the credit with their
	 * account, else to their own page when there is one: "Ana and Tomas".
	 */
	let { people }: { people: readonly { name: string; link?: string; user?: string }[] } = $props();

	/** Each name once, with the words between them in the reader's language. */
	const parts = $derived.by(() => {
		const once = people.filter((p, i) => people.findIndex((o) => o.name === p.name) === i);
		let n = 0;
		return intl
			.listParts(once.map(({ name }) => name))
			.map(({ type, value }) => ({ value, ...(type === 'element' ? once[n++] : {}) }));
	});
</script>

<!-- prettier-ignore -->
<span
	>{#each parts as { value, link, user }, i (i)}{@const href = creditLink(link)}{#if user}<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- profileHref resolves it -->
<a href={profileHref(user)}>{value}</a>{:else if href}<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- a person's own page -->
<a {href} target="_blank" rel="noopener noreferrer nofollow">{value}</a>{:else}{value}{/if}{/each}</span
>

<style>
	span {
		overflow-wrap: anywhere;
	}
</style>
