const fs = require('node:fs/promises')
const path = require('node:path')

/** Fail packaging if the ARM64 test accidentally contains a different audio helper. */
function verifyHelperBytes(source, packaged) {
  if (!source.equals(packaged)) throw new Error('Packaged audio helper does not match the ARM64 helper')
  const headerOffset = source.readUInt32LE(0x3c)
  if (source.toString('ascii', headerOffset, headerOffset + 4) !== 'PE\0\0' || source.readUInt16LE(headerOffset + 4) !== 0xaa64) {
    throw new Error('Audio helper is not an ARM64 PE executable')
  }
}

module.exports = async function verifyWindowsArm64(context) {
  if (context.electronPlatformName !== 'win32') throw new Error('ARM64 test configuration requires Windows packaging')
  const source = await fs.readFile(path.join(__dirname, '..', 'build', 'windows-loopback-arm64.exe'))
  const packaged = await fs.readFile(path.join(context.appOutDir, 'resources', 'windows-loopback.exe'))
  verifyHelperBytes(source, packaged)
}
module.exports.verifyHelperBytes = verifyHelperBytes
