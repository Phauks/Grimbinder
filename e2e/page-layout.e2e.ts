import { expect, test, type Page } from '@playwright/test';
import { listedAdmin, signIn } from './admin.ts';
import { titleLines } from './page-actions.ts';

// Trevor (2026-10-17): every page reached from the sidebar uses the same page structure
// (src/lib/ui/layout/Page.svelte). The preview route renders every slot.

// Trevor (2026-10-26): About had narrower text than Roadmap and Changelog. Every
// sidebar page shares Page's one width, so their main areas line up at every window size.
test('About and Credits are as wide as Roadmap and Changelog', async ({ page }) => {
	// A desktop window, where the old narrow text width showed.
	await page.setViewportSize({ width: 1280, height: 800 });
	const widths: Record<string, number> = {};
	for (const path of ['/roadmap', '/changelog', '/about', '/credits']) {
		await page.goto(path);
		const main = page.getByRole('main');
		await expect(main.getByRole('heading', { level: 1 })).toBeVisible();
		const box = (await main.boundingBox())!;
		widths[path] = Math.round(box.width);
	}
	expect(widths['/about']).toBe(widths['/roadmap']);
	expect(widths['/credits']).toBe(widths['/roadmap']);
	expect(widths['/changelog']).toBe(widths['/roadmap']);
});

// Trevor (2026-11-12): "header is not always same on every screen, it sometimes is bigger, like on
// the join screen". Trevor (2026-12-28, "E: Expanding icon"): one bar holds the path to the page,
// its title and its controls, which keep their names on a laptop and are icons on a phone.
const PAGES: [string, string][] = [
	['/join-game', 'Join Game'],
	['/library', 'Library'],
	['/contribute', 'Contribute'],
	['/history', 'History'],
	['/script-builder', 'Script Builder'],
	['/character-builder', 'Character Builder'],
	['/game-designer', 'Game Designer'],
	['/background-builder', 'Background Builder'],
	['/laurel-builder', 'Laurel Builder'],
	['/workshop/discover', 'Discover'],
	['/workshop/updates', 'Updates'],
	['/workshop/search', 'Search'],
	['/workshop/charts', 'Charts']
];
// These send anyone signed out to the sign-in page.
const ADMIN_PAGES: [string, string][] = [
	['/reports', 'Reports'],
	['/accounts', 'Accounts'],
	['/codes', 'Codes'],
	['/surveys', 'Surveys'],
	['/server', 'Server'],
	['/admin-log', 'Admin Log'],
	['/team', 'Team'],
	['/live-games', 'Live Games'],
	['/game-history', 'Game History'],
	['/forum', 'Forum']
];
/** Pages whose drop-downs or search take a row of their own where the bar is too narrow. */
const SECOND_ROW = [
	'/history',
	'/workshop/discover',
	'/workshop/search',
	'/workshop/charts',
	'/game-history',
	'/forum'
];

/** Laptop pages with a search and drop-downs too long for names: their buttons are icons there. */
const ICONS_ONLY = ['/forum'];

/** Opens each page and checks its bar: its height, its title, and nothing past its edges. */
async function checkBars(page: Page, pages: [string, string][], height: number, laptop: boolean) {
	for (const [path, title] of pages) {
		await page.goto(path);
		await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
		const bar = page.getByTestId('page-bar');
		if (laptop || !SECOND_ROW.includes(path))
			await expect
				.poll(async () => (await bar.boundingBox())!.height, `${path}: one row`)
				.toBeCloseTo(height, 0);
		const found = await bar.evaluate((el, names) => {
			const edge = el.getBoundingClientRect();
			const controls = [
				...el.querySelectorAll<HTMLElement>('button, a, [role="combobox"], [role="searchbox"]')
			].filter((c) => c.checkVisibility());
			const inActions = controls.filter((c) => c.closest('[data-testid="page-actions"]'));
			return {
				outside: controls
					.filter((c) => {
						const r = c.getBoundingClientRect();
						return r.left < edge.left - 1 || r.right > edge.right + 1;
					})
					.map((c) => c.outerHTML.slice(0, 80)),
				nameless: names ? inActions.filter((c) => !c.innerText.trim()).length : 0
			};
		}, laptop);
		expect(found.outside, `${path}: controls past the bar's edge`).toEqual([]);
		if (!ICONS_ONLY.includes(path)) expect(found.nameless, `${path}: buttons with no name`).toBe(0);
		// The controls give way, never a word of the title.
		await expect.poll(() => titleLines(page), `${path}: lines of the title`).toBe(1);
		if (laptop) continue;
		// The search and the page's own icons leave a narrow phone's title on one line.
		const size = page.viewportSize()!;
		await page.setViewportSize({ ...size, width: 360 });
		await expect.poll(() => titleLines(page), `${path}: lines of the title at 360`).toBe(1);
		await page.setViewportSize(size);
	}
}

