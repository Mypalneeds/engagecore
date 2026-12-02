# EngageCore brand guidelines

Source: PRD §4 and the supplied web asset pack. Concept sheet: `docs/brand/brand_guide_concept.png`.

## Name and voice

**EngageCore** — always one word, capital E and C. Tagline: **Engage. Compete. Get Recognised.**
Personality: innovative, intelligent, competitive, productive, connected, trustworthy, recognising.
It should feel like a modern SaaS product, not a conventional HR tool. UK English spelling (organisation, recognised).

## Logo

The "Connected E": an abstract E in Engage Blue with two Core Orange nodes.

| File (`public/brand/`) | Use |
| --- | --- |
| `logo_horizontal.svg` | Default header logo on white / light surfaces |
| `logo_horizontal_dark_bg.png` | Navy / dark surfaces (app sidebar) |
| `logo_symbol.svg` | Icon-only mark, avatars, social profile |
| `logo_symbol_monochrome.png` | Single-colour contexts |
| `src/app/icon.svg`, `favicon.ico`, `apple-icon.png` | Favicons (wired automatically by Next.js) |

Keep clear space of at least the height of one E bar around the logo. Don't recolour, stretch, add gradients or effects.
Use the `<Logo surface="light|dark" />` component rather than placing the files by hand.

## Colour

| Token | Hex | Use | Tailwind |
| --- | --- | --- | --- |
| Engage Blue | `#2563EB` | Primary brand, primary actions, links, focus | `bg-primary`, `text-primary`, `bg-brand-blue` |
| Core Orange | `#F97316` | Accent, highlight calls-to-action, rewards | `bg-highlight`, `text-brand-orange` |
| Deep Navy | `#101828` | Main text, dark UI, sidebar | `text-foreground`, `bg-sidebar`, `bg-brand-navy` |
| Soft Blue | `#EFF6FF` | Secondary backgrounds | `bg-secondary`, `bg-brand-soft-blue` |
| Soft Orange | `#FFF7ED` | Highlight backgrounds | `bg-highlight-soft` |
| White | `#FFFFFF` | Main surfaces | `bg-background`, `bg-card` |
| Neutral Grey | `#667085` | Secondary text | `text-muted-foreground` |
| Border Grey | `#EAECF0` | Borders, dividers | `border-border` |
| Success Green | `#16A34A` | Verified states | `text-success`, `<Badge variant="success">` |
| Warning Amber | `#D97706` | Pending states | `text-warning`, `<Badge variant="warning">` |
| Error Red | `#DC2626` | Rejected states, errors | `text-destructive`, `<Badge variant="destructive">` |

All tokens are defined once in `src/app/globals.css`. Prefer semantic utilities (`bg-primary`) in product UI;
brand utilities (`bg-brand-navy`) are for marketing and brand moments. Use Core Orange sparingly: one highlight per view.

## Typography

- **Manrope** (primary, `font-display`): headings, numbers on stat tiles, brand moments. Bold/ExtraBold, tight tracking.
- **Inter** (secondary, `font-sans`, the body default): body copy, forms, tables.

Both are loaded through `next/font/google` (self-hosted at build time, no runtime cost).

## UI principles

Mobile-first; rounded cards (`rounded-xl`) with subtle shadows (`shadow-card`); consistent spacing; clear status badges;
accessible contrast; minimal animation; Lucide icons throughout. No buttons that look functional but do nothing:
navigation only lists pages that exist.

## Imagery

`public/images/website_*.webp` are decorative (no embedded text), converted from the supplied PNGs at 1920px.
Always pair them with real HTML copy and give them empty `alt` text.
