<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { API_VERSION, apiCall } from '#lib/core/api-guide/index.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import GuideDownload from '#lib/features/modes/GuideDownload.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Columns from '#lib/ui/layout/Columns.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import BackButton from '#lib/ui/primitives/BackButton.svelte';
	import { watchRootFont } from '#lib/ui/root-font.svelte.ts';
	import { apiGuideText } from './call-text.ts';
	import CallDetails from './CallDetails.svelte';
	import CallExample from './CallExample.svelte';
	import CallList from './CallList.svelte';
	import StartHere from './StartHere.svelte';

	/**
	 * The calls other people's apps, scripts and sites may make (Trevor, 2026-12-26, picked "A:
	 * list of calls, one shown at a time"): the list, the chosen call and its example side by
	 * side, and on a phone the list, then a page for each call.
	 */
	interface Props {
		/** The call in the address: an id, or `start`; the list alone on a phone when left out. */
		chosen?: string;
	}
	let { chosen }: Props = $props();

	const call = $derived(chosen === undefined ? undefined : apiCall(chosen, account.admin));

	/** Side by side from 60rem of the page's own width. */
	let width = $state(0);
	const rem = watchRootFont();
	const wide = $derived(width >= 60 * rem.current);
</script>

<Page title={t('developers.title')}>
	{#snippet subtitle()}{t('developers.version', { version: API_VERSION })}{/snippet}
	{#snippet actions()}<GuideDownload
			name="api-guide"
			text={(format) => apiGuideText(format, account.admin)}
		/>{/snippet}
	<div class="wrap" bind:clientWidth={width}>
		{#if wide}
			<Columns
				template={call ? '17rem minmax(0, 1fr) minmax(0, 1.1fr)' : '17rem minmax(0, 1fr)'}
				on
				start={list}
				end={call ? example : undefined}
				endLabel={t('workshop.guide.example')}
			>
				{#if call}<CallDetails {call} />{:else}<StartHere />{/if}
			</Columns>
		{:else if call || chosen === 'start'}
			<div class="one">
				<BackButton
					label={t('developers.allCalls')}
					onclick={() => void goto(resolve('/developers'))}
				/>
				{#if call}<CallDetails {call} />{@render example()}{:else}<StartHere />{/if}
			</div>
		{:else}
			<CallList />
		{/if}
	</div>
</Page>

{#snippet list()}<CallList current={call?.id ?? 'start'} />{/snippet}
{#snippet example()}{#if call}<CallExample {call} />{/if}{/snippet}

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
