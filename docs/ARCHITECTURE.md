# Arquitetura

## Visão geral

```
React (webview)                         Rust (Tauri)
───────────────                         ────────────
páginas / componentes
stores Zustand ── invoke ─────────────▶ commands/  ── config.rs      (config.json)
@jellyfin/sdk ── adapter Axios ───────▶            ── credentials.rs (chaveiro do SO)
                                                   ── jellyfin.rs ──▶ servidor Jellyfin
```

A webview **não faz requisições de rede** (a CSP só permite o IPC do Tauri). Todo o
tráfego sai do Rust.

## Stack

| Item | Escolha | Motivo |
|---|---|---|
| Shell | Tauri 2 | Estável; o 3 ainda está em alpha |
| Frontend | React 19, TypeScript 6, Vite 8 | TypeScript 6 é o usado pelo SDK e pelo template do Tauri |
| Rotas | React Router 8, `HashRouter` | Não depende de servidor para resolver caminhos |
| Estado | Zustand 5 | Stores com dados simples e serializáveis |
| UI | Tailwind 4, shadcn/ui (Radix) | Tema único escuro em `src/index.css` |
| Animação | `motion` | Nome atual do Framer Motion; respeita "reduzir movimento" |
| i18n | i18next + react-i18next | pt-BR e en; chaves verificadas na compilação |
| Fontes | Geist e Inter empacotadas | Funcionam offline |
| Pacotes | Bun | Suportado oficialmente pelo Tauri |
| HTTP | `reqwest` (Rust) | Sem CORS; controle de TLS e redirecionamento |
| Segredos | crate `keyring` 4 | Chaveiro nativo, sem senha mestra |

`hls.js` já está instalado, mas só será usado na Fase 3.

## Segurança

### Credenciais
- A **senha nunca é salva**: é usada uma vez no login.
- O token fica no Credential Manager (Windows) ou Secret Service (Linux), na conta
  `<serverId>:<userId>` do serviço `net.lottikg.velum`.
- **Nenhum comando devolve o token** à webview. O login é feito pelo Rust e o token é
  inserido por ele em cada requisição.
- `config.json` guarda apenas URL, nome, opções e a lista de usuários (sem segredos).

### Proteções do proxy de requisições
- O frontend envia só o caminho; o Rust o junta à URL salva e recusa o que sairia dela.
- Apenas `Accept`, `Accept-Language` e `Content-Type` são repassados.
- Redirecionamentos para outra origem não são seguidos quando há senha ou token.
- Alterar a URL de um servidor apaga as sessões dele.

**Limite conhecido:** a webview não lê o token, mas pode fazer chamadas autenticadas.
Respostas de endpoints que contenham segredos (por exemplo, chaves de API, para
administradores) chegariam ao JavaScript. Se isso passar a importar, a solução é uma
lista de endpoints permitidos.

### Certificado inválido
Opção por servidor, desligada por padrão. Vale para todas as chamadas feitas pelo Rust,
inclusive imagens e streaming de vídeo.

## Imagens

`<img>` usa o protocolo `velum-img` (`src-tauri/src/media.rs`), e o download é feito pelo
Rust. Foi escolhido um protocolo customizado em vez de um proxy HTTP local, para não abrir
porta na máquina.

- Formato único aceito: `serverId/itemId/tipo/tag/larguraMáxima`. A webview não consegue
  usá-lo para buscar URLs arbitrárias.
- Nenhum token é enviado: o Jellyfin serve imagens sem autenticação.
- A `tag` muda quando a imagem muda, então a resposta é marcada como imutável.
- Só respostas `image/*` são repassadas.

## Streaming de vídeo (Fase 3)

`<video>` e `hls.js` precisam de uma URL HTTP com suporte a `Range`, então o Rust abre um
proxy em `127.0.0.1`, em porta aleatória (`src-tauri/src/stream.rs`). O protocolo
customizado usado nas imagens não faz streaming.

- Cada reprodução tem um segredo aleatório no caminho, descartado ao sair do player.
- Só `GET`/`HEAD` abaixo de `/videos/`; `api_key` na URL é removido e o token vai no
  cabeçalho.
