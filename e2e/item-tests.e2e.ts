import { itemAction } from './library-actions.ts';
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { sayNoAi } from './publish-dialog.ts';
import { signedIn, unique } from './friends.ts';
import { signInWithCode } from './sign-in.ts';

// A game's own tests go where the game goes (M100; Trevor, 2026-12-17: "tests would be inside of
// the workshop item"): to its author's other devices with the account, and to whoever downloads
// it from the Workshop, who runs them in the Game designer.

const werewolf = JSON.parse(
	readFileSync(new URL('../src/lib/core/data/ruleset/werewolf.json', import.meta.url), 'utf8')
) as Record<string, unknown>;

const TOWN = ['werewolf', 'werewolf', 'seer', 'villager', 'villager', 'villager', 'villager'];
const TESTS = {
	script: 'classic-werewolf',
	tests: [
		{ name: 'Four votes', cast: TOWN, steps: [{ probe: 'day.votesNeeded', is: 4 }] },
		{ name: 'Nine votes', cast: TOWN, steps: [{ probe: 'day.votesNeeded', is: 9 }] }
	]
};

const pane = (page: Page, name: string) =>
	page.getByRole('dialog', { name }).or(page.getByRole('region', { name }));

/**
 * Opens the Library's game `name` in the Game designer; its Tests section. Inside a retry, `timeout`
 * bounds each tap: one that waits for ever would use up every try.
 */
async function design(page: Page, name: string, timeout?: number) {
	await page.goto('/library');
	await page
		.getByRole('button', { name: new RegExp(`^${name}`) })
		.first()
		.tap({ timeout });
	await pane(page, name).getByRole('button', { name: 'Edit', exact: true }).tap({ timeout });
	await expect(page).toHaveURL(/\/build-mode/);
	await expect(page.getByRole('textbox', { name: /^Name/ })).toHaveValue(name);
	return page.getByTestId('designer-tests');
}

test('a game made here publishes with its tests, which follow the account and the download', async ({
	browser
}) => {
	test.setTimeout(120_000);
	const name = unique('Lanterns');
	const id = name.toLowerCase();
	const { terms, types, alignments, setup } = werewolf;

	const context = await browser.newContext(test.info().project.use);
	const author = await context.newPage();
	const network = () => `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 254) + 1).join('.')}`;
	await author.setExtraHTTPHeaders({ 'CF-Connecting-IP': network() });
	const email = `${unique('lantern')}@example.com`;
	await author.goto('/account');
	await signInWithCode(author, email);
	await expect(author.getByTestId('account-email')).toHaveText(email);
	// The device joins the account before the game is added: one added sooner is asked about, as
	// something this device had before signing in.
	await expect
		.poll(() => author.evaluate(() => localStorage.getItem('grim-games:first-sign-in')))
		.toBeTruthy();

	// A whole game is a Library item too, added from its file and edited in the Game designer.
	await author.goto('/library');
	await author.getByLabel('Script file').setInputFiles({
		name: 'lanterns.json',
		mimeType: 'application/json',
		buffer: Buffer.from(
			JSON.stringify({
				format: 2,
				id,
				name,
				version: 1,
				sources: [],
				setup: {},
				game: { terms, types, alignments, setup, day: werewolf.day }
			})
		)
	});
	await expect(pane(author, name)).toBeVisible();
	const tests = await design(author, name);
	await tests.getByRole('textbox', { name: 'Tests (JSON)' }).fill(JSON.stringify(TESTS));
	await tests.getByTestId('tests-run').tap();
	await expect(tests.getByTestId('tests-status')).toHaveText('1 of 2 pass on this version');
	await author.getByRole('button', { name: /^Save/ }).first().tap();

	// The author's other device has the game with its tests.
	const other = await browser.newContext(test.info().project.use);
	const second = await other.newPage();
	await second.setExtraHTTPHeaders({ 'CF-Connecting-IP': network() });
	await second.goto('/account');
	await signInWithCode(second, email);
	await expect(async () => {
		const there = await design(second, name, 8000);
		await expect(there.getByTestId('tests-pick')).toContainText('Four votes', { timeout: 2000 });
	}).toPass({ timeout: 30_000 });
	await other.close();

	// Publish says how the tests did; a failing one doesn't stop it.
	await author.goto('/library');
	await author
		.getByRole('button', { name: new RegExp(`^${name}`) })
		.first()
		.tap();
	await (await itemAction(pane(author, name), 'Publish to the Workshop')).tap();
	const publish = author.getByRole('dialog', { name: `Publish ${name}` });
	await expect(publish.getByTestId('publish-tests')).toContainText('1 of 2 pass');
	await sayNoAi(publish);
	await publish.getByLabel("What's new").fill('First version.');
	await publish.getByRole('button', { name: 'Publish', exact: true }).tap();
	await expect(author).toHaveURL(/\/workshop\/[a-z0-9]{10}$/);

	// Someone else's download brings them, and they run on the downloaded game.
	const { page } = await signedIn(browser, 'reader');
	await page.goto(new URL(author.url()).pathname);
	await page.getByRole('button', { name: 'Download' }).tap();
	await expect(page.getByRole('button', { name: 'In your Library' })).toBeVisible();
	const theirs = await design(page, name);
	await theirs.getByTestId('tests-run').tap();
	await expect(theirs.getByTestId('tests-status')).toHaveText('1 of 2 pass on this version');
});
