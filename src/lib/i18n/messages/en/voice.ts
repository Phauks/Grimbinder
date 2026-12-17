/**
 * The call in online play (src/lib/features/voice). Moderation: the Storyteller mutes, turns off
 * a camera or takes someone out of the call, and players report a camera to the Storyteller
 * only (Trevor, 2026-12-17: mockups OK'd, "Storyteller only" for reports).
 */
export const voice = {
	// The call bar and camera tiles in a game (Trevor, 2026-12-17: "i meant actual in-game";
	// the tiles beside the board as mocked, picked "Build as mocked").
	'voice.call.title': 'Call',
	'voice.call.on': 'Voice and video',
	'voice.call.town': 'Town',
	'voice.call.storyteller': 'Storyteller',
	'voice.call.withStoryteller': 'With the Storyteller',
	'voice.call.here': { one: '{count} here', other: '{count} here' },
	'voice.call.you': '{name} (You)',
	'voice.call.youAlone': 'You',
	'voice.call.views': 'Where faces show',
	'voice.call.view.seats': 'On the seats',
	'voice.call.view.beside': 'Beside the board',
	'voice.call.micOff': 'Turn microphone off',
	'voice.call.micOn': 'Turn microphone on',
	'voice.call.cameraOff': 'Turn camera off',
	'voice.call.cameraOn': 'Turn camera on',
	'voice.call.notIn': 'Not in the call',
	'voice.call.spotlight': 'Show {name} big',
	'voice.call.spotlit': 'Showing {name} big',
	'voice.call.backToSmall': 'Back to small',
	// The call's upkeep (CallHealth): devices, Mirror my camera, the microphone check.
	'voice.health.mic': 'Microphone',
	'voice.health.camera': 'Camera',
	'voice.health.mirror': 'Mirror my camera',
	'voice.health.check': 'Check microphone',
	'voice.health.level': 'Microphone level',
	'voice.health.reconnecting': 'Reconnecting to the call.',
	'voice.health.hear': 'Tap to hear the others',
	'voice.moderation.menu': '{name} in the call',
	'voice.moderation.mute': 'Mute',
	'voice.moderation.unmute': 'Unmute',
	'voice.moderation.cameraOff': 'Turn off camera',
	'voice.moderation.cameraOn': 'Turn camera back on',
	'voice.moderation.remove': 'Take out of the call',
	'voice.moderation.letBack': 'Let back in',
	'voice.moderation.letBackNamed': 'Let {name} back in',
	'voice.moderation.out': 'Out of the call',
	'voice.moderation.muted': 'Muted',
	'voice.moderation.cameraIsOff': 'Camera off',
	'voice.moderation.removed': 'The Storyteller took you out of the call',
	'voice.notice.muted': 'The Storyteller muted you',
	'voice.notice.unmuted': 'The Storyteller unmuted you',
	'voice.notice.cameraOff': 'The Storyteller turned off your camera',
	'voice.notice.cameraOn': 'The Storyteller let your camera back on',
	'voice.report.button': "Report {name}'s camera",
	'voice.report.done': "You reported {name}'s camera",
	'voice.report.ask': 'Report this camera?',
	'voice.report.explain':
		'The Storyteller sees the camera and decides whether it stays on. They are never told who reported it.',
	'voice.report.title': 'Reported camera',
	'voice.report.list': 'Reported cameras',
	'voice.report.count': {
		one: 'Reported by {count} player',
		other: 'Reported by {count} players'
	},
	'voice.report.camera': "{name}'s camera now",
	'voice.report.allow': 'Let it stand',
	'voice.report.turnOff': 'Turn off camera'
} as const;
