// Rotas do app. Cada lote acrescenta as telas que cria (plano de implementação, docs/07-plano-implementacao.md).
// Entrar, aceitar convite e trocar senha por link ficam fora da porta de sessão; o resto exige sessão.
import { Route, Routes } from 'react-router'
import { AceitarConvite } from './conta/AceitarConvite'
import { Entrar } from './conta/Entrar'
import { LigarSegundoFator } from './conta/LigarSegundoFator'
import { MinhaConta } from './conta/MinhaConta'
import { CAMINHO_SEGUNDO_FATOR, ExigeAdmin, ExigeSessao, ProvedorSessao } from './conta/sessao'
import { TrocarSenhaPorLink } from './conta/TrocarSenhaPorLink'
import { SemAcesso } from './estados'
import { Gestao } from './gestao/Gestao'
import { Inicio } from './Inicio'
import { EditarRascunho } from './manuscritos/EditarRascunho'
import { MeusManuscritos } from './manuscritos/MeusManuscritos'
import { PaginaManuscrito } from './manuscritos/PaginaManuscrito'
import { Submeter } from './manuscritos/Submeter'
import { VersaoFixa } from './manuscritos/VersaoFixa'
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
            <Route path={CAMINHO_SEGUNDO_FATOR} element={<LigarSegundoFator />} />
            <Route path="/revistas" element={<Revistas />} />
            <Route path="/r/:sigla" element={<PaginaRevista />} />
            <Route path="/r/:sigla/submeter" element={<Submeter />} />
            <Route path="/r/:sigla/submeter/:id" element={<EditarRascunho />} />
            <Route path="/manuscritos" element={<MeusManuscritos />} />
            <Route path="/m/:id" element={<PaginaManuscrito />} />
            <Route path="/m/:id/versoes/:numero" element={<VersaoFixa />} />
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