for (const laptop of [true, false])
	test(`every page has the same bar ${laptop ? 'on a laptop, its buttons named' : 'here'}`, async ({
		page
	}, testInfo) => {
		test.skip(laptop && testInfo.project.name === 'phone', 'A laptop is the same on both projects');
		test.slow();
		if (laptop) await page.setViewportSize({ width: 1440, height: 900 });
		await page.goto('/about');
		await expect(page.getByRole('heading', { level: 1, name: 'About' })).toBeVisible();
		const height = (await page.getByTestId('page-bar').boundingBox())!.height;
		await checkBars(page, PAGES, height, laptop);
		await signIn(page, listedAdmin(testInfo, laptop ? 35 : 36));
		// The forum, and so its controls, is for people 18 or over.
		const headers = { Origin: new URL(page.url()).origin };
		const said = await page.request.put('/api/account/adult', { headers, data: { adult: true } });
		expect(said.ok()).toBe(true);
		await checkBars(page, ADMIN_PAGES, height, laptop);
	});

// Trevor (2026-12-23, "I don't think library should be a card within the area, might as well
// use full space", then "Library and the other work screens"): a work screen's content reaches
// the edges of the page area at every width, with no frame round it.
test('the work screens run edge to edge with no card round them', async ({ page }) => {
	const edgeToEdge = async (screen: string) => {
		const main = (await page.getByRole('main').boundingBox())!;
		const content = page.getByTestId(screen);
		const box = (await content.boundingBox())!;
		expect(box.x, `${screen}: starts at the left edge`).toBeCloseTo(main.x, 0);
		expect(box.x + box.width, `${screen}: ends at the right edge`).toBeCloseTo(
			main.x + main.width,
			0
		);
		await expect(content, `${screen}: no frame`).toHaveCSS('border-left-width', '0px');
		await expect(content, `${screen}: no frame`).toHaveCSS('border-right-width', '0px');
	};
	await page.goto('/library');
	await expect(page.getByTestId('library-table')).toBeVisible();
	await edgeToEdge('library-manager');
	await page.goto('/game-designer');
	await expect(page.getByTestId('game-designer')).toBeVisible();
	await edgeToEdge('game-designer');
	await page.goto('/spaces');
	await page.getByRole('button', { name: 'Empty space' }).tap();
	await expect(page.getByTestId('room-map-editor')).toBeVisible();
	await edgeToEdge('room-map-editor');
});

// Trevor (2026-12-28, "open page looks better"): sections have a line between them and no box
// round them, and on a phone the lines run from edge to edge, straight under the title's band.
test('sections are open on the page, edge to edge on a phone', async ({ page, isMobile }) => {
	for (const path of ['/new-game', '/faq', '/security-and-rules', '/age-requirements']) {
		await page.goto(path);
		const main = page.getByRole('main');
		const panel = main.getByTestId('panel').first();
		await expect(panel).toBeVisible();
		const box = (await panel.boundingBox())!;
		const width = await page.evaluate(() => document.documentElement.clientWidth);
		const phone = isMobile && width < 640;
		expect(box.x === 0 && Math.round(box.width) === width, `${path}: edge to edge`).toBe(phone);
		const look = await panel.locator('> *').evaluate((el) => {
			const { backgroundColor, borderTopWidth, borderLeftWidth } = getComputedStyle(el);
			return [backgroundColor, borderTopWidth, borderLeftWidth];
		});
		expect(look, `${path}: no box`).toEqual(['rgba(0, 0, 0, 0)', '0px', '0px']);
		const band = (await main.getByTestId('page-bar').boundingBox())!;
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

// Trevor (2026-12-31) picked "Ember glow": lights that drift behind every page.
test.describe('with animations on', () => {
	test.use({ reducedMotion: 'no-preference' });
	test('the glow moves behind every page, and holds still while animations are off', async ({
		page
	}) => {
		const glow = page.getByTestId('page-glow');
		const running = () => glow.evaluate((el) => el.getAnimations({ subtree: true }).length);
		await page.goto('/faq');
		await expect(glow).toHaveCount(1);
		await expect.poll(running).toBe(2);
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.reload();
		await expect.poll(running).toBe(0);
		await expect(glow).toBeVisible();
	});
});
