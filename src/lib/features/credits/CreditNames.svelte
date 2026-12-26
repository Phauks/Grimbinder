<script lang="ts">
	import { creditLink } from '#lib/core/data/credits.ts';
	import { intl } from '#lib/i18n/locale.svelte.ts';

	/** People's names in a sentence, each to their own page when they gave one: "Ana and Tomas". */
	let { people }: { people: readonly { name: string; link?: string }[] } = $props();

	/** Each name once, with the words between them in the reader's language. */
	const parts = $derived.by(() => {
		const once = people.filter((p, i) => people.findIndex((o) => o.name === p.name) === i);
		let n = 0;
		return intl
			.listParts(once.map(({ name }) => name))
			.map(({ type, value }) => ({ value, link: type === 'element' ? once[n++].link : undefined }));
	});
</script>

<!-- prettier-ignore -->
<span
	>{#each parts as { value, link }, i (i)}{@const href = creditLink(link)}{#if href}<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- a person's own page -->
<a {href} target="_blank" rel="noopener noreferrer nofollow">{value}</a>{:else}{value}{/if}{/each}</span
>

<style>
	span {
		overflow-wrap: anywhere;
	}
</style>
