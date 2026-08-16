import { createContext, useContext, type ReactNode } from 'react'
import type {
  PromptCameraControls,
  PromptLightControls,
  PromptOutputControls,
  ReferenceRoleId,
} from './types'
import type { PromptCoachBrandHints } from './promptSoftWarnings'

export type StudioActionsValue = {
  /** Active brand for Prompt Coach / Image Prompt Engineer API calls. */
  activeBrandId: string | null
  /** Brand voice/terms for soft Prompt Coach warnings (optional). */
  brandCoachHints: PromptCoachBrandHints | null
  updatePrompt: (nodeId: string, prompt: string) => void
  updatePromptInput: (
    nodeId: string,
    imageNodeId: string,
    patch: { role?: ReferenceRoleId; instruction?: string },
  ) => void
  updatePromptControls: (
    nodeId: string,
    patch: {
      output?: Partial<PromptOutputControls>
      light?: Partial<PromptLightControls>
      camera?: Partial<PromptCameraControls>
    },
  ) => void
  removePromptInput: (nodeId: string, imageNodeId: string) => void
  generateFromPrompt: (nodeId: string) => void
  openImageAction: (nodeId: string, screenX: number, screenY: number) => void
  deleteNode: (nodeId: string) => void
  downloadImage: (nodeId: string) => void
}

const StudioActionsContext = createContext<StudioActionsValue | null>(null)

export function StudioActionsProvider({
  value,
  children,
}: {
  value: StudioActionsValue
  children: ReactNode
}) {
  return (
    <StudioActionsContext.Provider value={value}>
      {children}
    </StudioActionsContext.Provider>
  )
}

// This hook intentionally shares the provider module with its custom-node API.
// eslint-disable-next-line react-refresh/only-export-components
export function useStudioActions() {
  const value = useContext(StudioActionsContext)

  if (!value) {
    throw new Error('useStudioActions must be used inside StudioActionsProvider')
  }

  return value
}
