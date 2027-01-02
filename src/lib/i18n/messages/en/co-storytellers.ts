/** Two or more Storytellers running one game together (plan M237). */
export const coStorytellers = {
	'co-storytellers.title': '{Host}s',
	'co-storytellers.you': 'You',
	'co-storytellers.inSeat': 'In {name}’s seat',
	'co-storytellers.more': 'What to do about {name}',
	'co-storytellers.remove': 'Remove',
	'co-storytellers.removeTitle': 'Remove {name} as {Host}?',
	'co-storytellers.removeText': 'They’ll stop seeing the game, and your notes leave their device.',
	'co-storytellers.leave': 'Stop running this game',
	'co-storytellers.leaveText': 'The others go on without you. Their notes leave this device.',
	'co-storytellers.add': 'Add a {Host}',
	'co-storytellers.addTo': 'Add a {Host} to town {number}',
	/** Which town they run. */
	'co-storytellers.runsTown': 'Runs',
	/** Under Add a Storyteller, before anyone is asked. */
	'co-storytellers.addText':
		'You’ll run the game together and both keep it. They’ll see and change everything, your earlier notes too.',
	'co-storytellers.people': 'In the room',
	'co-storytellers.ask': 'Ask',
	'co-storytellers.asked': 'Asked',
	'co-storytellers.askFailed': 'Couldn’t ask them. They may have left.',
	/** Over the room's code, for someone who can't be asked yet. */
	'co-storytellers.notHere': 'Not in the room yet?',
	'co-storytellers.joinFirst': 'They join first.',
	'co-storytellers.join': 'Join them',
	'co-storytellers.joinTitle': 'Run this game together?',
	/** On the device that was asked, before it says yes. */
	'co-storytellers.joinText':
		'You’ll both see, change and keep everything, including each other’s notes. You won’t play in this game.',
	/** After their name. */
	'co-storytellers.runs': 'runs this game.',
	'co-storytellers.joinFailed': 'Couldn’t join them. Try again.',
	'co-storytellers.adults': 'This is a public game, so you need to be a signed-in adult.',
	'co-storytellers.update': 'Refresh the app to run this game together.',
	'co-storytellers.tookTheirs': 'This device now shows the others’ game.',
	'co-storytellers.cantAnyMore': 'One of your changes no longer fits the game.',
	'co-storytellers.left': 'You no longer run this game.',
	'co-storytellers.clashTitle': 'You both changed this',
	'co-storytellers.clashTheirs': '{name} did this first',
	'co-storytellers.clashMine': 'You did this',
	'co-storytellers.keepTheirs': 'Keep theirs',
	'co-storytellers.useMine': 'Use mine',
	/** In a player’s chat with the Storyteller, where a second one came in. */
	'co-storytellers.joinedChat': '{name} runs the game too, and reads this chat from here.',
	'co-storytellers.joinedChatUnnamed': 'Another {Host} reads this chat from here.'
} as const;
