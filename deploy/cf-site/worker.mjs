/**
 * CyberDots Full Website + Public Static Registry Cloudflare Worker
 *
 * Serves on `https://cyberdots.lapplax.com` (with legacy alias `https://linggo.lapplax.com`):
 * 1. Showcase Website Static Assets (`env.ASSETS`: `/` + `/_next/*` + `/uploads/demo-samples/*`)
 * 2. Public Static Registry API (`/index.json`, `/registry.json`, `/llms.txt`, `/items/*.json`, `/healthz`)
 * 3. Cloudflare Workers-compatible Interactive Demo APIs (`/api/demo/*`, `/api/linggo/*`)
 */

import { handleApiRequest } from './lib/demo-api.mjs';
import {
  buildIndexPayload,
  buildItemPayload,
  buildLlmsTxt,
  corsHeaders,
  DEFAULT_BASE_URL,
  DEFAULT_REF,
  EDGE_CACHE_TTL_SECONDS,
  jsonResponse,
  loadRegistryAndTree,
  loadRegistryOnly,
  STALE_WHILE_REVALIDATE_SECONDS,
  textResponse,
} from './lib/registry-proxy.mjs';

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    const url = new URL(request.url);
    const pathname = url.pathname;
    const baseUrl = (env.BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, '');
    const ref = env.GITHUB_REF || DEFAULT_REF;

    if (pathname === '/healthz') {
      return jsonResponse({ ok: true, service: 'cyberdots', ref, website: true }, 200, 'no-store');
    }

    // Demo & LingGo interactive showcase API routes
    if (pathname.startsWith('/api/')) {
      return handleApiRequest(request, env);
    }

    // Static Registry routes
    const isRegistryRoute =
      pathname === '/index.json' ||
      pathname === '/registry.json' ||
      pathname === '/llms.txt' ||
      (pathname.startsWith('/items/') && pathname.endsWith('.json'));

    if (isRegistryRoute) {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return jsonResponse({ ok: false, error: 'Method Not Allowed' }, 405, 'no-store');
      }

      const cache = caches.default;
      const cacheKey = new Request(
        `${url.origin}${pathname}?v=${encodeURIComponent(ref)}`,
        { method: 'GET' }
      );
      const cached = await cache.match(cacheKey);
      if (cached) {
        return request.method === 'HEAD'
          ? new Response(null, { status: cached.status, headers: cached.headers })
          : cached;
      }

      try {
        if (env.ASSETS) {
          const staticAssetRes = await env.ASSETS.fetch(
            new Request(new URL(pathname, request.url), { method: 'GET' })
          );
          if (staticAssetRes.ok) {
            const headers = new Headers(corsHeaders());
            const staticCt = staticAssetRes.headers.get('content-type');
            if (staticCt) headers.set('content-type', staticCt);
            headers.set(
              'cache-control',
              `public, max-age=300, s-maxage=${EDGE_CACHE_TTL_SECONDS}, stale-while-revalidate=${STALE_WHILE_REVALIDATE_SECONDS}`
            );
            const staticOut = new Response(staticAssetRes.body, {
              status: staticAssetRes.status,
              headers,
            });
            ctx.waitUntil(cache.put(cacheKey, staticOut.clone()));
            return request.method === 'HEAD'
              ? new Response(null, { status: staticOut.status, headers: staticOut.headers })
              : staticOut;
          }
        }

        let response;
        if (pathname === '/registry.json' || pathname === '/llms.txt') {
          const { repo, registry } = await loadRegistryOnly(env);
          response =
            pathname === '/registry.json'
              ? jsonResponse(registry)
              : textResponse(buildLlmsTxt(registry, baseUrl, repo));
        } else {
          const { repo, ref: effectiveRef, registry, treePaths } = await loadRegistryAndTree(env);
          if (pathname === '/index.json') {
            response = jsonResponse(buildIndexPayload(registry, treePaths, baseUrl));
          } else {
            const rawId = decodeURIComponent(pathname.slice('/items/'.length, -'.json'.length));
            if (!rawId || rawId.includes('/') || !registry.items?.[rawId]) {
              return jsonResponse({ ok: false, error: `Registry item not found: ${rawId}` }, 404, 'no-store');
            }
            const itemPayload = await buildItemPayload(rawId, repo, effectiveRef, registry, treePaths);
            response = jsonResponse(itemPayload);
          }
        }

        if (response.ok) {
          ctx.waitUntil(cache.put(cacheKey, response.clone()));
        }
        return request.method === 'HEAD'
          ? new Response(null, { status: response.status, headers: response.headers })
          : response;
      } catch (err) {
        console.error(
          JSON.stringify({
            level: 'error',
            event: 'linggo_site_registry_error',
            pathname,
            message: err instanceof Error ? err.message : String(err),
          })
        );
        return jsonResponse(
          { ok: false, error: err instanceof Error ? err.message : 'Internal Registry Error' },
          502,
          'no-store'
        );
      }
    }

    // Serve the full Showcase Next.js static site (`/` + `/_next/*` + `/uploads/demo-samples/*`)
    const assetRes = await env.ASSETS.fetch(request);
    const contentType = assetRes.headers.get('content-type') || '';
    if (contentType.includes('text/html')) {
      const headers = new Headers(assetRes.headers);
      headers.set('cache-control', 'public, max-age=0, must-revalidate');
      headers.set('cdn-cache-control', 'public, s-maxage=300, stale-while-revalidate=86400');
      headers.delete('pragma');
      headers.delete('expires');
      return new Response(assetRes.body, {
        status: assetRes.status,
        statusText: assetRes.statusText,
        headers,
      });
    }
    return assetRes;
  },
};
