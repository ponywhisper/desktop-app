const { execSync } = require('node:child_process')
const { readFileSync, readdirSync, writeFileSync } = require('node:fs')
const path = require('node:path')

// The npm dependency tree is a conservative superset of packaged production code,
// including dependencies bundled into the renderer. Fail closed on unknown licenses.
module.exports = async function prepareLicenseNotices(context) {
  const root = context.packager.projectDir
  const output = execSync('npm ls --omit=dev --all --parseable', { cwd: root, encoding: 'utf8' })
  const paths = [...new Set(output.trim().split(/\r?\n/).slice(1))]
  const overrides = {
    'audiotee@0.0.6': 'audiotee-MIT.txt',
    'lazy-val@1.0.5': 'lazy-val-MIT.txt'
  }
  const entries = paths.map((directory) => {
    const pkg = JSON.parse(readFileSync(path.join(directory, 'package.json'), 'utf8'))
    const id = `${pkg.name}@${pkg.version}`
    const files = readdirSync(directory).filter((name) => /^(licen[cs]e|copying|notice)(\..*)?$/i.test(name)).sort()
    const override = overrides[id]
    if (!files.length && !override) throw new Error(`Missing license text for ${id}`)
    const texts = override
      ? [readFileSync(path.join(root, 'scripts', 'licenses', override), 'utf8')]
      : files.map((name) => readFileSync(path.join(directory, name), 'utf8'))
    return { id, license: pkg.license || 'See license text', texts }
  }).sort((a, b) => a.id.localeCompare(b.id, 'en'))
  const sections = entries.map(({ id, license, texts }) => `${id} (${license})\n${'='.repeat(72)}\n\n${texts.join('\n\n').trim()}\n`)
  writeFileSync(path.join(root, 'build', 'THIRD-PARTY-LICENSES.txt'), [
    'Third-party npm dependency notices',
    'This inventory includes the installed production dependency tree, including code bundled into the renderer.',
    'Electron and Chromium notices are distributed separately with the application.',
    '', ...sections
  ].join('\n'))
}
