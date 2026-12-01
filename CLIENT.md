# Lainecord development

GPL-3.0-or-later. Keep the copyright notices in the source files and LICENSE, and publish the source if you distribute builds.

## Change the name, color or repo

Edit `branding.json`, then rebuild. The settings folder (`%APPDATA%\<name>`) and stored plugin data follow `name`,
so changing it later starts with fresh settings.

`repo` is `owner/name` on GitHub. While it is empty the updater is off. To turn it on, set it, then run
`git remote add origin <your repo url>` and push the `client` branch.

## Commands

    npx pnpm@12.15.0 build
    node scripts/inject.mjs status
    node scripts/inject.mjs install --branch canary
    node scripts/inject.mjs uninstall --branch canary

Fully quit Discord before installing or uninstalling. If another mod was installed, uninstalling restores it,
unless Discord has updated since you installed. In that case it restores unmodified Discord.

## Themes

Built in themes live in `src/api/GlassThemes/presets.ts`. Add an entry to add a theme.

## Your plugins

Each folder in `src/myplugins` is a plugin. Rebuild and press Ctrl+R in Discord after changes.

## Pull in upstream fixes

    git fetch upstream
    git merge upstream/main

## Sharing it

`node scripts/buildInstaller.mjs` creates `release/LainecordSetup.exe` and `release/Lainecord-source.zip`.
Share both together: the GPL requires that everyone who gets the app can also get its source.
Raise `version` in `branding.json` and write what is new in `installer/notes.txt` (one line each) for every release.

## Automatic updates

They are off until `repo` in `branding.json` is set to a public GitHub repository, like `name/lainecord`.
To release, create a GitHub release with the tag `v` + version, and attach everything in `release/update`,
`LainecordSetup.exe` and `Lainecord-source.zip`. Installed copies check for it when they start and every six hours.

Updates are signed with `C:\Dev\lainecord-keys\update-key.pem`. Never publish that file, and keep a copy of it:
without it, installed copies can't be updated any more.

## Beta updates

People can turn on "Get beta updates" under Updater. They read `update.json` from the release tagged `beta`, everybody
else reads it from the latest regular release. The files themselves always come from the release of their version.

1. Publish the version as usual, but as a pre-release: `gh release create v1.7.0 --prerelease ...`
2. Put its `update.json` and `update.json.sig` into the release tagged `beta`, replacing the old ones. That release must
   be a pre-release too.
3. When it is fine, make it the latest: `gh release edit v1.7.0 --prerelease=false --latest`. Nothing is built again.
4. When it isn't, fix it as 1.7.1. A version number is never used twice.

## When something breaks

- An update that doesn't start twice in a row is undone, and not installed again.
- After three failed starts, themes and optional plugins are off for one session (safe mode). Privacy Mode stays on.
- If Lainecord's files are damaged, Discord opens without it. Running the installer repairs them.
