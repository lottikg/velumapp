# Velum

Cliente desktop **não oficial** para servidores [Jellyfin](https://jellyfin.org).

## Recursos

- Vários servidores e usuários; os tokens ficam no cofre do sistema e a senha não é salva.
- Biblioteca de filmes, séries e músicas, com busca.
- Player com escolha de áudio e legendas, aparência das legendas, pular abertura e créditos e
  progresso sincronizado.
- Download para assistir offline.
- Transmissão para Chromecast (Google Cast), com o Velum como controle remoto.
- Interface em português e inglês.

Música ainda não tem player.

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

## English

Unofficial desktop client for Jellyfin servers, with offline downloads and Google Cast.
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
| [DEVELOPMENT.md](docs/DEVELOPMENT.md) | Ambiente, comandos e testes |
| [RELEASE.md](docs/RELEASE.md) | Como publicar uma versão |

## Licença

[GPL-3.0](LICENSE).
