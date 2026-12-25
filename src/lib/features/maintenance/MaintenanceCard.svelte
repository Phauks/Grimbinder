<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';

	interface Props {
		title: string;
		text: string;
		onOk: () => void;
	}

	let { title, text, onOk }: Props = $props();
</script>

<!-- In the corner over the page, as the update card is, so nothing moves. -->
<div class="card" role="status" data-testid="maintenance-card">
	<p><strong>{title}</strong><span>{text}</span></p>
	<Button variant="accent" onclick={onOk}>{t('maintenance.ok')}</Button>
</div>

<style>
	.card {
		position: fixed;
		right: max(var(--space-3), env(safe-area-inset-right));
		bottom: calc(var(--space-3) + env(safe-area-inset-bottom));
		z-index: var(--z-banner);
		display: flex;
		align-items: center;
		gap: var(--space-3);
		width: min(calc(26 * var(--u)), calc(100vw - 2 * var(--space-3)));
		padding: var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
		color: var(--on-surface);
		box-shadow: 0 calc(0.5 * var(--u)) calc(1.5 * var(--u)) rgb(0 0 0 / 0.4); /* colour-ok: a shadow is darkness, not a theme colour */
	}
	p {
		display: grid;
		flex: 1;
		gap: var(--space-1);
		min-width: 0;
		margin: 0;
		font-size: 0.95rem;
		line-height: calc(1.35 * var(--line-spacing));
	}
	span {
		color: var(--on-surface-muted);
	}
</style>
