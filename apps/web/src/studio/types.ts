import type { Edge, Node, XYPosition } from '@xyflow/react'
import type { GenerationAspectRatio } from '@forma/contracts'

export const referenceRoles = [
  {
    id: 'include',
    label: 'Aparecer',
    shortLabel: 'Na imagem',
    description: 'Preservar o elemento no resultado.',
  },
  {
    id: 'reference',
    label: 'Referência',
    shortLabel: 'Referência',
    description: 'Usar como contexto visual, sem copiar literalmente.',
  },
  {
    id: 'style',
    label: 'Transferir estilo',
    shortLabel: 'Estilo',
    description: 'Herdar paleta, materialidade e linguagem visual.',
  },
  {
    id: 'background',
    label: 'Usar como fundo',
    shortLabel: 'Fundo',
    description: 'Usar o cenário e a composição como base.',
  },
] as const

export type ReferenceRoleId = (typeof referenceRoles)[number]['id']

export type PromptInput = {
  imageNodeId: string
  key: string
  role: ReferenceRoleId
  instruction: string
  name: string
  src: string
}

export type ImageNodeData = {
  kind: 'image'
  src: string
  name: string
  meta: string
  origin: 'sample' | 'upload' | 'generated' | 'library' | 'pending'
  width?: number
  height?: number
  generationLabel?: string
  isLoading?: boolean
  generationError?: boolean
  generationControls?: PromptGenerationControls
} & Record<string, unknown>

export type PromptAspectRatioId =
  | 'square'
  | 'widescreen'
  | 'portrait'
  | 'social-portrait'
  | 'pin'
  | 'classic'
  | 'editorial'

export type PromptOutputControls = {
  aspectRatioId: PromptAspectRatioId
}

export type PromptLightControls = {
  color: string
  angle: number
  distance: number
  intensity: number
  softness: number
}

export type PromptCameraControls = {
  yaw: number
  pitch: number
  depth: number
}

export type PromptGenerationControls = {
  output: PromptOutputControls
  light: PromptLightControls
  camera: PromptCameraControls
}

export type PromptAspectRatioPreset = {
  id: PromptAspectRatioId
  label: string
  size: `${number}x${number}`
  width: number
  height: number
  aspectRatio: GenerationAspectRatio
}

export type PromptNodeData = {
  kind: 'prompt'
  title: string
  prompt: string
  inputs: PromptInput[]
  controls: PromptGenerationControls
  status: 'idle' | 'generating' | 'complete' | 'error'
  focusNonce?: number
} & Record<string, unknown>

export type ImageStudioNode = Node<ImageNodeData, 'image'>
export type PromptStudioNode = Node<PromptNodeData, 'prompt'>
export type StudioNode = ImageStudioNode | PromptStudioNode

export type StudioEdge = Edge<
  {
    kind: 'reference' | 'generation'
  }
>

export type ActionPickerState = {
  sourceIds: string[]
  screen: XYPosition
  flow: XYPosition
}

export type ToastState = {
  id: number
  message: string
  tone?: 'neutral' | 'success' | 'warning'
}
