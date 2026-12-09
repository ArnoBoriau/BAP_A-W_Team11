import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Fonts from our concept's styleboard, bundled so the demo works offline at the event:
// Poppins for titles, labels and buttons, Manrope for running text.
import '@fontsource/poppins/500.css'
import '@fontsource/poppins/600.css'
import '@fontsource/poppins/700.css'
import '@fontsource/manrope/400.css'
import '@fontsource/manrope/500.css'
import '@fontsource/manrope/700.css'
// Michroma for the laser animation (the designers' new style, ui/MaterialLaser.jsx).
import '@fontsource/michroma/400.css'
// JetBrains Mono for the meeting's camera labels, its "The game starts in a
// moment", and the laser's HUD (400 and 700 there).
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import '@fontsource/jetbrains-mono/700.css'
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
