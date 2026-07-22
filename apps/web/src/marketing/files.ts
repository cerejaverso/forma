import type { AssetKind } from './types'

export type PreparedAsset = {
  name: string
  kind: AssetKind
  mimeType: string
  dataUrl: string
  notes: string
  width?: number
  height?: number
}

export const ACCEPTED_IMAGE_TYPES = 'image/png,image/jpeg,image/webp,image/svg+xml'
const acceptedMimeTypes = new Set(ACCEPTED_IMAGE_TYPES.split(','))

function readDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error ?? new Error('Não foi possível ler a imagem.'))
    reader.readAsDataURL(file)
  })
}

function readDimensions(dataUrl: string) {
  return new Promise<{ width?: number; height?: number }>((resolve) => {
    const image = new Image()
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight })
    image.onerror = () => resolve({})
    image.src = dataUrl
  })
}

export async function prepareAsset(file: File, kind: AssetKind, notes = ''): Promise<PreparedAsset> {
  if (!acceptedMimeTypes.has(file.type)) throw new Error(`${file.name}: use PNG, JPEG, WebP ou SVG.`)
  if (file.size > 8 * 1024 * 1024) throw new Error(`${file.name}: o limite por imagem é 8 MiB.`)
  const dataUrl = await readDataUrl(file)
  const dimensions = await readDimensions(dataUrl)
  return {
    name: file.name,
    kind,
    mimeType: file.type,
    dataUrl,
    notes,
    ...dimensions,
  }
}
