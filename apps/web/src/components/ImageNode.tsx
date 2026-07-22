import { memo, type MouseEvent } from 'react'
import {
  Handle,
  NodeToolbar,
  Position,
  type NodeProps,
} from '@xyflow/react'
import { Download, Loader2, Plus, Trash2 } from 'lucide-react'
import { useStudioActions } from '../studio/StudioActions'
import type { ImageStudioNode } from '../studio/types'

function ImageNode({
  id,
  data,
  selected,
  isConnectable,
}: NodeProps<ImageStudioNode>) {
  const { deleteNode, downloadImage, openImageAction } = useStudioActions()
  const isLoading = Boolean(data.isLoading)
  const aspectRatio = data.width && data.height ? `${data.width} / ${data.height}` : undefined

  const handleOpenAction = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation()
    openImageAction(id, event.clientX, event.clientY)
  }

  return (
    <>
      <NodeToolbar
        className="node-toolbar image-node__toolbar nodrag nowheel"
        isVisible={selected}
        position={Position.Top}
        offset={12}
        role="toolbar"
        aria-label={`Ações para ${data.name}`}
      >
        <button
          className="node-toolbar__button"
          type="button"
          onClick={handleOpenAction}
          aria-label={`Adicionar ação a partir de ${data.name}`}
          title="Adicionar ação"
        >
          <Plus aria-hidden="true" size={16} strokeWidth={1.8} />
        </button>
        <button
          className="node-toolbar__button"
          type="button"
          onClick={(event) => {
            event.stopPropagation()
            downloadImage(id)
          }}
          disabled={isLoading}
          aria-label={`Baixar ${data.name}`}
          title="Baixar imagem"
        >
          <Download aria-hidden="true" size={16} strokeWidth={1.8} />
        </button>
        <button
          className="node-toolbar__button node-toolbar__button--danger"
          type="button"
          onClick={(event) => {
            event.stopPropagation()
            deleteNode(id)
          }}
          aria-label={`Excluir ${data.name}`}
          title="Excluir imagem"
        >
          <Trash2 aria-hidden="true" size={16} strokeWidth={1.8} />
        </button>
      </NodeToolbar>

      <article
        className={`image-node glass-node${selected ? ' is-selected' : ''}`}
        aria-label={`Imagem: ${data.name}`}
      >
        <Handle
          id="image-in"
          className="node-handle node-handle--target"
          type="target"
          position={Position.Left}
          isConnectable={isConnectable}
          aria-label="Entrada do resultado"
          title="Receber resultado"
        />

        <div
          className={`image-node__preview${isLoading ? ' is-loading' : ''}${data.generationError ? ' is-error' : ''}`}
          style={aspectRatio ? { aspectRatio } : undefined}
        >
          {isLoading ? (
            <div className="image-node__loading" role="status" aria-label="Imagem sendo gerada">
              <Loader2 aria-hidden="true" size={22} strokeWidth={1.8} />
              <span>Gerando</span>
            </div>
          ) : data.src ? (
            <img
              src={data.src}
              alt={data.name}
              data-previewable="true"
              data-preview-src={data.src}
              data-preview-name={data.name}
              data-preview-meta={data.meta}
              data-preview-on="double"
              draggable={false}
              loading="lazy"
            />
          ) : (
            <div className="image-node__loading image-node__loading--error" role="status">
              <span>Falha na geração</span>
            </div>
          )}
          {data.generationLabel ? (
            <span className="image-node__generation-label">
              {data.generationLabel}
            </span>
          ) : null}
        </div>

        <div className="image-node__details">
          <strong className="image-node__name" title={data.name}>
            {data.name}
          </strong>
          <span className="image-node__meta">{data.meta}</span>
        </div>

        <Handle
          id="image-out"
          className="node-handle node-handle--source"
          type="source"
          position={Position.Right}
          isConnectable={isConnectable}
          aria-label="Saída da imagem"
          title="Conectar imagem"
        />

        <button
          className="image-node__add-handle nodrag nowheel"
          type="button"
          onClick={handleOpenAction}
          aria-label={`Adicionar ação a partir de ${data.name}`}
          title="Adicionar ação"
        >
          <Plus aria-hidden="true" size={14} strokeWidth={2} />
        </button>
      </article>
    </>
  )
}

export default memo(ImageNode)
