import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/michroma/400.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import '@fontsource/jetbrains-mono/700.css'
import '@fontsource/poppins/500.css'
import '@fontsource/poppins/600.css'
import '@fontsource/manrope/400.css'
import '@fontsource/manrope/500.css'
import './index.css'
import './decoder'
import { ArchiveQr } from './ui/ArchiveQr'
import { fetchMaterials } from './data/materials'
import { loadCatalogue } from './house/data/catalogue'
import { reached } from './loading'

// The materials first: the app builds on them as soon as it's imported.
reached(0.6)
await loadCatalogue(fetchMaterials)
reached(0.75)
const { default: App } = await import('./App.jsx')

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
    <ArchiveQr />
  </StrictMode>,
)
