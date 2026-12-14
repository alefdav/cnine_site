import { defineCloudflareConfig } from '@opennextjs/cloudflare';
import staticAssetsIncrementalCache from '@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache';

// O site não usa ISR nem revalidate: as páginas pré-renderizadas saem dos próprios assets do Worker.
export default defineCloudflareConfig({
  incrementalCache: staticAssetsIncrementalCache,
});
