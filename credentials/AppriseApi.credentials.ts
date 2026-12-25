import type { ICredentialType, INodeProperties, Icon } from 'n8n-workflow';

export class AppriseApi implements ICredentialType {
	name = 'appriseApi';
	displayName = 'Apprise API';
	icon: Icon = {
		light: 'file:../nodes/Apprise/apprise.svg',
		dark: 'file:../nodes/Apprise/apprise.dark.svg',
	};
	documentationUrl = 'https://github.com/AFGES/n8n-nodes-apprise?tab=readme-ov-file#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'Server URL',
			name: 'baseUrl',
			type: 'string',
			default: 'http://apprise:8000',
			required: true,
			description: 'URL of the Apprise API server, without /notify',
		},
		{
			displayName: 'Destination URLs',
			name: 'urls',
			type: 'string',
			typeOptions: {
				password: true,
			},
			default: '',
			required: true,
			description:
				'One or more Apprise URLs separated by commas or spaces, e.g. freemobile://user@key. Write a comma inside a URL as %2C.',
		},
	];

	// No declarative `test`: tested by Apprise.node.ts methods.credentialTest, which sends nothing
}
