/** What a new laurel starts from, so there is something to change: one of each kind of layer. */
export const START_LAUREL = {
	layers: [
		{ kind: 'band', params: { radius: 38.5, width: 3 } },
		{
			kind: 'ring',
			shape: 'leaf',
			params: {
				count: 12,
				radius: 43,
				size: 12,
				grow: 0.7,
				turn: 300,
				from: 20,
				length: 140,
				mirror: true
			}
		},
		{ kind: 'piece', shape: 'crown', params: { radius: 40.5, size: 18 } }
	]
};
