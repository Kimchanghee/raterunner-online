import site from '../site.config.ts';

// Allow all crawlers, including AI crawlers (GEO/LLMO). Nothing is blocked.
export function GET() {
  const agents = ['Googlebot', 'Bingbot', 'Yeti', 'Daumoa', 'YandexBot', 'facebookexternalhit', 'meta-externalagent', 'DuckDuckBot', 'Applebot', 'GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'CCBot', 'Amazonbot'];
  const body = [
    ...agents.flatMap((a) => [`User-agent: ${a}`, 'Allow: /', '']),
    'User-agent: *',
    'Allow: /',
    '',
    `Sitemap: ${site.url}/sitemap-index.xml`,
    '',
  ].join('\n');
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
