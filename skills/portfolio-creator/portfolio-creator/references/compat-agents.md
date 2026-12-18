# Compatibilidade com outros agentes (Hermes, Claude Code e demais)

A skill foi escrita citando ferramentas do Claude (`create_image`, skills `pptx` e `pdf`,
`open_page`). Se a ferramenta citada não existir no agente atual, use a alternativa:

| A skill pede            | Hermes Agent                                   | Sem nada disso instalado                          |
|-------------------------|------------------------------------------------|---------------------------------------------------|
| open_page / browser_tab | toolset `browser` (rodar com `-t browser,terminal`) | pedir ao usuário texto, logo e cores           |
| create_image            | toolset `image_gen`                            | usar formas/ícones desenhados em HTML/SVG         |
| skill pptx (PptxGenJS)  | `npm i pptxgenjs` num diretório de trabalho (peça permissão antes de instalar) | entregar HTML + PDF |
| skill pdf               | skill `productivity/pdf` do Hermes             | Chrome headless: `chrome --headless --print-to-pdf=saida.pdf arquivo.html` |

## Fallback universal (sem instalar nada): HTML 16:9 -> PDF
1. Gere um único `portfolio.html` com uma `<section>` por slide, 1920x1080 px (`@page { size: 1920px 1080px; margin: 0 }`, `page-break-after: always`).
2. Converta com o Chrome/Chromium instalado:
   - macOS: `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --disable-gpu --no-pdf-header-footer --print-to-pdf=portfolio.pdf portfolio.html`
   - Linux: `google-chrome` ou `chromium` com as mesmas flags
   - Windows: `"C:\Program Files\Google\Chrome\Application\chrome.exe"` com as mesmas flags
3. Entregue o PDF (e o HTML editável). Diga ao usuário que o PPTX exige `pptxgenjs`.

## Regras que continuam valendo em qualquer agente
- Nunca inventar números, clientes, história ou depoimentos.
- Só instalar pacotes ou baixar arquivos com permissão explícita do usuário.
- Salvar os arquivos gerados numa pasta de saída e informar o caminho completo.
