/** The API page (features/developers). What it says of each call is `core/api-guide/`. */
export const developers = {
	'developers.title': 'API',
	'developers.version': 'Version {version}',
	'developers.versionNote':
		'Version {version} isn’t final yet, so calls can still change. The Changelog says when they do.',
	'developers.calls': 'Calls',
	'developers.allCalls': 'All calls',
	'developers.start': 'Start here',
	'developers.group.open': 'No key needed',
	'developers.group.key': 'Your key',
	'developers.group.scheduled': 'Scheduled games',
	'developers.group.friends': 'Friends and groups',
	'developers.group.history': 'Game history',
	'developers.group.profile': 'Profile and settings',
	'developers.group.library': 'Library',
	'developers.group.workshop': 'Your Workshop items',
	'developers.group.admin': 'Admin',
	'developers.makeKey': 'Make a key',
	'developers.makeKey.text':
		'A key lets an app, a script or an AI agent do what you allow with your account.',
	'developers.sendKey': 'Send it with each call',
	'developers.sendKey.text':
		'Put your key in this header. Never put it in an address, where it can end up in logs.',
	'developers.sendKey.where':
		'Call from a script, an app or a server. Another site’s page can only ask for open public games.',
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
