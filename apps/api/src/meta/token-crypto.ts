/**
 * Encrypt Meta access tokens at rest (AES-256-GCM).
 * Legacy plaintext values (without prefix) still decrypt transparently.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'

export const META_TOKEN_CIPHER_PREFIX = 'enc:v1:'

function keyFromMaterial(material: string): Buffer {
  const trimmed = material.trim()
  if (!trimmed) throw new Error('Chave de criptografia de token Meta ausente.')
  return createHash('sha256').update(trimmed, 'utf8').digest()
}

export function isEncryptedMetaAccessToken(stored: string): boolean {
  return stored.startsWith(META_TOKEN_CIPHER_PREFIX)
}

export function encryptMetaAccessToken(plaintext: string, keyMaterial: string): string {
  const token = plaintext.trim()
  if (token.length < 8) throw new Error('access_token inválido para criptografia.')
  if (isEncryptedMetaAccessToken(token)) return token

  const key = keyFromMaterial(keyMaterial)
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const encrypted = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return META_TOKEN_CIPHER_PREFIX + Buffer.concat([iv, tag, encrypted]).toString('base64url')
}

export function decryptMetaAccessToken(stored: string, keyMaterial: string): string {
  const value = stored.trim()
  if (!isEncryptedMetaAccessToken(value)) return value

  const payload = Buffer.from(value.slice(META_TOKEN_CIPHER_PREFIX.length), 'base64url')
  if (payload.length < 12 + 16 + 1) {
    throw new Error('Token Meta cifrado inválido.')
  }
  const iv = payload.subarray(0, 12)
  const tag = payload.subarray(12, 28)
  const data = payload.subarray(28)
  const key = keyFromMaterial(keyMaterial)
  const decipher = createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8')
}
