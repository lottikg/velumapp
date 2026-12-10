# Negócio

Registro das decisões de produto e de negócio. Só entra em "Decidido" o que foi definido
pelo responsável do projeto.

## Decidido

| Data | Decisão |
|---|---|
| 2026-12-08 | Velum é um client para servidores Jellyfin do próprio usuário |
| 2026-12-08 | Primeiro Windows 11 e Linux; Android e iOS no futuro |
| 2026-12-08 | Interface em português (Brasil) e inglês desde o início |
| 2026-12-08 | Visual apenas escuro, no estilo Netflix/Plex |
| 2026-12-08 | A Home não terá a seção "Populares" |
| 2026-12-08 | O usuário controla o tamanho e o estilo das legendas |
| 2026-12-08 | Player web no desktop; mpv adiado |
| 2026-12-09 | Android e iOS ficam para depois de novas melhorias no desktop; testes em emuladores, Galaxy Tab S9 FE+ e Poco X3 NFC |
| 2026-12-10 | Um app nativo por família de plataforma (Android TV e Android em Kotlin, iOS em Swift, TVs Tizen e webOS em web), em repositórios separados, com repositório de design; em lugar do Tauri mobile. Ver [PLATFORMS.md](PLATFORMS.md) |
| 2026-12-08 | Download híbrido: original quando toca com o áudio desejado, convertido caso contrário |
| 2026-12-08 | Baixam-se filmes, episódios e temporadas; música fica para depois do player de áudio |
| 2026-12-08 | O progresso offline é enviado ao servidor; vence o registro mais recente |
| 2026-12-08 | Cada usuário vê apenas os próprios downloads |
| 2026-12-08 | "Mídias Baixadas" funciona sem conexão com o servidor |
| 2026-12-08 | Ao remover servidor ou usuário com downloads, o app pergunta se apaga os arquivos |
| 2026-12-08 | Cast começa pelo Google Cast; DLNA fica para depois |
| 2026-12-08 | No cast o vídeo passa pelo computador, para o token não sair dele |
| 2026-12-08 | A sincronia manual das legendas no cast é suficiente por ora; ajustar sem interromper fica para depois |
| 2026-12-08 | Conectado à TV, o app vira controle remoto e não reproduz no computador, como nos serviços de streaming |
| 2026-12-08 | Licença GPL-3.0 |
| 2026-12-08 | Distribuição por GitHub Releases, com atualização automática desde a v0.1.0 |
| 2026-12-08 | Lançar sem assinatura do Windows; pedir o SignPath Foundation depois |
| 2026-12-08 | Linux é publicado como experimental; sem GitHub Pages por enquanto |
| 2026-12-09 | O player de música vem antes da Fase 6 |
| 2026-12-09 | A lista de faixas mostra o formato do arquivo |
| 2026-12-08 | Música permite navegar por álbuns, artistas e faixas antes de existir player |

## Escopo futuro registrado (não implementar agora)

- Avaliações e comentários no estilo Letterboxd (0,5 a 5 estrelas, review, histórico).
- Integração com Overseerr para descobrir e solicitar mídias.
- Plug-ins de terceiros.

## Modelo de negócio

**Ainda não definido.** Perguntas em aberto:

1. O Velum é um projeto pessoal, open source para a comunidade ou um produto comercial?
2. Haverá monetização (doações, versão paga, nada)?
3. Qual o público: você e pessoas próximas, ou qualquer usuário de Jellyfin?
4. Além do GitHub, haverá winget, Flathub ou lojas mobile?
5. Haverá telemetria ou relatório de erros? Hoje a única consulta a terceiros é a de
   atualizações, no GitHub.
6. As avaliações ficarão só no dispositivo, no servidor Jellyfin ou em um serviço próprio?
   Um serviço próprio muda custos e obrigações de privacidade (LGPD).

## Pontos a verificar antes de publicar

- Licenças das dependências (o `@jellyfin/sdk` é MPL-2.0; o mpv tem termos GPL/LGPL).
- Disponibilidade do nome "Velum" e uso da marca Jellyfin.
- Regras das lojas mobile para apps clientes de servidores de mídia.
