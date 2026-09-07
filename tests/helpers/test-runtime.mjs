import { Miniflare, convertV4MiniflareOptions } from 'miniflare';

// The updated Cloudflare toolchain provides a v4 option converter for Miniflare 5.
// Keep our isolated D1/R2 fixtures and loopback configuration unchanged.
export function createTestRuntime(options) {
  return new Miniflare(convertV4MiniflareOptions(options));
}
