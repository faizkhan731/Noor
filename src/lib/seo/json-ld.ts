import { siteConfig } from '@/config/site';

/**
 * Structured data builders.
 *
 * Rendered via a <script type="application/ld+json"> tag. The payload is
 * serialised with a `<` escape so a stray character in user-supplied text (a
 * scholar's bio, a review) cannot close the script tag and inject markup —
 * dangerouslySetInnerHTML with unescaped JSON is a real XSS vector.
 */
export function jsonLdScript(data: object): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export function organizationLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: siteConfig.name,
    url: siteConfig.url,
    description: siteConfig.description,
    contactPoint: {
      '@type': 'ContactPoint',
      email: siteConfig.contactEmail,
      contactType: 'customer support',
    },
  };
}

export function websiteLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: siteConfig.name,
    url: siteConfig.url,
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${siteConfig.url}/scholars?city={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

export function faqPageLd(faqs: { question: string; answer: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: { '@type': 'Answer', text: f.answer },
    })),
  };
}

/**
 * A service offered in a place — the city×category pages.
 *
 * Emitted only for a category that really is a service (`Qur’an teaching`,
 * `Tarawih`). A religious *title* is a credential a person holds, not a service,
 * and marking one up as `Service` would be a lie told to a crawler.
 *
 * No `offers` / `priceRange`: rates are per scholar and per engagement here, and a
 * single number would misrepresent every one of them.
 */
export function serviceLd({
  name,
  description,
  cityName,
  regionName,
  url,
}: {
  name: string;
  description: string;
  cityName: string;
  regionName?: string | null;
  url: string;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name,
    description,
    serviceType: name,
    url: `${siteConfig.url}${url}`,
    provider: {
      '@type': 'Organization',
      name: siteConfig.name,
      url: siteConfig.url,
    },
    areaServed: {
      '@type': 'City',
      name: cityName,
      ...(regionName ? { containedInPlace: { '@type': 'State', name: regionName } } : {}),
    },
  };
}

export function breadcrumbLd(items: { name: string; url: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: `${siteConfig.url}${item.url}`,
    })),
  };
}
