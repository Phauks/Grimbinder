import { expect, test, type Locator, type Page } from '@playwright/test';
import { demoRoom, join } from './demo-room.ts';
import { addNote, expectNotes, newNoteRow, noteRows } from './notes.ts';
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

const seatOf = (phone: Page, name: string) =>
	phone.getByTestId('grim-seat').and(phone.locator(`[aria-label*=": ${name}"]`));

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
	await seatOf(mina, 'Dev').tap();
	const sheet = mina.getByRole('dialog', { name: /Dev/ });
	await expect(sheet).toBeVisible();
	await expect(sheet.getByTestId('follow-row')).toHaveCount(0);
	await mina.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
	await seatOf(mina, 'Cat').tap();
	await mina.getByTestId('follow-row').getByRole('button', { name: 'Follow' }).tap();
	const confirm = mina.getByRole('dialog', { name: 'Follow Cat' });
	await expect(confirm).toContainText('You’ll see what they let you, and nobody else');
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

	await expect(toCat.getByTestId('chat-event').last()).toContainText(
		'Mina no longer reads this chat'
	);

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

// Trevor, 2027-01-01: "Allow players to denote what spectators can see, notes, private messages";
// "A. Own window, Notes tab" of the two mockups.
test('a player chooses what a follower gets: notes and guesses, private messages', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(150_000);
	const code = await demoRoom(page);
	const use = testInfo.project.use;
	const cat = await join(browser, use, code, 'Cat');
	const mina = await join(browser, use, code, 'Mina');
	const call = await openPane(page, 'Call');
	await call.getByTestId('call-switch').getByText('Chat', { exact: true }).tap();
	const settings = await sessionSection(page, 'Players’ devices');
	await settings.getByText('Spectators can follow a player', { exact: true }).tap();
	await closePane(page);

	// Asked, Cat chooses first: their notes as well, and no private messages.
	const ask = cat.getByTestId('followers-card');
	await ask.getByRole('button', { name: 'Choose' }).tap();
	const choices = cat.getByRole('dialog', { name: 'What followers see' });
	const choice = (name: string) => choices.getByRole('checkbox', { name, includeHidden: true });
	await expect(choice('Private messages')).toBeChecked();
	await expect(choice('Notes and guesses')).not.toBeChecked();
	await expect(choice('Bring them into private talks')).not.toBeChecked();
	await choices.getByText('Notes and guesses', { exact: true }).tap();
	await choices.getByText('Private messages', { exact: true }).tap();
	await expect(choice('Notes and guesses')).toBeChecked();
	await expect(choice('Private messages')).not.toBeChecked();
	await cat.screenshot({ path: testInfo.outputPath('choices.png') });
	await cat.keyboard.press('Escape');
	await expect(choices).toBeHidden();
	await expect(ask).toContainText('They’ll see what you chose');
	await ask.getByRole('button', { name: 'Allow', exact: true }).tap();
	await expect(ask).toBeHidden();

	// Cat has two notes, one of them hidden, and a guess with a note of its own.
	await openTab(cat, 'Notes');
	await addNote(cat, cat, { title: 'My plan', text: 'Say I am the Deputy' });
	await expect(newNoteRow(cat)).toHaveCount(0);
	await addNote(cat, cat, { title: 'My secret', text: 'Nobody reads this' });
	// The newest is first.
	await noteRows(cat).first().getByTestId('note-hide').tap();
	await openTab(cat, 'Grim');
	await seatOf(cat, 'Dev').tap();
	const dev = cat.getByRole('dialog', { name: /Dev/ });
	await dev.getByRole('button', { name: 'Deputy', exact: true }).tap();
	await addNote(cat, dev, { title: 'Too quiet' });
	await cat.keyboard.press('Escape');
	await expect(dev).toBeHidden();

	await openTab(mina, 'Grim');
	await seatOf(mina, 'Cat').tap();
	await mina.getByTestId('follow-row').getByRole('button', { name: 'Follow' }).tap();
	await mina
		.getByRole('dialog', { name: 'Follow Cat' })
		.getByRole('button', { name: 'Follow', exact: true })
		.tap();

	// Mina sees the guess and the notes, to read only, and nothing of the hidden one.
	await expect(seatOf(mina, 'Dev')).toContainText('Deputy');
	await openTab(mina, 'Notes');
	const notes = mina.getByTestId('followed-notes');
	await expectNotes(notes, ['Too quiet', 'My plan: Say I am the Deputy']);
	await expect(notes.getByTestId('new-note')).toHaveCount(0);
	await expect(mina.getByText('My secret')).toHaveCount(0);
	await mina.screenshot({ path: testInfo.outputPath('followed-notes.png') });

	// Taken back on Cat's own seat, they're gone from Mina's screen.
	await seatOf(cat, 'Cat').tap();
	await cat.getByTestId('followers-row').getByRole('button', { name: 'Choose' }).tap();
	await choices.getByText('Notes and guesses', { exact: true }).tap();
	await expect(notes).toHaveCount(0);
	await expect(mina.getByText('My plan')).toHaveCount(0);
	await openTab(mina, 'Grim');
	await expect(seatOf(mina, 'Dev')).not.toContainText('Deputy');
});

