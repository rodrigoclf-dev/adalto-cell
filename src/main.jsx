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

// Depois de publicar uma versão nova, quem estava com o site aberto pede
// arquivos da versão velha (que não existem mais) e a tela fica parada.
// Quando isso acontece, recarrega a página uma vez pra pegar a versão nova.
window.addEventListener('vite:preloadError', (evento) => {
  try {
    const ultima = Number(sessionStorage.getItem('recarregou-versao') || 0)
    if (Date.now() - ultima < 30000) return // evita ficar recarregando sem parar
    sessionStorage.setItem('recarregou-versao', String(Date.now()))
  } catch { /* sem armazenamento: recarrega mesmo assim */ }
  evento.preventDefault()
  window.location.reload()
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
