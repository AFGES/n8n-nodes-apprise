import type { ICredentialsDecrypted, ICredentialTestFunctions } from 'n8n-workflow';
import { expect, test, vi } from 'vite-plus/test';
import { Apprise } from '../nodes/Apprise/Apprise.node';

const FREE = 'freemobile://12345678@SECRETKEY';

function check(request: ReturnType<typeof vi.fn>, urls = FREE) {
	const credential = { data: { baseUrl: 'http://apprise:8000/', urls } };
	return new Apprise().methods.credentialTest.appriseApiTest.call(
		{ helpers: { request } } as unknown as ICredentialTestFunctions,
		credential as unknown as ICredentialsDecrypted,
	);
}

test('accepts a stateless Apprise server and sends nothing', async () => {
	const request = vi
		.fn()
		.mockResolvedValue({ statusCode: 200, body: '{"stateless_enabled": true}' });
	expect(await check(request)).toEqual({
		status: 'OK',
		message: 'Apprise server reachable (destinations are not tested)',
	});
	expect(request).toHaveBeenCalledTimes(1);
	expect(request.mock.calls[0]?.[0]).toMatchObject({
		method: 'GET',
		uri: 'http://apprise:8000/status',
	});
});

test.each([
	['a login page', { statusCode: 200, body: '<html>login</html>' }],
	['a server without stateless mode', { statusCode: 200, body: '{"stateless_enabled": false}' }],
	['an HTTP error', { statusCode: 502, body: '' }],
])('refuses %s', async (_case, response) => {
	expect((await check(vi.fn().mockResolvedValue(response))).status).toBe('Error');
});

test('refuses a malformed destination', async () => {
	const result = await check(vi.fn(), 'SECRETKEY');
	expect(result.status).toBe('Error');
	expect(result.message).toMatch(/^Destination #1 is not an Apprise URL/);
});

test('reports an unreachable server', async () => {
	expect(await check(vi.fn().mockRejectedValue(new Error('ECONNREFUSED')))).toEqual({
		status: 'Error',
		message: 'ECONNREFUSED',
	});
});
