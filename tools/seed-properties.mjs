// Writes src/data/property/property.json into the `properties` collection of the Neryxomka Firebase
// (neryxomka-app), one document per property, the document id being the property's _id. Existing documents
// are overwritten. Uses the Firebase CLI login of whoever runs it (`firebase login`), no service key:
//
//   node tools/seed-properties.mjs            write
//   node tools/seed-properties.mjs --dry-run  only print what would be written
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const PROJECT = 'neryxomka-app';
const COLLECTION = 'properties';
const dryRun = process.argv.includes('--dry-run');

const properties = JSON.parse(readFileSync(new URL('../src/data/property/property.json', import.meta.url), 'utf8'));

/** A JSON value as a Firestore REST value. */
function value(v) {
	if (v === null || v === undefined) return { nullValue: null };
	if (Array.isArray(v)) return { arrayValue: { values: v.map(value) } };
	if (typeof v === 'boolean') return { booleanValue: v };
	if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
	if (typeof v === 'string') return { stringValue: v };
	return { mapValue: { fields: fields(v) } };
}

function fields(object) {
	return Object.fromEntries(Object.entries(object).map(([k, v]) => [k, value(v)]));
}

async function accessToken() {
	const root = execSync('npm root -g').toString().trim();
	const require = createRequire(join(root, 'firebase-tools', 'package.json'));
	const { configstore } = require('./lib/configstore.js');
	const auth = require('./lib/auth.js');
	const tokens = configstore.get('tokens');
	if (!tokens?.refresh_token) throw new Error('Run `firebase login` first.');
	const result = await auth.getAccessToken(tokens.refresh_token, []);
	return result.access_token;
}

const token = dryRun ? '' : await accessToken();

for (const property of properties) {
	const { _id, ...data } = property;
	const url = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/${COLLECTION}/${encodeURIComponent(_id)}`;
	if (dryRun) {
		console.log('would write', `${COLLECTION}/${_id}`, `${data.address}, ${data.city}`);
		continue;
	}
	const response = await fetch(url, {
		method: 'PATCH',
		headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
		body: JSON.stringify({ fields: fields(data) }),
	});
	if (!response.ok) throw new Error(`${_id}: ${response.status} ${await response.text()}`);
	console.log('wrote', `${COLLECTION}/${_id}`);
}
console.log(`${properties.length} properties ${dryRun ? 'checked' : 'written'} (${PROJECT})`);
