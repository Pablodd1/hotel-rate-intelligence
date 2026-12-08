import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import { initHriAnalytics } from './lib/analytics'

initHriAnalytics()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
