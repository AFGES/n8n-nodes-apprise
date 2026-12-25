import {
	NodeConnectionTypes,
	NodeOperationError,
	OperationalError,
	type ICredentialsDecrypted,
	type ICredentialTestFunctions,
	type IDataObject,
	type IExecuteFunctions,
	type INodeCredentialTestResult,
	type INodeExecutionData,
	type INodeType,
	type INodeTypeDescription,
	UserError,
} from 'n8n-workflow';
import { type Destination, interpretResponse, parseDestinations, type SendResult } from './notify';

type Credentials = { baseUrl?: string; urls?: string };
type Message = { title: string; body: string; type: string; format: string };

const serverUrl = (credentials: Credentials) => (credentials.baseUrl ?? '').replace(/\/+$/, '');
// An expression can give a number, null or an object: apprise-api only takes strings
const text = (value: unknown) =>
	typeof value === 'string' ? value : value == null ? '' : JSON.stringify(value);

async function send(
	context: IExecuteFunctions,
	baseUrl: string,
	{ url }: Destination,
	message: Message,
): Promise<SendResult> {
	try {
		const response = await context.helpers.httpRequest({
			method: 'POST',
			url: `${baseUrl}/notify/`,
			headers: { Accept: 'application/json' },
			body: { urls: url, ...message },
			json: true,
			returnFullResponse: true,
			ignoreHttpStatusErrors: true,
			timeout: 60000,
		});
		return interpretResponse(response.statusCode, response.body);
	} catch (error) {
		// Message only, redacted: the error object carries the request body, so the destination's secret
		return { ok: false, reason: (error as Error).message.split(url).join('[destination]') };
	}
}

export class Apprise implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Apprise',
		name: 'apprise',
		icon: { light: 'file:apprise.svg', dark: 'file:apprise.dark.svg' },
		group: ['output'],
		version: 1,
		subtitle: '={{$parameter["title"]}}',
		description: 'Send a notification (SMS, chat...) through an Apprise API server',
		defaults: {
			name: 'Apprise',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'appriseApi', required: true, testedBy: 'appriseApiTest' }],
		properties: [
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Send',
						value: 'send',
						action: 'Send a notification',
						description: 'Send a message to every destination of the credential',
					},
				],
				default: 'send',
			},
			{
				displayName: 'Title',
				name: 'title',
				type: 'string',
				default: '',
			},
			{
				displayName: 'Body',
				name: 'body',
				type: 'string',
				typeOptions: {
					rows: 4,
				},
				default: '',
				required: true,
			},
			{
				displayName: 'Type',
				name: 'type',
				type: 'options',
				options: [
					{ name: 'Failure', value: 'failure' },
					{ name: 'Info', value: 'info' },
					{ name: 'Success', value: 'success' },
					{ name: 'Warning', value: 'warning' },
				],
				default: 'info',
				description: 'Some services show it as a color or an icon',
			},
			{
				displayName: 'Format',
				name: 'format',
				type: 'options',
				options: [
					{ name: 'HTML', value: 'html' },
					{ name: 'Markdown', value: 'markdown' },
					{ name: 'Text', value: 'text' },
				],
				default: 'text',
				description: 'Format of the body. Apprise converts it to what each service accepts.',
			},
		],
	};

	methods = {
		credentialTest: {
			async appriseApiTest(
				this: ICredentialTestFunctions,
				credential: ICredentialsDecrypted,
			): Promise<INodeCredentialTestResult> {
				const credentials = (credential.data ?? {}) as Credentials;
				try {
					parseDestinations(credentials.urls ?? '');
					// ICredentialTestFunctions exposes no other HTTP helper than `request` (n8n-workflow 2.x)
					// eslint-disable-next-line @n8n/community-nodes/no-deprecated-workflow-functions
					const response = await this.helpers.request({
						method: 'GET',
						uri: `${serverUrl(credentials)}/status`,
						headers: { Accept: 'application/json' },
						resolveWithFullResponse: true,
						simple: false,
					});
					if (Number(response.statusCode) !== 200) {
						return { status: 'Error', message: `The server answered HTTP ${response.statusCode}` };
					}
					if (!/"stateless_enabled":\s*true/.test(String(response.body))) {
						return {
							status: 'Error',
							message: 'Not an Apprise API server with stateless mode: check the server URL',
						};
					}
				} catch (error) {
					return { status: 'Error', message: (error as Error).message };
				}
				return {
					status: 'OK',
					message: 'Apprise server reachable (destinations are not tested)',
				};
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const output: INodeExecutionData[] = [];

		for (let itemIndex = 0; itemIndex < this.getInputData().length; itemIndex++) {
			const destinations: IDataObject[] = [];
			try {
				const credentials = await this.getCredentials<Credentials>('appriseApi', itemIndex);
				const targets = parseDestinations(credentials.urls ?? '');
				const message: Message = {
					title: text(this.getNodeParameter('title', itemIndex)),
					body: text(this.getNodeParameter('body', itemIndex)),
					type: this.getNodeParameter('type', itemIndex) as string,
					format: this.getNodeParameter('format', itemIndex) as string,
				};
				if (message.body.trim() === '') throw new UserError('Body is empty');

				// One request per destination: apprise-api drops an invalid URL without a word when another is valid
				const failures: string[] = [];
				for (const target of targets) {
					const result = await send(this, serverUrl(credentials), target, message);
					if (result.ok) {
						destinations.push({ destination: target.label, success: true });
					} else {
						destinations.push({ destination: target.label, success: false, error: result.reason });
						failures.push(`${target.label}: ${result.reason}`);
					}
				}
				if (failures.length > 0) {
					throw new OperationalError(
						`${failures.length} of ${targets.length} destinations failed: ${failures.join('; ')}`,
					);
				}
				output.push({ json: { success: true, destinations }, pairedItem: { item: itemIndex } });
			} catch (error) {
				const { message } = error as Error;
				if (!this.continueOnFail()) {
					throw new NodeOperationError(this.getNode(), message, { itemIndex });
				}
				output.push({
					// Only these keys: with any other, n8n sends the item to the success branch of its error output
					json: { error: message, details: destinations },
					pairedItem: { item: itemIndex },
				});
			}
		}

		return [output];
	}
}
