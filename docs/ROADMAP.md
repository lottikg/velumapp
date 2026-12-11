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

- [x] Ajustar a sincronia da legenda **sem interromper o filme** (validado na TV; em filme convertido cada ajuste recarrega)
- [x] Áudio fora de sincronia em filme convertido: o servidor refaz o vídeo em vez de copiá-lo
- [ ] Reduzir o custo no servidor: testar HLS com segmentos fMP4 mantendo a cópia do vídeo
- [x] Atraso das legendas: com o áudio corrigido ficou em cerca de +0,2 s num filme convertido, que o
      ajuste manual (passo de 0,2 s) cobre; não vale investigar mais
- [x] **Transmitir filmes baixados, etapa 1:** só o arquivo original que o Chromecast toca como está
      (MP4 H.264 8 bits até 1080p com AAC/MP3, ou WebM VP8), servido do disco pelo relay. Os demais
      têm o botão desabilitado, com o motivo (falta validar na TV)
- [x] **Transmitir filmes baixados, etapa 2:** opção "Para ver em: TV (Chromecast)" no diálogo de
      download. Se o original não serve, o servidor converte com o perfil do Chromecast (vídeo
      refeito, até 20 Mbps) e o relay serve esses segmentos HLS do disco; não exige conversor no
      app. Também toca no player do app (falta validar na TV)
- [x] Aviso de tamanho no diálogo de download: a versão convertida pode ficar bem maior que o
      original (um episódio de 1,3 GB virou 3,3 GB), com estimativa quando o servidor informa o bitrate
- [ ] Transmitir download sem sessão (servidor fora do ar, tela offline): hoje o cast só existe
      com a sessão aberta

#### Sincronia sem interromper o filme

**Feito pelo caminho A** (variantes pré-declaradas; o B deixou de existir para filmes, que usam o
receptor genérico). A legenda em uso vai em 11 deslocamentos (±1 s ao redor do valor salvo, de 0,2
em 0,2 s); dentro dessa janela o ajuste troca a faixa ativa sem recarregar, e fora dela carrega de
novo com a janela recentrada. Só para arquivo original: em filme convertido (HLS) a troca de faixa
recarrega o stream no aparelho e o áudio sai de sincronia, então cada ajuste carrega de novo. Detalhes em [ARCHITECTURE.md](ARCHITECTURE.md). A análise abaixo é a
original.

Antes, cada ajuste recarregava o vídeo. A lista de faixas é fixada na carga, mas trocar a faixa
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
- [x] Capturas de tela no README (feitas com `scripts/frame-screenshot.py`)
- [ ] Divulgação: post no fórum do Jellyfin e no r/jellyfin; textos e regras em [DIVULGACAO.md](DIVULGACAO.md)
- [ ] PR no catálogo de clientes da `awesome-jellyfin`, a partir de **2027-01-08** (o projeto precisa de 4 semanas); entrada em `assets/clients/clients.yaml`
- [ ] Configurar o repositório no GitHub: descrição, tópicos e site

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

## Outras plataformas (futuro, ainda não iniciado)

Decidido em 2026-12-10: um **app nativo por família de plataforma** (Android TV e Android em
Kotlin, iOS em Swift, TVs Tizen e webOS em web), cada um em seu repositório, com um repositório de
design para os tokens e a especificação. Substitui o plano anterior de usar o Tauri mobile. Plano,
fases, organização no GitHub e local e decisões em aberto em [PLATFORMS.md](PLATFORMS.md).

- [ ] Fase 1: Android TV e celular/tablet (Kotlin, Compose, Media3)
- [ ] Fase 2: iOS (SwiftUI)
- [ ] Fase 3: TVs Tizen e webOS (base web)
- [ ] Criar `velumapp-design` quando o segundo app começar

Dispositivos de teste: emuladores do Android Studio, Samsung Galaxy Tab S9 FE+ (tablet), Poco X3
NFC (celular) e a TCL Google TV. Para iOS será preciso um Mac, a ser definido.

## Pendências gerais
- [ ] Barra de título: nativa hoje; decidir se haverá `WindowControls` customizado
- [x] CI com build para Windows e Linux
- [x] Dividir o bundle JavaScript: telas carregadas sob demanda, motor de animação adiado e bibliotecas em arquivos próprios; ver [ARCHITECTURE.md](ARCHITECTURE.md#bundle-javascript)

## Depois da v0.6.0: player nativo (mpv)

O player usa o `<video>` do WebView2, que só toca os codecs do Windows: Dolby Digital (AC3/E-AC3)
e, sem codec extra, HEVC não passam, e o servidor converte. Numa série de 1,3 GB isso gerou um
download de 3,3 GB (vídeo recodificado em H.264). Um player nativo (**libmpv**) tocaria o
original com qualquer codec (HEVC, AC3, DTS, mkv), e os downloads seriam sempre o arquivo
original. Custos a pesar antes de decidir:

- empacotar o libmpv no instalador (tamanho e licença LGPL);
- desenhar o vídeo dentro da janela do Tauri, que é a parte difícil;
- manter o player atual de qualquer forma (Linux e casos sem libmpv).

Sem decisão ainda; avaliar com um protótipo curto, só no Windows.

