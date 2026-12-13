// Como citar (RF-021): nomes, ABNT, APA, BibTeX e RIS.
import { describe, expect, it } from 'vitest'
import { arquivoRis, bibtex, chaveBibtex, citacaoAbnt, citacaoApa, partesDoNome, type ParaCitar } from '../src/citacao.ts'

const publicacao = (mudar: Partial<ParaCitar> = {}): ParaCitar => ({
  registro: 'REQ/2026.00042',
  titulo: 'Adsorção fictícia de H2S em zeólita NaY',
  autores: [{ nome: 'Ana Maria da Silva' }, { nome: 'João Souza Neto' }],
  revista: { nome: 'Revista Fictícia' },
  publicadaEm: '2026-12-13T12:00:00Z',
  endereco: 'https://app.teste/REQ/2026.00042',
  doi: null,
  resumo: 'Resumo fictício.\nSegunda linha.',
  palavrasChave: ['adsorção', 'PSA'],
  ...mudar,
})
const ACESSO = new Date('2026-12-14T15:00:00Z')

describe('nomes', () => {
  it('o último nome é o sobrenome, e parentesco acompanha o sobrenome', () => {
    expect(partesDoNome('Ana Maria da Silva')).toEqual({ prenomes: ['Ana', 'Maria', 'da'], sobrenome: 'Silva' })
    expect(partesDoNome('João Souza Neto')).toEqual({ prenomes: ['João'], sobrenome: 'Souza Neto' })
    expect(partesDoNome('Pedro Filho')).toEqual({ prenomes: ['Pedro'], sobrenome: 'Filho' })
    expect(partesDoNome('Platão')).toEqual({ prenomes: [], sobrenome: 'Platão' })
  })
})

describe('ABNT', () => {
  it('lista até três autores com o sobrenome em maiúsculas, o registro e o acesso', () => {
    expect(citacaoAbnt(publicacao(), ACESSO)).toBe(
      'SILVA, Ana Maria da; SOUZA NETO, João. Adsorção fictícia de H2S em zeólita NaY. Revista Fictícia, 2026. Registro: REQ/2026.00042. Disponível em: https://app.teste/REQ/2026.00042. Acesso em: 14 dez. 2026.',
    )
  })

  it('com mais de três autores usa "et al", e o DOI entra quando existe', () => {
    const quatro = publicacao({ autores: [{ nome: 'Ana Silva' }, { nome: 'Bia Lima' }, { nome: 'Caio Reis' }, { nome: 'Davi Melo' }], doi: '10.99999/x' })
    expect(citacaoAbnt(quatro, ACESSO)).toMatch(/^SILVA, Ana et al\. Adsorção .* Registro: REQ\/2026\.00042\. DOI: 10\.99999\/x\. Disponível/)
  })

  it('não repete ponto quando o título já termina em pontuação', () => {
    expect(citacaoAbnt(publicacao({ titulo: 'Funciona?' }), ACESSO)).toContain('Funciona? Revista Fictícia')
  })
})

describe('APA', () => {
  it('usa iniciais sem partículas, "&" antes do último e o endereço no fim', () => {
    expect(citacaoApa(publicacao())).toBe('Silva, A. M., & Souza Neto, J. (2026). Adsorção fictícia de H2S em zeólita NaY. Revista Fictícia. REQ/2026.00042. https://app.teste/REQ/2026.00042')
  })

  it('com DOI termina no endereço do DOI; um autor só fica sem "&"', () => {
    expect(citacaoApa(publicacao({ autores: [{ nome: 'Platão' }], doi: '10.99999/x' }))).toBe('Platão (2026). Adsorção fictícia de H2S em zeólita NaY. Revista Fictícia. REQ/2026.00042. https://doi.org/10.99999/x')
  })
})

describe('BibTeX e RIS', () => {
  it('BibTeX tem a chave do registro, os autores com "and" e escapa caracteres especiais', () => {
    const texto = bibtex(publicacao({ titulo: 'Custo {50%} & ganho_x', doi: '10.99999/x' }))
    expect(chaveBibtex('REQ/2026.00042')).toBe('REQ202600042')
    expect(texto.startsWith('@article{REQ202600042,\n')).toBe(true)
    expect(texto).toContain('  title = {Custo \\{50\\%\\} \\& ganho\\_x},')
    expect(texto).toContain('  author = {Silva, Ana Maria da and Souza Neto, João},')
    expect(texto).toContain('  doi = {10.99999/x},')
    expect(texto).toContain('  keywords = {adsorção, PSA}')
    expect(texto.endsWith('}\n')).toBe(true)
  })

  it('BibTeX sem DOI, resumo e palavras-chave não traz esses campos', () => {
    const texto = bibtex(publicacao({ resumo: null, palavrasChave: [] }))
    expect(texto).not.toMatch(/doi =|abstract =|keywords =/)
  })

  it('RIS tem uma etiqueta por linha, com CRLF, e o resumo numa linha só', () => {
    const linhas = arquivoRis(publicacao({ doi: '10.99999/x' })).split('\r\n')
    expect(linhas).toEqual([
      'TY  - JOUR', 'TI  - Adsorção fictícia de H2S em zeólita NaY', 'AU  - Silva, Ana Maria da', 'AU  - Souza Neto, João', 'JO  - Revista Fictícia',
      'PY  - 2026', 'DA  - 2026/12/13', 'AN  - REQ/2026.00042', 'DO  - 10.99999/x', 'UR  - https://app.teste/REQ/2026.00042',
      'AB  - Resumo fictício. Segunda linha.', 'KW  - adsorção', 'KW  - PSA', 'ER  - ', '',
    ])
  })
})
