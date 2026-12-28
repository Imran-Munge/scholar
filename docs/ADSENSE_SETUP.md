# Backbench AdSense setup

This repository contains a disabled-by-default AdSense integration. Ads do not render unless all of the following are true:

- `VITE_ADS_ENABLED=true`
- `VITE_ADSENSE_CLIENT_ID=ca-pub-5897007474705624`
- A valid numeric slot ID is configured for the relevant placement.

## Account and site status

The AdSense publisher account is `ca-pub-5897007474705624`. The root domain `siketechnologies.com` has been approved according to the account owner. Backbench is hosted at `https://backbench.siketechnologies.com`, a subdomain of that root domain; do not attempt to add it as a separate site unless AdSense explicitly instructs otherwise.

Keep the feature flag disabled until privacy disclosures, applicable consent requirements, and production configuration have been checked.

## Required legal and privacy work before serving ads

The current Privacy Policy page is explicitly marked as a draft. Do not enable advertising until it has been reviewed and updated to accurately disclose:

- Google AdSense and other advertising/service providers actually used.
- Cookies, device identifiers, IP address, and other data Google may process.
- Personalized/non-personalized advertising choices and how users can manage them.
- Relevant data transfers, retention, user rights, and contact details.
- Appropriate treatment of younger users and any age/consent requirements that apply.

Do not target ads using student profiles, academic details, messages, or other sensitive personal information. Review Google's current policies for child and teen users and regional consent requirements. Configure an appropriate Google-certified consent management platform where required.

## Crawler access

Backbench's learning and opportunity pages are authenticated. Check AdSense's current crawler-access requirements if Google needs to inspect protected content. Never make private student content publicly accessible merely to help the crawler.

## Cloudflare Pages environment variables

Set these in the Backbench Cloudflare Pages project. Keep the feature flag `false` until the privacy and consent prerequisites are complete.

```dotenv
VITE_ADS_ENABLED=false
VITE_ADSENSE_CLIENT_ID=ca-pub-5897007474705624
VITE_ADSENSE_SLOT_NOTES=7446117731
VITE_ADSENSE_SLOT_PAPERS=2006922946
VITE_ADSENSE_SLOT_OPPORTUNITIES=4819954394
```

These are the three responsive display ad units created for Backbench:

- Notes: `7446117731`
- Question Papers: `2006922946`
- Opportunities: `4819954394`

After adding the variables, trigger a new Cloudflare Pages deployment so Vite embeds the values into the client build. Do not turn on `VITE_ADS_ENABLED` until the policy and consent review is complete.

## Placement and exclusions

- Notes: one responsive display unit after the fourth note, or after the last note when fewer than four are shown.
- Question papers: one responsive display unit after the fourth paper, or after the last paper when fewer than four are shown.
- Opportunities: one responsive display unit after the fourth item, or after the last item when fewer than four are shown, in the selected tab.
- No ads in messaging, login/signup, password reset, profile, admin, practice/quiz flows, live sessions, or public informational pages.

The placement is rendered when at least one result exists and the required credentials and feature flag are configured. It remains hidden when the feature flag is off, credentials are missing, or the AdSense script fails. The AdSense script is loaded only when an eligible placement is mounted. Existing application data, routes, and workflows are not coupled to advertising.

## ads.txt

The repository serves `public/ads.txt` at `https://backbench.siketechnologies.com/ads.txt`. The seller record must exactly match the publisher account's AdSense-provided line. After deployment, verify the URL returns HTTP 200 with plain text and check the ads.txt status in AdSense.
