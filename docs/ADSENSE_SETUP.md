# Backbench AdSense setup

This repository contains a disabled-by-default AdSense integration. Ads do not render unless all of the following are true:

- `VITE_ADS_ENABLED=true`
- `VITE_ADSENSE_CLIENT_ID=ca-pub-<16 digits>`
- A valid numeric slot ID is configured for the relevant placement.

## Create and activate the account

1. Create an account at https://www.google.com/adsense/start/.
2. Complete identity, contact, and payment details using the legal payee information that matches the bank/tax records.
3. Add `https://backbench.siketechnologies.com` under AdSense > Sites.
4. Follow the exact site-connection instructions AdSense gives for the account. Do not invent a publisher ID or ads.txt entry.
5. Request review only after the public site, privacy disclosures, content, navigation, and crawler access are ready.
6. Wait until the site status is **Ready** before enabling ads. Approval can take several days and sometimes 2–4 weeks.

## Required legal and privacy work before serving ads

The current Privacy Policy page is explicitly marked as a draft. Do not enable advertising until it has been reviewed and updated to accurately disclose:

- Google AdSense and other advertising/service providers actually used.
- Cookies, device identifiers, IP address, and other data Google may process.
- Personalized/non-personalized advertising choices and how users can manage them.
- Relevant data transfers, retention, user rights, and contact details.
- Appropriate treatment of younger users and any age/consent requirements that apply.

Do not target ads using student profiles, academic details, messages, or other sensitive personal information. Review Google's current policies for child and teen users and regional consent requirements. Configure an appropriate Google-certified consent management platform where required.

## Crawler access

Backbench's learning and opportunity pages are authenticated. Before requesting review, check AdSense's current crawler-access requirements and configure crawler login access in AdSense if Google needs to inspect protected content. Never make private student content publicly accessible merely to help the crawler.

## Environment variables

Set these in the production hosting environment only after AdSense has issued the real values:

```dotenv
VITE_ADS_ENABLED=false
VITE_ADSENSE_CLIENT_ID=
VITE_ADSENSE_SLOT_NOTES=
VITE_ADSENSE_SLOT_PAPERS=
VITE_ADSENSE_SLOT_OPPORTUNITIES=
```

After approval, set the real publisher ID and individual ad unit IDs, test with the global flag still false in preview, then enable production deliberately.

## Placement and exclusions

- Notes: one responsive display unit after the eighth note in the current result page.
- Question papers: one responsive display unit after the eighth paper in the current result page.
- Opportunities: one responsive display unit after the eighth internship or hackathon in the selected tab.
- No ads in messaging, login/signup, password reset, profile, admin, practice/quiz flows, live sessions, or public informational pages.

The placement is not rendered when there are fewer than eight items, when credentials are missing, when the feature flag is off, or when the AdSense script fails. The AdSense script is loaded only when an eligible placement is mounted. Existing application data, routes, and workflows are not coupled to advertising.

## ads.txt

Do not create a placeholder ads.txt. Once AdSense provides the account-specific seller line, add the exact line from AdSense to `public/ads.txt`, typically in this format:

```text
google.com, pub-<your-16-digit-publisher-id>, DIRECT, f08c47fec0942fa0
```

Then verify `https://backbench.siketechnologies.com/ads.txt` and check the ads.txt status in AdSense.
