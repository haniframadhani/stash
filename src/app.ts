// Every zod schema built after this import parses through a compiled fast
// path. Keep it the first import so it runs before any module that defines
// schemas. It honors z.config({ jitless: true }) for CSP-restricted runtimes
// and never throws — unsupported schemas keep the regular parser. One caveat:
// on invalid input, refinements/transforms can run twice (fast path, then
// fallback), so keep .refine()/.transform() free of side effects.
import 'zod/compile'
import { createApp } from '@guren/core'
import { HealthServiceProvider } from '@guren/core'
import database from '../config/database.js'
import env from '../config/env.js'
import http from '../config/http.js'
import images from '../config/images.js'
import { registerWebRoutes } from '../routes/web.js'
import storage from '../config/storage.js'
import session from '../config/session.js'
import AuthProvider from '../app/Providers/AuthProvider.js'
import StashPropsProvider from '../app/Providers/StashPropsProvider.js'
import SessionCsrfProvider from '../app/Providers/SessionCsrfProvider.js'
import HealthProvider from '../app/Providers/HealthProvider.js'
import SchedulingProvider from '../app/Providers/SchedulingProvider.js'

const app = createApp({
  // Session and CSRF are mounted by SessionCsrfProvider instead, which skips
  // the bare `/health` probe. autoCsrf must follow autoSession for the same
  // reason.
  auth: { autoSession: false, autoCsrf: false },
// HealthServiceProvider binds the container's `health` manager, which
// HealthProvider then registers the database and storage checks into.
  providers: [HealthServiceProvider, AuthProvider, StashPropsProvider, SessionCsrfProvider, HealthProvider, SchedulingProvider],
  // Rendered into every server-rendered document. Replace public/favicon.svg
  // with your own artwork, or add more tags here (Open Graph, apple-touch-icon).
  inertia: {
    document: {
      head: '<link rel="icon" type="image/svg+xml" href="/favicon.svg" />',
    },
  },
  env,
  config: [database, http, images, storage, session],
  routes: registerWebRoutes,
  // Translations live in lang/<locale>/*.json. Add locales to `supported`
  // and the request locale is detected from ?locale=, a locale cookie, or
  // Accept-Language. `guren codegen` types the keys for t()/useTranslation().
  i18n: { supported: ['en'] },
})

export default app