- CORS liberado apenas para as origens da própria aplicação.
- Redirecionamentos não são seguidos.
- O `PlaybackInfo` do Jellyfin devolve o token dentro da URL de transcodificação. O Rust
  **mascara o token em toda resposta** enviada à webview, inclusive em playlists HLS.

### Progresso
Início, progresso (a cada 10 s, ao pausar e ao avançar) e parada são enviados ao servidor.
Nada é enviado antes de a reprodução começar de fato, e a posição vai sempre preenchida: uma
parada sem posição faz o Jellyfin marcar o item como assistido. Se o app for fechado durante
um vídeo, perdem-se no máximo os últimos 10 s.

O perfil enviado ao servidor é montado a partir do que a webview informa suportar. Direct
play é preferido; se falhar na reprodução, o app pede um stream convertido.

### Controles
Controles próprios sobre o `<video>`, ocultos após 3 s sem atividade. A tela cheia é a da
janela do Tauri (permissão `core:window:allow-set-fullscreen`), porque a da webview não
redimensiona a janela. Volume e mudo são preferências salvas.

Atalhos (`src/lib/utils/playerKeys.ts`): Espaço (play/pause), ←/→ (10 s), ↑/↓ (volume),
M (mudo), F (tela cheia), Esc (sair dela), S (próxima legenda), A (próximo áudio).

### Pular abertura e créditos
Usa a API de Media Segments. O Jellyfin só tem esses dados se algo no servidor os gerar
(um plug-in de detecção, por exemplo). Sem eles, o app tenta capítulos **nomeados** ("Intro",
"Abertura", "Credits", "Créditos"...), aceitando aberturas de até 150 s e créditos apenas no
último quarto do vídeo. O salto automático vem ligado (opção em Configurações) e acontece uma
vez por trecho: voltando, o trecho é reproduzido e aparece o botão para pular.

### Aparência das legendas
A faixa fica em modo `hidden` (o navegador carrega e sincroniza) e o app desenha as falas
em uma camada própria (`SubtitleOverlay`), porque o estilo nativo de `::cue` não controla
bem posição e contorno. O texto escala com a altura do player e sobe quando os controles
aparecem. A formatação básica do arquivo (itálico, negrito) é mantida; posicionamento por
fala é ignorado. É uma preferência do dispositivo, não do usuário do Jellyfin.

### Faixa de áudio
A webview não permite escolher a faixa dentro do arquivo original. Direct play só é usado
quando a faixa desejada é a que a webview tocaria sozinha (a primeira, se nenhuma outra
estiver marcada como padrão). Nos demais casos o app pede ao servidor um stream com a faixa
(`MediaSourceId` + `AudioStreamIndex`), normalmente copiando o vídeo e convertendo só o
áudio. A faixa inicial é a escolhida pelo servidor, que considera o idioma preferido do
usuário.

## Download offline (Fase 4)

### O que é salvo
A decisão reaproveita a lógica de reprodução (`lib/downloads/plan.ts`): se a webview toca o
arquivo original com o áudio escolhido, baixa-se o **original**; senão, a **versão convertida**,
que são os mesmos segmentos HLS do streaming, com um `index.m3u8` local. Legendas de texto,
pôster, trechos de abertura/créditos e a posição atual vão junto.

### Gerenciador (`src-tauri/src/downloads.rs`)
- Fila persistida em `downloads.json`, um download por vez para não disputar o codificador do
  servidor. Interrompidos ao fechar o app voltam para a fila.
- Original: retoma com `Range`. Convertido: retoma no primeiro segmento que falta.
- Antes de retomar, compara a versão do arquivo no servidor (`ETag` ou data de modificação, e
  tamanho, guardados em `source.json`). Se mudou, recomeça do zero em vez de misturar versões.
- Cada arquivo é escrito como `.part` e renomeado ao terminar.
- Excluir apaga só os arquivos criados pelo app; a pasta só é removida se ficar vazia.
- Ao remover um servidor ou esquecer um usuário com downloads, o app pergunta se apaga os
  arquivos. Mantidos, os downloads em andamento são pausados.
- A permissão de download do usuário (`EnableContentDownloading`) é respeitada pelo app, pois
  os endpoints de streaming não a aplicam.

