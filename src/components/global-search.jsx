import { useState, useEffect, useRef, useCallback, useMemo } from "react"
import { useNavigate } from "react-router-dom"
import { Search, Package, Users, ShoppingCart, Truck, Wrench, ArrowRight, Loader2, CornerDownLeft } from "lucide-react"
import { Input } from "@/components/ui/input"
import { useOperador } from "@/contexts/operador-context"
import { buscarGlobal, CATEGORIAS_BUSCA, TAMANHO_MINIMO_BUSCA } from "@/lib/busca-global"

const ICONES_CATEGORIA = {
  produtos: Package,
  clientes: Users,
  vendas: ShoppingCart,
  compras: Truck,
  assistencia: Wrench,
  paginas: ArrowRight,
}

const DEBOUNCE_MS = 300

// Deixa em negrito/destacado só o trecho que bateu com o termo digitado —
// comparação sem acento/caixa pra casar com o ilike do Postgres, mas
// preservando o texto original na exibição.
function destacar(texto, termo) {
  if (!texto || !termo) return texto
  const idx = texto.toLowerCase().indexOf(termo.trim().toLowerCase())
  if (idx === -1) return texto
  const fim = idx + termo.trim().length
  return (
    <>
      {texto.slice(0, idx)}
      <mark className="global-search-highlight">{texto.slice(idx, fim)}</mark>
      {texto.slice(fim)}
    </>
  )
}

export function GlobalSearch() {
  const navigate = useNavigate()
  const { operador, carregandoEquipe } = useOperador()
  const papelOperador = operador?.papel
  const [query, setQuery] = useState("")
  const [aberto, setAberto] = useState(false)
  const [carregando, setCarregando] = useState(false)
  const [resultados, setResultados] = useState(null)
  const [ativoIndex, setAtivoIndex] = useState(0)
  const inputRef = useRef(null)
  const containerRef = useRef(null)
  const debounceRef = useRef(null)
  const requisicaoIdRef = useRef(0)

  // Ctrl+K / Cmd+K foca a busca de qualquer lugar do app.
  useEffect(() => {
    function aoTeclar(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        inputRef.current?.focus()
        setAberto(true)
      }
    }
    document.addEventListener("keydown", aoTeclar)
    return () => document.removeEventListener("keydown", aoTeclar)
  }, [])

  // Clique fora fecha o painel (sem limpar o texto digitado).
  useEffect(() => {
    function aoClicarFora(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setAberto(false)
      }
    }
    document.addEventListener("mousedown", aoClicarFora)
    return () => document.removeEventListener("mousedown", aoClicarFora)
  }, [])

  // Debounce: só consulta o banco depois que o usuário para de digitar.
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)

    if (query.trim().length < TAMANHO_MINIMO_BUSCA || carregandoEquipe) {
      setCarregando(false)
      if (query.trim().length < TAMANHO_MINIMO_BUSCA) setResultados(null)
      return
    }

    setCarregando(true)
    const idRequisicao = ++requisicaoIdRef.current
    debounceRef.current = setTimeout(async () => {
      const r = await buscarGlobal(query, papelOperador)
      // Descarta resposta de uma busca antiga que chegou atrasada.
      if (idRequisicao === requisicaoIdRef.current) {
        setResultados(r)
        setCarregando(false)
      }
    }, DEBOUNCE_MS)

    return () => clearTimeout(debounceRef.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, papelOperador, carregandoEquipe])

  const listaFlat = useMemo(() => {
    if (!resultados) return []
    return CATEGORIAS_BUSCA.flatMap((cat) => resultados[cat.chave] ?? [])
  }, [resultados])
  const semResultados = listaFlat.length === 0

  useEffect(() => {
    setAtivoIndex(0)
  }, [semResultados, query])

  const irPara = useCallback(
    (item) => {
      if (!item) return
      navigate(item.href)
      setAberto(false)
      setQuery("")
      setResultados(null)
      inputRef.current?.blur()
    },
    [navigate]
  )

  function aoTeclarNoCampo(e) {
    if (e.key === "Escape") {
      setAberto(false)
      inputRef.current?.blur()
      return
    }
    if (!aberto || listaFlat.length === 0) return
    if (e.key === "ArrowDown") {
      e.preventDefault()
      setAtivoIndex((i) => (i + 1) % listaFlat.length)
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setAtivoIndex((i) => (i - 1 + listaFlat.length) % listaFlat.length)
    } else if (e.key === "Enter") {
      e.preventDefault()
      irPara(listaFlat[ativoIndex])
    }
  }

  const termoValido = query.trim().length >= TAMANHO_MINIMO_BUSCA
  const mostrarPainel = aberto && termoValido
  const semResultado = mostrarPainel && !carregando && resultados && listaFlat.length === 0

  let indiceCorrente = -1

  return (
    <div ref={containerRef} className="global-search relative min-w-0 max-w-xs flex-1 sm:max-w-sm">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        ref={inputRef}
        placeholder="Buscar..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onFocus={() => setAberto(true)}
        onKeyDown={aoTeclarNoCampo}
        aria-label="Busca global"
        className="h-10 rounded-full border-border/50 bg-muted/50 pl-9 pr-3 sm:pr-9 w-full transition-colors duration-150 hover:bg-muted focus-visible:bg-card focus-visible:border-input"
      />
      {carregando ? (
        <Loader2 className="pointer-events-none absolute right-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-muted-foreground" />
      ) : (
        !query && (
          <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md border border-border/60 bg-background/60 px-1.5 py-0.5 text-[0.65rem] font-medium text-muted-foreground sm:inline-block">
            Ctrl K
          </kbd>
        )
      )}

      <div
        className={`global-search-panel absolute left-0 right-0 top-[calc(100%+.5rem)] z-50 origin-top transition-[opacity,transform] duration-200 [transition-timing-function:var(--ease-spring)] ${
          mostrarPainel ? "pointer-events-auto opacity-100 scale-100" : "pointer-events-none opacity-0 scale-95"
        }`}
      >
        {semResultado ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">Nenhum resultado encontrado</p>
        ) : (
          <div className="global-search-scroll max-h-[70vh] overflow-y-auto py-2">
            {CATEGORIAS_BUSCA.map((cat) => {
              const itens = resultados?.[cat.chave] ?? []
              if (itens.length === 0) return null
              return (
                <div key={cat.chave} className="px-2 py-1">
                  <p className="px-2.5 pb-1 pt-1.5 text-[0.65rem] font-bold uppercase tracking-[0.075em] text-muted-foreground">
                    {cat.label}
                  </p>
                  {itens.map((item) => {
                    indiceCorrente += 1
                    const idx = indiceCorrente
                    const Icone = item.icon || ICONES_CATEGORIA[cat.chave]
                    const ativo = idx === ativoIndex
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setAtivoIndex(idx)}
                        onClick={() => irPara(item)}
                        className={`global-search-item flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors duration-100 ${
                          ativo ? "bg-[color-mix(in_srgb,var(--signal)_10%,transparent)]" : "hover:bg-muted/60"
                        }`}
                      >
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[color-mix(in_srgb,var(--signal)_10%,transparent)] text-[var(--signal)]">
                          <Icone className="h-3.5 w-3.5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium leading-tight">{destacar(item.titulo, query)}</span>
                          {item.subtitulo && (
                            <span className="mt-0.5 block truncate text-xs leading-tight text-muted-foreground">
                              {item.subtitulo}
                            </span>
                          )}
                        </span>
                        {ativo && <CornerDownLeft className="h-3 w-3 shrink-0 text-muted-foreground/70" />}
                      </button>
                    )
                  })}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
