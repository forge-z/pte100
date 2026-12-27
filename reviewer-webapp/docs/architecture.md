# Arquitetura proposta

## Visão geral

O MVP em `client/`, `server/` e `bin/` usa HTML, CSS e JavaScript estáticos servidos pelo mesmo processo Ruby (WEBrick) que expõe a API local. As propostas de tecnologias e de evolução abaixo não são pré-requisitos da instalação.

O webapp é um adaptador local do PTE-Lint. A separação mantém regras, vocabulário, posições e severidades no motor existente e deixa a camada web responsável apenas por importação, configuração e apresentação.

```text
Navegador
  HTML, CSS e JavaScript
  File Picker / Drag and Drop
        │ HTTP apenas em 127.0.0.1
        ▼
Serviço local Ruby
  valida requisição e limites
  chama PteLint::Runner em memória
        │
        ├── ../lib/pte_lint.rb
        ├── ../rules/rules.yaml
        ├── ../vocabulary/core.yaml
        └── ../schemas/diagnostic.schema.json
```

## Componentes

### Cliente

Proposta de evolução: TypeScript, React e Vite. A escolha favorece uma interface de revisão com estados, filtros e painéis interativos, sem acoplar o site institucional Astro ao aplicativo.

Responsabilidades:

- validar extensão e tamanho antes da transmissão local;
- enviar o conteúdo ao serviço local somente após ação explícita;
- renderizar resumo, diagnósticos e contexto;
- preservar quebras de linha e mapear posições com precisão;
- oferecer filtros, explicação e exportação iniciada pela pessoa usuária;
- apagar o estado em memória quando solicitado.

O cliente não interpreta regras, recalcula severidades ou inventa sugestões.

### Serviço local

Proposta de evolução: um adaptador Ruby pequeno sobre Rack/Puma, reutilizando diretamente `PteLint::Runner`. Ele deve ligar exclusivamente em `127.0.0.1`, escolher uma porta disponível e abrir a interface com um token efêmero de sessão.

Responsabilidades:

- servir os assets compilados;
- recusar hosts, origens e métodos não esperados;
- aplicar limite de corpo e tempo de processamento;
- aceitar conteúdo em memória e uma configuração permitida;
- normalizar erros sem incluir o documento em logs;
- devolver o objeto de diagnóstico existente;
- expor versão e capacidade do motor.

### Motor

`lib/pte_lint.rb` permanece a fonte única do comportamento linguístico. O webapp deve consumir uma API de biblioteca, não analisar a saída textual da CLI e não manter uma cópia das regras.

Antes do primeiro marco, é recomendável consolidar uma pequena fachada pública para evitar que o adaptador dependa de detalhes internos do `Runner`.

## API local mínima

### `GET /api/v1/capabilities`

Retorna versões, formatos, localidades, níveis, limites e `session_token`. Não recebe conteúdo. O cliente envia o valor de `session_token` no cabeçalho `X-PTE-Session` das requisições de revisão e de consulta de regra.

### Conversor local

PDF usa `pdf-reader`, uma biblioteca Ruby pura que funciona em macOS e Windows sem Poppler ou outro executável nativo. O arquivo é decodificado e lido em memória. A extração aceita até 5 MB, 200 páginas, 1,5 milhão de caracteres e 20 segundos de processamento.

O conversor trata apenas PDFs com camada de texto. OCR permanece fora do MVP porque adicionaria modelos e binários grandes. A interface informa quando o PDF é digitalizado ou não contém texto selecionável.

### `POST /api/v1/reviews`

Corpo para PDF (Markdown/TXT usam o campo `content` em UTF-8):

```json
{
  "document": {
    "name": "procedimento.pdf",
    "format": "pdf",
    "data_base64": "JVBERi0xLjQK..."
  },
  "configuration": {
    "locale": "pt-BR",
    "level": "pte-claro"
  }
}
```

Em caso de sucesso, o serviço devolve o resultado do motor no formato de `schemas/diagnostic.schema.json`, sem criar um recurso persistente. A validação formal das respostas do serviço contra o schema ainda está pendente.

