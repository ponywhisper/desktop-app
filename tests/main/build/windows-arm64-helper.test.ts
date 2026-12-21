import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

const { verifyHelperBytes } = createRequire(import.meta.url)('../../../scripts/verify-windows-arm64.cjs') as {
  verifyHelperBytes: (source: Buffer, packaged: Buffer) => void
}

function pe(machine: number): Buffer {
  const bytes = Buffer.alloc(128)
  bytes.writeUInt32LE(64, 0x3c)
  bytes.write('PE\0\0', 64, 'ascii')
  bytes.writeUInt16LE(machine, 68)
  return bytes
}

describe('ARM64 audio helper packaging', () => {
  it('accepts an unmodified ARM64 executable', () => {
    const binary = pe(0xaa64)
    expect(() => verifyHelperBytes(binary, Buffer.from(binary))).not.toThrow()
  })
  it('rejects an x64 helper or trailing bytes from a merged resource', () => {
    const x64 = pe(0x8664)
    const arm64 = pe(0xaa64)
    expect(() => verifyHelperBytes(x64, Buffer.from(x64))).toThrow()
    expect(() => verifyHelperBytes(arm64, Buffer.concat([arm64, Buffer.alloc(8)]))).toThrow()
  })
})
