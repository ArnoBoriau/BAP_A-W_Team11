import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/poppins/500.css'
import '@fontsource/poppins/600.css'
import '@fontsource/manrope/400.css'
import '@fontsource/manrope/500.css'
import './index.css'
import './decoder'
import { ArchiveQr } from './ui/ArchiveQr'
import { fetchMaterials } from './data/materials'
import { loadCatalogue } from './house/data/catalogue'

// The materials first: the app builds on them as soon as it's imported.
await loadCatalogue(fetchMaterials)
const { default: App } = await import('./App.jsx')

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
    <ArchiveQr />
  </StrictMode>,
)
