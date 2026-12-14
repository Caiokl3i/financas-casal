# CaJu: guia rápido do logo

## 1. O logo
- **Ideia:** "Ca" em azul (Caio) e "Ju" em rosa (Júlia), empilhados numa etiqueta branca com a borda preta e a sombra dura dos cartões do site.
- **Versões:**
  - horizontal (principal): `svg/caju-horizontal.svg`
  - empilhada: `svg/caju-stacked.svg`
  - só a etiqueta: `svg/caju-symbol.svg`
  - só o nome: `svg/caju-wordmark.svg`
- **Fundo escuro:** `svg/caju-horizontal-dark.svg` e `svg/caju-stacked-dark.svg` (nome em branco).
- **Uma cor só** (carimbo, impressão em uma cor, bordado): use as versões **outline**, com a etiqueta vazada, e não a colorida pintada de uma cor. São os arquivos `*-outline*.svg` e `caju-symbol-black|white|mono-2b50ff.svg`.
- **Tamanho pequeno (16–48 px):** `svg/caju-symbol-small.svg`. Ela não tem sombra e mostra "CJ" grande, com o C azul e o J rosa. O favicon usa essa versão.
- **PNGs prontos:** `png/` (512, 1024 e 1200 px).
- **Apresentação com mockups:** `apresentacao/index.html` e os slides em PNG.

## 2. Área de proteção
Deixe em volta do logo um espaço livre igual à **altura do "a" do nome**. O espaço cresce e diminui junto com o logo.

## 3. Tamanho mínimo
| Versão | Tela |
|---|---|
| Horizontal | 96 px de largura |
| Etiqueta (Ca/Ju) | 32 px |
| Etiqueta pequena (CJ) | 16 px |

## 4. Cores
| Nome | HEX | RGB | Uso |
|---|---|---|---|
| Azul Caio | `#2B50FF` | 43, 80, 255 | "Ca" |
| Rosa Júlia | `#FF5CA3` | 255, 92, 163 | "Ju" |
| Tinta | `#0A0A0A` | 10, 10, 10 | borda, sombra e nome |
| Branco | `#FFFFFF` | 255, 255, 255 | miolo da etiqueta |
| Papel | `#F4F3EE` | 244, 243, 238 | fundo preferido |

O rosa sobre o branco tem contraste baixo (≈ 2,9:1). No logo isso não atrapalha, porque as letras são grandes e grossas, mas não use o rosa sobre o branco para textos pequenos.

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
- Não troque as cores das letras nem inverta azul e rosa.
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
