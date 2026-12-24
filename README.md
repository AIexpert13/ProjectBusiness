# IntentHarbour

IntentHarbour is a UK multi-industry lead generation network and central operating platform.

## Stack
- Next.js App Router
- Supabase (Postgres, Auth, Edge Functions)
- Vercel hosting
- GitHub source control

## Local development
1. Copy .env.example to .env.local.
2. Add your Supabase project URL and anon key.
3. Run npm install.
4. Run npm run dev.

## Architecture principles
- One central HQ, many independent niche websites.
- Shared database with tenant/site separation.
- Industry and service taxonomy is data-driven.
- Human approval for external communications, publishing and lead sharing.
- Never expose Supabase service-role credentials to the browser.

## Commercial model
Monthly website or territory partnerships, plus fees for qualified leads. Pricing and lead qualification criteria are configurable by service, supplier and territory.

## Brand and hosting
IntentHarbour is the platform brand. The current production site is hosted on Vercel's free subdomain. A custom domain can be connected when the business is ready.
