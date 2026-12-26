import type { Page } from '@playwright/test';

/** A still background of one layer. */
export const GREEN_CLOTH = {
	id: 'green-cloth',
	name: 'Green cloth',
	scene: {
		kind: 'layers',
		layers: [{ kind: 'colour', name: 'Cloth', params: { top: '#064425', bottom: '#021a0d' } }]
	}
};
/** A moving one of two. */
export const NIGHT_SNOW = {
	id: 'night-snow',
	name: 'Night snow',
	scene: {
		kind: 'layers',
		layers: [
			{ kind: 'colour', name: 'Sky', params: { top: '#1c2a44', bottom: '#0a1020' } },
			{ kind: 'particles', name: 'Snow', params: { look: 'dot', count: 300, size: 12 } }
		]
	}
};

/**
 * Puts both in the page's Library, as downloading them does: the app has no background of its own
 * (Trevor, 2026-12-25). Call it before the page opens the app.
 */
export async function addBackgrounds(page: Page): Promise<void> {
	await page.addInitScript(
		(files) => {
			// As `idbStore` opens it (src/lib/ui/idb-store.ts): whoever is first makes the store, and
			// filling it there means the app never reads it empty, and a reload adds nothing.
			const request = indexedDB.open('grim-games-library-backgrounds', 1);
			request.onupgradeneeded = () => {
				const store = request.result.createObjectStore('backgrounds');
				for (const file of files) store.put(JSON.stringify(file), file.id);
			};
			request.onsuccess = () => request.result.close();
		},
		[GREEN_CLOTH, NIGHT_SNOW]
	);
}
