# Controle Gastos

App para duas pessoas dividirem gastos (tipo Splitwise), instalável no Android pelo Chrome.
Os dados ficam numa planilha do Google de vocês. Cada celular guarda uma cópia e funciona sem internet:
o que for lançado offline é enviado assim que a conexão volta.

Feito em HTML, CSS e JavaScript puro, sem framework e sem etapa de compilação.

## Arquivos

| Arquivo | O que é |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | O app |
| `icones.js` | Desenhos dos ícones ([Phosphor](https://phosphoricons.com), licença MIT): interface no peso regular, categorias no duotone |
| `manifest.webmanifest`, `sw.js`, `icons/` | O que permite instalar e abrir sem internet |
| `planilha/Codigo.gs` | O "servidor", que roda dentro da planilha (Google Apps Script) |

## Configurar a planilha (uma vez só)

1. Crie uma planilha no Google Sheets.
2. **Extensões → Apps Script**: apague o conteúdo e cole `planilha/Codigo.gs`. Salve.
3. Escolha a função `configurar` e clique em **Executar**. Autorize (Avançado → Acessar). A chave secreta aparece no Registro de execução.
4. **Implantar → Nova implantação → App da Web**. Executar como: **Eu**. Quem pode acessar: **Qualquer pessoa**.
5. No app: cole o endereço que termina em `/exec` e a chave.

Ao mudar o `Codigo.gs`: **Implantar → Gerenciar implantações → lápis → Versão: Nova versão**. O endereço continua o mesmo.

O endereço e a chave **não ficam no código**: cada celular guarda os seus. Para conectar o segundo celular,
use **Ajustes → Enviar link** no primeiro.

## Testar no computador

```
python -m http.server 8765
```

Depois abra http://127.0.0.1:8765. O botão "Testar sem planilha" usa dados de exemplo.

## Ideias para depois

- Grupo só de uma pessoa (controle de gastos pessoais)
- Gasto repetido (aluguel, internet)
- Foto da nota fiscal
