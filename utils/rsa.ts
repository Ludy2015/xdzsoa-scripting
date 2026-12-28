// 来自原项目 xdzsoa/lib/resource/public.pem 的 RSA 公钥（URL-safe Base64）
const PUBLIC_KEY_BODY =
  "MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQCXSRswIYOTCNDC4IG754ZawCa-W6PndPsJDm3CjMDmEqL8NhfjNEyp3LUVje1CoJm6IP9VRmRWTtdZEfYH0kZb4QSSIWQFUG_Eb11hEihPEcHe4VaAJvEqUDpKzUoa-oBHL0tg4nQLJjO_qQdiT3P5XGD2cleicejYHRq_O0THMwIDAQAB"

const BASE64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"

function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/-/g, "+").replace(/_/g, "/").replace(/[^A-Za-z0-9+/=]/g, "")
  const padLen = clean.endsWith("==") ? 2 : clean.endsWith("=") ? 1 : 0
  const out = new Uint8Array((clean.length * 3) / 4 - padLen)
  let outIdx = 0

  for (let i = 0; i < clean.length; i += 4) {
    const c1 = BASE64_CHARS.indexOf(clean[i])
    const c2 = BASE64_CHARS.indexOf(clean[i + 1])
    const c3 = clean[i + 2] === "=" ? 0 : BASE64_CHARS.indexOf(clean[i + 2])
    const c4 = clean[i + 3] === "=" ? 0 : BASE64_CHARS.indexOf(clean[i + 3])

    const triplet = (c1 << 18) | (c2 << 12) | (c3 << 6) | c4
    if (outIdx < out.length) out[outIdx++] = (triplet >> 16) & 0xff
    if (outIdx < out.length) out[outIdx++] = (triplet >> 8) & 0xff
    if (outIdx < out.length) out[outIdx++] = triplet & 0xff
  }
  return out
}

function bytesToBase64(bytes: Uint8Array): string {
  let result = ""
  for (let i = 0; i < bytes.length; i += 3) {
    const b1 = bytes[i]
    const hasB2 = i + 1 < bytes.length
    const hasB3 = i + 2 < bytes.length
    const b2 = hasB2 ? bytes[i + 1] : 0
    const b3 = hasB3 ? bytes[i + 2] : 0

    const triplet = (b1 << 16) | (b2 << 8) | b3
    result += BASE64_CHARS[(triplet >> 18) & 0x3f]
    result += BASE64_CHARS[(triplet >> 12) & 0x3f]
    result += hasB2 ? BASE64_CHARS[(triplet >> 6) & 0x3f] : "="
    result += hasB3 ? BASE64_CHARS[triplet & 0x3f] : "="
  }
  return result
}

function utf8ToBytes(text: string): Uint8Array {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(text)
  }
  const encoded = unescape(encodeURIComponent(text))
  const bytes = new Uint8Array(encoded.length)
  for (let i = 0; i < encoded.length; i++) {
    bytes[i] = encoded.charCodeAt(i)
  }
  return bytes
}

function readDerLength(bytes: Uint8Array, offset: number): { length: number; next: number } {
  const first = bytes[offset]
  if ((first & 0x80) === 0) {
    return { length: first, next: offset + 1 }
  }
  const numBytes = first & 0x7f
  let length = 0
  for (let i = 0; i < numBytes; i++) {
    length = (length << 8) | bytes[offset + 1 + i]
  }
  return { length, next: offset + 1 + numBytes }
}

/**
 * 解析 X.509 SubjectPublicKeyInfo DER 格式的 RSA 公钥，提取模数 n 和指数 e
 */
function parseRsaPublicKey(der: Uint8Array): { n: bigint; e: bigint; keySizeBytes: number } {
  let pos = 0
  if (der[pos++] !== 0x30) throw new Error("Invalid DER: expected SEQUENCE")
  pos = readDerLength(der, pos).next

  // AlgorithmIdentifier SEQUENCE，直接跳过
  if (der[pos++] !== 0x30) throw new Error("Invalid DER: expected AlgorithmIdentifier")
  const algLen = readDerLength(der, pos)
  pos = algLen.next + algLen.length

  // BIT STRING
  if (der[pos++] !== 0x03) throw new Error("Invalid DER: expected BIT STRING")
  const bitLen = readDerLength(der, pos)
  pos = bitLen.next
  pos++ // 跳过 unused bits 字节 (0x00)

  // RSAPublicKey SEQUENCE
  if (der[pos++] !== 0x30) throw new Error("Invalid DER: expected RSAPublicKey SEQUENCE")
  pos = readDerLength(der, pos).next

  // modulus INTEGER
  if (der[pos++] !== 0x02) throw new Error("Invalid DER: expected modulus INTEGER")
  const nLen = readDerLength(der, pos)
  pos = nLen.next
  const nBytes = der.slice(pos, pos + nLen.length)
  pos += nLen.length

  // publicExponent INTEGER
  if (der[pos++] !== 0x02) throw new Error("Invalid DER: expected exponent INTEGER")
  const eLen = readDerLength(der, pos)
  pos = eLen.next
  const eBytes = der.slice(pos, pos + eLen.length)

  const n = bytesToBigInt(nBytes)
  const e = bytesToBigInt(eBytes)
  const keySizeBytes = Math.ceil(n.toString(16).length / 2)
  return { n, e, keySizeBytes }
}

function bytesToBigInt(bytes: Uint8Array): bigint {
  let hex = ""
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0")
  }
  return hex.length === 0 ? 0n : BigInt("0x" + hex)
}

function bigIntToBytes(value: bigint, length: number): Uint8Array {
  const hex = value.toString(16).padStart(length * 2, "0")
  const out = new Uint8Array(length)
  for (let i = 0; i < length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  }
  return out
}

function modPow(base: bigint, exp: bigint, mod: bigint): bigint {
  let result = 1n
  let b = base % mod
  let e = exp
  while (e > 0n) {
    if ((e & 1n) === 1n) {
      result = (result * b) % mod
    }
    b = (b * b) % mod
    e >>= 1n
  }
  return result
}

function randomNonZeroByte(): number {
  const cryptoObj = (globalThis as { crypto?: { getRandomValues?: (arr: Uint8Array) => Uint8Array } }).crypto
  if (cryptoObj && typeof cryptoObj.getRandomValues === "function") {
    const buf = new Uint8Array(1)
    let val = 0
    while (val === 0) {
      cryptoObj.getRandomValues(buf)
      val = buf[0]
    }
    return val
  }
  return Math.floor(Math.random() * 255) + 1
}

/**
 * 使用原项目公钥对字符串进行 RSA PKCS#1 v1.5 加密并返回 Base64
 */
export function rsaEncryptString(content: string): string {
  const { n, e, keySizeBytes } = parseRsaPublicKey(base64ToBytes(PUBLIC_KEY_BODY))
  const msgBytes = utf8ToBytes(content)
  if (msgBytes.length > keySizeBytes - 11) {
    throw new Error(`加密内容过长（最多 ${keySizeBytes - 11} 字节）`)
  }

  const em = new Uint8Array(keySizeBytes)
  em[0] = 0x00
  em[1] = 0x02
  const psLen = keySizeBytes - msgBytes.length - 3
  for (let i = 0; i < psLen; i++) {
    em[2 + i] = randomNonZeroByte()
  }
  em[2 + psLen] = 0x00
  em.set(msgBytes, 3 + psLen)

  const m = bytesToBigInt(em)
  const c = modPow(m, e, n)
  return bytesToBase64(bigIntToBytes(c, keySizeBytes))
}
