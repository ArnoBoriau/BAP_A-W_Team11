import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Fonts, bundled so the demo works offline at the event. The designers' type
// for everything a visitor sees: Michroma for titles, JetBrains Mono for the
// rest (index.css: --font-display, --font-text).
import '@fontsource/michroma/400.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import '@fontsource/jetbrains-mono/700.css'
// Poppins and Manrope only for the setup screens (the launcher, the particles caption).
import '@fontsource/poppins/500.css'
import '@fontsource/poppins/600.css'
import '@fontsource/poppins/700.css'
import '@fontsource/manrope/400.css'
import '@fontsource/manrope/500.css'
import '@fontsource/manrope/700.css'
import './index.css'
import { loadCatalogue } from './data/catalogue'
import { fetchMaterials } from './net/materials'

// The materials first: the app builds on them as soon as it's imported.
await loadCatalogue(fetchMaterials)
const { default: App } = await import('./App.jsx')

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
