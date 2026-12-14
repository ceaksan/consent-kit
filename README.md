# @ceaksan/consent-kit

Google Consent Mode v2 for Astro sites. Consent defaults land before the tag manager,
one cookie list feeds the banner and the policy page, and the theme is driven by the
host site's own tokens.

Built on [vanilla-cookieconsent](https://github.com/orestbida/cookieconsent) by Orest
Bida (MIT). This package is the wiring around it, not a fork: the banner, the
preferences dialog and the cookie table are all its work.

Extracted from ceaksan.com, where it runs in production. The decisions behind it,
including the alternatives that were rejected, are written up in that repo's
`docs/adr/ADR-038-consent-mode-v2-banner.md`.

## What it does

- Denies `ad_storage`, `ad_user_data`, `ad_personalization` and `analytics_storage`
  before the tag manager loads, and replays a returning visitor's stored decision
  synchronously so the first pageview of a consented session is not dropped.
- Renders a banner whose accept and reject buttons are identical in every state.
- Derives the `autoClear` patterns and the preferences cookie table from one array, so
  a vendor is added in one place instead of several that drift.
- Reports decisions to the dataLayer under stable event names.

## What it does not do

- **It does not gate vendors that ignore Consent Mode.** Microsoft Clarity and Hotjar
  keep writing cookies whatever the consent state says, so they must carry a consent
  condition inside the tag manager. Nothing in this package can enforce that; test it
  from the outside by asserting no measurement cookie exists before consent.
- It does not store consent server-side. The decision lives in the `cc_cookie` cookie.
  A site that needs durable, auditable records needs a backend this does not provide.
- It does not supply copy or a policy page. Wording is not portable.

## Install

```bash
npm install github:ceaksan/consent-kit vanilla-cookieconsent
```

## Use

```astro
---
import ConsentInit from '@ceaksan/consent-kit/ConsentInit.astro';
import GtmHead from '@ceaksan/consent-kit/GtmHead.astro';
import GtmNoscript from '@ceaksan/consent-kit/GtmNoscript.astro';
import ConsentBanner from '@ceaksan/consent-kit/ConsentBanner.astro';
import '@ceaksan/consent-kit/theme.css';
import { COOKIES, COPY } from '../config/consent';
---
<html lang="tr">
  <head>
    <ConsentInit />
    <GtmHead containerId="GTM-XXXXXXX" />
  </head>
  <body>
    <GtmNoscript containerId="GTM-XXXXXXX" />
    <slot />
    <ConsentBanner
      lang="tr"
      copy={COPY}
      policyUrl="/tr/cerez-politikasi"
      policyLabel="Çerez Politikası"
      cookies={COOKIES}
    />
  </body>
</html>
```

`ConsentInit` must precede `GtmHead`. Everything else is placement-free.

### The cookie list

```ts
import type { MeasurementCookie } from "@ceaksan/consent-kit/cookie-inventory";

export const COOKIES: MeasurementCookie[] = [
  {
    name: "_ga",
    pattern: /^_ga$/,
    vendor: "Google Analytics 4",
    domain: ".example.com",
    duration: { amount: 2, unit: "year" },
    purpose: "pageviewStats",
  },
];
```

`purpose` is a key, not a sentence: the policy page looks up its own wording per
language. `formatDuration` and `shortDuration` render `duration` for prose and for the
narrow table column.

`domain` is also where withdrawal clears the cookie: autoClear erases each entry on
its own `domain`. Without it the library would clear on the current hostname only,
and a `_ga` written on `.example.com` would survive a withdrawal made on
`blog.example.com`.

### Sharing one decision across subdomains

`cookieDomain` sets the domain of the consent cookie (`cc_cookie`). Unset, the library
writes it with `Domain=` the current hostname. On `example.com` that already covers
`blog.example.com`, but a decision made on `blog.example.com` is written for that host
only, so `example.com` never sees it and asks again. Sites that share a
parent domain and want one decision set it to that parent:

```astro
<ConsentBanner cookieDomain="example.com" ... />
```

Plain HTML sites put `cookieDomain: "example.com"` in `window.consentKitConfig`. A
subdomain that leaves it unset writes a second cookie with the same name, and which of
the two that page then reads is not defined. A shared cookie also means the sites share
one policy, so the cookie list and the policy page should cover all of them.

### Theme

In Astro, `ConsentBanner` imports the vendor CSS as text with Vite's `?inline`.
Before the banner starts, it inserts one `<style id="cc-vendor-css">` at the start
of `<head>` so equal-specificity rules in `theme.css` still take precedence.
Sites with a restrictive Content Security Policy must allow this inline style.

`theme.css` reads a `--consent-*` contract with fallbacks for every value. Alias it to
the site's tokens:

```css
:root {
  --consent-font: "JetBrains Mono", ui-monospace, monospace;
  --consent-surface: var(--v2-surface-card);
  --consent-text: var(--v2-on-surface);
  --consent-accent: var(--v2-primary);
  --consent-border: var(--v2-border);
}
```

The banner mirrors the `dark` class on `<html>` onto the library's `cc--darkmode`.
Pass `darkClass` if the site names it something else.

## Plain HTML

Sites without Astro use the files in `dist/` (run `npm run build` to regenerate them).
Copy them next to the site, or load them from the installed package.

```html
<head>
  <script src="/consent/consent-init.js"
          data-ad-signals-always-denied="true"
          data-wait-for-update="500"></script>
  <!-- tag manager loader goes here, after consent-init.js -->
  <link rel="stylesheet" href="/consent/consent-banner.css">
</head>
<body>
  <script>
    window.consentKitConfig = {
      lang: "en",
      policyUrl: "/cookie-policy",
      policyLabel: "Cookie Policy",
      darkClass: "dark",
      cookieDomain: "example.com", // optional, see "Sharing one decision across subdomains"
      banner: { title: "...", description: "...", acceptAll: "...", acceptNecessary: "...", showPreferences: "..." },
      preferences: { /* same shape as ConsentCopy["preferences"] in types.ts */ },
      cookies: [
        {
          name: "_ga",
          pattern: { source: "^_ga$", flags: "" },
          vendor: "Google Analytics 4",
          domain: ".example.com",
          duration: { amount: 2, unit: "year" }
        }
      ]
    };
  </script>
  <script src="/consent/consent-banner.js" defer></script>
</body>
```

`consent-init.js` is a classic script, not a module, and must precede the tag manager.
`consent-banner.js` reads `window.consentKitConfig` first and falls back to a
`<script type="application/json" id="cc-config">` element. `pattern` crosses as
`source` plus `flags` because a RegExp does not survive JSON. The Astro components
inline the same `consent-init.js` and run the same banner runtime, so both routes
behave identically.

## Events

| Event                           | When                                                                           |
| ------------------------------- | ------------------------------------------------------------------------------ |
| `consent_banner_shown`          | banner shown, once per session                                                 |
| `consent_preferences_opened`    | preferences dialog opened                                                      |
| `consent_accepted`              | analytics granted                                                              |
| `consent_rejected`              | first decision was a refusal                                                   |
| `consent_revoked`               | previously granted, now denied                                                 |
| `consent_banner_left_undecided` | the page that showed the banner was left (`pagehide`) without a decision, once |

Every event above carries the landing context, all five keys on every push so a
stale value cannot survive in the tag manager's data model:

| Key                                        | Value                                                                                                                                      |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `is_landing`                               | `true` on the page that showed the banner first in this session, up to and including that page's first decision or undecided exit; later pushes (a changed decision, a decision after a bfcache restore) report `false`                                                                            |
| `click_source`                             | landing only: `google_ads` (`gclid`, `gbraid`, `wbraid`), `meta` (`fbclid`), `microsoft_ads` (`msclkid`), else `none`; `unknown` elsewhere |
| `utm_source`, `utm_medium`, `utm_campaign` | landing only, lowercased; `null` when absent, over 100 characters or containing `@`                                                        |

Click-id values are only tested for presence and never pushed. Nothing is stored:
carrying the channel to a later page would need device storage, which needs the
consent being measured, so a decision made after the landing page reports `unknown`.

Forward these to a **cookieless** analytics tool. Analytics that consent switches off
cannot report the visitor who switched it off, so a refusal measured there reads as
zero rather than as a refusal. The tag that forwards them must not carry a consent
condition, for the same reason.

Two further events, `consent_restored` and `consent_update`, are plumbing for the gtag
contract and should not be forwarded: `consent_restored` fires on every pageview of a
consented session and would swamp the decisions it sits next to.

`consent_banner_shown` is deduplicated per session with a `sessionStorage` flag,
because the banner reappears on every pageview until a decision is made. Counting it
raw makes undecided browsing inflate the denominator, and the acceptance rate reads far
worse than it is.

## Testing from a host site

The body of the `<script>` block in `ConsentBanner.astro` is not a contract. It is an
import of `src/vendor-css.ts` followed by `src/banner-runtime.ts`. Tests that extract
this script must handle CSS imports ending in `?inline` as default string exports.

Test against `dist/consent-banner.js` instead. It is the same runtime, bundled as a
self-contained IIFE and exported as `@ceaksan/consent-kit/dist/consent-banner.js`.
Read it from the installed package, set `window.consentKitConfig` (or the `#cc-config`
element) in a fake DOM, and run it with `node:vm`. This package's own
`test/banner-config.test.mjs` does exactly that and is a working starting point.

`src/banner-runtime.ts` is not in `exports`, so importing it by package path does not
resolve.

## License

MIT
