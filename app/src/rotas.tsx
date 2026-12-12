// Rotas do app. Cada lote acrescenta as telas que cria (plano de implementação, docs/07-plano-implementacao.md).
import { Route, Routes } from 'react-router'
import { SemAcesso } from './estados'
import { Inicio } from './Inicio'
import Shell from './Shell'

export function Rotas() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<Inicio />} />
        <Route path="*" element={<SemAcesso />} />
      </Route>
    </Routes>
  )
}
