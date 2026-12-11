# Publicar uma versão

Os instaladores saem do workflow `release.yml`, disparado por uma tag `vX.Y.Z`.

## Chave de atualização (uma única vez)

O app só instala atualizações assinadas com esta chave. Ela não é a assinatura do Windows.

1. No seu computador, na pasta do projeto, gerar a chave e escolher uma senha:

   ```bash
   bun run tauri signer generate -w ~/.tauri/velum.key
   ```

2. Guardar `velum.key` e a senha em um gerenciador de senhas ou cofre.
   - **Perder** a chave ou a senha impede atualizar quem já instalou.
   - **Vazar** a chave permite a um atacante assinar atualizações falsas.
   - A chave privada nunca entra no repositório nem em conversas.
3. No GitHub, em *Settings → Secrets and variables → Actions*, criar:
   - `TAURI_SIGNING_PRIVATE_KEY`: o conteúdo de `velum.key`;
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: a senha.
4. Colocar o conteúdo de `velum.key.pub` (público) em `plugins.updater.pubkey`, no
   `src-tauri/tauri.conf.json`.

## A cada versão

1. Mudar a versão em `package.json` e em `src-tauri/Cargo.toml` (e rodar `cargo check` para
   atualizar o `Cargo.lock`). O `tauri.conf.json` lê a do `package.json`.
2. Levar a mudança para a `main` por PR.
3. Na `main` atualizada: `git tag v0.1.0 && git push origin v0.1.0`.
4. Esperar o workflow. Ele recusa a tag fora da `main`, com versão divergente ou sem chave.
5. Em *Releases*, abrir o rascunho, conferir os arquivos (deve haver `latest.json`) e testar o
   instalador.
6. **Publish release**, mantendo marcada como a mais recente ("latest"). Só então os apps
   instalados enxergam a atualização.

Não marcar como *pre-release*: o app não a encontraria.

O último job confere se o rascunho tem os instaladores, as assinaturas e o `latest.json`.

Se o workflow falhar, apagar o rascunho e a tag antes de tentar de novo:
`gh release delete v0.1.0 --yes && git push origin :v0.1.0 && git tag -d v0.1.0`.
Nunca reutilizar o número de uma versão já publicada.

## Testar a atualização

1. Publicar a `v0.1.0` e instalar pelo instalador.
2. Publicar a `v0.1.1`.
3. Abrir o app instalado: o aviso aparece no topo. Atualizar e conferir a versão em
   *Configurações → Sobre*, e se servidores e downloads continuam lá.

Em `tauri dev` o app não procura atualizações.

## Assinatura do Windows (SignPath Foundation)

Hoje o instalador não é assinado e o SmartScreen avisa "editor desconhecido". O
[SignPath Foundation](https://signpath.org) oferece certificado gratuito a projetos de código
aberto. O pedido é feito pelo responsável do projeto, em <https://signpath.org/apply.html>, que é a
fonte oficial dos requisitos (podem mudar). Pelo que se sabe, o que o Velum precisa ter:

- [x] Licença de código aberto aprovada pela OSI (GPL-3.0) e repositório público
- [x] Build automatizado e rastreável até o código (workflow `release.yml`)
- [x] Versão já publicada (v0.5.0) e projeto mantido
- [x] Sem telemetria (declarado no README)
- [ ] Autenticação em dois fatores na conta do GitHub e na do SignPath, para quem acessa
- [x] Política de privacidade (`docs/PRIVACY.md`) e seção "Assinatura de código" no README, com os
  papéis da equipe; a seção diz que o pedido ainda não foi feito. Ao ser aprovado, trocar o texto
  de "planeja pedir" para "assinado por" e manter a atribuição exigida
- [ ] Depois da aprovação: integrar o workflow à assinatura do SignPath, manter o aviso de
  atribuição exigido nas releases assinadas e atualizar o README (o aviso do SmartScreen some
  gradualmente, conforme a reputação do certificado)
