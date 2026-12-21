# Third-party notices

## Notices included in builds

Each packaged build includes `licenses/THIRD-PARTY-LICENSES.txt`, generated at
packaging time from the installed production npm dependency tree. It includes
license texts for packages bundled into the renderer as well as runtime npm
dependencies. This is a conservative inventory, not a precise list of modules
actually used by every platform. `LICENSE.electron.txt` and
`LICENSES.chromium.html` are included separately by Electron.

`scripts/prepare-license-notices.cjs` runs as an electron-builder `beforePack`
hook and fails when a dependency has no identifiable license file. Two
version-specific fallback texts are maintained in `scripts/licenses/`:

- `audiotee@0.0.6`: the npm package omits its license text. AudioTee and
  AudioTee.js identify the MIT license and copyright Nick Payne (2025) in
  their upstream repositories: <https://github.com/makeusabrew/audiotee> and
  <https://github.com/makeusabrew/audioteejs>.
- `lazy-val@1.0.5`: the npm package declares MIT and lists Vladimir Krivosheev
  as its author, but does not include a license text. The fallback contains the
  standard MIT text and that package-metadata attribution. An upstream
  copyright notice has not been independently established; confirm it before
  a production release.

When dependencies change, review the generated notices and investigate any
missing text instead of suppressing the packaging failure. Inspect the actual
installer as well: the packaged directories are only an intermediate artifact.

## Open review items

- `argparse@2.0.1` declares `Python-2.0` but includes a Python license history.
  In [upstream issue 160](https://github.com/nodeca/argparse/issues/160), a
  contributor explains why the shipped terms may correspond to a
  GPL-compatible Python license despite the metadata. This is evidence, not a
  final legal determination; review the actual license and applicable terms.
- The Windows helper is built using MinGW-w64 with static linking. Audit the
  actual compiler/runtime components and their licenses and notices for each
  release build, including the GitHub Actions toolchain. Do not infer its
  complete obligations from the npm inventory.
- The interface uses platform fonts and does not bundle Inter. Lucide's license
  is included in the npm inventory. Confirm the provenance and distribution
  rights of the supplied logos and installer artwork separately.
- Electron/Chromium and all other included binaries, generated assets, and
  installer components still need a release-by-release distribution review.
