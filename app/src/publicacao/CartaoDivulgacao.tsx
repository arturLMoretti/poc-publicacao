// Cartão de divulgação (RF-025; FL-004): o autor da publicação vê a prévia do post quadrado e do story e baixa
// cada imagem. A página do registro é a mesma para todos e fica em cache, por isso o cartão mora aqui, na página do
// manuscrito, onde só os autores chegam. Publicação retirada ou retratada não ganha cartão.
import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { manuscrito as esquemaManuscrito } from '@poc/compartilhado/manuscritos.ts'
import { publicacao as esquemaPublicacao, type Publicacao } from '@poc/compartilhado/publicacoes.ts'
import { Button } from '@/components/ui/button'
import { ErroForm } from '@/conta/Formulario'
import { SemAcesso } from '@/estados'
import { EstadoDaLista, useLista } from '@/gestao/lista'
import { desenharCartao, medidas, nomeDoArquivo, type DadosCartao, type Formato } from './cartao'

export const MENSAGEM_FALHA_CARTAO = 'Não conseguimos gerar o cartão. Tente de novo.'
export const MENSAGEM_SEM_CARTAO = 'Esta publicação foi retirada ou retratada, por isso não tem cartão de divulgação.'

export function CartaoDivulgacao() {
  const { id = '' } = useParams()
  const { itens: m, erro } = useLista(esquemaManuscrito, `/api/manuscritos/${encodeURIComponent(id)}`)
  if (!m) return <EstadoDaLista erro={erro} carregando />
  if (!m.registro || m.meuPapel !== 'autor') return <SemAcesso />
  return (
    <section aria-labelledby="titulo-cartao" className="space-y-4">
      <Link to={`/m/${m.id}`} className="text-sm underline">Voltar ao manuscrito</Link>
      <h1 id="titulo-cartao" className="text-xl font-semibold">Cartão de divulgação</h1>
      <p className="text-sm text-muted-foreground">
        Imagens com o título, o resumo em linguagem simples, a revista e o registro, prontas para post e story. Os nomes dos autores não entram no cartão.
      </p>
      <Cartoes sufixo={m.registro} />
    </section>
  )
}

function Cartoes({ sufixo }: { sufixo: string }) {
  const { itens: p, erro } = useLista(esquemaPublicacao, `/api/publicacoes/${encodeURIComponent(sufixo)}`)
  if (!p) return <EstadoDaLista erro={erro} carregando />
  if (p.retirada || p.retratacao) return <p role="status">{MENSAGEM_SEM_CARTAO}</p>
  const dados = dadosDe(p)
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <UmCartao formato="quadrado" dados={dados} />
      <UmCartao formato="story" dados={dados} />
    </div>
  )
}

const dadosDe = (p: Publicacao): DadosCartao => ({ titulo: p.titulo, resumoSimples: p.resumoSimples, revista: p.revista.nome, registro: p.registro, endereco: p.endereco })

function UmCartao({ formato, dados }: { formato: Formato; dados: DadosCartao }) {
  const f = medidas(formato)
  const tela = useRef<HTMLCanvasElement>(null)
  const [tentativa, setTentativa] = useState(0)
  const [falhou, setFalhou] = useState(false)

  useEffect(() => {
    const pincel = tela.current?.getContext('2d')
    if (!pincel) {
      setFalhou(true)
      return
    }
    desenharCartao(pincel, formato, dados)
    setFalhou(false)
  }, [formato, dados, tentativa])

  function baixar() {
    tela.current?.toBlob((imagem) => {
      if (!imagem) {
        setFalhou(true)
        return
      }
      const url = URL.createObjectURL(imagem)
      const link = document.createElement('a')
      link.href = url
      link.download = nomeDoArquivo(dados.registro, formato)
      link.click()
      URL.revokeObjectURL(url)
    }, 'image/png')
  }

  return (
    <figure className="space-y-2">
      <canvas ref={tela} width={f.largura} height={f.altura} role="img" aria-label={`Prévia do ${f.nome}: ${dados.titulo}`} className="w-full max-w-sm rounded-lg border border-border" />
      <figcaption className="text-sm text-muted-foreground">
        {f.nome[0]?.toUpperCase()}{f.nome.slice(1)} · {f.largura} × {f.altura} px
      </figcaption>
      {falhou ? (
        <div className="space-y-2">
          <ErroForm mensagens={[MENSAGEM_FALHA_CARTAO]} />
          <Button variant="outline" onClick={() => setTentativa((n) => n + 1)}>Tentar de novo</Button>
        </div>
      ) : (
        <Button onClick={baixar}>Baixar {f.nome}</Button>
      )}
    </figure>
  )
}