### Segurança
O prompt previa `start_download(url, filename, dest_path, headers)`. A webview **não** informa
URL, cabeçalhos, nomes nem pastas: envia caminhos sob `/videos/` do servidor configurado, e o
Rust decide o resto. A pasta é escolhida em um diálogo nativo aberto pelo Rust. Nenhum token é
gravado em disco.

### Reprodução e progresso offline
O proxy local também expõe a pasta de um download (só nomes simples, com `Range`). O player é o
mesmo (`PlayerScreen`); muda a origem do vídeo e para onde vai o progresso. A posição fica no
registro do download e, com sessão ativa, é reconciliada com o servidor (`lib/downloads/sync.ts`):
**vence o registro mais recente**, comparando o relógio do computador com o do servidor.
Sem conexão, a tela de erro dá acesso às mídias baixadas do último usuário.

### Música offline
Músicas usam o mesmo gerenciador, com `music` no registro. São baixadas **só no original**
(se o app não tocaria o arquivo como está, o botão avisa que não dá). Ficam em
`pasta/artista/álbum/faixa [id]/audio.ext`, com a capa do álbum; ao apagar, as pastas de
álbum e artista saem se ficarem vazias. O `MusicEngine` toca o arquivo pelo proxy local de
pastas (`QueueTrack.local`) e funciona também sem sessão, na tela offline, que ganhou a barra de
música. Antes de baixar várias faixas, o app mostra o espaço estimado. Em *Mídias Baixadas* as
músicas aparecem por álbum (`lib/downloads/albums.ts`), com o espaço de cada álbum e o total;
apagar uma faixa ou um álbum inteiro sempre pede confirmação e só mexe nos arquivos do computador.

**Reproduções offline.** Música tocada do disco não gera relatório ao vivo. O app soma o tempo
realmente ouvido (saltos não contam, `lib/music/plays.ts`); ao chegar à metade da faixa, no máximo
4 minutos, conta uma reprodução, guardada em `downloads.json` (`pending_plays`, `last_played_at`).
Na sincronização (ao abrir o app com sessão, ao abrir *Mídias Baixadas* ou logo após ouvir, se o
servidor está acessível) o app soma essas reproduções à contagem do servidor e atualiza a data da
última, que nunca recua. Como o Jellyfin não aceita datas passadas nos relatórios de reprodução,
isso é feito pelos dados do usuário (`PlayCount`, `LastPlayedDate`), e não pelo histórico ao vivo.

## Google Cast (Fase 5)

- **Descoberta:** mDNS (`_googlecast._tcp`), no Rust. A webview só conhece o id do aparelho.
- **Protocolo:** cliente próprio do CASTV2 (`src-tauri/src/cast/`), sobre TLS. A biblioteca
  `rust_cast` foi descartada por não suportar legendas. O certificado do aparelho é autoassinado
  e não é verificado; nada sigiloso trafega nessa conexão.
- **Player:** o Default Media Receiver do Google.
- **Vídeo:** passa pelo computador (`cast/relay.rs`), e o token nunca vai para o aparelho. A
  porta na rede local só responde ao IP do aparelho, exige um segredo aleatório, entrega apenas
  o item transmitido e é fechada ao fim da sessão. O trecho é HTTP, sem criptografia.
- **Formato:** perfil próprio (H.264 até 1080p, para modelos de 1ª e 2ª geração).
- O computador precisa ficar ligado com o Velum aberto.
- **Modo conectado:** com um aparelho escolhido (`castStore`), reproduzir envia para a TV e o
  player local não abre. A tela `/remote` é o controle remoto; ao navegar, fica um mini controle.
- **Legendas:** só a legenda em uso vai como faixa WebVTT na carga: o aparelho baixa todas as
  faixas declaradas antes de começar, e um filme pode ter dezenas. Desligar é um comando; outra
  legenda é uma nova carga, como o áudio. A aparência é convertida para o `TextTrackStyle` do
  protocolo (a posição não tem equivalente).
- **Áudio:** trocar de faixa pede outro stream ao servidor e substitui o vídeo na mesma sessão,
  na mesma posição.
- **Progresso:** `CastController`, montado em todas as telas, informa o Jellyfin e pula abertura
  e créditos quando o pulo automático está ligado.
