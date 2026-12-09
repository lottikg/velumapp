# Roadmap

## Fase 1: setup e autenticação (concluída)
- [x] Layout com sidebar colapsável, roteamento, tema e i18n
- [x] Adicionar, editar, remover e trocar servidores
- [x] Tokens no chaveiro do sistema, auto-login, vários usuários por servidor
- [x] Health check
- [x] Validação manual no Windows 11 com um servidor real

## Fase 2: biblioteca e navegação (concluída)
- [x] Home com "Continuar Assistindo" e "Adicionados Recentemente"
- [x] Filmes, Séries e Música (álbuns, artistas e faixas)
- [x] Selos de qualidade, grade e lista, ordenação e filtros
- [x] Busca global
- [x] Detalhe com sinopse, elenco e episódios
- [x] Imagens via Rust
- [x] Validação manual no Windows 11 com um servidor real

"Populares" foi retirada do escopo. Reproduzir e baixar aparecem desativados até as Fases
3 e 4. A página "Mídias Baixadas" faz parte da Fase 4.

## Fase 3: player (concluída)

Primeiro o caminho web, porque a biblioteca atual é 1080p com legendas SRT e o servidor
transcodifica com aceleração de hardware.

- [x] Proxy de streaming, direct play com fallback para transcodificação, legendas externas
- [x] Filmes e legendas validados no Windows 11 com o player web
- [x] Escolha da faixa de áudio
- [x] Validar a versão instalada
- [x] Controles próprios, tela cheia e atalhos de teclado
- [x] Velocidade de reprodução (0,5× a 2×)
- [x] Sincronização de progresso com o servidor
- [x] Pular intro/créditos (Media Segments, com capítulos nomeados como alternativa)
- [x] Validar progresso, controles e saltos no Windows 11
- [x] Tamanho e estilo das legendas
- [x] Validar a aparência das legendas no Windows 11

Limitações conhecidas: legendas `.ass` perdem a formatação e legendas em imagem (PGS,
VobSub) não são exibidas.

O player web atendeu à biblioteca atual, então o **mpv** ficou de fora; reavaliar se surgir
transcodificação frequente. No Linux, a reprodução ainda **não foi validada**: o WebKitGTK
tem suporte irregular a codecs e HLS.

## Fase 4: download offline (concluída)

- [x] Gerenciador no Rust: fila, retomada, exclusão
- [x] Baixar filme, episódio ou temporada, com original ou convertido
- [x] Página "Mídias Baixadas" e escolha da pasta
- [x] Reprodução offline e acesso sem conexão
- [x] Sincronização do progresso assistido offline
- [x] Validar no Windows 11, com o servidor real (`tauri dev` e app compilado)

Fora do escopo: música; download enquanto o app está fechado.

## Fase 5: cast (concluída)

- [x] Protótipo Google Cast: descobrir e transmitir
- [x] Controle remoto: pausar, avançar/voltar, volume e encerrar
- [x] Escolha de áudio e legendas
- [x] Player local bloqueado enquanto conectado à TV
- [x] Salvar o progresso no Jellyfin
- [x] Transmitir a partir do player
- [x] Sincronia das legendas por ajuste manual (suficiente por ora)

Validada em um Chromecast de 2ª geração, no Windows 11, em `dev` e `build`.

Adiado: **DLNA/UPnP**, por não haver aparelho para validar.

### Melhorias futuras do cast

- [ ] Ajustar a sincronia da legenda **sem interromper o filme** (ver abaixo)
- [ ] Descobrir a causa do atraso das legendas, para dispensar o ajuste manual
- [ ] Transmitir filmes baixados

#### Sincronia sem interromper o filme

Hoje cada ajuste recarrega o vídeo. A lista de faixas é fixada na carga, mas trocar a faixa
ativa (`EDIT_TRACKS_INFO`) não exige recarregar.

| Caminho | Como funciona | Custo e riscos |
|---|---|---|
| **A. Variantes pré-declaradas** (tentar primeiro) | Na carga, declarar várias cópias da legenda, uma por deslocamento (o relay já gera qualquer um por `velumShiftMs`). Ajustar vira só trocar a faixa ativa | Mantém o receptor padrão do Google. Faixa limitada (ex.: −4 a +4 s); mensagem de carga tem tamanho máximo (64 KiB), então as variantes valeriam só para parte das legendas, e trocar de idioma poderia recarregar. Pode piscar na troca. Não testado no aparelho |
| **B. Receptor próprio** | Uma página nossa, rodando no Chromecast, desloca os tempos das legendas já carregadas | Ajuste contínuo e imediato, em teoria. Exige conta no Cast Developer Console (taxa única de US$ 5), hospedar a página e registrar o aparelho para testes; vira mais uma peça a manter. A alteração dos tempos não está documentada pelo Google |

