import { config } from '@n8n/node-cli/eslint';

export default [
	...config,
	{
		// Tests run in Node.js and are not published
		files: ['test/**'],
		rules: { '@n8n/community-nodes/no-restricted-imports': 'off' },
	},
];
