// Rotas do app. Cada lote acrescenta as telas que cria (plano de implementação, docs/07-plano-implementacao.md).
// Entrar, aceitar convite e trocar senha por link ficam fora da porta de sessão; o resto exige sessão.
import { Route, Routes } from 'react-router'
import { Atividade } from './atividade/Atividade'
import { Cartas } from './carta/Cartas'
import { Reenviar } from './carta/Reenviar'
import { Comparar } from './comparar/Comparar'
import { AceitarConvite } from './conta/AceitarConvite'
import { Entrar } from './conta/Entrar'
import { LigarSegundoFator } from './conta/LigarSegundoFator'
import { MinhaConta } from './conta/MinhaConta'
import { ExcluirConta } from './conta/ExcluirConta'
import { MeusDados } from './conta/MeusDados'
import { CAMINHO_SEGUNDO_FATOR, ExigeAdmin, ExigeSessao, ProvedorSessao } from './conta/sessao'
import { TrocarSenhaPorLink } from './conta/TrocarSenhaPorLink'
import { SemAcesso } from './estados'
import { Gestao } from './gestao/Gestao'
import { Inicio } from './Inicio'
import { EditarRascunho } from './manuscritos/EditarRascunho'
import { MeusManuscritos } from './manuscritos/MeusManuscritos'
import { Metricas } from './metricas/Metricas'
import { PaginaManuscrito } from './manuscritos/PaginaManuscrito'
import { CartaoDivulgacao } from './publicacao/CartaoDivulgacao'
import { Corrigir } from './publicacao/Corrigir'
import { Publicar } from './publicacao/Publicar'
import { Retirada } from './publicacao/Retirada'
import { Retratar } from './publicacao/Retratar'
import { Submeter } from './manuscritos/Submeter'
import { VersaoFixa } from './manuscritos/VersaoFixa'
import { Decidir } from './revisao/Decidir'
import { EscreverParecer } from './revisao/EscreverParecer'
import { MinhasRevisoes } from './revisao/MinhasRevisoes'
import { Painel } from './revisao/Painel'
import { ResponderConvite } from './revisao/ResponderConvite'
import { PaginaRevista } from './revistas/PaginaRevista'
import { Revistas } from './revistas/Revistas'
import Shell from './Shell'

export function Rotas() {
  return (
    <ProvedorSessao>
      <Routes>
        <Route path="/entrar" element={<Entrar />} />
        <Route path="/convite/:token" element={<AceitarConvite />} />
        <Route path="/troca-senha/:token" element={<TrocarSenhaPorLink />} />
        <Route element={<ExigeSessao />}>
          <Route element={<Shell />}>
            <Route index element={<Inicio />} />
            <Route path="/conta" element={<MinhaConta />} />
            <Route path="/meus-dados" element={<MeusDados />} />
            <Route path="/meus-dados/excluir" element={<ExcluirConta />} />
            <Route path="/atividade" element={<Atividade />} />
            <Route path={CAMINHO_SEGUNDO_FATOR} element={<LigarSegundoFator />} />
            <Route path="/revistas" element={<Revistas />} />
            <Route path="/r/:sigla" element={<PaginaRevista />} />
            <Route path="/r/:sigla/submeter" element={<Submeter />} />
            <Route path="/r/:sigla/submeter/:id" element={<EditarRascunho />} />
            <Route path="/manuscritos" element={<MeusManuscritos />} />
            <Route path="/m/:id" element={<PaginaManuscrito />} />
            <Route path="/m/:id/versoes/:numero" element={<VersaoFixa />} />
            <Route path="/m/:id/parecer" element={<EscreverParecer />} />
            <Route path="/m/:id/decisao" element={<Decidir />} />
            <Route path="/m/:id/reenviar" element={<Reenviar />} />
            <Route path="/m/:id/comparar" element={<Comparar />} />
            <Route path="/m/:id/cartas" element={<Cartas />} />
            <Route path="/m/:id/publicar" element={<Publicar />} />
            <Route path="/m/:id/corrigir" element={<Corrigir />} />
            <Route path="/m/:id/retratar" element={<Retratar />} />
            <Route path="/m/:id/retirada" element={<Retirada />} />
            <Route path="/m/:id/cartao" element={<CartaoDivulgacao />} />
            <Route path="/r/:sigla/painel" element={<Painel />} />
            <Route path="/r/:sigla/metricas" element={<Metricas />} />
            <Route path="/revisoes" element={<MinhasRevisoes />} />
            <Route path="/revisoes/:cid" element={<ResponderConvite />} />
            <Route element={<ExigeAdmin />}>
              <Route path="/gestao" element={<Gestao />} />
            </Route>
            <Route path="*" element={<SemAcesso />} />
          </Route>
        </Route>
      </Routes>
    </ProvedorSessao>
  )
}
