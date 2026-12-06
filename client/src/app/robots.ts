import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/+$/, '');

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/articles', '/dev-logs', '/tutorials', '/profile', '/privacy'],
        disallow: [
          '/api/',
          '/admin',
          '/dashboard',
          '/settings',
          '/preferences',
          '/studio',
          '/login',
          '/register',
          '/reset-password',
          '/confessions',
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
