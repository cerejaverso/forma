import { createHash, randomUUID } from 'node:crypto'
import type { Database } from './database.js'
import {
  MAX_ASSET_BYTES,
  rowBytes,
  rowNullableNumber,
  rowNullableString,
  rowNumber,
  rowString,
} from './database.js'

export const supportedAssetMimeTypes = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
] as const

export type SupportedAssetMimeType = (typeof supportedAssetMimeTypes)[number]

export type AssetRecord = {
  id: string
  userId: string
  brandId: string | null
  kind: string
  name: string
  filename: string
  notes: string
  mimeType: SupportedAssetMimeType
  byteSize: number
  sha256: string
  width: number | null
  height: number | null
  createdAt: string
  updatedAt: string
}

export type StoredAsset = AssetRecord & {
  content: Uint8Array
}

export type PutAssetInput = {
  id?: string
  userId: string
  brandId?: string | null
  kind: string
  name: string
  filename?: string
  notes?: string
  mimeType: SupportedAssetMimeType
  content: Uint8Array
  width?: number | null
  height?: number | null
}

export type UpdateAssetInput = {
  name?: string
  notes?: string
  kind?: string
}

export type DecodedAssetDataUrl = {
  mimeType: SupportedAssetMimeType
  content: Uint8Array
}

export class AssetValidationError extends Error {
  readonly code: string

  constructor(code: string, message: string) {
    super(message)
    this.name = 'AssetValidationError'
    this.code = code
  }
}

function hasRasterSignature(content: Uint8Array, mimeType: SupportedAssetMimeType) {
  const buffer = Buffer.from(content)
  if (mimeType === 'image/png') {
    return buffer.length >= 8 && buffer.subarray(0, 8).equals(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    )
  }
  if (mimeType === 'image/jpeg') {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
  }
  if (mimeType === 'image/webp') {
    return buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  }
  return true
}

