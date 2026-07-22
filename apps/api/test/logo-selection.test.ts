import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { rankBrandLogos } from '../src/creative-service.js'

function logo(partial: {
  id: string
  kind?: 'logo' | 'logo-variation'
  name: string
  notes?: string
  width?: number
  height?: number
}) {
  return {
    id: partial.id,
    kind: partial.kind ?? 'logo-variation',
    name: partial.name,
    notes: partial.notes ?? '',
    width: partial.width ?? null,
    height: partial.height ?? null,
  }
}

describe('rankBrandLogos', () => {
  it('prioriza o símbolo em formatos verticais', () => {
    const ranked = rankBrandLogos([
      logo({
        id: 'horizontal',
        kind: 'logo',
        name: 'Lockup horizontal',
        notes: 'Versão horizontal do logotipo completo para banners.',
        width: 1200,
        height: 320,
      }),
      logo({
        id: 'symbol',
        name: 'Símbolo',
        notes: 'Ícone compacto para stories e espaços pequenos.',
        width: 512,
        height: 512,
      }),
    ], { aspectRatio: '9:16', placement: 'instagram-stories' })

    assert.equal(ranked[0]?.id, 'symbol')
  })

  it('prioriza o lockup horizontal em capas largas', () => {
    const ranked = rankBrandLogos([
      logo({
        id: 'symbol',
        kind: 'logo',
        name: 'Símbolo',
        notes: 'Marca isolada / símbolo.',
        width: 400,
        height: 400,
      }),
      logo({
        id: 'wide',
        name: 'Assinatura horizontal',
        notes: 'Lockup horizontal wordmark para capas e banners.',
        width: 1400,
        height: 360,
      }),
    ], { aspectRatio: '16:9', creativeBrief: 'Capa do YouTube com oferta da semana.' })

    assert.equal(ranked[0]?.id, 'wide')
  })

  it('usa a principal quando não há sinal de contexto', () => {
    const ranked = rankBrandLogos([
      logo({ id: 'a', kind: 'logo-variation', name: 'Alt' }),
      logo({ id: 'b', kind: 'logo', name: 'Principal' }),
    ], {})

    assert.equal(ranked[0]?.id, 'b')
  })
})
