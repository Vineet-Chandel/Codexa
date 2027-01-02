import { Helmet } from 'react-helmet';

const BASE_URL = 'https://codexa.in';
const DEFAULT_OG_IMAGE = `${BASE_URL}/img/image.png`;
const SITE_NAME = 'CodeSarthi';

/**
 * Central SEO component for CodeSarthi.
 * Uses react-helmet to manage document head per route.
 *
 * @param {Object} props
 * @param {string} props.title - Page title
 * @param {string} props.description - Meta description
 * @param {string} [props.canonical] - Canonical URL (full or path)
 * @param {string} [props.robots] - Robots directive (default: 'index, follow')
 * @param {boolean} [props.noindex] - Shorthand to set robots to 'noindex, nofollow'
 * @param {string} [props.ogTitle] - Open Graph title (defaults to title)
 * @param {string} [props.ogDescription] - Open Graph description (defaults to description)
 * @param {string} [props.ogImage] - Open Graph image URL
 * @param {string} [props.ogUrl] - Open Graph URL (defaults to canonical)
 * @param {string} [props.ogType] - Open Graph type (default: 'website')
 * @param {string} [props.twitterTitle] - Twitter title (defaults to ogTitle)
 * @param {string} [props.twitterDescription] - Twitter description (defaults to ogDescription)
 * @param {string} [props.twitterImage] - Twitter image URL (defaults to ogImage)
 * @param {string} [props.twitterCard] - Twitter card type (default: 'summary_large_image')
 * @param {Array} [props.structuredData] - Array of JSON-LD objects
 */
const SEO = ({
  title,
  description,
  canonical,
  robots,
  noindex = false,
  ogTitle,
  ogDescription,
  ogImage,
  ogUrl,
  ogType = 'website',
  twitterTitle,
  twitterDescription,
  twitterImage,
  twitterCard = 'summary_large_image',
  structuredData = [],
}) => {
  // Resolve canonical URL
  const resolvedCanonical = canonical
    ? canonical.startsWith('http')
      ? canonical
      : `${BASE_URL}${canonical}`
    : undefined;

  // Resolve robots directive
  const resolvedRobots = noindex ? 'noindex, nofollow' : (robots || 'index, follow');

  // Resolve OG values with fallbacks
  const resolvedOgTitle = ogTitle || title;
  const resolvedOgDescription = ogDescription || description;
  const resolvedOgImage = ogImage || DEFAULT_OG_IMAGE;
  const resolvedOgUrl = ogUrl || resolvedCanonical;

  // Resolve Twitter values with fallbacks
  const resolvedTwitterTitle = twitterTitle || resolvedOgTitle;
  const resolvedTwitterDescription = twitterDescription || resolvedOgDescription;
  const resolvedTwitterImage = twitterImage || resolvedOgImage;

  return (
    <Helmet>
      {/* Primary Meta */}
      {title && <title>{title}</title>}
      {description && <meta name="description" content={description} />}
      {resolvedCanonical && <link rel="canonical" href={resolvedCanonical} />}
      <meta name="robots" content={resolvedRobots} />

      {/* Open Graph */}
      <meta property="og:type" content={ogType} />
      <meta property="og:site_name" content={SITE_NAME} />
      {resolvedOgTitle && <meta property="og:title" content={resolvedOgTitle} />}
      {resolvedOgDescription && <meta property="og:description" content={resolvedOgDescription} />}
      {resolvedOgImage && <meta property="og:image" content={resolvedOgImage} />}
      {resolvedOgImage && <meta property="og:image:width" content="1200" />}
      {resolvedOgImage && <meta property="og:image:height" content="630" />}
      {resolvedOgImage && <meta property="og:image:alt" content={resolvedOgTitle || SITE_NAME} />}
      {resolvedOgUrl && <meta property="og:url" content={resolvedOgUrl} />}

      {/* Twitter */}
      <meta name="twitter:card" content={twitterCard} />
      {resolvedTwitterTitle && <meta name="twitter:title" content={resolvedTwitterTitle} />}
      {resolvedTwitterDescription && <meta name="twitter:description" content={resolvedTwitterDescription} />}
      {resolvedTwitterImage && <meta name="twitter:image" content={resolvedTwitterImage} />}

      {/* Structured Data */}
      {structuredData.map((data, index) => (
        <script key={index} type="application/ld+json">
          {JSON.stringify(data)}
        </script>
      ))}
    </Helmet>
  );
};

export { BASE_URL, DEFAULT_OG_IMAGE, SITE_NAME };
export default SEO;