function validateSvg(content: Uint8Array) {
  const source = Buffer.from(content).toString('utf8').replace(/^\uFEFF/, '').trim()
  if (!/^<svg[\s>]/i.test(source)) return false
  if (/<(?:script|foreignObject)\b/i.test(source)) return false
  if (/<!DOCTYPE|<!ENTITY/i.test(source)) return false
  if (/\son[a-z]+\s*=/i.test(source)) return false
  if (/(?:href|src)\s*=\s*["']\s*(?:javascript:|data:text\/html)/i.test(source)) return false
  if (/(?:href|src)\s*=\s*["']\s*(?:https?:)?\/\//i.test(source)) return false
  if (/url\(\s*["']?\s*(?:https?:)?\/\//i.test(source)) return false
  return true
}

export function decodeAssetDataUrl(dataUrl: string): DecodedAssetDataUrl {
  const match = /^data:(image\/(?:png|jpeg|webp)|image\/svg\+xml);base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl)
  if (!match) {
    throw new AssetValidationError(
      'INVALID_ASSET_DATA_URL',
      'Envie uma data URL PNG, JPEG, WebP ou SVG válida.',
    )
  }

  const mimeType = match[1] as SupportedAssetMimeType
  const encoded = match[2] ?? ''
  const buffer = Buffer.from(encoded, 'base64')
  const canonicalInput = encoded.replace(/=+$/, '')
  const canonicalOutput = buffer.toString('base64').replace(/=+$/, '')
  if (!buffer.length || canonicalInput !== canonicalOutput) {
    throw new AssetValidationError('INVALID_ASSET_BASE64', 'O conteúdo base64 do ativo é inválido.')
  }
  if (buffer.byteLength > MAX_ASSET_BYTES) {
    throw new AssetValidationError('ASSET_TOO_LARGE', 'O ativo excede o limite de 8 MiB.')
  }
  if (mimeType === 'image/svg+xml' ? !validateSvg(buffer) : !hasRasterSignature(buffer, mimeType)) {
    throw new AssetValidationError(
      'INVALID_ASSET_SIGNATURE',
      'O conteúdo do ativo não corresponde ao formato informado.',
    )
  }

  return { mimeType, content: buffer }
}

export function assetToDataUrl(asset: Pick<StoredAsset, 'mimeType' | 'content'>) {
  return `data:${asset.mimeType};base64,${Buffer.from(asset.content).toString('base64')}`
}

function assetFromRow(row: Parameters<typeof rowString>[0]): AssetRecord {
  return {
    id: rowString(row, 'id'),
    userId: rowString(row, 'user_id'),
    brandId: rowNullableString(row, 'brand_id'),
    kind: rowString(row, 'kind'),
    name: rowString(row, 'name'),
    filename: rowString(row, 'filename'),
    notes: rowString(row, 'notes'),
    mimeType: rowString(row, 'mime_type') as SupportedAssetMimeType,
    byteSize: rowNumber(row, 'byte_size'),
    sha256: rowString(row, 'sha256'),
    width: rowNullableNumber(row, 'width'),
    height: rowNullableNumber(row, 'height'),
    createdAt: rowString(row, 'created_at'),
    updatedAt: rowString(row, 'updated_at'),
  }
}

export interface AssetStore {
  put(input: PutAssetInput): Promise<AssetRecord>
  update(userId: string, assetId: string, input: UpdateAssetInput): Promise<AssetRecord | null>
  promoteLogo(userId: string, brandId: string, assetId: string): Promise<AssetRecord | null>
  listForBrand(userId: string, brandId: string): Promise<AssetRecord[]>
  get(userId: string, assetId: string): Promise<AssetRecord | null>
  getContent(userId: string, assetId: string): Promise<StoredAsset | null>
  getMany(userId: string, assetIds: string[], includeContent?: boolean): Promise<StoredAsset[] | AssetRecord[]>
  delete(userId: string, assetId: string): Promise<boolean>
}

export class TursoBlobAssetStore implements AssetStore {
  // TODO(storage): trocar apenas este adapter por object storage antes de escalar;
  // metadados e contratos HTTP não dependem do BLOB do Turso.
  readonly #database: Database

  constructor(database: Database) {
    this.#database = database
  }

  async put(input: PutAssetInput) {
    if (input.content.byteLength === 0 || input.content.byteLength > MAX_ASSET_BYTES) {
      throw new AssetValidationError('ASSET_TOO_LARGE', 'O ativo deve ter no máximo 8 MiB.')
    }

    const id = input.id ?? randomUUID()
    const now = new Date().toISOString()
    const filename = (input.filename || input.name || 'ativo').trim().slice(0, 240)
    const sha256 = createHash('sha256').update(input.content).digest('hex')
    await this.#database.execute({
      sql: `INSERT INTO assets(
        id, user_id, brand_id, kind, name, filename, notes, mime_type, byte_size,
        sha256, content, width, height, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        id,
        input.userId,
        input.brandId ?? null,
        input.kind,
        input.name.trim().slice(0, 160) || 'Ativo sem título',
        filename,
        input.notes?.trim().slice(0, 2_000) ?? '',
        input.mimeType,
        input.content.byteLength,
        sha256,
        input.content,
        input.width ?? null,
        input.height ?? null,
        now,
        now,
      ],
    })

    const created = await this.get(input.userId, id)
    if (!created) throw new Error('O ativo foi salvo, mas não pôde ser carregado.')
    return created
  }

  async update(userId: string, assetId: string, input: UpdateAssetInput) {
    const current = await this.get(userId, assetId)
    if (!current) return null

    const name = input.name !== undefined
      ? input.name.trim().slice(0, 160) || current.name
      : current.name
    const notes = input.notes !== undefined
      ? input.notes.trim().slice(0, 2_000)
      : current.notes
    const kind = input.kind ?? current.kind
    const now = new Date().toISOString()

    await this.#database.execute({
      sql: `UPDATE assets SET name = ?, notes = ?, kind = ?, updated_at = ?
        WHERE id = ? AND user_id = ?`,
      args: [name, notes, kind, now, assetId, userId],
    })
    return this.get(userId, assetId)
  }

  async promoteLogo(userId: string, brandId: string, assetId: string) {
    const current = await this.get(userId, assetId)
    if (!current || current.brandId !== brandId) return null
    if (current.kind !== 'logo' && current.kind !== 'logo-variation') return null

    const now = new Date().toISOString()
    await this.#database.execute({
      sql: `UPDATE assets SET kind = 'logo-variation', updated_at = ?
        WHERE user_id = ? AND brand_id = ? AND kind = 'logo' AND id != ?`,
      args: [now, userId, brandId, assetId],
    })
    await this.#database.execute({
      sql: `UPDATE assets SET kind = 'logo', updated_at = ?
        WHERE id = ? AND user_id = ? AND brand_id = ?`,
      args: [now, assetId, userId, brandId],
    })
    return this.get(userId, assetId)
  }

  async listForBrand(userId: string, brandId: string) {
    const result = await this.#database.execute({
      sql: `SELECT id, user_id, brand_id, kind, name, filename, notes, mime_type, byte_size,
        sha256, width, height, created_at, updated_at
        FROM assets WHERE user_id = ? AND brand_id = ? ORDER BY created_at DESC`,
      args: [userId, brandId],
    })
    return result.rows.map(assetFromRow)
  }

  async get(userId: string, assetId: string) {
    const result = await this.#database.execute({
      sql: `SELECT id, user_id, brand_id, kind, name, filename, notes, mime_type, byte_size,
        sha256, width, height, created_at, updated_at
        FROM assets WHERE id = ? AND user_id = ? LIMIT 1`,
      args: [assetId, userId],
    })
    const row = result.rows[0]
    return row ? assetFromRow(row) : null
  }

  async getContent(userId: string, assetId: string) {
    const result = await this.#database.execute({
      sql: `SELECT id, user_id, brand_id, kind, name, filename, notes, mime_type, byte_size,
        sha256, width, height, created_at, updated_at, content
        FROM assets WHERE id = ? AND user_id = ? LIMIT 1`,
      args: [assetId, userId],
    })
    const row = result.rows[0]
    return row ? { ...assetFromRow(row), content: rowBytes(row, 'content') } : null
  }

  async getMany(userId: string, assetIds: string[], includeContent = false) {
    const uniqueIds = [...new Set(assetIds)].slice(0, 100)
    if (uniqueIds.length === 0) return []
    const placeholders = uniqueIds.map(() => '?').join(', ')
    const result = await this.#database.execute({
      sql: `SELECT id, user_id, brand_id, kind, name, filename, notes, mime_type, byte_size,
        sha256, width, height, created_at, updated_at${includeContent ? ', content' : ''}
        FROM assets WHERE user_id = ? AND id IN (${placeholders})`,
      args: [userId, ...uniqueIds],
    })
    if (!includeContent) return result.rows.map(assetFromRow)
    return result.rows.map((row) => ({ ...assetFromRow(row), content: rowBytes(row, 'content') }))
  }

  async delete(userId: string, assetId: string) {
    const result = await this.#database.execute({
      sql: 'DELETE FROM assets WHERE id = ? AND user_id = ?',
      args: [assetId, userId],
    })
    return result.rowsAffected > 0
  }
}
