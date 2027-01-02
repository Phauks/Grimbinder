import { expect, type Page } from '@playwright/test';

interface Layer {
	layerId: string;
	backendNodeId?: number;
	drawsContent: boolean;
}

/** Reads which of the browser's layers an open dialog's or sheet's parts are drawn on. */
export async function overlayLayers(page: Page) {
	const cdp = await page.context().newCDPSession(page);
	let tree: Layer[] = [];
	cdp.on('LayerTree.layerTreeDidChange', (event) => {
		if (event.layers) tree = event.layers;
	});
	await cdp.send('DOM.enable');
	await cdp.send('LayerTree.enable');

	/** The layers of the backdrop and the panel, and whether an animation is moving each. */
	async function read() {
		const parts: Record<string, { id: string; animated: boolean }> = {};
		for (const { layerId, backendNodeId, drawsContent } of tree) {
			if (!backendNodeId || !drawsContent) continue;
			try {
				const { node } = await cdp.send('DOM.describeNode', { backendNodeId });
				const { attributes = [] } = node;
				const part = attributes[attributes.indexOf('data-part') + 1];
				if (part !== 'backdrop' && part !== 'content') continue;
				const why = await cdp.send('LayerTree.compositingReasons', { layerId });
				const animated = why.compositingReasonIds.some((id) => /^Active.*Animation$/.test(id));
				parts[part] = { id: layerId, animated };
			} catch {
				// The layer or its element went between the two calls: the next read has the new tree.
			}
		}
		return parts;
	}

	/** How long closing takes, so it can be looked at. Opening keeps its own speed. */
	const closingLasts = (length: string) =>
		page.evaluate((to) => {
			const sheet = new CSSStyleSheet();
			sheet.replaceSync(
				`[data-part][data-state='closed'] { animation-duration: ${to} !important }`
			);
			document.adoptedStyleSheets = [sheet];
		}, length);

	/** The layers of both parts, once an animation is moving both or neither. */
	async function layersWhen(animated: boolean) {
		let parts: Awaited<ReturnType<typeof read>> = {};
		await expect(async () => {
			parts = await read();
			expect(parts).toMatchObject({ backdrop: { animated }, content: { animated } });
		}).toPass({ intervals: [50], timeout: 10_000 });
		return { backdrop: parts.backdrop?.id, content: parts.content?.id };
	}

	return {
		/** Closes the one open dialog or sheet: its parts keep the layers they had while open. */
		async expectKeptOnClosing(close: () => Promise<void>) {
			const open = await layersWhen(false);
			await closingLasts('5s');
			await close();
			expect(await layersWhen(true)).toEqual(open);
			await closingLasts('1ms');
			await expect(page.getByRole('dialog')).toHaveCount(0);
		}
	};
}