- **Áudio em filme convertido:** o HLS com o vídeo copiado do arquivo (caso típico de um mkv
  H.264) chega ao Chromecast com o áudio cerca de 1 s fora de sincronia, igual do início, ao
  retomar do meio e ao recarregar. Não adiantou cortar os segmentos só em keyframes
  (`BreakOnNonKeyFrames: false`); funcionou pedir ao servidor que refaça o vídeo
  (`AllowVideoStreamCopy=false` no caminho do stream, em `prepare.ts`). O custo é que todo filme
  convertido recodifica o vídeo no servidor; o arquivo original não é afetado. Alternativa mais
  leve, ainda não testada: segmentos fMP4 em vez de TS, mantendo a cópia (ver o ROADMAP).
- **Sincronia:** o Chromecast mostrou as legendas com cerca de 2 s de atraso, de causa ainda
  não confirmada (talvez o mesmo deslocamento de áudio do item acima). O controle remoto tem um ajuste manual (passo de 0,2 s, até 10 s), salvo
  separadamente para arquivo original e convertido; o relay reescreve os tempos do WebVTT
  (`cast/vtt.rs`). A legenda em uso é declarada na carga em 11 deslocamentos, 5 passos para cada
  lado do valor salvo (`variantOffsets`), cada um com seu número de faixa (`variantId`, derivado
  da legenda e do deslocamento). Ajustar dentro dessa janela é só trocar a faixa ativa
  (`EDIT_TRACKS_INFO`), sem recarregar; passar dela carrega de novo, no mesmo ponto, com a
  janela recentrada. Isso vale só para arquivo original: num filme convertido (HLS) a troca de
  faixa faz o aparelho recarregar o stream e o áudio volta fora de sincronia, então ali só o
  deslocamento em uso é declarado e cada ajuste carrega de novo (após 1,2 s sem cliques). O relay guarda uma cópia do arquivo da legenda (`Shared.subtitles`) e busca
  no servidor uma vez, não uma por deslocamento. Um receptor próprio, que moveria os tempos no
  aparelho, deixou de ser opção para filmes (ver [RECEIVER.md](RECEIVER.md)).
- **A partir do player:** o botão de cast continua na TV com a posição, o áudio e a legenda atuais.
- **Download:** o relay também serve a pasta de um download (`Target.folder`): só nomes simples,
  com `Range`, e o deslocamento das legendas `sub-N.vtt` lido do disco (`from_disk`). A webview
  informa o id do download (`downloadId` em `cast_play`) e o Rust resolve a pasta; o servidor não é
  consultado. Só o **arquivo original** que o Chromecast toca como está é transmitido
  (`castProblem`, em `lib/cast/download.ts`: MP4/M4V H.264 de 8 bits, nível até 4.1, até 1080p,
  AAC/MP3 na faixa padrão, ou WebM VP8; até 20 Mbps). A versão convertida baixada foi feita para o
  player do app (vídeo copiado, o caso do áudio defasado) e o app não converte nada. Sem áudio a
  escolher, e a legenda é trocada pelas 11 variantes, como num original. O progresso vai para o
  registro local (`createLocalReporter`) e a sincronização existente o leva ao servidor. Exige a
  sessão aberta, porque o cast vive nela (o botão fica em *Mídias Baixadas* e no player local).
- **Baixar para TV:** no diálogo de download, "Para ver em: TV (Chromecast)" pede ao servidor o
  perfil do Chromecast (`chromecastProfile`): se o original já serve, é baixado como está; senão,
  o servidor converte com o vídeo refeito (`AllowVideoStreamCopy=false`, até 20 Mbps) e o app salva
  os segmentos como nos demais convertidos, marcando `forTv`. Esse download é transmitido do
  disco como HLS (`index.m3u8` e os `.ts`, nomes simples) e também toca no player do app. Como
  em qualquer HLS, a troca de faixa recarrega o stream com o áudio defasado, então só o
  deslocamento da legenda em uso é declarado e cada ajuste carrega de novo. O diálogo estima o
  tamanho do convertido (bitrates do servidor × duração) e avisa que pode superar o original.

## Atualizações

