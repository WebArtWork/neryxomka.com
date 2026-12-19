import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const outputDir = path.join(rootDir, 'dist/app/browser');
const siteUrl = 'https://' + (await readFile(path.join(rootDir, 'CNAME'), 'utf8')).trim().replace(/\/$/, '');
const publicPages = await readJson('seo/public-pages.json');
const shell = await readFile(path.join(outputDir, 'index.html'), 'utf8');

// A copy of the SPA shell lets crawlers read the page's share image without
// running Angular. Emit known public demo entities only; account, editing and
// admin pages continue to use the normal SPA fallback.
const properties = (await readJson('property/property.json')).filter((property) => property.visibility === 'public');
const propertyIds = new Set(properties.map((property) => property._id));
const entities = {
	property: properties,
	listing: (await readJson('listing/listing.json')).filter((listing) =>
		listing.status === 'active' && propertyIds.has(listing.propertyId)),
	records: (await readJson('record/record.json')).filter((record) =>
		['public', 'public-summary-private-details'].includes(record.visibility) && propertyIds.has(record.propertyId)),
	complex: await readJson('complex/complex.json'),
	developer: await readJson('developer/developer.json'),
	agency: await readJson('agency/agency.json'),
	agent: await readJson('agent/agent.json'),
	// Client routes are public in the demo, but profiles have no visibility flag.
	// Publish generic preview metadata separately from search discovery below.
	client: await readJson('user/user.json'),
};

const indexedRoutes = [];
const previewRoutes = [];
for (const [key, page] of Object.entries(publicPages)) {
	if (page.index === false && key !== 'client') continue;
	const routes = page.route.includes(':id')
		? (entities[key] ?? []).map((entity) => page.route.replace(':id', encodeURIComponent(entity._id)))
		: [page.route];
	for (const route of routes) {
		const directory = path.join(outputDir, route);
		await mkdir(directory, { recursive: true });
		await writeFile(path.join(directory, 'index.html'), renderShell(route, key, page));
		previewRoutes.push(route);
		if (page.index !== false) indexedRoutes.push(route);
	}
}

await Promise.all([
	writeFile(path.join(outputDir, 'sitemap.xml'), buildSitemap()),
	writeFile(path.join(outputDir, 'robots.txt'), buildRobots()),
]);

function renderShell(route, key, page) {
	const url = siteUrl + '/' + route;
	const title = route ? page.title + ' | Neryxomka' : page.title;
	const image = siteUrl + '/seo/' + key + '.jpg';
	const metadata = shell
		.replace(/<title>.*?<\/title>/s, '<title>' + escapeXml(title) + '</title>')
		.replace(/(<link\s+rel="canonical"\s+href=")[^"]*(")/, '$1' + escapeXml(url) + '$2')
		.replace(/(<meta\s+(?:name|property|itemprop)="(?:twitter:title|og:title|name)"\s+content=")[^"]*(")/g, '$1' + escapeXml(title) + '$2')
		.replace(/(<meta\s+(?:name|property|itemprop)="(?:description|twitter:description|og:description)"\s+content=")[^"]*(")/g, '$1' + escapeXml(page.description) + '$2')
		.replace(/(<meta\s+property="og:url"\s+content=")[^"]*(")/, '$1' + escapeXml(url) + '$2')
		.replace(/(<meta\s+(?:name|property|itemprop)="(?:image|twitter:image(?::src)?|og:image)"\s+content=")[^"]*(")/g, '$1' + escapeXml(image) + '$2');
	return page.index === false ? metadata.replace('</head>', '<meta name="robots" content="noindex, follow"></head>') : metadata;
}

function buildSitemap() {
	return '<?xml version="1.0" encoding="UTF-8"?>\n'
		+ '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
		+ indexedRoutes.map((route) => '\t<url><loc>' + escapeXml(siteUrl + '/' + route) + '</loc></url>').join('\n')
		+ '\n</urlset>\n';
}

function buildRobots() {
	return [
		'User-agent: *',
		...previewRoutes.flatMap((route) => ['Allow: /' + route + '$', ...(route ? ['Allow: /' + route + '/$'] : [])]),
		'Allow: /seo/',
		'Allow: /*.js$',
		'Allow: /*.css$',
		'Allow: /*.png$',
		'Allow: /*.jpg$',
		'Allow: /*.webp$',
		'Allow: /*.svg$',
		'Allow: /fonts/',
		'Allow: /i18n/',
		'Allow: /assets/',
		'Allow: /media/',
		'Disallow: /',
		'',
		'Sitemap: ' + siteUrl + '/sitemap.xml',
		'',
	].join('\n');
}

async function readJson(relativePath) {
	return JSON.parse(await readFile(path.join(rootDir, 'src/data', relativePath), 'utf8'));
}

function escapeXml(value) {
	return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;').replaceAll("'", '&apos;');
}
