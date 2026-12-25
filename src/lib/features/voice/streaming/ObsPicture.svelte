<script lang="ts">
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { OBS, type ObsPart } from './obs-steps.ts';

	/**
	 * The part of OBS a step is about, drawn small in the theme's colours, with what to press
	 * ringed. Only a picture: the step's words say the same.
	 */
	let { of }: { of: ObsPart } = $props();
	const TITLES: Record<ObsPart, string> = {
		get: OBS.wizard,
		add: OBS.sources,
		fill: OBS.properties,
		mute: OBS.mixer,
		delay: OBS.advanced,
		start: OBS.controls
	};
	const fields = [
		{ name: OBS.url, value: 'https://…/stream#…' },
		{ name: OBS.width, value: '1920' },
		{ name: OBS.height, value: '1080' }
	];
	const sounds = [
		{ name: OBS.desktop, muted: true },
		{ name: OBS.mic, muted: true },
		{ name: OBS.browser, muted: false }
	];
</script>

{#snippet ticked(label: string)}
	<span class="tick ringed"><span class="box"><Icon name="check" /></span>{label}</span>
{/snippet}

<div class="obs" aria-hidden="true">
	<div class="title">{TITLES[of]}</div>
	{#if of === 'get'}
		<div class="rows">
			<span class="radio">{OBS.optimize}</span>
			<span class="key ringed">{OBS.connect}</span>
		</div>
	{:else if of === 'add'}
		<div class="rows">
			<span class="source"><Icon name="website" />{OBS.browser}</span>
		</div>
		<div class="tools">
			<span class="tool ringed"><Icon name="add" /></span>
			<span class="tool"><Icon name="remove" /></span>
			<span class="tool"><Icon name="settings" /></span>
		</div>
	{:else if of === 'fill'}
		<div class="form">
			{#each fields as { name, value } (name)}
				<span class="name">{name}</span><span class="value ringed">{value}</span>
			{/each}
			<span></span>{@render ticked(OBS.audio)}
		</div>
	{:else if of === 'mute'}
		<div class="mixer">
			{#each sounds as { name, muted } (name)}
				<span>{name}</span>
				<span class="meter" class:talking={!muted}></span>
				<span class="tool" class:ringed={muted}><Icon name={muted ? 'soundOff' : 'sound'} /></span>
			{/each}
		</div>
	{:else if of === 'delay'}
		<div class="form">
			<strong>{OBS.delay}</strong>
			<span></span>{@render ticked(OBS.enable)}
			<span class="name">{OBS.duration}</span><span class="value ringed">120 s</span>
		</div>
	{:else}
		<div class="rows">
			<span class="key ringed">{OBS.start}</span>
			<span class="key">{OBS.record}</span>
		</div>
	{/if}
</div>

<style>
	.obs {
		--icon-size: 1rem;
		display: flex;
		flex-direction: column;
		overflow: hidden;
		block-size: 9.6rem;
		border: 0.06rem solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--surface);
		font-size: 0.85rem;
		line-height: 1.1;
	}
	.title {
		padding: 0.4rem 0.6rem;
		background: var(--surface-selected);
		font-weight: 600;
	}
	.rows {
		display: grid;
		flex: 1;
		align-content: center;
		gap: 0.6rem;
		padding: 0 0.8rem;
	}
	.source {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.4rem 0.5rem;
		border-radius: 0.25rem;
		background: var(--surface-selected);
	}
	.tools {
		display: flex;
		gap: 0.5rem;
		padding: 0.4rem 0.6rem;
		border-block-start: 0.06rem solid var(--border);
	}
	.tool {
		display: grid;
		place-items: center;
		inline-size: 1.7rem;
		block-size: 1.5rem;
		border-radius: 0.25rem;
	}
	.ringed {
		outline: 0.12rem solid var(--heading);
	}
	.form,
	.mixer {
		display: grid;
		flex: 1;
		align-content: center;
		align-items: center;
		gap: 0.5rem 0.7rem;
		padding: 0 0.8rem;
	}
	.form {
		grid-template-columns: auto minmax(0, 1fr);
	}
	.form strong {
		grid-column: 1 / -1;
	}
	.mixer {
		grid-template-columns: auto minmax(0, 1fr) auto;
	}
	.name {
		color: var(--on-surface-muted);
		text-align: end;
	}
	.value {
		overflow: hidden;
		padding: 0.2rem 0.5rem;
		border-radius: 0.25rem;
		background: var(--surface-selected);
		white-space: nowrap;
	}
	.tick {
		display: flex;
		justify-self: start;
		align-items: center;
		gap: 0.4rem;
		padding: 0.1rem 0.4rem 0.1rem 0.15rem;
		border-radius: 0.25rem;
	}
	.box {
		--icon-size: 0.8rem;
		display: grid;
		place-items: center;
		inline-size: 1rem;
		block-size: 1rem;
		border: 0.08rem solid var(--on-surface);
		border-radius: 0.2rem;
	}
	.radio::before {
		content: '';
		display: inline-block;
		box-sizing: border-box;
		inline-size: 0.9rem;
		block-size: 0.9rem;
		margin-inline-end: 0.5rem;
		border: 0.27rem solid var(--on-surface);
		border-radius: 50%;
		vertical-align: -0.15rem;
	}
	.key {
		padding: 0.45rem 0.8rem;
		border-radius: 0.25rem;
		background: var(--surface-selected);
		text-align: center;
	}
	.meter {
		block-size: 0.5rem;
		border-radius: 0.2rem;
		background: var(--surface-selected);
	}
	.talking {
		background: linear-gradient(90deg, var(--call-speaking) 70%, var(--surface-selected) 70%);
	}
</style>