Os erros do serviço usam o objeto `error` com `code` e `message`. O MVP não envia `request_id` nem o cabeçalho `X-Request-ID`.

### `GET /api/v1/rules/:id`

Retorna `id`, `title`, `description`, `level`, `severity` e `lint` da regra local instalada. A resposta não inclui os exemplos do catálogo.

### `GET /api/v1/health`

Retorna `status` e `service_version`. Não testa a compatibilidade do cliente.

## Ciclo do dado

1. O navegador lê o arquivo após seleção explícita.
2. O cliente valida tipo, tamanho e codificação.
3. O conteúdo trafega apenas pelo loopback até o processo local.
4. O serviço cria o documento em memória e chama o motor.
5. O motor retorna diagnósticos; o serviço descarta a referência ao conteúdo.
6. O cliente mantém conteúdo e resultado somente durante a sessão.
7. “Remover documento” limpa o estado do documento no navegador. Encerrar o serviço não limpa uma página que continua aberta.
8. Somente “Exportar” produz um novo arquivo, via download iniciado no navegador.

## Suporte a formatos

| Fase | Formato | Estratégia local |
|---|---|---|
| MVP | TXT | decodificação UTF-8 e texto integral |
| MVP | Markdown | adaptador atual, preservando blocos literais |
| seguinte | DOCX | extrair XML em processo isolado, sem macros e sem recursos externos |
| MVP | PDF textual | `pdf-reader` em memória; localização por linha do texto extraído |
| futura | PDF digitalizado | OCR local opcional, pacote separado e consentimento explícito |

No PDF, linha e coluna referem-se ao texto extraído, não à posição visual na página. Um futuro mapa de origem poderá acrescentar página e bloco sem alterar o diagnóstico básico. DOCX só entra quando houver isolamento e localização de origem testados.

## Modelo local opcional

Um modelo de linguagem local não é requisito do MVP. Se adicionado, ele será um adaptador desativado por padrão, com:

- endpoint configurável apenas em loopback ou socket local;
- download de modelo separado, explícito e com tamanho/licença informados;
- identificação visual de sugestões determinísticas e generativas;
- saída sempre marcada como `review`, com versão do modelo e confiança não simulada;
- nenhuma alteração automática do documento;
- funcionamento completo das regras automáticas sem o modelo.

## Empacotamento

O comando `bundle exec ruby bin/reviewer-webapp` inicia o serviço na porta 43100 por padrão. A pessoa abre o endereço no navegador. Automatizar a escolha da porta e a abertura do navegador é uma proposta futura. Empacotamento desktop só deve ser avaliado se instalação do runtime Ruby for uma barreira real; ele não é necessário para validar o produto.

## Metas de teste

Consulte o [README do revisor](../README.md) para os testes disponíveis. A lista abaixo não representa cobertura já alcançada.

- **Unidade:** validação de entrada, mapeamento de diagnóstico e filtros de UI.
- **Contrato:** resposta do serviço validada contra `diagnostic.schema.json`.
- **Paridade:** mesma entrada gera os mesmos diagnósticos na biblioteca, CLI e API local.
- **Integração:** arquivo → revisão → filtro → exportação.
- **Segurança:** origem inválida, corpo excessivo, JSON malformado, arquivo binário e concorrência limitada.
- **Acessibilidade:** foco, leitura de erros, contraste, zoom de 200% e movimento reduzido.
- **Privacidade:** teste automatizado bloqueia qualquer conexão que não seja loopback.

## Decisões em aberto

- reavaliar os limites atuais de 5 MB e 100 mil palavras;
- distribuição: Ruby instalado pelo usuário ou runtime empacotado;
- suporte inicial apenas a `pt-BR` ou exibição de localidades ainda experimentais;
- como mostrar contexto quando um diagnóstico atravessa múltiplas linhas;
- se o relatório exportado inclui `evidence` por padrão ou somente após confirmação.
