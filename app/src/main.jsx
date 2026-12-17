import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import '@fontsource-variable/dm-sans/wght.css'
import '@fontsource/jetbrains-mono/latin-400.css'
import './styles.css'
import './workspace.css'
import './studio.css'
import './responsive.css'
import './finish.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
