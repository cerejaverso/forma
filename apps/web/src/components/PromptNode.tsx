import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import {
  AlertCircle,
  Aperture,
  Camera,
  Check,
  Cog,
  ImageIcon,
  Loader2,
  Sparkles,
  Sun,
  X,
} from 'lucide-react'
import {
  aspectRatioPresets,
  formatCameraDistance,
  getAspectRatioPreset,
} from '../studio/controls'
import { marketingApi } from '../marketing/api'
import { useStudioActions } from '../studio/StudioActions'
import { softWarnImagePrompt } from '../studio/promptSoftWarnings'
import {
  referenceRoles,
  type PromptStudioNode,
  type ReferenceRoleId,
} from '../studio/types'

const statusLabels = {
  idle: 'Pronto para gerar',
  generating: 'Gerando imagem',
  complete: 'Geração concluída',
  error: 'Falha na geração',
} as const

type PromptTab = 'compose' | 'settings'

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function orbitPosition(angle: number, distance: number, radius = 86) {
  const radians = ((angle - 90) * Math.PI) / 180
  const scaledRadius = radius * (clamp(distance, 0, 100) / 100)

  return {
    x: Math.cos(radians) * scaledRadius,
    y: Math.sin(radians) * scaledRadius,
  }
}

function cameraPosition(yaw: number, depth: number) {
  const radians = ((yaw - 90) * Math.PI) / 180
  const radius = 58 + (clamp(depth, 0, 100) / 100) * 48

  return {
    x: Math.cos(radians) * radius,
    y: Math.sin(radians) * radius,
  }
}

