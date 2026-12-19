# Halo Focus: Opal-style focus & blocking PWA for iPhone

Plain HTML, CSS and JavaScript. No framework, no build step, works offline.

## Files
- `index.html`: app shell plus the iOS home-screen meta tags
- `styles.css`: dark, gradient-orb UI
- `app.js`: focus sessions, Hard Mode, block lists, schedules, insights, shield screen
- `manifest.webmanifest` + `sw.js`: PWA install and offline cache
- `icons/`: home-screen icons

## Put it online (HTTPS is required to install)
Pick one:
- **Netlify Drop**: go to app.netlify.com/drop and drag this folder in. Done.
- **GitHub Pages**: push this folder to a repo, then Settings → Pages → deploy from branch.
- **Cloudflare Pages / Vercel**: deploy as a static site with no build command.

## Install on iPhone
Open the URL in Safari → Share → **Add to Home Screen**.

## What it can and can't do
iOS doesn't let web apps block other apps or websites. Halo works around this:
1. **Shortcuts automations** (Setup tab): when Instagram opens, iOS jumps to Halo's shield screen.
   Each link has your schedules built in, because Safari and the Home Screen app keep separate storage.
2. **Screen Time web filter**: Halo gives you the list of sites to paste into Never Allow.
3. **Unbreakable Hard Mode**: Screen Time Downtime and App Limits, with a passcode a friend sets.

Inside the app, Hard Mode hides "end session" and locks block lists, schedules and reset until the timer ends.
To block apps directly the way Opal does, you'd need a native Swift app using Apple's
FamilyControls / ManagedSettings / DeviceActivity APIs, which requires a special entitlement from Apple.

## Run locally
    python3 -m http.server 8000   # then open http://localhost:8000
