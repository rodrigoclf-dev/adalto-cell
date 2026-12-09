import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// MODO LEVE: em PC fraco (como o da loja), o vidro desfocado em cima do fundo animado
// trava tudo. Liga sozinho em máquina fraca ou com "menos movimento"; dá pra forçar com
// localStorage "modo-leve" = "1" (liga) ou "0" (desliga).
try {
  const escolha = localStorage.getItem('modo-leve')
  const fraco = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4
  const poucoMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (escolha === '1' || (escolha !== '0' && (fraco || poucoMovimento))) document.documentElement.classList.add('leve')
} catch { /* sem armazenamento: segue normal */ }

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
