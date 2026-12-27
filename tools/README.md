# Ferramentas de manutenção

Estas ferramentas mantêm os artefatos editoriais da proposta. O MVP do linter está em `bin/pte-lint` e `lib/pte_lint.rb`.

Para manutenção, use Ruby 3.3.x (o CI fixa a versão em `.ruby-version`) e Bundler 2.6.9. Execute na raiz do repositório:

```sh
gem install bundler -v 2.6.9
export BUNDLE_GEMFILE="$PWD/reviewer-webapp/Gemfile"
bundle install
bundle exec rake verify
```

`bundle exec rake verify` executa os testes do motor, CLI, contrato de saída, MCP, consistência, manifesto e ingestão do corpus, as suítes do serviço, rotas e HTTP end-to-end do revisor local e a validação editorial. `validate_repo.rb` verifica quantidade, ordem, unicidade, campos obrigatórios, YAML e sintaxe dos arquivos JSON Schema. Não valida instâncias contra esses schemas e ignora o conteúdo de dependências e saídas de build na verificação de links. `test/test_output_contract.rb` valida a saída JSON e SARIF da CLI contra `schemas/diagnostic.schema.json` e `schemas/pte-lint-sarif.schema.json`.

O [teste do cliente do revisor](../reviewer-webapp/README.md) roda separadamente com `node --test reviewer-webapp/test/client_test.mjs` (Node.js 22, sem dependências adicionais).

A extensão do VS Code tem testes próprios, fora do `rake verify`. Com Node.js 22, em `vscode-extension/`, execute `npm ci` e `npm test` (unidade, offline). `xvfb-run -a npm run test:electron` baixa o VS Code na primeira execução e roda a suíte de integração; veja [vscode-extension/README.md](../vscode-extension/README.md).

Para atualizar e conferir os artefatos gerados:

```sh
ruby tools/generate_catalog.rb
ruby tools/generate_corpus.rb
git diff --exit-code
```

`generate_catalog.rb` recria o catálogo Markdown a partir do YAML canônico. `generate_corpus.rb` recria as fixtures anotadas. Revise e versione as diferenças esperadas; o CI falha se a regeneração modificar arquivos versionados.

Se alterar fontes incluídas no [pack de skills](../agent-skills/README.md#manutenção-e-reprodução), como regras, catálogo, vocabulário ou motor, atualize também os snapshots com `node tools/build-skills.mjs --sync` na raiz e revise o diff em `agent-skills/`. O teste `node --test test/test_skills_pack.mjs` requer Node.js 22, `unzip` e Ruby 3.3.x. Ele roda no job do site, fora de `rake verify`. O build rejeita snapshots divergentes.

O workflow `Verify` roda em pull requests, pushes para `main` e acionamento manual, com dependências Ruby congeladas pelo lockfile. Além de `rake verify` e da regeneração, exige zero erros e zero avisos em `examples/procedure-pte.md`. As verificações usam apenas os arquivos locais após instalar as dependências, sem buscar corpus externo.

O job do site usa Node.js 22 e verifica o build sem publicar:

```sh
cd website
npm ci
ASTRO_TELEMETRY_DISABLED=1 npm run build
```
