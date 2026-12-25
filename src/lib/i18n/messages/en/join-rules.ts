/**
 * Rules people accept before they join a group, a public game or a listed room (Trevor,
 * 2026-12-18; core/join-rules, features/join-rules). The templates are adapted, with the credit
 * each source asks for: Geek Feminism Community Anti-Harassment Policy (CC0) and the Board&Dice
 * Code of Conduct (CC BY 4.0); Fair play is our own. `{name}` is the group's or game's name.
 */
export const joinRules = {
	'join-rules.title': 'Rules',
	'join-rules.edit': 'Edit rules',
	'join-rules.groupTitle': 'Group rules',
	'join-rules.template': 'Start from a template',
	'join-rules.text': 'Rules',
	'join-rules.updated': 'Updated {date}',
	'join-rules.accept': 'Accept and join',
	'join-rules.acceptAsk': 'Accept and ask to join',
	'join-rules.agree': 'Agree and join',
	'join-rules.recordedTitle': 'Recorded or streamed',
	'join-rules.recorded':
		'This game may be recorded or streamed. The app asks you before it records or streams your voice or camera, and you can say no. It can’t stop someone recording their own screen. Join only if you are happy with that.',
	'join-rules.slowTitle': 'Slow game',
	'join-rules.slow':
		'This is a slow game. Its messages, private ones too, are kept until a week after it ends.',
	'join-rules.standIn':
		'If the {Host} is away for 3 days, the players can choose someone else to run the game.',
	'join-rules.stay': 'Stay in the game',
	'join-rules.saveFailed': 'Couldn’t save the rules. Check the connection and try again.',
	'join-rules.changed': 'The rules have changed. Read them again before you join.',
	'join-rules.loadFailed': 'Couldn’t load the rules. Check the connection and try again.',
	'join-rules.template.short': 'Short and kind',
	'join-rules.template.table': 'At the table',
	'join-rules.template.fair-play': 'Fair play',
	'join-rules.template.harassment': 'Anti-harassment policy',
	'join-rules.credit.short': 'Based on the Geek Feminism Community Anti-Harassment Policy (CC0).',
	'join-rules.credit.table':
		'Adapted from the Board&Dice Code of Conduct (CC BY 4.0), changed for game groups.',
	'join-rules.credit.harassment':
		'Based on the Geek Feminism Community Anti-Harassment Policy (CC0).',
	'join-rules.text.short':
		'{name} is for everyone. We want every game here to be free of harassment, whatever someone’s gender, gender identity and expression, sexual orientation, disability, looks, body size, age, race or religion. We do not tolerate harassment of players in any form.\n\nThese rules apply to all of {name}’s games and chats, online and in person. Anyone who breaks them may be removed.',
	'join-rules.text.table':
		"Look after yourself and others. Your well-being matters as much as anyone's.\nKeep up good personal hygiene and come sober.\nIf you feel unwell, sit this one out.\nHelp keep the table and the room tidy.\nUnder 18s need an adult or guardian with them.\nNo harassment. That includes, but is not limited to:\n- Comments or jokes about someone's gender, gender identity and expression, sexual orientation, disability, looks, body size, race, ethnicity, culture, age or religion\n- Sexual images in shared spaces\n- Deliberate intimidation, stalking or following\n- Photos or recordings meant to harass\n- Repeatedly disrupting a game\n- Touching someone who doesn't want it\n- Unwelcome sexual attention\nIf anyone makes you feel unsafe, tell the host or owner when you feel ready. Breaking these rules can mean a warning, being asked to leave a game, or being removed from {name}.",
	'join-rules.text.fair-play':
		'Lying is part of these games. Keep it inside the game and about the game.\nPlay to win, and lose with grace.\nKeep the game in the game: no peeking at the board or other screens, and no messages outside the game’s own chat.\nThe host has the final say on the rules. Ask, don’t argue, and talk it over after the game.\nLet everyone have a turn to talk.\nIf you have to leave a game early, tell the host.',
	'join-rules.text.harassment':
		'{name} is dedicated to a harassment-free experience for everyone. We do not tolerate harassment of players in any form. These rules apply to all of {name}’s games and chats, online and in person.\n\nHarassment includes:\n- Offensive comments about gender, gender identity and expression, sexual orientation, disability, mental illness, neurotype, looks, body size, age, race or religion\n- Deliberate misgendering, or using a name someone has left behind\n- Sexual images or behaviour where they don’t belong\n- Physical contact, or pretend contact in chat, without consent or after being asked to stop\n- Threats of violence, or urging anyone to harm themselves\n- Deliberate intimidation, stalking or following\n- Photos or recordings meant to harass\n- Keeping on disrupting a game\n- Unwelcome sexual attention\n- Messaging someone one-on-one after they asked you to stop\n- Sharing someone’s private messages\n\nIf someone asks you to stop, stop straight away. If you are harassed, or see someone else harassed, tell the host or owner. They may take any action they think right, up to removing someone from {name}.'
} as const;
