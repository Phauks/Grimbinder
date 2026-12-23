import type { FlowPage } from '../flow-pages.ts';

/** How it plays' pages, as its tests read them: a page's cards, one card, and its rows. */
export function readPages(pages: readonly FlowPage[]) {
	const steps = (page: string) => pages.find((p) => p.id === page)!.steps;
	const step = (page: string, id: string) => steps(page).find((s) => s.id === id);
	return {
		ids: pages.map((p) => p.id),
		/** Every title and line, on every page. */
		texts: pages.flatMap((p) => p.steps.flatMap((s) => [s.title, ...(s.line ? [s.line] : [])])),
		steps,
		step,
		cards: (page: string) => steps(page).map((s) => s.id),
		rows: (page: string, id: string) =>
			Object.fromEntries((step(page, id)?.rows ?? []).map((r) => [r.label, r.value]))
	};
}
