import {
  bastidorItemSchema,
  contentPieceSchema,
  personaMapSchema,
  type BastidorItem,
  type BastidorStatus,
  type ContentPiece,
  type PersonaMap,
} from '@forma/contracts'
import type { Row } from '@libsql/client'
import type { Database } from '../database.js'
import { parseJson, rowString } from '../database.js'

function personaFromRow(row: Row): PersonaMap {
  const parsed = personaMapSchema.safeParse(parseJson(rowString(row, 'map_json'), null))
  if (!parsed.success) {
    throw new Error('Persona map persistida é inválida.')
  }
  if (parsed.data.brandId !== rowString(row, 'brand_id')) {
    throw new Error('brandId do map_json diverge da coluna persona_maps.brand_id.')
  }
  return parsed.data
}

function bastidorFromRow(row: Row): BastidorItem {
  const parsed = bastidorItemSchema.safeParse(parseJson(rowString(row, 'item_json'), null))
  if (!parsed.success) {
    throw new Error('Bastidor persistido é inválido.')
  }
  if (parsed.data.brandId !== rowString(row, 'brand_id')) {
    throw new Error('brandId do item_json diverge da coluna bastidor_items.brand_id.')
  }
  if (parsed.data.status !== rowString(row, 'status')) {
    throw new Error('status do item_json diverge da coluna bastidor_items.status.')
  }
  return parsed.data
}

function pieceFromRow(row: Row): ContentPiece {
  const parsed = contentPieceSchema.safeParse(parseJson(rowString(row, 'piece_json'), null))
  if (!parsed.success) {
    throw new Error('Content piece persistida é inválida.')
  }
  if (parsed.data.brandId !== rowString(row, 'brand_id')) {
    throw new Error('brandId do piece_json diverge da coluna content_pieces.brand_id.')
  }
  if (parsed.data.argumentId !== rowString(row, 'argument_id')) {
    throw new Error('argumentId do piece_json diverge da coluna content_pieces.argument_id.')
  }
  if (parsed.data.format !== rowString(row, 'format')) {
    throw new Error('format do piece_json diverge da coluna content_pieces.format.')
  }
  return parsed.data
}

/**
 * Persistence for Content Studio rows (`persona_maps`, `bastidor_items`, `content_pieces`).
 * Ownership is enforced at the route layer via DomainRepository.getBrand.
 */
export class ContentStudioRepository {
  readonly #database: Database

  constructor(database: Database) {
    this.#database = database
  }

  async savePersonaMap(map: PersonaMap): Promise<PersonaMap> {
    const validated = personaMapSchema.parse(map)
    await this.#database.execute({
      sql: `INSERT INTO persona_maps (
        id, brand_id, map_json, name, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        brand_id = excluded.brand_id,
        map_json = excluded.map_json,
        name = excluded.name,
        updated_at = excluded.updated_at`,
      args: [
        validated.id,
        validated.brandId,
        JSON.stringify(validated),
        validated.name,
        validated.createdAt,
        validated.updatedAt,
      ],
    })
    const saved = await this.getPersonaMap(validated.brandId, validated.id)
    if (!saved) throw new Error('A persona foi salva, mas não pôde ser carregada.')
    return saved
  }

  async getPersonaMap(brandId: string, personaId: string): Promise<PersonaMap | null> {
    const result = await this.#database.execute({
      sql: `SELECT * FROM persona_maps
        WHERE brand_id = ? AND id = ?
        LIMIT 1`,
      args: [brandId, personaId],
    })
    const row = result.rows[0]
    return row ? personaFromRow(row) : null
  }

  async listPersonaMaps(brandId: string): Promise<PersonaMap[]> {
    const result = await this.#database.execute({
      sql: `SELECT * FROM persona_maps
        WHERE brand_id = ?
        ORDER BY updated_at DESC, id ASC`,
      args: [brandId],
    })
    return result.rows.map(personaFromRow)
  }

  async saveBastidor(item: BastidorItem): Promise<BastidorItem> {
    const validated = bastidorItemSchema.parse(item)
    await this.#database.execute({
      sql: `INSERT INTO bastidor_items (
        id, brand_id, item_json, status, score, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        brand_id = excluded.brand_id,
        item_json = excluded.item_json,
        status = excluded.status,
        score = excluded.score,
        updated_at = excluded.updated_at`,
      args: [
        validated.id,
        validated.brandId,
        JSON.stringify(validated),
        validated.status,
        validated.score,
        validated.createdAt,
        validated.updatedAt,
      ],
    })
    const saved = await this.getBastidor(validated.brandId, validated.id)
    if (!saved) throw new Error('O bastidor foi salvo, mas não pôde ser carregado.')
    return saved
  }

  async getBastidor(brandId: string, bastidorId: string): Promise<BastidorItem | null> {
    const result = await this.#database.execute({
      sql: `SELECT * FROM bastidor_items
        WHERE brand_id = ? AND id = ?
        LIMIT 1`,
      args: [brandId, bastidorId],
    })
    const row = result.rows[0]
    return row ? bastidorFromRow(row) : null
  }

  async listBastidores(
    brandId: string,
    status?: BastidorStatus,
  ): Promise<BastidorItem[]> {
    if (status) {
      const result = await this.#database.execute({
        sql: `SELECT * FROM bastidor_items
          WHERE brand_id = ? AND status = ?
          ORDER BY updated_at DESC, id ASC`,
        args: [brandId, status],
      })
      return result.rows.map(bastidorFromRow)
    }
    const result = await this.#database.execute({
      sql: `SELECT * FROM bastidor_items
        WHERE brand_id = ?
        ORDER BY updated_at DESC, id ASC`,
      args: [brandId],
    })
    return result.rows.map(bastidorFromRow)
  }

  async saveContentPiece(piece: ContentPiece): Promise<ContentPiece> {
    const validated = contentPieceSchema.parse(piece)
    await this.#database.execute({
      sql: `INSERT INTO content_pieces (
        id, brand_id, piece_json, argument_id, format, created_at
      ) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        brand_id = excluded.brand_id,
        piece_json = excluded.piece_json,
        argument_id = excluded.argument_id,
        format = excluded.format`,
      args: [
        validated.id,
        validated.brandId,
        JSON.stringify(validated),
        validated.argumentId,
        validated.format,
        validated.createdAt,
      ],
    })
    const saved = await this.getContentPiece(validated.brandId, validated.id)
    if (!saved) throw new Error('A peça foi salva, mas não pôde ser carregada.')
    return saved
  }

  async getContentPiece(brandId: string, pieceId: string): Promise<ContentPiece | null> {
    const result = await this.#database.execute({
      sql: `SELECT * FROM content_pieces
        WHERE brand_id = ? AND id = ?
        LIMIT 1`,
      args: [brandId, pieceId],
    })
    const row = result.rows[0]
    return row ? pieceFromRow(row) : null
  }

  async listContentPieces(
    brandId: string,
    argumentId?: string,
  ): Promise<ContentPiece[]> {
    if (argumentId) {
      const result = await this.#database.execute({
        sql: `SELECT * FROM content_pieces
          WHERE brand_id = ? AND argument_id = ?
          ORDER BY created_at DESC, id ASC`,
        args: [brandId, argumentId],
      })
      return result.rows.map(pieceFromRow)
    }
    const result = await this.#database.execute({
      sql: `SELECT * FROM content_pieces
        WHERE brand_id = ?
        ORDER BY created_at DESC, id ASC`,
      args: [brandId],
    })
    return result.rows.map(pieceFromRow)
  }
}
