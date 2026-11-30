# Conta Gastos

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

## Gastos que se repetem

No formulário, **Repetir** funciona como na Agenda do Google: todo dia, toda semana, a cada 2 semanas, todo mês,
todo ano ou personalizado (a cada N dias/semanas/meses/anos, terminando numa data ou depois de N vezes).
Cada vez que chega a data, o app lança o gasto sozinho. Ao excluir, dá para escolher "Só esta" ou "Esta e as próximas".

Precisa do `Codigo.gs` versão 2 ou mais nova na planilha (colunas `regra` e `serieId`).

## Meus gastos (planilha pessoal)

Cada um pode ter os próprios gastos pessoais, numa planilha **só sua**, separada da planilha dos dois:

1. Na sua conta do Google, crie uma planilha nova (não use a compartilhada).
2. Extensões → Apps Script: cole o mesmo `planilha/Codigo.gs`, salve e execute `configurar` para gerar a chave.
3. Implantar → Nova implantação → App da Web, executar como você, acesso "Qualquer pessoa".
4. No app: Ajustes → Planilha pessoal → cole o endereço e a chave.

**Importar fatura:** em Meus gastos, "Importar fatura" lê o CSV do cartão (o do Nubank tem as colunas date, title e amount). Cada gasto fica com a data real da compra e com o mês da fatura na coluna `fatura`. Importar o mesmo arquivo de novo não duplica. A coluna `fatura` precisa do script na versão 3: cole o `Codigo.gs` novo e publique uma nova versão (Implantar → Gerenciar implantações → editar → Nova versão).

O endereço e a chave da planilha pessoal ficam só no seu celular. Eles nunca vão no link de configuração, e o app se recusa a usar a planilha dos dois como pessoal. Antes de conectar, os gastos pessoais ficam guardados só no celular e são enviados quando você conectar.

## Testar no computador

```
python -m http.server 8765
```

Depois abra http://127.0.0.1:8765. O botão "Testar sem planilha" usa dados de exemplo.

## Ideias para depois

- Grupo só de uma pessoa (controle de gastos pessoais)
- Foto da nota fiscal