Referências: [faixas no Web Receiver](https://developers.google.com/cast/docs/web_receiver/tracks),
[registro no Cast](https://developers.google.com/cast/docs/registration).

## Distribuição (antes da Fase 6)

- [x] Licença GPL-3.0, ícone próprio e README para usuários
- [x] Atualizador no app, validado no Windows ao atualizar da v0.1.0 para a v0.1.1
- [x] Workflow de release, validado com a v0.1.0 (publicada em 2026-12-08); ver [RELEASE.md](RELEASE.md)
- [ ] Pedir assinatura gratuita ao SignPath Foundation, depois de lançar
- [ ] Capturas de tela no README

## Player de música (v0.2.0)

- [x] Protótipo: tocar um álbum, barra persistente e formato na lista
- [x] Fila: ver, tocar em seguida, adicionar e remover; aleatório e repetição; artista
- [x] Teclas de mídia e controle de mídia do sistema
- [x] Progresso e contagem de reproduções no Jellyfin
- [x] Música no Chromecast: faixa com capa, arquivo original quando possível, fila e registro no Jellyfin

Depois: letras, equalizador e
reprodução sem intervalo.

## Playlists (v0.3.0)

- [x] Ver e tocar: aba Playlists em Música, página da playlist, Reproduzir e Aleatório
- [x] Editar: criar, renomear, apagar (com confirmação), adicionar e remover faixas, reordenar (subir/descer)
- [x] Adicionar um álbum inteiro, todas as faixas de um artista ou a fila atual a uma playlist

Só playlists de música. As criadas no Velum são privadas; o compartilhamento fica no Jellyfin.

## Música offline (v0.4.0)

- [x] Baixar e tocar offline: faixa, álbum, playlist e artista; arquivo original; capa junto
- [x] Gerenciar: músicas agrupadas por álbum, apagar faixa ou álbum, espaço ocupado
- [x] Registrar no Jellyfin as reproduções feitas offline, quando a conexão voltar

## Melhorias do desktop (v0.5.0)

- [x] Modo offline nas configurações: o app não usa o servidor e só reproduz o baixado
- [x] Catálogo atualizado sozinho: aviso do servidor (WebSocket) e ao voltar para a janela
- [x] Receptor próprio no Chromecast (ID 41982366, publicado no console): tela de espera e tela de música com a identidade do Velum; filmes usam o player genérico do Google. Ver [RECEIVER.md](RECEIVER.md)

## Fase 6: futuro
Ver [BUSINESS.md](BUSINESS.md).

## Mobile: Android e iOS (futuro, ainda não iniciado)

Objetivo: o Velum em celular e tablet, nas duas plataformas, com o Tauri mobile. Decidido em
2026-12-09: antes disso vêm melhorias no app desktop, porque o mobile exige mudanças grandes.

Dispositivos de teste: emuladores do Android Studio, Samsung Galaxy Tab S9 FE+ (tablet) e
Poco X3 NFC (celular). Para iOS será preciso um Mac, a ser definido.

Pontos já conhecidos (detalhes em [ARCHITECTURE.md](ARCHITECTURE.md#portabilidade-androidios)):
- [ ] Preparar o ambiente no Windows: Android SDK/NDK, `ANDROID_HOME`, `NDK_HOME`, `JAVA_HOME`
  e os alvos do Rust para Android; gerar o projeto com `tauri android init`
- [ ] Credenciais: `keyring` não cobre Android nem iOS; usar Keystore (Android) e Keychain (iOS),
  mantendo a regra de nunca guardar o token em texto plano
- [ ] Isolar o que só vale no computador: atualizador, escolha de pasta de downloads, janela
  mínima de 1024×640
- [ ] Layout de celular: barra lateral, listas, barra de música e player com toque
- [ ] Downloads em pastas do próprio app; permissões de rede local para descobrir TVs
- [ ] Primeiro teste: APK de depuração em tablet e celular, sem publicar
- [ ] Verificar no WebView do Android: HLS, Media Session e áudio em segundo plano
- [ ] iOS: as mesmas questões, mais o WKWebView (HLS nativo) e as regras da App Store
- [ ] Publicação (Google Play, App Store) só depois de validar, ver [BUSINESS.md](BUSINESS.md)

## Pendências gerais
- [ ] Barra de título: nativa hoje; decidir se haverá `WindowControls` customizado
- [x] CI com build para Windows e Linux
- [ ] Dividir o bundle JavaScript (o Vite avisa que passa de 500 kB)