test('a player brings who follows them into private talks and rooms, and everyone is told first', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(150_000);
	const code = await demoRoom(page);
	const call = await openPane(page, 'Call');
	await call.getByText('Voice', { exact: true }).tap();
	await expect(call.getByRole('checkbox', { name: 'Voice', exact: true })).toBeChecked();
	const settings = await sessionSection(page, 'Players’ devices');
	await settings.getByText('Spectators can follow a player', { exact: true }).tap();
	await closePane(page);
	const use = testInfo.project.use;
	const [cat, ana, mina] = await Promise.all(
		['Cat', 'Ana', 'Mina'].map((name) => join(browser, use, code, name))
	);
	for (const phone of [cat, ana, mina]) await openTab(phone, 'Grim');

	const ask = cat.getByTestId('followers-card');
	await ask.getByRole('button', { name: 'Choose' }).tap();
	const choices = cat.getByRole('dialog', { name: 'What followers see' });
	await choices.getByText('Bring them into private talks', { exact: true }).tap();
	await expect(
		choices.getByRole('checkbox', { name: 'Bring them into private talks', includeHidden: true })
	).toBeChecked();
	await choices.getByText('Bring them into rooms', { exact: true }).tap();
	await expect(
		choices.getByRole('checkbox', { name: 'Bring them into rooms', includeHidden: true })
	).toBeChecked();
	await cat.screenshot({ path: testInfo.outputPath('choices.png') });
	await cat.keyboard.press('Escape');
	await ask.getByRole('button', { name: 'Allow', exact: true }).tap();
	await ana.getByTestId('followers-card').getByRole('button', { name: 'Close' }).tap();
	await seatOf(mina, 'Cat').tap();
	await mina.getByTestId('follow-row').getByRole('button', { name: 'Follow' }).tap();
	await mina
		.getByRole('dialog', { name: 'Follow Cat' })
		.getByRole('button', { name: 'Follow', exact: true })
		.tap();
	await expect(mina.getByTestId('follow-pill')).toContainText('Cat');

	// Ana knows Mina would listen before joining; so does Cat.
	await seatOf(cat, 'Ana').tap();
	await cat
		.getByTestId('talk-row')
		.getByRole('button', { name: 'Private talk', exact: true })
		.tap();
	const invitation = ana.getByTestId('talk-ask');
	await expect(invitation.getByTestId('talk-comes')).toContainText('Mina');
	await expect(cat.getByTestId('talk-ask').getByTestId('talk-comes')).toContainText('Mina');
	await ana.screenshot({ path: testInfo.outputPath('invitation.png') });
	await invitation.getByRole('button', { name: 'Join' }).tap();

	// Mina is in it with them, and out of it with Cat.
	for (const phone of [cat, ana, mina])
		await expect(phone.getByTestId('talk-centre')).toContainText('Private talk');
	await mina.screenshot({ path: testInfo.outputPath('in-the-talk.png') });
	await cat.getByTestId('talk-centre').getByRole('button', { name: 'Leave' }).tap();
	for (const phone of [cat, mina]) await expect(phone.getByTestId('talk-centre')).toHaveCount(0);

	// The same in a room: its row tells Ana before she goes in.
	await openPane(page, 'Rooms');
	await page.getByTestId('places').getByRole('button', { name: 'Add a room' }).tap();
	const room = page.getByRole('dialog', { name: 'Add a room' });
	await room.getByRole('textbox', { name: 'Name' }).fill('Porch');
	await room.getByRole('button', { name: 'Save' }).tap();
	const porch = (phone: Page) => phone.getByTestId('place-row').filter({ hasText: 'Porch' });
	for (const phone of [cat, ana]) await openTab(phone, 'Rooms');
	await porch(cat).getByRole('button', { name: 'Go to Porch' }).tap();
	await expect(porch(ana).getByTestId('place-along')).toHaveText('Mina watches');
	await ana.screenshot({ path: testInfo.outputPath('room-row.png') });
	await openTab(cat, 'Grim');
	for (const phone of [cat, mina])
		await expect(phone.getByTestId('place-centre')).toContainText('Porch');
	await expect(
		cat.getByTestId('place-centre').getByRole('button', { name: '1 watching' })
	).toBeVisible();
	await mina.screenshot({ path: testInfo.outputPath('in-the-room.png') });
	await cat.screenshot({ path: testInfo.outputPath('in-the-room-player.png') });
	// Mina goes back only when Cat does.
	await expect(mina.getByRole('button', { name: 'Go to Town' })).toHaveCount(0);
	await cat.getByTestId('place-centre').getByRole('button', { name: 'Go to Town' }).tap();
	for (const phone of [cat, mina]) await expect(phone.getByTestId('place-centre')).toHaveCount(0);
});
