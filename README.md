# Postfix Admin Alias for Safari

A Safari extension to create email aliases in [Postfix Admin](https://github.com/postfixadmin/postfixadmin) from the toolbar, without clicking through its interface.

- The popup offers `[name]@[domain]`. The name is prefilled with the second-level domain of the current website (`www.amazon.co.uk` → `amazon`), and the domain list comes from Postfix Admin.
- "Forward to" is prefilled with the targets from the settings and can be changed per alias (separate multiple addresses with commas).
- If the alias already exists, the popup says so and shows where it forwards to. If it doesn't forward to your configured target, the popup says that too.
- The address is copied to the clipboard in both cases.
- New aliases get the website as their description, e.g. "Created for www.amazon.co.uk" (Postfix Admin versions with alias descriptions only).

## How it works

Postfix Admin has no API, so the extension uses the regular admin web interface (see [extension/lib/postfixadmin.js](extension/lib/postfixadmin.js)):

1. Log in via `login.php` when the session has expired.
2. Check whether the alias exists by opening `edit.php?table=alias&edit=<address>`. Postfix Admin redirects to the list view for unknown addresses, so this works regardless of the interface language.
3. Fetch the "Add alias" form to get a fresh CSRF token (tokens can only be used once), then submit it.

## Installation

Download `PostfixAdminAlias-x.y.z.dmg` from the [latest release](https://github.com/MatzeKitt/postfix-admin-safari/releases/latest), open it, drag `Postfix Admin Alias.app` to Applications and launch it once, so macOS registers the extension. Then enable the extension in Safari → Settings → Extensions. Releases are signed with Developer ID and notarized, so the app opens without a Gatekeeper warning.

After that, the app updates itself with [Sparkle](https://sparkle-project.org). It checks when you open it, at most once a day, or whenever you choose Postfix Admin Alias → Check for Updates…. Since the app only needs to run to set up the extension, open it now and then to get updates. Debug builds never check, so a build from Xcode isn't replaced by a downloaded release.

The app is sandboxed, so Sparkle installs through its bundled installer service. That needs `SUEnableInstallerLauncherService` in [Info.plist](xcode/Postfix%20Admin%20Alias/Postfix%20Admin%20Alias/Info.plist) and the mach-lookup exceptions in [Postfix Admin Alias.entitlements](xcode/Postfix%20Admin%20Alias/Postfix%20Admin%20Alias/Postfix%20Admin%20Alias.entitlements).

### Building it yourself

1. Open `xcode/Postfix Admin Alias/Postfix Admin Alias.xcodeproj` in Xcode.
2. Both targets are signed with the development team set under *Signing & Capabilities*. To use your own team, change it there for both targets.
3. Build, copy the app to `/Applications` and launch it once, so macOS registers the extension. Then enable the extension in Safari → Settings → Extensions.

Safari only lists apps signed by a development team. An ad-hoc build ("Sign to Run Locally") only shows up while Safari → Develop → *Allow Unsigned Extensions* is on, and Safari turns that setting off every time it restarts.

The Xcode project references the files in [extension/](extension/) directly, so you don't need to regenerate the project when those files change.

## Settings

| Setting | Description |
| --- | --- |
| Postfix Admin URL | The address you use to open Postfix Admin, e.g. `https://mail.example.com/postfixadmin/`. |
| Admin username / password | An admin account without two-factor authentication. |
| Default domain | The domain preselected in the popup. |
| Forward to | Default targets for new aliases, one per line, prefilled in the popup. If empty, the extension uses the default target you stored in Postfix Admin ("save as default" on the alias form). |

When you save, the extension asks Safari for access to the Postfix Admin host, logs in and loads the domains you're allowed to manage.

The password is stored in the extension's local storage on this Mac, not in the Keychain.

## Crash reports

When the app crashes, it sends a report to the developer the next time it starts, so the crash can be fixed. To turn that off, open it and uncheck "Send crash reports".

The reports go to `rustrak.kittmedia.com`, the developer's own server. It runs [Rustrak](https://rustrak.dev), an open source error tracker, so no third party receives them. The app creates them with the [Sentry SDK](https://github.com/getsentry/sentry-cocoa).

A report contains:

- where in the code the app crashed, and what its other threads were doing at that moment
- the error message, and the file paths of the app and the system libraries it uses (on a Mac, these contain your user name if the app is in your home folder)
- the version of the app and when it was started
- the device model, the system version, the region setting and the memory

It contains no account and no ID of you or your device. As with every connection, the server sees the IP address the report comes from. Nothing is sent unless the app crashes: no usage statistics, no network requests and no screenshots. The extension itself, which runs in Safari, sends no reports.

For development: [`CrashReporter.swift`](xcode/Postfix%20Admin%20Alias/Postfix%20Admin%20Alias/CrashReporter.swift) is the same in all of the developer's apps, and [`CrashReporterDSN.swift`](xcode/Postfix%20Admin%20Alias/Postfix%20Admin%20Alias/CrashReporterDSN.swift) names the Rustrak project the reports go to, one per app and platform. Debug builds report nothing, unless they get a DSN in the environment variable `CRASH_REPORTER_DSN`. Then `kill -SEGV <pid>` makes a report to try it with. Crashes aren't reported while a debugger is attached.

## Development

```sh
npm install
npm test                # unit tests
npm run postfixadmin    # throwaway PostfixAdmin with SQLite on :8089 (needs PHP, composer, sqlite3)
npm run test:e2e        # end-to-end tests against it, in a second terminal
```

The interface is available in English and German. Strings live in [extension/_locales/](extension/_locales/).

The toolbar icon is [extension/images/toolbar-icon.svg](extension/images/toolbar-icon.svg). Safari tints it like its own toolbar icons. All other icons are rendered from [assets/icon.svg](assets/icon.svg) with `swift scripts/render-icons.swift`.

## Releases

Pushing a version tag builds, signs and publishes a release:

```sh
git tag -a v1.2.3 -m "Release notes in Markdown"
git push origin v1.2.3
```

The [release workflow](.github/workflows/release.yml) uses the tag as the version of the app and the extension (`MARKETING_VERSION` and `CURRENT_PROJECT_VERSION`), so tags must look like `v1.2.3`. The release notes come from the tag message. A lightweight tag gets a list of commits since the previous tag instead. The workflow publishes the app in a disk image together with `appcast.xml`, the Sparkle feed the app reads from the latest release.

The workflow runs on GitHub's `xcode-27` runner, as the project needs Xcode 27. It signs the app and the extension with the Developer ID Application certificate and the hardened runtime, exports the archive with [ExportOptions-DeveloperID.plist](xcode/ExportOptions-DeveloperID.plist), which re-signs Sparkle's nested helpers, and then notarizes it and staples the ticket. That needs these repository secrets:

| Secret | Content |
| --- | --- |
| `DEVELOPER_ID_P12` | The certificate and its private key as a `.p12`, base64-encoded |
| `DEVELOPER_ID_P12_PASSWORD` | The `.p12`'s export password |
| `NOTARY_KEY` | An App Store Connect API key (`.p8` file content), Developer role |
| `NOTARY_KEY_ID` | That key's ID |
| `NOTARY_ISSUER_ID` | The issuer ID shown above the team keys |
| `SPARKLE_PRIVATE_KEY` | The EdDSA key that signs updates, see below |

```sh
base64 -i DeveloperID.p12 | gh secret set DEVELOPER_ID_P12
gh secret set DEVELOPER_ID_P12_PASSWORD
gh secret set NOTARY_KEY < AuthKey_XXXXXXXXXX.p8
gh secret set NOTARY_KEY_ID
gh secret set NOTARY_ISSUER_ID
```

The API key is created in App Store Connect under Users and Access → Integrations → Team Keys. `gh secret set` without input asks for the value.

Updates are signed with an EdDSA key. The public key is `SUPublicEDKey` in [Info.plist](xcode/Postfix%20Admin%20Alias/Postfix%20Admin%20Alias/Info.plist). The private key lives in the login keychain under the account `postfix-admin-alias` and in the `SPARKLE_PRIVATE_KEY` repository secret. To set the secret from the keychain, run this after a build has resolved the Sparkle package:

```sh
DerivedData/SourcePackages/artifacts/sparkle/Sparkle/bin/generate_keys --account postfix-admin-alias -x sparkle-key.txt
gh secret set SPARKLE_PRIVATE_KEY < sparkle-key.txt
rm sparkle-key.txt
```

`DerivedData` is the project's folder under `~/Library/Developer/Xcode/DerivedData` for a build from Xcode. Back up the private key. Without it, existing installations can't verify new updates.
