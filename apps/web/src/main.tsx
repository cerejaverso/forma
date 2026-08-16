import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@xyflow/react/dist/style.css'
import './styles.css'
import './marketing.css'
import './marketing/forms-layout.css'
import MarketingRoot from './MarketingRoot'
import { AssetPreviewProvider } from './marketing/AssetPreview'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AssetPreviewProvider>
      <MarketingRoot />
    </AssetPreviewProvider>
  </StrictMode>,
)
