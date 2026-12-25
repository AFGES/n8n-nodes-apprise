import { expect, test } from 'vite-plus/test';
import { interpretResponse, parseDestinations } from '../nodes/Apprise/notify';

const FREE = 'freemobile://12345678@SECRETKEY';
const CHAT = 'gchat://space/key/TOKEN';

test('splits on commas, spaces and newlines', () => {
	const expected = [
		{ url: FREE, label: '#1 (freemobile)' },
		{ url: CHAT, label: '#2 (gchat)' },
	];
	for (const sep of [',', ', ', ' ', '\n']) {
		expect(parseDestinations(FREE + sep + CHAT)).toEqual(expected);
	}
});

test.each(['', '  ', ' , '])('refuses an empty list (%j)', (raw) => {
	expect(() => parseDestinations(raw)).toThrow('No destination URL in the credential');
});

test('refuses an entry without a scheme, without quoting it', () => {
	expect(() => parseDestinations(`${FREE}, SECRETKEY`)).toThrow(
		/^Destination #2 is not an Apprise URL/,
	);
	expect(() => parseDestinations(`${FREE}, SECRETKEY`)).not.toThrow(/SECRETKEY/);
});

test('200 JSON is a success', () => {
	expect(interpretResponse(200, { error: null, details: [] })).toEqual({ ok: true });
});

test('200 HTML is a failure', () => {
	expect(interpretResponse(200, '<html>login</html>')).toEqual({
		ok: false,
		reason: 'The server did not answer in JSON: check the server URL',
	});
});

test('424 gives the warnings of apprise-api, not its INFO lines', () => {
	const body = {
		error: 'One or more notifications could not be sent',
		details: [
			['INFO', '2026-12-25 01:18:11,355', 'Notifying 1 service(s).'],
			[
				'WARNING',
				'2026-12-25 01:18:11,360',
				'A Connection error occurred sending Free Mobile notification.',
			],
		],
	};
	expect(interpretResponse(424, body)).toEqual({
		ok: false,
		reason: 'A Connection error occurred sending Free Mobile notification.',
	});
});

test('400 for a refused URL says what to check', () => {
	const response = { error: 'There was no valid URLs provided to notify' };
	expect(interpretResponse(400, response)).toEqual({
		ok: false,
		reason: 'Invalid URL, or service not allowed by the Apprise server',
	});
});

test('another error keeps the message of apprise-api', () => {
	expect(interpretResponse(400, { error: 'Payload lacks minimum requirements' })).toEqual({
		ok: false,
		reason: 'Payload lacks minimum requirements',
	});
});

test('other statuses give the code', () => {
	expect(interpretResponse(502, '')).toEqual({ ok: false, reason: 'Apprise answered HTTP 502' });
});

test('splits on a semicolon before a URL, as Apprise does', () => {
	expect(parseDestinations(`${FREE};${CHAT}`).map(({ url }) => url)).toEqual([FREE, CHAT]);
	expect(parseDestinations('gchat://space/key/a;b')).toHaveLength(1);
});
