import { expect, test, type Locator } from '@playwright/test';
import { demoRoom, join } from './demo-room.ts';
import { closePane, openPane, sessionSection } from './players.ts';
import { openChat, words } from './storyteller-chat.ts';
import { openTab } from './tabs.ts';

// Plan M235 (Trevor, 2026-12-31, picked from the mockups): someone watching follows one player and
// sees their screen, private messages too, once the Storyteller and that player allow it. What a
// follower is sent, and when it ends, is in worker/room-follow.test.ts.

async function send(chat: Locator, text: string): Promise<void> {
	await chat.getByRole('textbox').fill(text);
	await chat.getByRole('button', { name: 'Send', exact: true }).tap();
	await expect(words(chat, text)).toBeVisible();
}

test('someone watching follows a player who agrees, and reads their private chat', async ({
	page,
	browser
}, testInfo) => {
	// Four devices.
	test.setTimeout(150_000);
	const code = await demoRoom(page);
	const use = testInfo.project.use;
	const cat = await join(browser, use, code, 'Cat');
	const dev = await join(browser, use, code, 'Dev');
	const mina = await join(browser, use, code, 'Mina');
	const call = await openPane(page, 'Call');
	await call.getByTestId('call-switch').getByText('Chat', { exact: true }).tap();
	await expect(call.getByRole('checkbox', { name: 'Chat', exact: true })).toBeChecked();

	// Off at first: nobody is asked until the Storyteller allows it.
	await expect(cat.getByTestId('followers-card')).toHaveCount(0);
	const settings = await sessionSection(page, 'Players’ devices');
	const allow = settings.getByRole('checkbox', {
		name: 'Spectators can follow a player',
		includeHidden: true
	});
	await expect(allow).not.toBeChecked();
	await settings.getByText('Spectators can follow a player', { exact: true }).tap();
	await expect(allow).toBeChecked();
	await closePane(page);

	// Both players are asked; only Cat says yes.
	await expect(dev.getByTestId('followers-card')).toBeVisible();
	await dev.getByTestId('followers-card').getByRole('button', { name: 'Close' }).tap();
	const ask = cat.getByTestId('followers-card');
	await cat.screenshot({ path: testInfo.outputPath('player-ask.png') });
	await ask.getByRole('button', { name: 'Allow', exact: true }).tap();
	await expect(ask).toBeHidden();

	// Mina may follow Cat, not Dev.
	await openTab(mina, 'Grim');
	const seatOf = (phone: typeof page, name: string) =>
		phone.getByTestId('grim-seat').and(phone.locator(`[aria-label*=": ${name}"]`));
	await seatOf(mina, 'Dev').tap();
	const sheet = mina.getByRole('dialog', { name: /Dev/ });
	await expect(sheet).toBeVisible();
	await expect(sheet.getByTestId('follow-row')).toHaveCount(0);
	await mina.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
	await seatOf(mina, 'Cat').tap();
	await mina.getByTestId('follow-row').getByRole('button', { name: 'Follow' }).tap();
	const confirm = mina.getByRole('dialog', { name: 'Follow Cat?' });
	await expect(confirm).toContainText('You’ll see what they see, and nobody else');
	await mina.screenshot({ path: testInfo.outputPath('follow-ask.png') });
	await confirm.getByRole('button', { name: 'Follow', exact: true }).tap();
	const pill = mina.getByTestId('follow-pill');
	await expect(pill).toContainText('Cat');

	// Everyone sees the eye, the Storyteller too.
	for (const phone of [cat, dev, mina]) {
		await openTab(phone, 'Grim');
		await expect(seatOf(phone, 'Cat').getByTestId('followed-eye')).toBeVisible();
		await expect(phone.getByTestId('followed-eye')).toHaveCount(1);
	}
	await expect(page.getByTestId('seat').getByTestId('followed-eye')).toHaveCount(1);

	// Pressing the seat says who follows.
	await seatOf(dev, 'Cat').tap();
	const who = dev.getByRole('dialog', { name: /Cat/ });
	await expect(who.getByTestId('follower-names')).toHaveText('Mina');
	await dev.keyboard.press('Escape');
	await expect(who).toBeHidden();

	// Dev writes to Cat alone, and is told a spectator reads it.
	await openTab(dev, 'Chat');
	const toCat = await openChat(dev.getByTestId('chat-panel'), 'Cat');
	await expect(toCat).toContainText('Private, but a spectator reads it too');
	await send(toCat, 'Are you the Barkeep?');
	await expect(toCat.getByTestId('chat-event')).toContainText(
		'Mina follows Cat, and reads this chat too'
	);
	await openTab(cat, 'Chat');
	await send(await openChat(cat.getByTestId('chat-panel'), 'Dev'), 'Maybe. Who are you?');

	// Mina reads both from Cat's side and can't write.
	await openTab(mina, 'Chat');
	const read = await openChat(mina.getByTestId('chat-panel'), 'Dev');
	await expect(words(read, 'Are you the Barkeep?')).toBeVisible();
	await expect(
		read.getByTestId('chat-line').filter({ hasText: 'Maybe. Who are you?' })
	).toHaveClass(/own/);
	const field = read.getByRole('textbox', { name: 'Only Cat can write here' });
	await expect(field).toBeDisabled();
	await mina.screenshot({ path: testInfo.outputPath('following-chat.png') });
	await openTab(mina, 'Grim');
	await mina.screenshot({ path: testInfo.outputPath('following-grim.png') });

	// It lasts through a reload, and stopping gives Mina their own screen back. Only Cat is left
	// to follow.
	await mina.reload();
	await expect(pill).toContainText('Cat');
	await pill.getByRole('button', { name: 'Stop' }).tap();
	await expect(pill).toHaveCount(0);
	await expect(cat.getByTestId('followed-eye')).toHaveCount(0);
	await openTab(mina, 'Chat');
	await expect(mina.getByText('Are you the Barkeep?')).toHaveCount(0);

	await expect(toCat.getByTestId('chat-event').last()).toContainText('Mina stopped following Cat');

	// Cat sends Mina away, then takes the yes back, both on their own seat.
	await openTab(mina, 'Grim');
	await seatOf(mina, 'Cat').tap();
	await mina.getByTestId('follow-row').getByRole('button', { name: 'Follow' }).tap();
	await confirm.getByRole('button', { name: 'Follow', exact: true }).tap();
	await expect(pill).toBeVisible();
	await openTab(cat, 'Grim');
	await seatOf(cat, 'Cat').tap();
	const own = cat.getByRole('dialog', { name: /Cat/ });
	await own.getByRole('button', { name: 'Stop Mina following' }).tap();
	await expect(own.getByTestId('follower-names')).toHaveText('None');
	await expect(pill).toHaveCount(0);
	await own.getByText('Let spectators follow you', { exact: true }).tap();
	await expect(
		own.getByRole('checkbox', { name: 'Let spectators follow you', includeHidden: true })
	).not.toBeChecked();
	await openTab(mina, 'Grim');
	await seatOf(mina, 'Cat').tap();
	await expect(mina.getByRole('dialog', { name: /Cat/ })).toBeVisible();
	await expect(mina.getByTestId('follow-row')).toHaveCount(0);
});
