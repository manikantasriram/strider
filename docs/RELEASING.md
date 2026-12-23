# Releasing Strider for Windows

## Baseline

Strider 1.0.0 Build 1 is the initial direct download. Its [Windows build](https://github.com/manikantasriram/strider/actions/runs/49970512919) produced the tested installer. Both update feeds initially return `{"current":true}`. A PC without the updater needs the [current installer](https://striderwm.vercel.app/install/) once.

The public version and internal build counter are separate. Each future Windows payload needs a higher counter in `config/update-build.txt` before building. Never republish a signed build number with different bytes. Keep the production public key unchanged.

## Prepare the next build

1. On `develop`, review the code, version and counter. Update the changelog and the website release notes.
2. Check all jobs of [Windows build and installer](../.github/workflows/windows-release.yml). Take the EXE and SHA256SUMS.txt from **strider-windows-x64** in that run. Do not distribute the validation MSIX.
3. Compare the installer digest with the workflow checksum, confirm installation and exercise upgrade, recovery and removal. Record the run ID and the hardware tested. Verify the free edition starts and tiles without activation, a trial clock, or a network licence check. Do not put customer data into CI.
4. On the owner's Windows account with the existing StriderUpdates1 key, sign the exact installer. Run the commands below at the matching source revision, with the tested installer in the Downloads folder.

```powershell
$setup = Join-Path $HOME 'Downloads/Strider_1.0.0_x64-setup.exe'
Get-FileHash -Algorithm SHA256 -LiteralPath $setup
.\scripts\create-update.ps1 -Installer $setup -Channel beta
```

The publisher writes a manifest and numbered installer under `target/update-feed/updates/`. It does not publish them or export a private key. The signature protects the updater. Windows publisher signing is separate and disabled for this release.

## Publish and verify

- Copy the channel JSON and its matching numbered EXE to the same relative paths in `site/public/updates/`. Remove the superseded channel EXE from the new export. Preserve previous release checksums and assets separately.
- For the stable rollout, sign the **same tested bytes** again with `-Channel stable`. Copy both stable files, replace the direct installer and checksum under `site/public/windows/`, and update `INSTALLER_SHA256` in `site/app/site.ts`. Review the build, size and version displayed on the website.
- Run `node --experimental-strip-types site/scripts/verify-release.mjs --source`. Review the [website checks](../site/README.md) and Windows recovery and stability results. Promote the reviewed commit to main. Verify the Vercel deployment with `node --experimental-strip-types site/scripts/verify-release.mjs --live`.
- From an older installation on the chosen channel, run Check for updates. Confirm restart, preserved layouts and settings, then confirm another check offers no duplicate. Also test automatic installation on tray quit.
- To pause distribution, restore the affected channel's current-only JSON and remove its staged EXE. This cannot recall a download already installed. Deliver any corrective update with a higher counter.


## Verify the published Build 2 upgrade

The [rehearsal workflow](../.github/workflows/validation-fixture.yml) runs both staged update paths with a disposable predecessor and test key. After the live download and channel checks pass, dispatch [Windows journeys](../.github/workflows/windows-journeys.yml) on main. It installs the pinned Build 1 release on two clean desktops. The normal production updater must fetch the signed upgrade, install the expected executable and preserve existing settings. Update the prior installer and target executable pins when advancing this test to a new release.

The free edition has no paid activation or Dodo sandbox dependency. Verify that no licence or checkout API request occurs in a fresh install.

See [Windows regression matrix](REGRESSION_MATRIX.md) and [open-source development guide](OPEN_SOURCE.md). Do not publish until all release gates pass.
