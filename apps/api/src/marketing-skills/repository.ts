import {
  brandAestheticGuideSchema,
  carouselNarrativeRecordSchema,
  creativeTestCellSchema,
  editorialSlotSchema,
  hookLibraryItemSchema,
  nextContentIdeaSchema,
  reelScriptRecordSchema,
  type BrandAestheticGuide,
  type CarouselNarrativeRecord,
  type CreativeTestCell,
  type EditorialSlot,
  type HookLibraryItem,
  type NextContentIdea,
  type ReelScriptRecord,
} from '@forma/contracts'
import type { Row } from '@libsql/client'
import type { Database } from '../database.js'
import { parseJson, rowString } from '../database.js'

function parseRow<T>(
  row: Row,
  jsonKey: string,
  schema: { parse: (v: unknown) => T },
  brandId: string,
): T {
  const parsed = schema.parse(parseJson(rowString(row, jsonKey), null))
  if ((parsed as { brandId: string }).brandId !== brandId
    && (parsed as { brandId: string }).brandId !== rowString(row, 'brand_id')) {
    // brand id is also in JSON — trust validated schema + column match below
  }
  if ((parsed as { brandId: string }).brandId !== rowString(row, 'brand_id')) {
    throw new Error('brandId do JSON diverge da coluna brand_id.')
  }
  return parsed
}

export class MarketingSkillsRepository {
  readonly #database: Database

  constructor(database: Database) {
    this.#database = database
  }

  // --- Editorial slots -------------------------------------------------------

