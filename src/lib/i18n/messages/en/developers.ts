/** The API page (features/developers). What it says of each call is `core/api-guide/`. */
export const developers = {
	'developers.title': 'API',
	'developers.version': 'Version {version}',
	'developers.versionPromise':
		'The version is part of every address. We can add calls and fields to version {version} at any time, but we won’t change or remove what’s there. A change like that gets a new version, at a new address.',
	'developers.calls': 'Calls',
	'developers.allCalls': 'All calls',
	'developers.start': 'Start here',
	'developers.group.open': 'No key needed',
	'developers.group.key': 'Your key',
	'developers.group.library': 'Library',
	'developers.group.workshop': 'Your Workshop items',
	'developers.makeKey': 'Make a key',
	'developers.makeKey.text':
		'A key lets an app, a script or an AI agent use your account, as far as you allow. You can revoke it at any time. The calls under No key needed work without one.',
	'developers.sendKey': 'Send it with each call',
	'developers.sendKey.text':
		'Put your key in this header. Never put it in an address, where it can end up in logs.',
	'developers.sendKey.where':
		'Make these calls from a script, an app or a server. A web page on another site can only ask for the open public games.',
	'developers.readAnswer': 'Read the answer',
	'developers.readAnswer.text':
		'Answers are JSON unless a call says otherwise. When a call is refused, its status and error say why.',
	'developers.needs': 'Needs',
	'developers.also': '{scope} adds {adds}.',
	'developers.needsNone': 'No key',
	'developers.needsAny': 'Any key',
	'developers.read': '{part}, Read',
	'developers.write': '{part}, Write',
	'developers.call': 'Call',
	'developers.answer': 'Answer',
	'developers.checksum': 'Working out the checksum',
	'developers.copy': 'Copy',
	'developers.download': 'Download'
} as const;
