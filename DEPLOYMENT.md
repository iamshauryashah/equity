# Deployment checklist
Do not deploy until the auth worker is updated to recognize `equivoice` and a real D1 binding is configured.

1. Install packages with `npm install` and run `npm run check && npm test`.
2. From Cloudflare create the D1 database: `npx wrangler d1 create equivoice-db`; enter its actual database ID in `wrangler.jsonc`. Do not use the placeholder ID.
3. Deploy the central `user-management` Page Access catalog update first, and confirm `/api/page-access/equivoice` is Admin-only. The account API `/api/admin/users` is used privately through the service binding at Topic creation to freeze the current Admin roster.
4. Run `npm run db:remote`, then `npm run deploy`. Configure `equity.shauryaswebsites.com` within the same Cloudflare account/zone.
5. Verify login and permissions for guest, standard, premium and admin on both the page and APIs; remove Admin mid-Topic and verify safe denial.
6. Test with three real or simulated Admin accounts through the entire option, vote, result, cancellation and history flows. Validate duplicate seal requests and cross-device draft resume.
7. Verify the shared launcher and landing tile show only to current Admin users.
8. Review D1 Time Travel/backup retention and Cloudflare request logs for private draft recovery or leaks; do not claim cryptographic anonymity.
9. Confirm HTTPS and app/permission URL work before announcing production readiness.

No Cloudflare account token or D1 database ID is stored in this repository by default. Pushing GitHub source is **not** proof that production is deployed.
