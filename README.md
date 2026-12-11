# Velum

Cliente desktop **não oficial** para servidores [Jellyfin](https://jellyfin.org).

## Recursos

- Vários servidores e usuários; os tokens ficam no cofre do sistema e a senha não é salva.
- Biblioteca de filmes, séries e músicas, com busca. O catálogo se atualiza sozinho quando o
  servidor avisa de mudanças.
- Player de vídeo com escolha de áudio e legendas, aparência das legendas, pular abertura e
  créditos e progresso sincronizado.
- Player de música com fila, playlists, aleatório e repetição, e teclas de mídia.
- Download de filmes, séries e músicas para assistir e ouvir offline, e um modo offline que não
  usa o servidor.
- Transmissão para Chromecast e Google TV (Google Cast), com o Velum como controle remoto. Música
  aparece na TV com uma tela própria do Velum.
- Interface em português e inglês.

## Capturas de tela

![Início do Velum, com Continuar Assistindo e Adicionados Recentemente](docs/screenshots/inicio.webp)

| | |
|---|---|
| ![Página de um filme, com Reproduzir, Baixar e Transmitir](docs/screenshots/filme.webp) | ![Player de vídeo com legenda](docs/screenshots/player_filme_com_legenda.webp) |
| Página do filme: reproduzir, baixar e transmitir | Player de vídeo, com legendas e transmissão |
| ![Álbum com a faixa tocando e a barra de música](docs/screenshots/player_musica.webp) | ![Controle remoto do Chromecast](docs/screenshots/player_chromecast.webp) |
| Música, com formato e qualidade de cada faixa | Controle remoto da TV (Chromecast e Google TV) |

## Instalação

Baixe a versão mais recente em [Releases](https://github.com/lottikg/velumapp/releases/latest).
É preciso ter um servidor Jellyfin.

| Sistema | Arquivo | Situação |
|---|---|---|
| Windows 10/11 | `-setup.exe` | Testado no Windows 11 |
| Linux | `.AppImage`, `.deb`, `.rpm` | Experimental |

O instalador **não tem assinatura digital** do Windows. O SmartScreen avisa "editor
desconhecido" (**Mais informações → Executar assim mesmo**), e o **Controle Inteligente de
Aplicativos**, se ligado, bloqueia o app.

O app avisa quando há uma versão nova e só atualiza com a sua confirmação. Para isso, consulta
o GitHub ao abrir. Não há telemetria.

## Privacidade

O Velum não tem telemetria, não coleta dados e só fala com o seu servidor Jellyfin, com o GitHub
(para avisar de versões novas) e, quando você transmite para a TV, com a TV. Detalhes em
[PRIVACY.md](docs/PRIVACY.md).

## Assinatura de código

Os instaladores do Windows ainda **não são assinados**. O projeto planeja pedir o certificado
gratuito do [SignPath Foundation](https://signpath.org) para projetos de código aberto; o pedido
ainda não foi feito nem aprovado. Quando for, os instaladores assinados passarão a trazer esta
atribuição: *Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by
[SignPath Foundation](https://signpath.org).*

Política prevista para os arquivos assinados:
- Só são assinados instaladores gerados pelo workflow `release.yml` deste repositório, a partir de
  uma tag na `main`. Nada é assinado a partir do computador de alguém.
- O responsável pelo projeto é [@lottikg](https://github.com/lottikg), que cumpre os papéis de
  autor, revisor e aprovador das assinaturas. Se a equipe crescer, esta lista será atualizada.
- O app não coleta nem envia dados do usuário (ver [PRIVACY.md](docs/PRIVACY.md)).

## English

Unofficial desktop client for Jellyfin servers, with a music player, offline downloads and Google
Cast (screenshots above).
Download it from [Releases](https://github.com/lottikg/velumapp/releases/latest). The installer
is not code-signed; the Linux builds are experimental. Documentation is in Portuguese.

## Desenvolvimento

```bash
bun install
bun run tauri dev
```

| Documento | Conteúdo |
|---|---|
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | Decisões técnicas e seus motivos |
| [BUSINESS.md](docs/BUSINESS.md) | Decisões de negócio e modelo de negócio |
| [ROADMAP.md](docs/ROADMAP.md) | Fases, pendências e riscos |
| [PLATFORMS.md](docs/PLATFORMS.md) | Plano para Android, iOS e TVs |
| [RECEIVER.md](docs/RECEIVER.md) | Receptor próprio do Chromecast |
| [PRIVACY.md](docs/PRIVACY.md) | Privacidade: o que o app envia e guarda |
| [DIVULGACAO.md](docs/DIVULGACAO.md) | Textos e plano de divulgação |
| [DEVELOPMENT.md](docs/DEVELOPMENT.md) | Ambiente, comandos e testes |
| [RELEASE.md](docs/RELEASE.md) | Como publicar uma versão |

## Licença

[GPL-3.0](LICENSE).
