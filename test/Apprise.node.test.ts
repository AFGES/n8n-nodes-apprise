import { inspect } from 'node:util';
import type { IExecuteFunctions, INodeExecutionData } from 'n8n-workflow';
import { expect, test, vi } from 'vite-plus/test';
import { Apprise } from '../nodes/Apprise/Apprise.node';

const FREE = 'freemobile://12345678@SECRETKEY';
const CHAT = 'gchat://space/key/TOKEN';
const DELIVERED = { statusCode: 200, body: { error: null, details: [] } };
const REFUSED = { statusCode: 400, body: { error: 'There was no valid URLs provided to notify' } };
const REFUSED_REASON = 'Invalid URL, or service not allowed by the Apprise server';

type Options = {
	urls?: string;
	baseUrl?: string;
	bodies?: unknown[];
	title?: unknown;
	continueOnFail?: boolean;
};

function run(httpRequest: ReturnType<typeof vi.fn>, options: Options = {}) {
	const bodies = options.bodies ?? ['Backup failed'];
	const context = {
		getInputData: () => bodies.map(() => ({ json: {} })),
		getCredentials: async () => ({
			baseUrl: options.baseUrl ?? 'http://apprise:8000',
			urls: options.urls ?? `${FREE}, ${CHAT}`,
		}),
		getNodeParameter: (name: string, itemIndex: number) =>
			({
				title: 'title' in options ? options.title : 'n8n',
				body: bodies[itemIndex],
				type: 'warning',
				format: 'text',
			})[name],
		getNode: () => ({ name: 'Apprise', type: 'apprise', typeVersion: 1 }),
		continueOnFail: () => options.continueOnFail ?? false,
		helpers: { httpRequest },
	};
	return new Apprise().execute.call(context as unknown as IExecuteFunctions);
}

async function failure(promise: Promise<INodeExecutionData[][]>): Promise<Error> {
	try {
		await promise;
	} catch (error) {
		return error as Error;
	}
	throw new Error('expected a failure');
}

test('sends one request per destination', async () => {
	const httpRequest = vi.fn().mockResolvedValue(DELIVERED);
	const output = await run(httpRequest);
	expect(httpRequest).toHaveBeenCalledTimes(2);
	expect(httpRequest.mock.calls[0]?.[0]).toEqual({
		method: 'POST',
		url: 'http://apprise:8000/notify/',
		headers: { Accept: 'application/json' },
		body: { urls: FREE, title: 'n8n', body: 'Backup failed', type: 'warning', format: 'text' },
		json: true,
		returnFullResponse: true,
		ignoreHttpStatusErrors: true,
		timeout: 60000,
	});
	expect(httpRequest.mock.calls[1]?.[0].body.urls).toBe(CHAT);
	expect(output).toEqual([
		[
			{
				json: {
					success: true,
					destinations: [
						{ destination: '#1 (freemobile)', success: true },
						{ destination: '#2 (gchat)', success: true },
					],
				},
				pairedItem: { item: 0 },
			},
		],
	]);
});

test('accepts a server URL with a trailing slash', async () => {
	const httpRequest = vi.fn().mockResolvedValue(DELIVERED);
	await run(httpRequest, { baseUrl: 'http://apprise:8000/' });
	expect(httpRequest.mock.calls[0]?.[0].url).toBe('http://apprise:8000/notify/');
});

test('tries every destination, then fails and names the bad one', async () => {
	const httpRequest = vi.fn().mockResolvedValueOnce(REFUSED).mockResolvedValueOnce(DELIVERED);
	const error = await failure(run(httpRequest));
	expect(httpRequest).toHaveBeenCalledTimes(2);
	expect(error.name).toBe('NodeOperationError');
	expect(error.message).toBe(`1 of 2 destinations failed: #1 (freemobile): ${REFUSED_REASON}`);
});

test('a transport error does not leak the destination URL', async () => {
	const cause = Object.assign(new Error(`connect ECONNREFUSED ${FREE}`), {
		config: { data: FREE },
	});
	const error = await failure(run(vi.fn().mockRejectedValue(cause), { urls: FREE }));
	expect(error.message).toContain('refused the connection'); // n8n's wording of ECONNREFUSED
	expect(inspect(error, { depth: 10 })).not.toContain('SECRETKEY');
});

test('continue on fail keeps the other items and their pairing', async () => {
	const httpRequest = vi.fn().mockResolvedValueOnce(REFUSED).mockResolvedValueOnce(DELIVERED);
	const output = await run(httpRequest, {
		urls: FREE,
		bodies: ['one', 'two'],
		continueOnFail: true,
	});
	expect(output).toEqual([
		[
			{
				json: {
					// Only these keys: with any other, n8n sends the item to the success branch of its error output
					error: `1 of 1 destinations failed: #1 (freemobile): ${REFUSED_REASON}`,
					details: [{ destination: '#1 (freemobile)', success: false, error: REFUSED_REASON }],
				},
				pairedItem: { item: 0 },
			},
			{
				json: {
					success: true,
					destinations: [{ destination: '#1 (freemobile)', success: true }],
				},
				pairedItem: { item: 1 },
			},
		],
	]);
});

test.each([
	['a blank body', { bodies: [' '] }, 'Body is empty'],
	['a null body', { bodies: [null] }, 'Body is empty'],
	['no destination', { urls: ' ' }, 'No destination URL in the credential'],
])('refuses %s without a request', async (_case, options, message) => {
	const httpRequest = vi.fn();
	const error = await failure(run(httpRequest, options));
	expect(error.message).toBe(message);
	expect(httpRequest).not.toHaveBeenCalled();
});

test('sends a null title as empty and a number as text', async () => {
	const httpRequest = vi.fn().mockResolvedValue(DELIVERED);
	await run(httpRequest, { title: null, bodies: [42] });
	expect(httpRequest.mock.calls[0]?.[0].body).toMatchObject({ title: '', body: '42' });
});

test('sends an object as JSON', async () => {
	const httpRequest = vi.fn().mockResolvedValue(DELIVERED);
	await run(httpRequest, { bodies: [{ disk: 'full' }] });
	expect(httpRequest.mock.calls[0]?.[0].body.body).toBe('{"disk":"full"}');
});
