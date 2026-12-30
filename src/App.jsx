import { lazy, Suspense, useState } from "react"
import { BrowserRouter, Routes, Route } from "react-router-dom"
import { Layout } from "@/components/layout"
import { Dashboard } from "@/pages/dashboard"
import { Produtos, produtosIniciais } from "@/pages/produtos"
import { Estoque } from "@/pages/estoque"
import { Financeiro } from "@/pages/financeiro"
import { Clientes } from "@/pages/clientes"
import { ClientePerfil } from "@/pages/cliente-perfil"
import { Vendas, vendasIniciais } from "@/pages/vendas"
import { NotasPromissoriasPage } from "@/pages/notas-promissorias"
import { Agenda, despesasIniciais } from "@/pages/agenda"
import { Compras, comprasIniciais } from "@/pages/compras"
import { Assistencia } from "@/pages/assistencia"
import { MaoDeObra } from "@/pages/mao-de-obra"
import { Equipe } from "@/pages/equipe"
import { Login } from "@/pages/login"
import { Cadastro } from "@/pages/cadastro"
import { RedefinirSenha } from "@/pages/redefinir-senha"
import { EmpresaPendente } from "@/pages/empresa-pendente"
import { AuthProvider } from "@/contexts/auth-context"
import { EmpresaProvider } from "@/contexts/empresa-context"
import { OperadorProvider } from "@/contexts/operador-context"
import { RotaProtegida } from "@/components/rota-protegida"
import { RotaSuperAdmin } from "@/components/rota-super-admin"
import { RequerPermissao } from "@/components/requer-permissao"
import { MODULOS } from "@/lib/permissoes"
import { ThemeProvider } from "@/contexts/theme-context"
import { CustoVisibilityProvider } from "@/contexts/custo-visibility"
import { FloatingActionsMenu } from "@/components/floating-actions-menu"

// Telas pouco acessadas e mais pesadas entram no bundle só quando a rota é
// aberta. Isso reduz o carregamento inicial sem alterar a rota ou as regras
// de permissão de cada módulo.
const Relatorios = lazy(() => import("@/pages/relatorios").then((modulo) => ({ default: modulo.Relatorios })))
const Auditoria = lazy(() => import("@/pages/auditoria").then((modulo) => ({ default: modulo.Auditoria })))
const Precos = lazy(() => import("@/pages/precos").then((modulo) => ({ default: modulo.Precos })))
const Caixa = lazy(() => import("@/pages/caixa").then((modulo) => ({ default: modulo.Caixa })))
const Dre = lazy(() => import("@/pages/dre").then((modulo) => ({ default: modulo.Dre })))
const Fornecedores = lazy(() => import("@/pages/fornecedores").then((modulo) => ({ default: modulo.Fornecedores })))
const Reposicao = lazy(() => import("@/pages/reposicao").then((modulo) => ({ default: modulo.Reposicao })))
const Inventario = lazy(() => import("@/pages/inventario").then((modulo) => ({ default: modulo.Inventario })))
const Etiquetas = lazy(() => import("@/pages/etiquetas").then((modulo) => ({ default: modulo.Etiquetas })))
const Ajuda = lazy(() => import("@/pages/ajuda").then((modulo) => ({ default: modulo.Ajuda })))
const DadosFiscais = lazy(() => import("@/pages/dados-fiscais").then((modulo) => ({ default: modulo.DadosFiscais })))
const Orcamentos = lazy(() => import("@/pages/orcamentos").then((modulo) => ({ default: modulo.Orcamentos })))
const Comissoes = lazy(() => import("@/pages/comissoes").then((modulo) => ({ default: modulo.Comissoes })))
const Maquininha = lazy(() => import("@/pages/maquininha").then((modulo) => ({ default: modulo.Maquininha })))
const PlataformaAdmin = lazy(() => import("@/pages/plataforma-admin").then((modulo) => ({ default: modulo.PlataformaAdmin })))
const AcompanharOS = lazy(() => import("@/pages/acompanhar-os").then((modulo) => ({ default: modulo.AcompanharOS })))
const VitrinePublica = lazy(() => import("@/pages/vitrine-publica").then((modulo) => ({ default: modulo.VitrinePublica })))
const DesignPreview = lazy(() => import("@/design-preview").then((modulo) => ({ default: modulo.DesignPreview })))

function CarregandoPagina() {
  return <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">Carregando...</div>
}

// Começa vazio: cada tela busca os clientes de verdade no banco (antes tinha clientes de exemplo aqui).
const clientesIniciais = []

