<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { apiCall } from '#lib/core/api-guide/index.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import GuideDownload from '#lib/features/modes/GuideDownload.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Columns from '#lib/ui/layout/Columns.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import BackButton from '#lib/ui/primitives/BackButton.svelte';
	import { watchRootFont } from '#lib/ui/root-font.svelte.ts';
	import { apiGuideText, callFiles, introFiles } from './call-text.ts';
	import CallDetails from './CallDetails.svelte';
	import CallList from './CallList.svelte';
	import ExampleFiles from './ExampleFiles.svelte';
	import { introPages } from './intro.ts';
	import IntroDetails from './IntroDetails.svelte';

	/**
	 * The calls other people's apps, scripts and sites may make (Trevor, 2026-12-26, picked "A:
	 * list of calls, one shown at a time"): the list, the chosen call and its example side by
	 * side, and on a phone the list, then a page for each call. Introduction's pages come first, in
	 * the same list (Trevor, 2026-12-27).
	 */
	interface Props {
		/**
		 * The id in the address, of a call or of a page of Introduction; the list alone on a phone
		 * when left out.
		 */
		chosen?: string;
	}
	let { chosen }: Props = $props();

	const call = $derived(chosen === undefined ? undefined : apiCall(chosen, account.admin));
	const intro = $derived(introPages(account.admin));
	const page = $derived(intro.find(({ id }) => id === chosen));
	/** What is open beside the list, Introduction's first page to begin with. */
	const open = $derived(
		call ? { id: call.id, call } : { id: (page ?? intro[0]).id, page: page ?? intro[0] }
	);
	const files = $derived(open.call ? callFiles(open.call) : introFiles(open.page));

	/**
	 * By the page's own width, which the open sidebar takes from: the list stays beside the call
	 * on anything wider than a phone (Trevor, 2026-12-27: "when left sidebar is open on api, i
	 * cannot see sub-pages"), and the example gets a column of its own from 60rem, else it goes
	 * under the call.
	 */
	let width = $state(0);
	const rem = watchRootFont();
	const beside = $derived(width >= 36 * rem.current);
	const wide = $derived(width >= 60 * rem.current);
	const template = $derived(
		!wide
			? '14rem minmax(0, 1fr)'
			: files
				? '17rem minmax(0, 1fr) minmax(0, 1.1fr)'
				: '17rem minmax(0, 1fr)'
	);

	/** Each opens at its top, however far down the last one was read. */
	const fromTop = (el: HTMLElement) => el.parentElement?.scrollTo({ top: 0, behavior: 'instant' });
</script>

<Page title={t('developers.title')}>
	{#snippet actions()}<GuideDownload
			name="api-guide"
			text={(format) => apiGuideText(format, account.admin)}
		/>{/snippet}
	<div class="wrap" bind:clientWidth={width}>
		{#if beside}
			<Columns
				{template}
				on
				start={list}
				end={files && wide ? example : undefined}
				endLabel={t('workshop.guide.example')}
			>
				{#key open.id}
					<div class="one" {@attach fromTop}>
						{@render details()}
						{#if !wide}{@render example()}{/if}
					</div>
				{/key}
			</Columns>
		{:else if call || page}
			<div class="one">
				<BackButton
					label={t('developers.allCalls')}
					onclick={() => void goto(resolve('/developer-api'))}
				/>
				{@render details()}
				{@render example()}
			</div>
		{:else}
			<CallList />
		{/if}
	</div>
</Page>

{#snippet list()}<CallList current={open.id} />{/snippet}
{#snippet details()}
	{#if open.call}<CallDetails call={open.call} />{:else}<IntroDetails page={open.page} />{/if}
{/snippet}
{#snippet example()}{#if files}<ExampleFiles {files} />{/if}{/snippet}

<style>
	.wrap {
		display: grid;
		grid-template: minmax(0, 1fr) / minmax(0, 1fr);
		min-height: 0;
	}
	.one {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: var(--space-4);
	}
</style>
