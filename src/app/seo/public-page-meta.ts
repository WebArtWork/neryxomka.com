import publicPages from '../../data/seo/public-pages.json';
import { companyProfile } from '../features/company/company.data';

interface PublicPage {
	title: string;
	description: string;
	index?: boolean;
}

export function publicPageMeta(key: keyof typeof publicPages) {
	const { title, description, index }: PublicPage = publicPages[key];
	return {
		title,
		description,
		image: `${companyProfile.siteUrl}/seo/${key}.jpg`,
		...(index === false ? { index } : {}),
	};
}
