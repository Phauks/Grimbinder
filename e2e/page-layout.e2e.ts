import { expect, test } from '@playwright/test';

// Trevor (2026-10-17): every page reached from the sidebar uses the same page structure
// (src/lib/ui/layout/Page.svelte). The preview route renders every slot.

// Trevor (2026-10-26): Support and About had narrower text than Roadmap and Changelog. Every
// sidebar page shares Page's one width, so their main areas line up at every window size.
test('About, Credits and Support are as wide as Roadmap and Changelog', async ({ page }) => {
	// A desktop window, where the old narrow text width showed.
	await page.setViewportSize({ width: 1280, height: 800 });
	const widths: Record<string, number> = {};
	for (const path of ['/roadmap', '/changelog', '/about', '/credits', '/support']) {
		await page.goto(path);
		const main = page.getByRole('main');
		await expect(main.getByRole('heading', { level: 1 })).toBeVisible();
		const box = (await main.boundingBox())!;
		widths[path] = Math.round(box.width);
	}
	expect(widths['/about']).toBe(widths['/roadmap']);
	expect(widths['/credits']).toBe(widths['/roadmap']);
	expect(widths['/support']).toBe(widths['/roadmap']);
	expect(widths['/changelog']).toBe(widths['/roadmap']);
});

// Trevor (2026-11-12): "header is not always same on every screen, it sometimes is bigger,
// like on the join screen". The band holds the title, and a byline only once it has words, so
// Join's free byline line and the Library's buttons stay under it (B).
test('the band is as tall on Join and the Library as on a page with only a title', async ({
	page
}) => {
	const bandHeight = async (path: string, title: string) => {
		await page.goto(path);
		await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
		return (await page.getByRole('main').locator('.head-band').boundingBox())!.height;
	};
	const about = await bandHeight('/about', 'About');
	expect(await bandHeight('/join', 'Join game')).toBeCloseTo(about, 0);
	expect(await bandHeight('/library', 'Library')).toBeCloseTo(about, 0);
});