`tauri-plugin-updater`, chamado só pelo Rust (a webview não ganha permissão nova). O app
consulta o `latest.json` da última release do GitHub ao abrir (nunca em `tauri dev`) e instala
apenas com a confirmação do usuário. O pacote precisa estar assinado com a nossa chave, e a
versão assinada precisa bater com a anunciada, o que impede forçar uma versão antiga.

## Música

- Um elemento `<audio>` único (`MusicEngine`), montado enquanto há sessão, segue o
  `musicStore` (fila, faixa atual, tocar/pausar). Por isso a música continua ao navegar.
- Arquivo original quando a webview toca; senão, HLS em AAC convertido pelo servidor.
- Passa pelo mesmo proxy local do vídeo, que aceita caminhos `/videos/` e `/audio/`.
- Abrir o player de vídeo ou conectar à TV pausa a música.
- **Fila** (`lib/music/queue.ts`, funções puras): cada entrada guarda a posição na ordem
  original, então desligar o aleatório a restaura. Ligar o aleatório só embaralha o que ainda
  vai tocar. Aleatório e repetição ficam salvos; a fila não sobrevive ao fechar o app.
- **Controle do sistema** (`useMediaSession`): a API Media Session da webview liga as teclas de
  mídia e o painel do sistema. A capa é baixada pela página e entregue como `blob:` (por isso a
  CSP e o `velum-img` permitem `fetch`). Durante um filme ou conectado à TV, o app solta as
  teclas, para elas não religarem a música.
- **Registro no Jellyfin** (`useTrackReports`): o mesmo relatório do vídeo (início, progresso a
  cada 10 s e na pausa ou salto, parada). Cada faixa é uma sessão: começa quando o som começa e
  termina ao acabar, ser pulada, ou fechar o player. Quem conta a reprodução e monta o
  histórico é o servidor.
- **Música no Chromecast** (`useMusicOnDevice`, `lib/music/cast.ts`): com uma TV conectada, a
  fila continua no app e cada faixa é enviada à TV (metadados de música com capa; o relay libera
  só o caminho exato da capa). Perfil próprio: arquivo original (MP3, FLAC…) e HLS só quando
  necessário. Ao fim da faixa a sessão continua aberta (`finished`) e o app envia a próxima, por
  isso há uma pequena pausa entre faixas. A barra passa a controlar a TV e o volume dela;
  desconectar devolve a faixa ao computador na mesma posição. Um filme na TV só é substituído
  após confirmação.
- **Playlists** (`lib/jellyfin/playlists.ts`): só as de música. Criar (privada), renomear, adicionar,
  adicionar (pula o que a playlist já tem e avisa quantas, pois o Jellyfin aceitaria duplicar),
  remover (pelo `PlaylistItemId`, porque a playlist pode ter duplicatas criadas fora do Velum), mover e apagar. Apagar confere
  antes que o item é uma playlist e só remove a playlist, nunca as faixas. Cada mudança marca as
  telas de playlist como desatualizadas para recarregarem.

## Biblioteca (Fase 2)

- Consultas em `src/lib/jellyfin/items.ts`, todas pelo SDK.
- `useQuery` e `usePagedQuery` fazem carga, erro com retry e um cache em memória de 5
  minutos, apagado a cada troca de sessão. É o que permite voltar à lista na mesma posição.
  Se as necessidades crescerem (invalidação após reprodução, por exemplo), vale considerar
  o TanStack Query.
- Listas carregam 60 itens por vez, conforme a rolagem. Não há virtualização; avaliar se
  bibliotecas muito grandes ficarem lentas.
- Filtros e ordenação ficam na URL; o modo grade/lista é uma preferência salva.
- Um `401` durante a navegação refaz o fluxo de sessão.

## Fluxo de sessão

1. `get_servers` carrega os servidores e informa quais usuários têm token.
2. Sem servidor → tela de boas-vindas. Sem token → login.
3. Com token: health check (`/System/Info/Public`) e depois `GET /Users/Me` pelo SDK.
4. `401` → token apagado e login com aviso de sessão expirada.
5. Falha de rede → tela de erro com "tentar novamente"; **o token é mantido**.

O `DeviceId` é derivado da instalação e do nome de usuário, para que o login de um segundo
usuário não substitua a sessão do primeiro.