function PromptNode({
  id,
  data,
  selected,
  isConnectable,
}: NodeProps<PromptStudioNode>) {
  const promptRef = useRef<HTMLTextAreaElement>(null)
  const [activeTab, setActiveTab] = useState<PromptTab>('compose')
  const {
    activeBrandId,
    brandCoachHints,
    deleteNode,
    generateFromPrompt,
    removePromptInput,
    updatePrompt,
    updatePromptControls,
    updatePromptInput,
  } = useStudioActions()
  const [coachBusy, setCoachBusy] = useState(false)
  const [coachError, setCoachError] = useState<string | null>(null)

  const softWarnings = useMemo(
    () => softWarnImagePrompt(data.prompt, brandCoachHints),
    [brandCoachHints, data.prompt],
  )

  async function improveWithImageBrief() {
    if (!activeBrandId || !data.prompt.trim()) return
    setCoachBusy(true)
    setCoachError(null)
    try {
      const result = await marketingApi.craftImageBrief(activeBrandId, {
        direction: data.prompt.trim(),
      })
      const out = result.output as { compiledPrompt?: string }
      if (out.compiledPrompt?.trim()) {
        updatePrompt(id, out.compiledPrompt.trim())
      }
    } catch (err) {
      setCoachError(err instanceof Error ? err.message : 'Falha ao montar brief de imagem.')
    } finally {
      setCoachBusy(false)
    }
  }

  useEffect(() => {
    if (data.focusNonce === undefined) return

    const textarea = promptRef.current
    if (!textarea) return

    const focusTimer = window.setTimeout(() => {
      textarea.focus({ preventScroll: true })
      textarea.setSelectionRange(textarea.value.length, textarea.value.length)
    }, 0)

    return () => window.clearTimeout(focusTimer)
  }, [data.focusNonce])

  const isGenerating = data.status === 'generating'
  const isPromptEmpty = data.prompt.trim().length === 0
  const aspectPreset = getAspectRatioPreset(data.controls.output.aspectRatioId)
  const lightPosition = orbitPosition(
    data.controls.light.angle,
    data.controls.light.distance,
  )
  const shotPosition = cameraPosition(data.controls.camera.yaw, data.controls.camera.depth)
  const cameraTilt = clamp(data.controls.camera.pitch, -55, 55) * -0.55

  return (
    <article
      className={`prompt-node glass-node${selected ? ' is-selected' : ''}`}
      data-status={data.status}
      aria-label={`Prompt: ${data.title}`}
    >
      <Handle
        id="prompt-in"
        className="node-handle node-handle--target"
        type="target"
        position={Position.Left}
        isConnectable={isConnectable}
        aria-label="Entrada de imagens de referência"
        title="Conectar imagem de referência"
      />

      <header className="prompt-node__header">
        <span className="prompt-node__icon" aria-hidden="true">
          <Sparkles size={16} strokeWidth={1.8} />
        </span>
        <div className="prompt-node__heading">
          <strong>{data.title}</strong>
          <span>
            {data.inputs.length}{' '}
            {data.inputs.length === 1 ? 'imagem conectada' : 'imagens conectadas'}
          </span>
        </div>
        <span
          className="prompt-node__status"
          data-status={data.status}
          role="status"
          aria-live="polite"
        >
          {statusLabels[data.status]}
        </span>
        <button
          className="prompt-node__close nodrag nowheel"
          type="button"
          onClick={(event) => {
            event.stopPropagation()
            deleteNode(id)
          }}
          aria-label="Excluir prompt"
          title="Excluir prompt"
        >
          <X aria-hidden="true" size={14} strokeWidth={1.9} />
        </button>
      </header>

      <div className="prompt-node__tabs" role="tablist" aria-label="Seções do prompt">
        <button
          className={activeTab === 'compose' ? 'is-active' : ''}
          type="button"
          role="tab"
          aria-selected={activeTab === 'compose'}
          onClick={() => setActiveTab('compose')}
        >
          <Sparkles aria-hidden="true" size={14} />
          Prompt
        </button>
        <button
          className={activeTab === 'settings' ? 'is-active' : ''}
          type="button"
          role="tab"
          aria-selected={activeTab === 'settings'}
          onClick={() => setActiveTab('settings')}
        >
          <Cog aria-hidden="true" size={14} />
          Ajustes
        </button>
      </div>

      {activeTab === 'compose' ? (
        <div className="prompt-node__tab-panel" role="tabpanel">
          <label className="prompt-node__prompt-field">
            <span className="prompt-node__field-label">Prompt</span>
            <textarea
              ref={promptRef}
              autoFocus={data.focusNonce !== undefined}
              className="prompt-node__textarea nodrag nowheel"
              value={data.prompt}
              rows={4}
              lang="pt-BR"
              spellCheck
              onChange={(event) => updatePrompt(id, event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Escape' || !isPromptEmpty || data.inputs.length > 0) return
                event.preventDefault()
                event.stopPropagation()
                deleteNode(id)
              }}
              placeholder="Descreva a imagem que você quer criar…"
              aria-label="Prompt para geração de imagem"
            />
          </label>

          {softWarnings.length > 0 ? (
            <ul className="prompt-node__coach" aria-label="Avisos suaves do Prompt Coach">
              {softWarnings.map((warning) => (
                <li
                  key={`${warning.kind}-${warning.message}`}
                  className={
                    warning.kind === 'risk'
                      ? 'prompt-node__coach-item prompt-node__coach-item--risk'
                      : 'prompt-node__coach-item'
                  }
                >
                  <AlertCircle aria-hidden="true" size={12} strokeWidth={1.9} />
                  <span>{warning.message}</span>
                </li>
              ))}
            </ul>
          ) : null}

          {activeBrandId ? (
            <div className="prompt-node__coach-actions nodrag nowheel">
              <button
                type="button"
                className="prompt-node__coach-button"
                disabled={coachBusy || isPromptEmpty || isGenerating}
                onClick={(event) => {
                  event.stopPropagation()
                  void improveWithImageBrief()
                }}
              >
                {coachBusy ? (
                  <Loader2 aria-hidden="true" size={14} className="is-spinning" />
                ) : (
                  <Sparkles aria-hidden="true" size={14} />
                )}
                <span>{coachBusy ? 'Montando brief…' : 'Melhorar brief (Image Prompt Engineer)'}</span>
              </button>
              {coachError ? (
                <p className="prompt-node__coach-item prompt-node__coach-item--risk" role="alert">
                  {coachError}
                </p>
              ) : null}
            </div>
          ) : null}

          <section className="prompt-node__references" aria-labelledby={`${id}-inputs-title`}>
            <div className="prompt-node__section-heading">
              <span id={`${id}-inputs-title`}>Imagens de entrada</span>
              <span aria-label={`${data.inputs.length} imagens`}>
                {data.inputs.length.toString().padStart(2, '0')}
              </span>
            </div>

            {data.inputs.length > 0 ? (
              <ul className="prompt-node__input-list">
                {data.inputs.map((input) => {
                  const role = referenceRoles.find((item) => item.id === input.role)

                  return (
                    <li className="prompt-input" key={input.imageNodeId}>
                      <div className="prompt-input__identity">
                        <img
                          className="prompt-input__thumbnail"
                          src={input.src}
                          alt=""
                          draggable={false}
                          loading="lazy"
                        />
                        <span className="prompt-input__name" title={input.name}>
                          {input.name}
                        </span>
                        <button
                          className="prompt-input__remove nodrag nowheel"
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation()
                            removePromptInput(id, input.imageNodeId)
                          }}
                          aria-label={`Remover ${input.name} das imagens de entrada`}
                          title="Remover imagem"
                        >
                          <X aria-hidden="true" size={14} strokeWidth={1.8} />
                        </button>
                      </div>

                      <div className="prompt-input__fields">
                        <label className="prompt-input__field prompt-input__field--role">
                          <span>Uso</span>
                          <select
                            className="nodrag nowheel"
                            value={input.role}
                            onChange={(event) =>
                              updatePromptInput(id, input.imageNodeId, {
                                role: event.target.value as ReferenceRoleId,
                              })
                            }
                            title={role?.description}
                          >
                            {referenceRoles.map((referenceRole) => (
                              <option key={referenceRole.id} value={referenceRole.id}>
                                {referenceRole.label}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="prompt-input__field prompt-input__field--instruction">
                          <span>Instrução</span>
                          <input
                            className="nodrag nowheel"
                            type="text"
                            value={input.instruction}
                            onChange={(event) =>
                              updatePromptInput(id, input.imageNodeId, {
                                instruction: event.target.value,
                              })
                            }
                            placeholder="Como o modelo deve usar esta imagem?"
                          />
                        </label>
                      </div>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <div className="prompt-node__empty-inputs">
                <ImageIcon aria-hidden="true" size={17} strokeWidth={1.6} />
                <span>Conecte imagens para usá-las como referência.</span>
              </div>
            )}
          </section>

          <section className="prompt-node__aspect" aria-labelledby={`${id}-aspect-title`}>
            <div className="generation-control__title">
              <Aperture aria-hidden="true" size={14} />
              <span id={`${id}-aspect-title`}>Proporção</span>
            </div>
            <div className="aspect-preset-list" role="radiogroup" aria-label="Proporção da imagem de saída">
              {aspectRatioPresets.map((preset) => (
                <button
                  key={preset.id}
                  className={data.controls.output.aspectRatioId === preset.id ? 'is-active' : ''}
                  type="button"
                  role="radio"
                  aria-checked={data.controls.output.aspectRatioId === preset.id}
                  onClick={(event) => {
                    event.stopPropagation()
                    updatePromptControls(id, {
                      output: { aspectRatioId: preset.id },
                    })
                  }}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </section>
        </div>
      ) : (
        <div className="prompt-node__tab-panel" role="tabpanel">
          <section className="scene-settings" aria-label="Controles de câmera e iluminação">
            <div className="scene-settings__preview">
              <div className="scene-stage">
                <div className="scene-stage__grid" />
                <div
                  className="scene-stage__light"
                  style={{
                    backgroundColor: data.controls.light.color,
                    transform: `translate(calc(-50% + ${lightPosition.x}px), calc(-50% + ${lightPosition.y}px))`,
                  }}
                >
                  <Sun aria-hidden="true" size={13} />
                </div>
                <div
                  className="scene-stage__camera"
                  style={{
                    transform: `translate(calc(-50% + ${shotPosition.x}px), calc(-50% + ${shotPosition.y}px)) rotate(${data.controls.camera.yaw}deg)`,
                  }}
                >
                  <Camera aria-hidden="true" size={13} />
                </div>
                <div className="scene-stage__beam" style={{ transform: `rotate(${data.controls.camera.yaw}deg)` }} />
                <div className="scene-stage__frame-wrap" style={{ transform: `rotateX(${cameraTilt}deg) rotateY(${data.controls.camera.yaw * 0.18}deg)` }}>
                  <div
                    className="scene-stage__frame"
                    style={{ aspectRatio: `${aspectPreset.width} / ${aspectPreset.height}` }}
                  >
                    <span>{aspectPreset.label}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="scene-settings__controls">
              <div className="generation-control">
                <div className="generation-control__title">
                  <Sun aria-hidden="true" size={14} />
                  <span>Luz</span>
                </div>
                <div className="light-control-grid">
                  <label className="light-color-control">
                    <span>Cor</span>
                    <input
                      className="nodrag nowheel"
                      type="color"
                      value={data.controls.light.color}
                      onChange={(event) =>
                        updatePromptControls(id, { light: { color: event.target.value } })
                      }
                      aria-label="Cor da luz"
                    />
                  </label>
                  <label>
                    <span>Direção</span>
                    <input
                      className="nodrag nowheel"
                      type="range"
                      min="-180"
                      max="180"
                      value={data.controls.light.angle}
                      onChange={(event) =>
                        updatePromptControls(id, { light: { angle: Number(event.target.value) } })
                      }
                    />
                    <output>{Math.round(data.controls.light.angle)}°</output>
                  </label>
                  <label>
                    <span>Distância</span>
                    <input
                      className="nodrag nowheel"
                      type="range"
                      min="0"
                      max="100"
                      value={data.controls.light.distance}
                      onChange={(event) =>
                        updatePromptControls(id, { light: { distance: Number(event.target.value) } })
                      }
                    />
                    <output>{Math.round(data.controls.light.distance)}%</output>
                  </label>
                  <label>
                    <span>Intensidade</span>
                    <input
                      className="nodrag nowheel"
                      type="range"
                      min="0"
                      max="100"
                      value={data.controls.light.intensity}
                      onChange={(event) =>
                        updatePromptControls(id, { light: { intensity: Number(event.target.value) } })
                      }
                    />
                    <output>{Math.round(data.controls.light.intensity)}%</output>
                  </label>
                  <label>
                    <span>Suavidade</span>
                    <input
                      className="nodrag nowheel"
                      type="range"
                      min="0"
                      max="100"
                      value={data.controls.light.softness}
                      onChange={(event) =>
                        updatePromptControls(id, { light: { softness: Number(event.target.value) } })
                      }
                    />
                    <output>{Math.round(data.controls.light.softness)}%</output>
                  </label>
                </div>
              </div>

              <div className="generation-control">
                <div className="generation-control__title">
                  <Camera aria-hidden="true" size={14} />
                  <span>Câmera</span>
                </div>
                <div className="camera-control-grid">
                  <label>
                    <span>Órbita</span>
                    <input
                      className="nodrag nowheel"
                      type="range"
                      min="-180"
                      max="180"
                      value={data.controls.camera.yaw}
                      onChange={(event) =>
                        updatePromptControls(id, { camera: { yaw: Number(event.target.value) } })
                      }
                    />
                    <output>{Math.round(data.controls.camera.yaw)}°</output>
                  </label>
                  <label>
                    <span>Altura</span>
                    <input
                      className="nodrag nowheel"
                      type="range"
                      min="-55"
                      max="55"
                      value={data.controls.camera.pitch}
                      onChange={(event) =>
                        updatePromptControls(id, { camera: { pitch: Number(event.target.value) } })
                      }
                    />
                    <output>{Math.round(data.controls.camera.pitch)}°</output>
                  </label>
                  <label>
                    <span>Distância</span>
                    <input
                      className="nodrag nowheel"
                      type="range"
                      min="0"
                      max="100"
                      value={data.controls.camera.depth}
                      onChange={(event) =>
                        updatePromptControls(id, { camera: { depth: Number(event.target.value) } })
                      }
                    />
                    <output>{formatCameraDistance(data.controls.camera.depth)}</output>
                  </label>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      <footer className="prompt-node__footer">
        {data.status === 'error' ? (
          <span className="prompt-node__error" role="alert">
            <AlertCircle aria-hidden="true" size={14} />
            Não foi possível gerar. Tente novamente.
          </span>
        ) : (
          <span className="prompt-node__hint">
            {activeTab === 'settings'
              ? `Cena ${aspectPreset.label} com luz e câmera controladas.`
              : data.inputs.length > 0
                ? 'As imagens serão enviadas com as funções definidas acima.'
                : 'Você também pode gerar apenas com o prompt.'}
          </span>
        )}

        <button
          className="prompt-node__generate nodrag nowheel"
          type="button"
          onClick={(event) => {
            event.stopPropagation()
            generateFromPrompt(id)
          }}
          disabled={isGenerating || isPromptEmpty}
          aria-busy={isGenerating}
          title={isPromptEmpty ? 'Escreva um prompt para gerar' : undefined}
        >
          {data.status === 'generating' ? (
            <Loader2
              className="prompt-node__spinner"
              aria-hidden="true"
              size={16}
              strokeWidth={1.9}
            />
          ) : data.status === 'complete' ? (
            <Check aria-hidden="true" size={16} strokeWidth={2} />
          ) : data.status === 'error' ? (
            <AlertCircle aria-hidden="true" size={16} strokeWidth={1.9} />
          ) : (
            <Sparkles aria-hidden="true" size={16} strokeWidth={1.9} />
          )}
          <span aria-live="polite">
            {data.status === 'generating'
              ? 'Gerando…'
              : data.status === 'complete'
                ? 'Gerar novamente'
                : data.status === 'error'
                  ? 'Tentar novamente'
                  : 'Gerar imagem'}
          </span>
        </button>
      </footer>

      <Handle
        id="prompt-out"
        className="node-handle node-handle--source"
        type="source"
        position={Position.Right}
        isConnectable={isConnectable}
        aria-label="Saída da geração"
        title="Conectar resultado"
      />
    </article>
  )
}

export default memo(PromptNode)
