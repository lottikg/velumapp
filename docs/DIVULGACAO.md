# Divulgação

Objetivo: dar a conhecer o Velum à comunidade do Jellyfin e reunir sinais públicos de terceiros
(interesse, issues, menções). Eles também servem ao campo *Reputation* do pedido ao SignPath
Foundation (ver [RELEASE.md](RELEASE.md)).

Regras: só dados reais, nada de pedir estrelas a conhecidos nem de contas extras, e **nunca**
mostrar o endereço do servidor do desenvolvedor nas imagens ou nos textos.

## Antes de postar

- [ ] Ler as regras de autopromoção de cada lugar (fórum do Jellyfin e r/jellyfin) e, se elas
  tratarem de projetos feitos com ajuda de IA, seguir a regra e dizer a verdade
- [ ] Repositório com descrição, tópicos (`jellyfin`, `tauri`, `chromecast`, `jellyfin-client`,
  `rust`) e site preenchidos
- [ ] Release mais recente publicada e o README com as capturas de tela
- [ ] Estar disponível para responder nos primeiros dias; os comentários são o ganho principal

## Onde

| Lugar | Observação |
|---|---|
| [Fórum do Jellyfin](https://forum.jellyfin.org), categoria de clientes ou de projetos da comunidade | Post completo, abaixo |
| r/jellyfin | Versão curta, abaixo; confira a regra de autopromoção antes |
| [awesome-jellyfin](https://github.com/awesome-jellyfin/awesome-jellyfin), lista de clientes | PR a partir de **8 de janeiro de 2027** (ver abaixo) |

## Post completo (fórum), em inglês

**Title:** Velum: an unofficial desktop client for Jellyfin (Windows/Linux) with music player, offline downloads and Chromecast

> Hi everyone! I've been building **Velum**, a free and open-source (GPL-3.0) desktop client for
> Jellyfin, and I'd love some feedback.
>
> ![Velum home](https://raw.githubusercontent.com/lottikg/velumapp/main/docs/screenshots/inicio.webp)
>
> **What it does**
> - Several servers and users; access tokens live in the OS credential store and never reach the
>   UI layer, and the password is not stored.
> - Movies, series and music library with search. The catalog refreshes by itself when the
>   server reports changes.
> - Video player with audio/subtitle selection, subtitle appearance, skip intro/credits and
>   progress sync. It tries direct play first and only transcodes when needed.
> - Music player with queue, playlists, shuffle/repeat and media keys.
> - Offline downloads (movies, episodes, songs) plus an offline mode that doesn't touch the
>   server. Progress made offline is sent back when you reconnect.
> - Google Cast: Velum becomes the remote control for a Chromecast or Google TV. Songs get their
>   own screen on the TV.
> - Portuguese (Brazil) and English.
>
> **Things you should know**
> - It's **unofficial** and young (first release in December 2026). Tested mostly on Windows 11;
>   Linux builds are experimental.
> - The Windows installer is **not code-signed yet**, so SmartScreen will warn you. I plan to
>   apply for free signing for open-source projects. The app only installs signed updates, and
>   only after you confirm.
> - No telemetry. The app talks to your server, to GitHub (to check for new versions) and, when
>   casting, to your TV. Details: [PRIVACY.md](https://github.com/lottikg/velumapp/blob/main/docs/PRIVACY.md).
> - Films cast through Google's default receiver; songs use a custom Velum screen.
>
> **Download and source:** https://github.com/lottikg/velumapp (see Releases)
>
> I'd especially like to hear from people with different server setups (HTTPS with a reverse
> proxy, self-signed certificates, big music libraries) and from Linux users. Bug reports and
> ideas are very welcome as GitHub issues. Thanks for reading!

Imagens extras para anexar no fórum: `filme.webp`, `player_filme_com_legenda.webp`,
`player_musica.webp` e `player_chromecast.webp`, de `docs/screenshots/`.

## Versão curta (Reddit), em inglês

**Title:** I built Velum, a free open-source desktop client for Jellyfin (music player, offline downloads, Chromecast)

> Velum is an unofficial, GPL-3.0 desktop client for Jellyfin (Windows, Linux experimental):
> library with search, video and music players, offline downloads with an offline mode, and
> Google Cast with Velum as the remote. No telemetry; tokens stay in the OS credential store.
> The Windows installer isn't code-signed yet (SmartScreen warning).
>
> Repo and releases: https://github.com/lottikg/velumapp
>
> Feedback on different server setups and Linux is especially welcome. Screenshots in the
> README.

Anexar a captura do Início e a da música.

## PR para a awesome-jellyfin (a partir de 2027-01-08)

Critérios do `CONTRIBUTING.md` deles (orientações, não regras rígidas): projeto com **pelo menos 4
semanas** (o Velum nasceu em 2026-12-08, então 2027-01-05 é o mínimo), atividade recente, testes
passando na branch padrão, README claro, descrição curta e **não promocional**, e título do
commit/PR no padrão *Conventional Commits*.

O catálogo de clientes (`CLIENTS.md`) é **gerado**: não se edita o Markdown. Um cliente novo entra
em `assets/clients/clients.yaml` (os arquivos de `clients.d/` só são usados quando os mantenedores
pedem). Conferir o formato atual em `assets/clients/README.md` e em `schema.json` antes de
escrever, e olhar uma entrada parecida, por exemplo a do Jellium Desktop. Proposta de entrada,
a ajustar ao esquema vigente:

```yaml
  - name: "Velum"
    targets: [Windows, Linux]
    types: [Music]
    oss: https://github.com/lottikg/velumapp
    official: false
    beta: true
    downloads:
      - type: github
        owner: lottikg
        repo: velumapp
```

- Título do PR: `feat(clients): add Velum desktop client`
- Corpo: o que é, plataformas, licença, link do repositório; sem adjetivos de marketing.
- Verificar se `Music` é a classificação certa (o Velum também tem vídeo) e se `beta` se aplica.
- Antes de abrir: procurar PRs e issues anteriores sobre o Velum, para não duplicar.
