import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import '@fontsource-variable/dm-sans/wght.css'
import '@fontsource/jetbrains-mono/latin-400.css'
import './styles.css'

createRoot(document.getElementById('root')!).render(<StrictMode><App/></StrictMode>)
