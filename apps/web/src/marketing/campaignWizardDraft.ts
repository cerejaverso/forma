import type { CampaignInput } from './types'

const STORAGE_KEY = 'forma-campaign-wizard-draft'

export type CampaignWizardDraft = {
  form: CampaignInput
  step: number
  furthestStep: number
  resourceNotes: Record<string, string>
}

function hasDraftContent(form: CampaignInput) {
  return Boolean(
    form.name.trim()
    || form.theme?.trim()
    || form.offer?.trim()
    || form.notes?.trim()
    || (form.assetIds?.length ?? 0) > 0,
  )
}

export function readCampaignWizardDraft(): CampaignWizardDraft | null {
  if (typeof sessionStorage === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as CampaignWizardDraft
    if (!parsed?.form || typeof parsed.form !== 'object') return null
    return parsed
  } catch {
    return null
  }
}

export function writeCampaignWizardDraft(draft: CampaignWizardDraft) {
  if (typeof sessionStorage === 'undefined') return
  if (!hasDraftContent(draft.form)) {
    clearCampaignWizardDraft()
    return
  }
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(draft))
}

export function clearCampaignWizardDraft() {
  if (typeof sessionStorage === 'undefined') return
  sessionStorage.removeItem(STORAGE_KEY)
}
