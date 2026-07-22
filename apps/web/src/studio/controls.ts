import type {
  PromptAspectRatioPreset,
  PromptCameraControls,
  PromptGenerationControls,
  PromptLightControls,
} from './types'

export const aspectRatioPresets: PromptAspectRatioPreset[] = [
  {
    id: 'square',
    label: '1:1',
    size: '1024x1024',
    width: 1024,
    height: 1024,
    aspectRatio: '1:1',
  },
  {
    id: 'widescreen',
    label: '16:9',
    size: '1792x1008',
    width: 1792,
    height: 1008,
    aspectRatio: '16:9',
  },
  {
    id: 'portrait',
    label: '9:16',
    size: '1008x1792',
    width: 1008,
    height: 1792,
    aspectRatio: '9:16',
  },
  {
    id: 'social-portrait',
    label: '4:5',
    size: '1024x1280',
    width: 1024,
    height: 1280,
    aspectRatio: '4:5',
  },
  {
    id: 'pin',
    label: '2:3',
    size: '1024x1536',
    width: 1024,
    height: 1536,
    aspectRatio: '2:3',
  },
  {
    id: 'classic',
    label: '4:3',
    size: '1536x1152',
    width: 1536,
    height: 1152,
    aspectRatio: '4:3',
  },
  {
    id: 'editorial',
    label: '3:4',
    size: '1152x1536',
    width: 1152,
    height: 1536,
    aspectRatio: '3:4',
  },
]

export const defaultLightControls: PromptLightControls = {
  color: '#fff0da',
  angle: 36,
  distance: 58,
  intensity: 72,
  softness: 44,
}

export const defaultCameraControls: PromptCameraControls = {
  yaw: 0,
  pitch: 0,
  depth: 48,
}

export const defaultGenerationControls: PromptGenerationControls = {
  output: { aspectRatioId: 'classic' },
  light: defaultLightControls,
  camera: defaultCameraControls,
}

export function getAspectRatioPreset(id: string) {
  return aspectRatioPresets.find((preset) => preset.id === id)
    ?? aspectRatioPresets.find((preset) => preset.id === 'classic')
    ?? aspectRatioPresets[0]
}

export function cloneDefaultGenerationControls(): PromptGenerationControls {
  return cloneGenerationControls(defaultGenerationControls)
}

export function cloneGenerationControls(
  controls: PromptGenerationControls,
): PromptGenerationControls {
  return {
    output: { ...controls.output },
    light: { ...controls.light },
    camera: { ...controls.camera },
  }
}

export function cameraDepthToMeters(depth: number) {
  const normalized = Math.min(100, Math.max(0, depth)) / 100
  return 0.5 + normalized * 9.5
}

export function formatCameraDistance(depth: number) {
  const meters = cameraDepthToMeters(depth)
  return meters < 1 ? `${Math.round(meters * 100)} cm` : `${meters.toFixed(1)} m`
}
