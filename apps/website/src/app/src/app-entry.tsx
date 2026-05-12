import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '../App.tsx'
import '../../styles/globals.css'
import { initFetchInterceptor } from '../utils/fetchInterceptor'

// Initialize fetch interceptor BEFORE React renders
// This sets up proper abort handling across the entire app
initFetchInterceptor();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)