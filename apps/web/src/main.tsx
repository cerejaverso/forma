import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import '@xyflow/react/dist/style.css'
import './styles.css'
import './marketing.css'
import './marketing/forms-layout.css'
import { router } from './marketing/appRouter'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
