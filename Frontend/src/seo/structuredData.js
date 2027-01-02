/**
 * Structured Data (JSON-LD) generators for CodeSarthi.
 * All schemas follow https://schema.org specifications.
 */

const BASE_URL = 'https://codexa.in';
const LOGO_URL = `${BASE_URL}/favicon/favicon-96x96.png`;

/**
 * Organization schema — represents CodeSarthi as an entity.
 */
export const organizationSchema = () => ({
  '@context': 'https://schema.org',
  '@type': 'Organization',
  '@id': `${BASE_URL}/#organization`,
  name: 'CodeSarthi',
  url: BASE_URL,
  logo: LOGO_URL,
  email: 'codexa.help@gmail.com',
  sameAs: [
    'https://github.com/Vineet-Chandel/Codexa',
    'https://www.instagram.com/codexa/',
    'https://x.com/codexa',
    'https://www.youtube.com/@Codexa-Social',
  ],
});

/**
 * WebSite schema — represents the CodeSarthi website.
 */
export const websiteSchema = () => ({
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  '@id': `${BASE_URL}/#website`,
  name: 'CodeSarthi',
  url: BASE_URL,
  publisher: {
    '@id': `${BASE_URL}/#organization`,
  },
});

/**
 * WebPage schema for a specific page.
 * @param {Object} options
 * @param {string} options.name - Page name
 * @param {string} options.description - Page description
 * @param {string} options.url - Full page URL
 */
export const webPageSchema = ({ name, description, url }) => ({
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  name,
  description,
  url,
  isPartOf: {
    '@id': `${BASE_URL}/#website`,
  },
  publisher: {
    '@id': `${BASE_URL}/#organization`,
  },
});

/**
 * SoftwareApplication schema for the CodeSarthi platform.
 */
export const softwareApplicationSchema = () => ({
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'CodeSarthi',
  applicationCategory: 'DeveloperApplication',
  operatingSystem: 'Web',
  url: BASE_URL,
  description:
    'AI-powered developer career platform with resume builder, mock interviews, project management, and team collaboration tools.',
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'INR',
  },
  publisher: {
    '@id': `${BASE_URL}/#organization`,
  },
});

/**
 * BreadcrumbList schema.
 * @param {Array<{name: string, url: string}>} items - Ordered breadcrumb items
 */
export const breadcrumbSchema = (items) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map((item, index) => ({
    '@type': 'ListItem',
    position: index + 1,
    name: item.name,
    item: item.url.startsWith('http') ? item.url : `${BASE_URL}${item.url}`,
  })),
});

/**
 * FAQPage schema.
 * @param {Array<{question: string, answer: string}>} faqs - Array of FAQ items
 */
export const faqPageSchema = (faqs) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: faqs.map((faq) => ({
    '@type': 'Question',
    name: faq.question,
    acceptedAnswer: {
      '@type': 'Answer',
      text: faq.answer,
    },
  })),
});

/**
 * Article schema.
 * @param {Object} options
 * @param {string} options.headline - Article headline
 * @param {string} options.description - Article description
 * @param {string} options.url - Article URL
 * @param {string} [options.datePublished] - ISO date string
 * @param {string} [options.dateModified] - ISO date string
 * @param {string} [options.image] - Article image URL
 */
export const articleSchema = ({ headline, description, url, datePublished, dateModified, image }) => ({
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline,
  description,
  url,
  ...(datePublished && { datePublished }),
  ...(dateModified && { dateModified }),
  ...(image && { image }),
  author: {
    '@id': `${BASE_URL}/#organization`,
  },
  publisher: {
    '@id': `${BASE_URL}/#organization`,
  },
});