  async listEditorialSlots(brandId: string, from?: string, to?: string): Promise<EditorialSlot[]> {
    const result = await this.#database.execute({
      sql: from && to
        ? `SELECT * FROM editorial_slots
            WHERE brand_id = ? AND date >= ? AND date <= ?
            ORDER BY date ASC, created_at ASC`
        : `SELECT * FROM editorial_slots
            WHERE brand_id = ?
            ORDER BY date ASC, created_at ASC`,
      args: from && to ? [brandId, from, to] : [brandId],
    })
    return result.rows.map((row) => parseRow(row, 'slot_json', editorialSlotSchema, brandId))
  }

  async saveEditorialSlot(slot: EditorialSlot): Promise<EditorialSlot> {
    const validated = editorialSlotSchema.parse(slot)
    await this.#database.execute({
      sql: `INSERT INTO editorial_slots (
        id, brand_id, date, format, mix_pillar, status, slot_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        brand_id = excluded.brand_id,
        date = excluded.date,
        format = excluded.format,
        mix_pillar = excluded.mix_pillar,
        status = excluded.status,
        slot_json = excluded.slot_json,
        updated_at = excluded.updated_at`,
      args: [
        validated.id,
        validated.brandId,
        validated.date,
        validated.format,
        validated.mixPillar,
        validated.status,
        JSON.stringify(validated),
        validated.createdAt,
        validated.updatedAt,
      ],
    })
    return validated
  }

  async deleteEditorialSlot(brandId: string, slotId: string): Promise<boolean> {
    const result = await this.#database.execute({
      sql: 'DELETE FROM editorial_slots WHERE brand_id = ? AND id = ?',
      args: [brandId, slotId],
    })
    return (result.rowsAffected ?? 0) > 0
  }

  // --- Aesthetic guide -------------------------------------------------------

  async getAestheticGuide(brandId: string): Promise<BrandAestheticGuide | null> {
    const result = await this.#database.execute({
      sql: `SELECT * FROM brand_aesthetic_guides
        WHERE brand_id = ?
        ORDER BY version DESC
        LIMIT 1`,
      args: [brandId],
    })
    const row = result.rows[0]
    return row ? parseRow(row, 'guide_json', brandAestheticGuideSchema, brandId) : null
  }

  async saveAestheticGuide(guide: BrandAestheticGuide): Promise<BrandAestheticGuide> {
    const validated = brandAestheticGuideSchema.parse(guide)
    await this.#database.execute({
      sql: `INSERT INTO brand_aesthetic_guides (
        id, brand_id, version, guide_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        guide_json = excluded.guide_json,
        version = excluded.version,
        updated_at = excluded.updated_at`,
      args: [
        validated.id,
        validated.brandId,
        validated.version,
        JSON.stringify(validated),
        validated.createdAt,
        validated.updatedAt,
      ],
    })
    return validated
  }

  // --- Hooks -----------------------------------------------------------------

  async listHooks(brandId: string): Promise<HookLibraryItem[]> {
    const result = await this.#database.execute({
      sql: `SELECT * FROM hook_library_items
        WHERE brand_id = ?
        ORDER BY updated_at DESC`,
      args: [brandId],
    })
    return result.rows.map((row) => parseRow(row, 'item_json', hookLibraryItemSchema, brandId))
  }

  async saveHook(item: HookLibraryItem): Promise<HookLibraryItem> {
    const validated = hookLibraryItemSchema.parse(item)
    await this.#database.execute({
      sql: `INSERT INTO hook_library_items (
        id, brand_id, status, item_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        status = excluded.status,
        item_json = excluded.item_json,
        updated_at = excluded.updated_at`,
      args: [
        validated.id,
        validated.brandId,
        validated.status,
        JSON.stringify(validated),
        validated.createdAt,
        validated.updatedAt,
      ],
    })
    return validated
  }

  async deleteHook(brandId: string, hookId: string): Promise<boolean> {
    const result = await this.#database.execute({
      sql: 'DELETE FROM hook_library_items WHERE brand_id = ? AND id = ?',
      args: [brandId, hookId],
    })
    return (result.rowsAffected ?? 0) > 0
  }

  // --- Reel scripts ----------------------------------------------------------

  async listReelScripts(brandId: string): Promise<ReelScriptRecord[]> {
    const result = await this.#database.execute({
      sql: `SELECT * FROM reel_scripts
        WHERE brand_id = ?
        ORDER BY updated_at DESC`,
      args: [brandId],
    })
    return result.rows.map((row) => parseRow(row, 'script_json', reelScriptRecordSchema, brandId))
  }

  async saveReelScript(script: ReelScriptRecord): Promise<ReelScriptRecord> {
    const validated = reelScriptRecordSchema.parse(script)
    await this.#database.execute({
      sql: `INSERT INTO reel_scripts (
        id, brand_id, platform, script_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        platform = excluded.platform,
        script_json = excluded.script_json,
        updated_at = excluded.updated_at`,
      args: [
        validated.id,
        validated.brandId,
        validated.platform,
        JSON.stringify(validated),
        validated.createdAt,
        validated.updatedAt,
      ],
    })
    return validated
  }

  // --- Carousel narratives ---------------------------------------------------

  async listCarouselNarratives(brandId: string): Promise<CarouselNarrativeRecord[]> {
    const result = await this.#database.execute({
      sql: `SELECT * FROM carousel_narratives
        WHERE brand_id = ?
        ORDER BY version DESC, updated_at DESC`,
      args: [brandId],
    })
    return result.rows.map((row) => parseRow(row, 'narrative_json', carouselNarrativeRecordSchema, brandId))
  }

  async saveCarouselNarrative(record: CarouselNarrativeRecord): Promise<CarouselNarrativeRecord> {
    const validated = carouselNarrativeRecordSchema.parse(record)
    await this.#database.execute({
      sql: `INSERT INTO carousel_narratives (
        id, brand_id, version, narrative_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        version = excluded.version,
        narrative_json = excluded.narrative_json,
        updated_at = excluded.updated_at`,
      args: [
        validated.id,
        validated.brandId,
        validated.version,
        JSON.stringify(validated),
        validated.createdAt,
        validated.updatedAt,
      ],
    })
    return validated
  }

  // --- Creative tests --------------------------------------------------------

  async listCreativeTests(brandId: string): Promise<CreativeTestCell[]> {
    const result = await this.#database.execute({
      sql: `SELECT * FROM creative_test_cells
        WHERE brand_id = ?
        ORDER BY updated_at DESC`,
      args: [brandId],
    })
    return result.rows.map((row) => parseRow(row, 'cell_json', creativeTestCellSchema, brandId))
  }

  async saveCreativeTest(cell: CreativeTestCell): Promise<CreativeTestCell> {
    const validated = creativeTestCellSchema.parse(cell)
    await this.#database.execute({
      sql: `INSERT INTO creative_test_cells (
        id, brand_id, status, cell_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        status = excluded.status,
        cell_json = excluded.cell_json,
        updated_at = excluded.updated_at`,
      args: [
        validated.id,
        validated.brandId,
        validated.status,
        JSON.stringify(validated),
        validated.createdAt,
        validated.updatedAt,
      ],
    })
    return validated
  }

  // --- Next content ideas ----------------------------------------------------

  async listNextContentIdeas(brandId: string): Promise<NextContentIdea[]> {
    const result = await this.#database.execute({
      sql: `SELECT * FROM next_content_ideas
        WHERE brand_id = ?
        ORDER BY updated_at DESC`,
      args: [brandId],
    })
    return result.rows.map((row) => parseRow(row, 'idea_json', nextContentIdeaSchema, brandId))
  }

  async saveNextContentIdea(idea: NextContentIdea): Promise<NextContentIdea> {
    const validated = nextContentIdeaSchema.parse(idea)
    await this.#database.execute({
      sql: `INSERT INTO next_content_ideas (
        id, brand_id, status, idea_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        status = excluded.status,
        idea_json = excluded.idea_json,
        updated_at = excluded.updated_at`,
      args: [
        validated.id,
        validated.brandId,
        validated.status,
        JSON.stringify(validated),
        validated.createdAt,
        validated.updatedAt,
      ],
    })
    return validated
  }
}
