import type { MetadataRoute } from 'next';
import { fetchFeed } from '@/lib/api';
import type { Post } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${siteUrl}/`, lastModified: now, changeFrequency: 'daily', priority: 1.0 },
    { url: `${siteUrl}/articles`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${siteUrl}/dev-logs`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${siteUrl}/tutorials`, lastModified: now, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${siteUrl}/random`, lastModified: now, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${siteUrl}/privacy`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
  ];

  try {
    const { featured, stories } = await fetchFeed(undefined, { limit: 50 });
    const posts = [featured, ...stories].filter((p): p is Post => Boolean(p));
    const dynamicRoutes: MetadataRoute.Sitemap = posts
      .filter((p) => p.slug && p.category !== 'confession')
      .map((p) => {
        const space =
          p.category === 'dev-log'
            ? 'dev-logs'
            : p.category === 'tutorial'
            ? 'tutorials'
            : 'articles';
        return {
          url: `${siteUrl}/${space}/${p.slug}`,
          lastModified: now,
          changeFrequency: 'weekly' as const,
          priority: 0.8,
        };
      });

    return [...staticRoutes, ...dynamicRoutes];
  } catch {
    return staticRoutes;
  }
}
