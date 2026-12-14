# CaJu: guia rápido do logo

## 1. O logo
- **Ideia:** "Ca" e "Ju" empilhados numa etiqueta. A faixa de cima é azul, a do Caio, e a de baixo é rosa, a da Júlia. A borda preta e a sombra dura são as mesmas dos cartões do site.
- **Versões:**
  - horizontal (principal): `svg/caju-horizontal.svg`
  - empilhada: `svg/caju-stacked.svg`
  - só a etiqueta: `svg/caju-symbol.svg`
  - só o nome: `svg/caju-wordmark.svg`
- **Fundo escuro:** `svg/caju-horizontal-dark.svg` e `svg/caju-stacked-dark.svg` (nome em branco).
- **Uma cor só** (carimbo, impressão em uma cor, bordado): use as versões **outline**, com a etiqueta vazada, e não a colorida pintada de uma cor. São os arquivos `*-outline*.svg` e `caju-symbol-black|white|mono-2b50ff.svg`.
- **Tamanho pequeno (16–48 px):** `svg/caju-symbol-small.svg`. Ela não tem sombra e mostra só "C" e "J". O favicon usa essa versão.
- **PNGs prontos:** `png/` (512, 1024 e 1200 px).
- **Apresentação com mockups:** `apresentacao/index.html` e os slides em PNG.

## 2. Área de proteção
Deixe em volta do logo um espaço livre igual à **altura do "a" do nome**. O espaço cresce e diminui junto com o logo.

## 3. Tamanho mínimo
| Versão | Tela |
|---|---|
| Horizontal | 96 px de largura |
| Etiqueta (Ca/Ju) | 32 px |
| Etiqueta pequena (C/J) | 16 px |

## 4. Cores
| Nome | HEX | RGB | Uso |
|---|---|---|---|
| Azul Caio | `#2B50FF` | 43, 80, 255 | faixa de cima, com texto branco |
| Rosa Júlia | `#FF5CA3` | 255, 92, 163 | faixa de baixo, com texto preto |
| Tinta | `#0A0A0A` | 10, 10, 10 | borda, sombra, divisória e nome |
| Papel | `#F4F3EE` | 244, 243, 238 | fundo preferido |
| Branco | `#FFFFFF` | 255, 255, 255 | texto "Ca" |

Contraste: branco no azul ≈ 5,6:1 e preto no rosa ≈ 7:1.

**Fundos aprovados:**
- colorido sobre papel ou branco;
- versão *dark* sobre tinta;
- outline preta sobre fundo claro;
- outline branca sobre fundo escuro.

## 5. Tipografia
- **Bricolage Grotesque ExtraBold (800)**, a mesma fonte do site. Licença SIL Open Font License, que permite uso em logo.
- No logo, as letras já estão desenhadas como contornos e não dependem da fonte instalada.

## 6. Não faça
- Não estique nem achate o logo.
- Não troque as cores das faixas nem inverta azul e rosa.
- Não gire o logo.
- Não acrescente gradiente, brilho ou outra sombra além da que já existe.
- Não mude a posição ou o tamanho da etiqueta em relação ao nome.
- Não digite "CaJu" com outra fonte no lugar do logo.

## 7. Arquivos-fonte
- Os masters (`svg/caju-symbol*.svg`, `caju-horizontal*.svg`, `caju-stacked*.svg` e `caju-wordmark.svg`) são feitos só de preenchimentos: sem `<text>`, sem stroke e sem filtros.
- Os ícones do app ficam em `apps/web/public/`:
  - `favicon.ico`
  - `favicon.svg`
  - `favicon-32.png`
  - `apple-touch-icon.png`
  - `icons/` (192, 512 e maskable)
  - `caju-logo.svg`
