import { useState, useEffect } from "react"
import { BrowserRouter, Routes, Route } from "react-router-dom"
import { Layout } from "@/components/layout"
import { Dashboard } from "@/pages/dashboard"
import { Produtos, produtosIniciais } from "@/pages/produtos"
import { Clientes } from "@/pages/clientes"
import { ClientePerfil } from "@/pages/cliente-perfil"
import { Vendas, vendasIniciais, clienteParaFront, vendaParaFront } from "@/pages/vendas"
import { NotasPromissoriasPage } from "@/pages/notas-promissorias"
import { Agenda, despesasIniciais } from "@/pages/agenda"
import { Compras, comprasIniciais } from "@/pages/compras"
import { Relatorios } from "@/pages/relatorios"
import { Assistencia } from "@/pages/assistencia"
import { MaoDeObra } from "@/pages/mao-de-obra"
import { Auditoria } from "@/pages/auditoria"
import { Maquininha } from "@/pages/maquininha"
import { Login } from "@/pages/login"
import { AuthProvider } from "@/contexts/auth-context"
import { EmpresaProvider } from "@/contexts/empresa-context"
import { OperadorProvider } from "@/contexts/operador-context"
import { RotaProtegida } from "@/components/rota-protegida"
import { ThemeProvider } from "@/contexts/theme-context"
import { CustoVisibilityProvider } from "@/contexts/custo-visibility"
import { FloatingActionsMenu } from "@/components/floating-actions-menu"
import { supabase } from "@/lib/supabase"

const clientesIniciais = [
  { id: 1, nome: "João da Silva", telefone: "(44) 99999-1234", email: "joao@email.com", cidade: "Luiziana", totalCompras: 3199 },
  { id: 2, nome: "Maria Oliveira", telefone: "(44) 98888-5678", email: "maria@email.com", cidade: "Campo Mourão", totalCompras: 2899 },
  { id: 3, nome: "Pedro Souza", telefone: "(44) 97777-4321", email: "pedro@email.com", cidade: "Luiziana", totalCompras: 0 },
]

function App() {
  const [clientes, setClientes] = useState(clientesIniciais)
  const [vendas, setVendas] = useState(vendasIniciais)
  const [produtos, setProdutos] = useState(produtosIniciais)
  const [compras, setCompras] = useState(comprasIniciais)
  const [despesas, setDespesas] = useState(despesasIniciais)

  // Busca clientes e vendas assim que o app abre, não importa em qual página
  // o usuário cair primeiro (Agenda, Assistência etc.). Antes, esses dados só
  // eram carregados dentro da própria página Vendas, então quem abria outra
  // página primeiro (ou dava F5 nela) via um histórico incompleto.
  useEffect(() => {
    async function carregarDadosIniciais() {
      const [clientesRes, vendasRes] = await Promise.all([
        supabase.from("clientes").select("*"),
        supabase
          .from("vendas")
          .select("*, venda_itens(*)")
          .order("criado_em", { ascending: false }),
      ])

      if (clientesRes.error || vendasRes.error) {
        console.error(
          "Erro ao carregar dados iniciais:",
          clientesRes.error?.message ?? vendasRes.error?.message
        )
        return
      }

      const clientesCarregados = clientesRes.data.map(clienteParaFront)
      setClientes(clientesCarregados)
      setVendas(vendasRes.data.map((row) => vendaParaFront(row, clientesCarregados)))
    }

    carregarDadosIniciais()
  }, [])

  return (
    <ThemeProvider>
    <CustoVisibilityProvider>
      <BrowserRouter>
        <AuthProvider>
        <EmpresaProvider>
        <OperadorProvider>
          <Routes>
            {/* Único caminho acessível sem estar logado */}
            <Route path="/login" element={<Login />} />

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
                          <Assistencia
                            clientes={clientes}
                            setClientes={setClientes}
                            vendas={vendas}
                            setVendas={setVendas}
                          />
                        }
                      />
                      <Route path="/" element={<Dashboard setVendas={setVendas} setProdutos={setProdutos} />} />
                      <Route path="/auditoria" element={<Auditoria />} />
                      <Route path="/mao-de-obra" element={<MaoDeObra />} />
                      <Route path="/maquininha" element={<Maquininha />} />
                      <Route
                          path="/produtos"
                          element={<Produtos produtos={produtos} setProdutos={setProdutos} />}
                        />
                      <Route
                         path="/clientes"
                         element={<Clientes clientes={clientes} setClientes={setClientes} vendas={vendas} />}
                          />
                      <Route path="/clientes/:id" element={<ClientePerfil />} />
                      <Route
                      path="/vendas"
                      element={
                        <Vendas
                          clientes={clientes}
                          setClientes={setClientes}
                          produtos={produtos}
                          setProdutos={setProdutos}
                          vendas={vendas}
                          setVendas={setVendas}
                        />
                      }
                      />  
                      <Route
                        path="/notas-promissorias"
                        element={<NotasPromissoriasPage clientes={clientes} vendas={vendas} />}
                      />
                         <Route
                        path="/agenda"
                        element={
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
                        }
                      />
                      <Route
                        path="/compras"
                        element={
                          <Compras
                            produtos={produtos}
                            setProdutos={setProdutos}
                            compras={compras}
                            setCompras={setCompras}
                            despesas={despesas}
                            setDespesas={setDespesas}
                          />
                        }
                      />
                     <Route
                      path="/relatorios"
                      element={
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
        </OperadorProvider>
        </EmpresaProvider>
        </AuthProvider>
      </BrowserRouter>
    </CustoVisibilityProvider>
    </ThemeProvider>
  )
}

export default App