## Comandos Tauri

| Comando | Função |
|---|---|
| `get_servers` | Servidores, usuários e se há sessão |
| `probe_server` | Health check sem autenticação |
| `save_server` | Adiciona ou edita (faz health check antes) |
| `delete_server` | Remove o servidor e seus tokens |
| `set_active_server` / `set_active_user` | Troca o contexto ativo |
| `login` | Autentica e guarda o token |
| `logout` | Encerra a sessão; opcionalmente esquece o usuário |
| `clear_token` | Descarta um token localmente |
| `jellyfin_request` | Requisição autenticada (usada pelo adapter) |
| `open_stream` / `close_stream` | Sessão do proxy local para reprodução |
| `list_downloads` / `start_download` | Downloads do usuário; coloca um item na fila |
| `pause_download` / `resume_download` | Pausa; retoma ou tenta de novo |
| `delete_download` | Cancela e apaga os arquivos |
| `open_download` | Sessão do proxy local sobre a pasta de um download |
| `save_download_progress` / `mark_download_synced` | Progresso offline |
| `count_downloads` / `release_downloads` | Usados ao remover servidor ou usuário |
| `discover_cast_devices` | Procura aparelhos Google Cast |
| `cast_play` / `cast_command` | Transmite (ou troca o vídeo) e controla |
| `check_update` / `install_update` | Procura e instala uma versão nova |
| `get_download_dir` / `choose_download_dir` | Pasta de destino (diálogo nativo) |

O evento `downloads-changed` avisa a interface para recarregar a lista.

Erros voltam como `{ kind, message }`. O texto exibido é traduzido no frontend a partir de
`kind`; `message` é só o detalhe técnico.

## Diferenças em relação ao prompt inicial

| Prompt | Implementado | Motivo |
|---|---|---|
| `store_token`, `get_token` | Não expostos | O token não deve chegar ao JavaScript |
| `clear_token(server_id)` | `clear_token(server_id, user_id)` | Vários usuários por servidor |
| `start_download(url, filename, dest_path, headers)` | `start_download(server_id, user_id, request)` | A webview não escolhe URL, credenciais nem destino |
| `get_downloads` / `cancel_download` | `list_downloads` / `delete_download` | Lista por usuário; cancelar e excluir são a mesma operação |
| `SystemApi.getSystemInfo()` | `/System/Info/Public` no Rust | O health check ocorre antes do login |
| `UserApi.authenticateUserByName()` | Login no Rust | O token fica fora da webview |
| `main.rs` | `lib.rs` + `main.rs` mínimo | Padrão do Tauri 2, exigido para mobile |
| `ARCHITECTURE.md` na raiz | `docs/` | Documentação reunida |
| Axios nas chamadas | Axios apenas como base do SDK | Evita um segundo caminho HTTP |

No SDK 1.x, `getItem`/`getItems` estão em `LibraryApi` e os relatórios de reprodução em
`SessionApi`. Servidor mínimo: Jellyfin 10.10.

## Receptor próprio do Chromecast

Ao conectar a uma TV, o app abre o receptor em modo de espera (`Cast::connect_idle`,
`Load::idle()`, estado `idle`), com a mesma sessão e o mesmo relay que depois toca a mídia: tocar
algo apenas carrega a mídia nessa sessão. Enquanto não há item, o relay não libera nenhum caminho
(`item_id` vazio). O receptor (`receiver/`, ver [RECEIVER.md](RECEIVER.md)) é publicado em HTTPS no
GitHub Pages e registrado no Cast Developer Console. Se o ID do Velum não puder ser aberto na TV
(`LAUNCH_ERROR`), a sessão tenta o receptor genérico do Google uma vez.

**Filmes usam o receptor genérico.** No receptor próprio, o vídeo ficava em buffering com tela preta
no Chromecast de 2ª geração, mesmo com os segmentos baixando e sem erro no console. Por isso só
música e a tela de espera usam o receptor do Velum; `session::receiver_for` escolhe o app e a
`Session` guarda qual está rodando. Ao passar de música para filme (ou o contrário) a sessão é
encerrada e outra é aberta no receptor certo (`Cast::reusable`), o que leva alguns segundos.

