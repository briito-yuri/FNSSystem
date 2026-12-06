# QA e Fidelidade

Subagente responsável: `qa-fidelidade`

## Missão

Auditar a fidelidade visual, comportamental e de domínio do front-end do **FNS Repasses** antes de cada entrega, garantindo zero regressões contra o [CONTRATO-API-FRONTEND.md](../../CONTRATO-API-FRONTEND.md) e as pranchas oficiais `V7.1.6` e `V7.1.3`.

## Checklist de Validação Obrigatório

### 1. Contrato da API e Dados Reais (`127.0.0.1:8765`)
- Todas as requisições retornam HTTP `200`/`202` sem parâmetros vazios ou desconhecidos (`0` erros HTTP `400` no console/rede).
- Totais exibidos em `Visão Geral`, `Município`, `Lançamentos` e `Comparativo` conferem exatamente com `/api/totais`, `/api/resumo` e `/api/resumo/municipios` (centavos inteiros, sem erro de arredondamento float).
- Download CSV funciona via proxy (`/api/repasses/exportar.csv`) preservando `Content-Disposition` e acentuação UTF-8.
- Atualização manual (`POST /api/atualizacoes` + polling `GET /api/atualizacoes`) trata corretamente `202 Accepted` e `409 Conflict`.

### 2. Regras Invioláveis de Domínio
- **Fundo Estadual (`AL`)** nunca misturado com **Maceió (`2704302`)** e bloqueado no seletor da aba `02 · Município`.
- **Competências ausentes (`faltantes`)** claramente diferenciadas de **competências consultadas com zero pagamentos** (`cobertos` com `quantidade: 0`).
- Rótulo **`Sem bloco informado pelo FNS`** preservado em gráficos, filtros e tabelas.
- Interface limpa sem avisos técnicos internos de desenvolvimento nem exposição indevida de CGU/FNS Anual nas telas principais.

### 3. Fidelidade Visual, Responsividade e Acessibilidade
- Comparação visual Desktop (`1440px`) e Mobile (`390px`) contra [V7.1.6-Alagoas-Portfolio.png](../../Team%20de%20Design/Figcraft/previas/V7.1.6-Alagoas-Portfolio.png) e [V7.1.6-Mobile-Alagoas-Portfolio.png](../../Team%20de%20Design/Figcraft/previas/V7.1.6-Mobile-Alagoas-Portfolio.png).
- Verificação das animações `V7.1.3` (Logo `YH`, Bandeira AL, botões `Portfólio ↗`, `GitHub ↗`, `LinkedIn ↗`) e modo `prefers-reduced-motion`.
- Navegação por teclado, foco visível, contraste WCAG AA e zero erros no console do navegador.
