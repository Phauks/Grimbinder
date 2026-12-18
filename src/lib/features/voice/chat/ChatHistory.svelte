<script lang="ts">
	import type { ChatLine } from '#lib/core/sync/chat-lines.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';

	/**
	 * Every version of a line this device saw, newest first (Trevor, 2026-12-17: "seeing a
	 * history for previously submitted messages"). Everyone who got the line sees it, so nobody
	 * quietly changes what they said.
	 */
	interface Props {
		line: ChatLine;
	}
	let { line }: Props = $props();

	const time = (at: number) => intl.date(at, { hour: 'numeric', minute: '2-digit' });
	/** Each version with when it was written: the first when sent, each later one when it replaced the one before. */
	const versions = $derived.by(() => {
		const history = line.history ?? [];
		const texts = [...history.map((h) => h.text), line.text];
		const times = [line.at, ...history.map((h) => h.at)];
		return texts.map((text, i) => ({ text, at: times[i], i })).reverse();
	});
</script>

<ol class="history" data-testid="chat-history">
	{#each versions as version (version.i)}
		<li>
			<span class="time">
				{version.i === versions.length - 1
					? t('voice.chat.historyNow', { time: time(version.at) })
					: version.i === 0
						? t('voice.chat.historySent', { time: time(version.at) })
						: time(version.at)}
			</span>
			<span class="text">{version.text}</span>
		</li>
	{/each}
</ol>

<style>
	.history {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--space-3);
	}
	li {
		display: grid;
		gap: 0.2rem;
		padding-inline-start: var(--space-3);
		border-inline-start: 0.15rem solid var(--border);
		overflow-wrap: anywhere;
		white-space: pre-wrap;
	}
	li:first-child {
		border-color: var(--heading);
	}
	.time {
		color: var(--on-surface-muted);
		font-size: 0.85em;
	}
</style>
