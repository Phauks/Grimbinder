<script lang="ts">
	import { page } from '$app/state';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import { openSettings, showsAppShell } from './shell.ts';
	import { updateCheck } from '#lib/features/about/update-check.svelte.ts';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { reportWithDiagnostics } from '#lib/features/errors/report-with-diagnostics.ts';
	import { appFullScreen } from '#lib/ui/full-screen.svelte.ts';

	interface Props {
		/** Called after a choice, e.g. to close the drawer. */
		onChoose?: () => void;
	}

	let { onChoose }: Props = $props();

	/**
	 * Something the menu does rather than a place it goes: opens a modal or changes the app's
	 * state. Each is a button in one row under the sections, an icon over its word as on the rail
	 * (Trevor, 2026-12-23, "2: One row with names"); only locations are menu rows (Trevor,
	 * 2026-10-29: "modals get buttons, locations get the current").
	 */
	interface NavAction {
		id: string;
		label: string;
		/** One or two words under the icon, short enough to keep the row's height. */
		word: string;
		icon: IconSlot;
		/** The one to notice: Update now while a build waits. */
		accent?: boolean;
		disabled?: boolean;
		/** Its answer shows on the button, so the menu stays open. */
		staysOpen?: boolean;
		/** A switch's state, for Full screen. */
		pressed?: boolean;
		run: () => void;
	}

	const updating = $derived(
		updateCheck.result === 'checking'
			? t('shell.updateChecking')
			: updateCheck.result === 'downloading'
				? t('shell.updating')
				: undefined
	);

	/** Check for updates, which becomes Update now while a build waits (Trevor, 2026-12-23). */
	const update = $derived<NavAction>({
		id: 'update',
		icon: 'refresh',
		...(updateCheck.offered
			? {
					label: t('shell.updateNow'),
					word: t('shell.updateRefresh'),
					accent: true,
					run: () => updateCheck.take(!showsAppShell(page.data))
				}
			: {
					label: updating ?? t('shell.checkUpdates'),
					word: updating ?? t('shell.appUpdates'),
					// Not while checking: a button disabled under the finger that tapped it stays down.
					disabled: updateCheck.result === 'downloading',
					staysOpen: true,
					run: () => void checkForUpdates()
				})
	});

	/** Asks for a newer build; one it finds shows on the button, anything else in a toast. */
	async function checkForUpdates() {
		if (updateCheck.result === 'checking') return;
		const result = await updateCheck.check();
		if (result === 'ready' && updateCheck.offered) return;
		toast(
			t(
				result === 'failed'
					? 'shell.updateCheckFailed'
					: result === 'unsupported'
						? 'shell.updateUnsupported'
						: 'shell.updateCurrent'
			)
		);
	}

	const actions = $derived<NavAction[]>([
		{
			id: 'settings',
			label: t('shell.settings'),
			word: t('shell.settings'),
			icon: 'settings',
			run: openSettings
		},
		// Here since the board's ⋯ menu went into its pane (Trevor, 2026-11-18); only where the
		// browser can, and the symbol says on or off.
		...(appFullScreen.available
			? [
					{
						id: 'full-screen',
						label: t('shell.fullScreen'),
						word: t('shell.fullScreen'),
						icon: (appFullScreen.on ? 'exitFullScreen' : 'fullScreen') as IconSlot,
						pressed: appFullScreen.on,
						run: () => appFullScreen.toggle()
					}
				]
			: []),
		{
			id: 'report',
			label: t('shell.submitFeedback'),
			word: t('shell.feedback'),
			icon: 'report',
			run: () => void reportWithDiagnostics()
		},
		update
	]);
</script>

<div class="bottom">
	<div class="actions">
		{#each actions as action (action.id)}
			<button
				type="button"
				class:accent={action.accent}
				aria-label={action.label}
				aria-pressed={action.pressed}
				disabled={action.disabled}
				data-testid="nav-action-{action.id}"
				onclick={() => {
					if (!action.staysOpen) onChoose?.();
					action.run();
				}}
			>
				<span class="icon"><Icon name={action.icon} /></span>
				<span>{action.word}</span>
			</button>
		{/each}
	</div>
</div>

<style>
	/* The line over the row runs from one edge of the menu to the other. */
	.bottom {
		container-type: inline-size;
		flex: none;
		margin-inline: calc(-1 * var(--menu-inset));
		padding-top: var(--space-1);
		border-top: 1px solid var(--border);
	}
	.actions {
		display: grid;
		grid-auto-columns: minmax(0, 1fr);
		grid-auto-flow: column;
	}
	/* Four names don't fit side by side once the text is large for the menu's width, so they go
	   two by two. In rem, so it follows the text size. Three still fit in one row. */
	@container (max-width: 13.5rem) {
		.actions:has(> :nth-child(4)) {
			grid-auto-flow: row;
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	/* As the rail draws its tiles (RailTabs). */
	button {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: calc(0.125 * var(--u));
		min-height: calc(3.25 * var(--u));
		padding: 0;
		border: 0;
		border-radius: var(--radius-sm);
		background: none;
		color: var(--on-surface-muted);
		font-family: var(--font-control);
		font-weight: var(--font-control-weight);
		font-size: 0.75rem;
		line-height: calc(1.2 * var(--line-spacing));
		text-align: center;
		cursor: pointer;
	}
	button[aria-pressed='true'] {
		background: var(--surface-selected);
		color: var(--heading);
	}
	button.accent {
		background: var(--accent);
		color: var(--on-accent);
	}
	button:disabled {
		opacity: var(--disabled-opacity, 0.5);
		cursor: default;
	}
	@media (hover: hover) and (pointer: fine) {
		button:not(:disabled, .accent, [aria-pressed='true']):hover {
			background: var(--surface-hover);
			color: var(--on-surface);
		}
	}
	.icon {
		display: inline-flex;
		font-size: 1.3rem;
	}
</style>