## Modo offline

Uma opção em Configurações (`uiStore.offlineMode`, guardada no disco). Ligada, `restore()` termina
em `status: "offline"` **antes** de qualquer chamada ao servidor, sem verificar a conexão e sem
`user`, então nada monta o cliente do servidor. A tela é a de downloads, com a barra de música
(`Offline`), e um botão para voltar a ficar online. Ao ligar, uma TV conectada é desconectada,
porque ela toca a partir do servidor. As reproduções ouvidas são guardadas e enviadas depois. O
atualizador do Velum não depende do servidor e continua verificando.

## Catálogo atualizado sozinho

O Rust (`src-tauri/src/library.rs`) mantém uma conexão WebSocket com `/socket` do servidor, que
manda `LibraryChanged` quando a biblioteca muda. O token vai na URL só dentro do Rust e erros da
conexão nunca o repetem. Várias mensagens seguidas (uma varredura) viram **um** evento
`library-changed`, com 1,5 s de espera para o servidor terminar. O `LibraryWatcher` (montado
enquanto há sessão, inclusive durante um filme) ouve esse evento e chama `markLibraryStale()`: todo
o cache fica desatualizado, as telas abertas continuam mostrando o que têm e recarregam por baixo
(`useQuery` e, para as listas paginadas, `usePagedQuery`, que recarrega o que já estava carregado,
até 600 itens). Ao voltar para a janela depois de mais de 30 s, o mesmo é feito. A reconexão tem
espera crescente (2 s a 30 s). Em servidor com certificado inválido aceito pelo usuário, a
conexão usa a mesma exceção. O atraso final depende do servidor: o Jellyfin só avisa depois de
processar o conteúdo novo, e só quando a biblioteca é varrida (monitoramento em tempo real ou
varredura agendada).

## Portabilidade (Android/iOS/TV)

Decidido em 2026-12-10: os outros sistemas terão **apps nativos próprios**, não o Tauri mobile. A
lógica deste app (Rust) não é reaproveitada neles; o que se compartilha são as regras e o design.
Ver [PLATFORMS.md](PLATFORMS.md).

Por isso o desktop não precisa ser preparado para mobile (credenciais em Keystore/Keychain,
layouts de toque, plugins atrás de `cfg`): esse trabalho deixou de fazer parte do plano.

## Bundle JavaScript

Antes: um arquivo de 961 kB (290 kB com gzip), mais o `hls.js` (578 kB), que já era carregado só ao
tocar. O Vite avisava que passava de 500 kB.

- **Telas sob demanda:** só a Home, o layout, o login e a configuração do servidor vêm no começo;
  as demais (`Item`, `Movies`, `TvShows`, `Music`, `Search`, `Downloads`, `Settings`, `Player`,
  `Remote`, `Offline`, `OfflinePlayer`) são `React.lazy` e carregam na primeira visita. Há um
  `Suspense` em volta das rotas e outro dentro do `AppLayout`, para a barra lateral não sumir
  durante a troca. Os arquivos são locais, então a espera é de milissegundos e não há tela de
  carregamento.
- **Animação adiada:** o `PageTransition` usa `m` com `LazyMotion` (`main.tsx`), e o motor
  (`domAnimation`, ~55 kB) chega depois da primeira tela.
- **Bibliotecas em arquivos próprios** (`vite.config.ts`, `codeSplitting.groups`): `react`
  (React, React DOM, React Router) e `jellyfin` (SDK e axios). Servem para manter cada peça abaixo
  do aviso; como o app é local, não há ganho de cache.
- **Resultado:** o que carrega ao iniciar caiu de 961 para ~785 kB (de 290 para ~242 kB com
  gzip), e o `hls.js` continua separado. O aviso do Vite só voltaria por causa do `hls.js`, por
  isso o limite foi subido para 600 kB, com um comentário no `vite.config.ts`.
- **O que não foi feito:** o SDK do Jellyfin já entra só com os 12 arquivos de API usados (de 92).
  Reduzi-lo mais exigiria um cliente próprio, o que não compensa.
- Em `tauri dev` nada disso aparece (o Vite serve módulos soltos); vale conferir em um build de
  produção.
