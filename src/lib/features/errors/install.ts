import { mount } from 'svelte';
import { reportOutbox } from '#lib/features/reports/outbox.svelte.ts';
import { whenIdle } from '#lib/ui/when-idle.ts';
import ErrorNotice, { loadErrorDialogs } from './ErrorNotice.svelte';
import { installGlobalErrorHandlers } from './report.svelte.ts';

let installed = false;

/**
 * Starts error reporting before the app renders (from `src/hooks.client.ts`). The corner card
 * is mounted on its own, outside the root layout, so it still appears if the layout itself
 * fails to render; so are the list of problems and the Report form, which download once the app
 * is open so that no screen waits for them.
 */
export function installErrorReporting(): void {
	if (installed) return;
	installed = true;
	installGlobalErrorHandlers();
	mount(ErrorNotice, { target: document.body });
	whenIdle(() => void loadErrorDialogs().catch(() => {}), { within: 5000, fallback: 3000 });
	// Reports saved while offline go as soon as the app opens online, or the connection returns.
	reportOutbox.start();
}