function App() {
  const [clientes, setClientes] = useState(clientesIniciais)
  const [vendas, setVendas] = useState(vendasIniciais)
  const [produtos, setProdutos] = useState(produtosIniciais)
  const [compras, setCompras] = useState(comprasIniciais)
  const [despesas, setDespesas] = useState(despesasIniciais)

  // Removido useEffect global sem empresa_id que causava vazamento inicial.
  // Os dados são carregados reativamente dentro de cada página com base no EmpresaContext.

  return (
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
        <EmpresaProvider>
        <OperadorProvider>
        {/* Precisa estar DENTRO do OperadorProvider: a visibilidade de
            custo/lucro agora depende do papel real do operador, não é
            mais um toggle solto. */}
        <CustoVisibilityProvider>
          <Suspense fallback={<CarregandoPagina />}>
          <Routes>
            {/* Único caminho acessível sem estar logado */}
            <Route path="/login" element={<Login />} />
            <Route path="/cadastro" element={<Cadastro />} />
            <Route path="/redefinir-senha" element={<RedefinirSenha />} />
            {/* Vitrine online: pública, sem login */}
            <Route path="/loja/:slug" element={<VitrinePublica />} />
            {/* Rastreio do conserto: público, o cliente abre pelo link do WhatsApp */}
            <Route path="/acompanhar/:codigo" element={<AcompanharOS />} />

            {/* Laboratório visual temporário — protótipo isolado, sem
                autenticação, contexto de empresa ou dados reais. Não é
                usado por nenhuma página do sistema. Remover quando o
                design for aprovado e/ou implementado nas páginas reais. */}
            <Route path="/design-preview" element={<DesignPreview />} />

            {/* Empresa pendente/rejeitada/bloqueada — só acessível logado,
                mas fora do Layout principal (sem sidebar nem dados ocultos) */}
            <Route path="/empresa-pendente" element={<EmpresaPendente />} />

            {/* Painel da Plataforma (SuperAdmin) — camada adicional, separada do painel das lojas */}
            <Route
              path="/plataforma-admin"
              element={
                <RotaSuperAdmin>
                  <PlataformaAdmin />
                </RotaSuperAdmin>
              }
            />

            {/* Todo o resto do site exige login — RotaProtegida manda
                pro /login quem não estiver autenticado */}
            <Route
              path="/*"
              element={
                <RotaProtegida>
                  <Layout>
                    <Routes>
                      <Route
                        path="/assistencia"
                        element={
                          <RequerPermissao modulo={MODULOS.ASSISTENCIA}>
                            <Assistencia
                              clientes={clientes}
                              setClientes={setClientes}
                              vendas={vendas}
                              setVendas={setVendas}
                            />
                          </RequerPermissao>
                        }
                      />
                      <Route path="/" element={<Dashboard setVendas={setVendas} setProdutos={setProdutos} />} />
                      <Route
                        path="/auditoria"
                        element={
                          <RequerPermissao modulo={MODULOS.AUDITORIA}>
                            <Auditoria />
                          </RequerPermissao>
                        }
                      />
                      <Route
                        path="/equipe"
                        element={
                          <RequerPermissao modulo={MODULOS.EQUIPE}>
                            <Equipe />
                          </RequerPermissao>
                        }
                      />
                      <Route
                        path="/mao-de-obra"
                        element={
                          <RequerPermissao modulo={MODULOS.MAO_DE_OBRA}>
                            <MaoDeObra />
                          </RequerPermissao>
                        }
                      />
                      <Route
                        path="/maquininha"
                        element={
                          <RequerPermissao modulo={MODULOS.MAQUININHA}>
                            <Maquininha />
                          </RequerPermissao>
                        }
                      />
                      <Route
                          path="/produtos"
                          element={
                            <RequerPermissao modulo={MODULOS.PRODUTOS}>
                              <Produtos produtos={produtos} setProdutos={setProdutos} />
                            </RequerPermissao>
                          }
                        />
                      <Route
                        path="/estoque"
                        element={
                          <RequerPermissao modulo={MODULOS.ESTOQUE}>
                            <Estoque />
                          </RequerPermissao>
                        }
                      />
                      <Route
                         path="/clientes"
                         element={
                           <RequerPermissao modulo={MODULOS.CLIENTES}>
                             <Clientes clientes={clientes} setClientes={setClientes} vendas={vendas} />
                           </RequerPermissao>
                         }
                          />
                      <Route
                        path="/clientes/:id"
                        element={
                          <RequerPermissao modulo={MODULOS.CLIENTES}>
                            <ClientePerfil />
                          </RequerPermissao>
                        }
                      />
                      <Route
                      path="/vendas"
                      element={
                        <RequerPermissao modulo={MODULOS.VENDAS}>
                          <Vendas
                            clientes={clientes}
                            setClientes={setClientes}
                            produtos={produtos}
                            setProdutos={setProdutos}
                            vendas={vendas}
                            setVendas={setVendas}
                          />
                        </RequerPermissao>
                      }
                      />  
                      <Route
                        path="/precos"
                        element={
                          <RequerPermissao modulo={MODULOS.PRODUTOS}>
                            <Precos />
                          </RequerPermissao>
                        }
                      />
                      <Route
                        path="/caixa"
                        element={
                          <RequerPermissao modulo={MODULOS.VENDAS}>
                            <Caixa />
                          </RequerPermissao>
                        }
                      />
                      <Route
                        path="/dre"
                        element={
                          <RequerPermissao modulo={MODULOS.RELATORIOS}>
                            <Dre />
                          </RequerPermissao>
                        }
                      />
                      <Route
                        path="/fornecedores"
                        element={
                          <RequerPermissao modulo={MODULOS.COMPRAS}>
                            <Fornecedores />
                          </RequerPermissao>
                        }
                      />
                      <Route
                        path="/reposicao"
                        element={
                          <RequerPermissao modulo={MODULOS.ESTOQUE}>
                            <Reposicao />
                          </RequerPermissao>
                        }
                      />
                      <Route
                        path="/inventario"
                        element={
                          <RequerPermissao modulo={MODULOS.ESTOQUE}>
                            <Inventario />
                          </RequerPermissao>
                        }
                      />
                      <Route path="/ajuda" element={<Ajuda />} />
                      <Route
                        path="/dados-fiscais"
                        element={
                          <RequerPermissao modulo={MODULOS.PRODUTOS}>
                            <DadosFiscais />
                          </RequerPermissao>
                        }
                      />
                      <Route
                        path="/etiquetas"
                        element={
                          <RequerPermissao modulo={MODULOS.PRODUTOS}>
                            <Etiquetas />
                          </RequerPermissao>
                        }
                      />
                      <Route
                        path="/orcamentos"
                        element={
                          <RequerPermissao modulo={MODULOS.VENDAS}>
                            <Orcamentos />
                          </RequerPermissao>
                        }
                      />
                      <Route
                        path="/comissoes"
                        element={
                          <RequerPermissao modulo={MODULOS.VENDAS}>
                            <Comissoes />
                          </RequerPermissao>
                        }
                      />
                      <Route
                        path="/notas-promissorias"
                        element={
                          <RequerPermissao modulo={MODULOS.NOTAS_PROMISSORIAS}>
                            <NotasPromissoriasPage clientes={clientes} vendas={vendas} />
                          </RequerPermissao>
                        }
                      />
                         <Route
                        path="/agenda"
                        element={
                          <RequerPermissao modulo={MODULOS.AGENDA}>
                            <Agenda
                              vendas={vendas}
                              setVendas={setVendas}
                              despesas={despesas}
                              setDespesas={setDespesas}
                              clientes={clientes}
                              setClientes={setClientes}
                              produtos={produtos}
                              setProdutos={setProdutos}
                            />
                          </RequerPermissao>
                        }
                      />
                      <Route
                        path="/compras"
                        element={
                          <RequerPermissao modulo={MODULOS.COMPRAS}>
                            <Compras
                              produtos={produtos}
                              setProdutos={setProdutos}
                              compras={compras}
                              setCompras={setCompras}
                              despesas={despesas}
                              setDespesas={setDespesas}
                            />
                          </RequerPermissao>
                        }
                      />
                     <Route
                       path="/financeiro"
                       element={
                         <RequerPermissao modulo={MODULOS.FINANCEIRO}>
                           <Financeiro />
                         </RequerPermissao>
                       }
                     />
                     <Route
                      path="/relatorios"
                      element={
                        <RequerPermissao modulo={MODULOS.RELATORIOS}>
                          <Relatorios
                            vendas={vendas}
                            setVendas={setVendas}
                            compras={compras}
                            setCompras={setCompras}
                            despesas={despesas}
                            setDespesas={setDespesas}
                            produtos={produtos}
                            setProdutos={setProdutos}
                          />
                        </RequerPermissao>
                      }
                    />
                    </Routes>
                  </Layout>
                  <FloatingActionsMenu
                    clientes={clientes}
                    produtos={produtos}
                    setVendas={setVendas}
                    setProdutos={setProdutos}
                    setCompras={setCompras}
                    setDespesas={setDespesas}
                  />
                </RotaProtegida>
              }
            />
          </Routes>
          </Suspense>
        </CustoVisibilityProvider>
        </OperadorProvider>
        </EmpresaProvider>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  )
}

export default App
