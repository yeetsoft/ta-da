# Ta-da

Track daily chores by taking pictures. A parent picks the chores; a kid snaps a photo of each one when it's done. Photos stay on the device unless someone sends them, and clear after an hour.

One web app in `www/`, two ways to run it:

- **Website (PWA):** https://yeetsoft.github.io/ta-da/, deployed from `main`. Installable, works offline.
- **iOS app:** the same files in a [Capacitor](https://capacitorjs.com) shell in `ios/`.

## Develop

Needs Node 24. The iOS app also needs a Mac with Xcode 26 or later.

```bash
npm install
npm start               # http://localhost:8000
npm test                # unit tests
npm run test:e2e        # browser tests (first: npx playwright install chromium)
npm run ios             # sync and open in Xcode
```

There is no bundler. After changing anything in `www/`, run `npm run build` to refresh the offline file list in `www/sw.js`; a test fails if it is stale. Icons come from `tools/icon.js`, store screenshots from `npm run screenshots`.

## Ship to App Store Connect

Needs Ruby 3.2 or later. First time only:

```bash
bundle install
cp fastlane/.env.template fastlane/.env      # then fill in the YeetSoft signing secrets (gitignored)
bundle exec fastlane create_app              # creates the app record; asks for an Apple ID code
```

If "Ta-da" is taken, choose another store name: `ASC_APP_NAME="Ta-da Chores" bundle exec fastlane create_app`.

Then, for every build:

```bash
bundle exec fastlane beta                    # build, sign, upload to TestFlight
bundle exec fastlane draft                   # the same, plus the store listing
```

Nothing is submitted for review automatically. Finish pricing, age rating and App Privacy ("Data Not Collected") in App Store Connect, pick the build, and submit there.

The version is `MARKETING_VERSION` in the Xcode project. Build numbers are set automatically.

## Layout

| Path | What |
| --- | --- |
| `www/` | The app: page, scripts, service worker, privacy and help pages |
| `ios/` | The Capacitor Xcode project |
| `fastlane/` | Signing, upload, store listing and screenshots |
| `tools/` | Offline list, icons, screenshots, dev server |
| `test/`, `e2e/` | Unit and browser tests |
