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

// Trevor (2026-12-18, "A: icons on the title row"): a page's header holds icon buttons only,
// three at most and ⋯ for the rest, on the title's row at every width. A drop-down, a search
// or a text button belongs in the page, so the band is one row everywhere.
test('every header keeps three icon buttons at most, on the title row', async ({ page }) => {
	const pages: [string, string][] = [
		['/library', 'Library'],
		['/build-script', 'Script builder'],
		['/build-character', 'Character builder'],
		['/build-mode', 'Game designer'],
		['/scripts', 'Search'],
		['/reports', 'Reports'],
		['/test-room', 'Test room'],
		['/accounts', 'Accounts'],
		['/server', 'Server'],
		['/live-games', 'Live games'],
		['/game-history', 'Game history']
	];
	await page.goto('/about');
	const band = (await page.getByRole('main').locator('.head-band').boundingBox())!.height;
	for (const [path, title] of pages) {
		await page.goto(path);
		const heading = page.getByRole('heading', { level: 1, name: title });
		await expect(heading).toBeVisible();
		const main = page.getByRole('main');
		expect(
			(await main.locator('.head-band').boundingBox())!.height,
			`${path}: band as tall as About's`
		).toBeCloseTo(band, 0);
		// Buttons people see: a hidden file input or drop box in the row isn't one.
		const actions = main.getByTestId('page-actions').locator('button').filter({ visible: true });
		const count = await actions.count();
		const more = await main
			.getByTestId('page-actions')
			.getByRole('button', { name: 'More actions' })
			.count();
		expect(count - more, `${path}: icon buttons before ⋯`).toBeLessThanOrEqual(3);
		const row = (await heading.boundingBox())!;
		for (let i = 0; i < count; i++) {
			const button = actions.nth(i);
			expect((await button.innerText()).trim(), `${path}: an icon, not words`).toBe('');
			const box = (await button.boundingBox())!;
			const middle = box.y + box.height / 2;
			expect(middle, `${path}: on the title's row`).toBeGreaterThan(row.y);
			expect(middle, `${path}: on the title's row`).toBeLessThan(row.y + row.height);
		}
	}
});

// Trevor (2026-12-23, "A: One panel"): sections share one panel with a line between them, and
// on a phone it runs from edge to edge, straight under the title's band.
test('sections share one panel, edge to edge on a phone', async ({ page, isMobile }) => {
	for (const path of ['/new', '/faq', '/security', '/ages']) {
		await page.goto(path);
		const main = page.getByRole('main');
		const panel = main.getByTestId('panel').first();
		await expect(panel).toBeVisible();
		const box = (await panel.boundingBox())!;
		const width = await page.evaluate(() => document.documentElement.clientWidth);
		const phone = isMobile && width < 640;
		expect(box.x === 0 && Math.round(box.width) === width, `${path}: edge to edge`).toBe(phone);
		const band = (await main.locator('.head-band').boundingBox())!;
		const gap = box.y - (band.y + band.height);
		if (phone) expect(Math.abs(gap), `${path}: under the band`).toBeLessThan(1);
		// The sections touch: no gap, no box of their own.
		const sections = await panel.locator('.page-section').evaluateAll((all) =>
			all
				.filter((el) => !el.parentElement?.closest('.page-section'))
				.map((el) => {
					const r = el.getBoundingClientRect();
					return { left: r.left, top: r.top, bottom: r.bottom, sides: el.clientWidth - r.width };
				})
		);
		expect(sections.length, path).toBeGreaterThan(1);
		for (const [i, one] of sections.entries()) {
			expect(Math.abs(one.sides), `${path}: section ${i} has no sides`).toBeLessThan(1);
			const next = sections[i + 1];
			if (next?.left === one.left)
				expect(Math.abs(next.top - one.bottom), `${path}: after section ${i}`).toBeLessThan(2);
		}
	}
});
