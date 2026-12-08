# Velum — Jellyfin Desktop Client

## Visão Geral do Projeto
Construa um cliente desktop moderno e multiplataforma para servidores Jellyfin usando
Tauri v2 (backend Rust + frontend React/TypeScript). O app terá suporte inicial para
Windows 11 e Linux, com arquitetura projetada para facilitar a futura portabilidade
para Android e iOS nativos.

## Stack Técnica
- Framework: Tauri v2 (Rust)
- Frontend: React 19 + TypeScript (Vite 6)
- Estilização: Tailwind CSS v4 + shadcn/ui
- Gerenciamento de estado: Zustand
- Roteamento: React Router v7
- Player: Web-based (HTML5 video + hls.js) com fallback para mpv via plugin Tauri
- HTTP / API: @jellyfin/sdk (SDK oficial) + Axios
- Animações: Framer Motion
- Ícones: Lucide React

## Design e Tema Visual
- Tema: Dark mode exclusivo (estilo Netflix/Plex)
- Paleta de cores:
  - Background principal: #0C0C12
  - Surface (cards, sidebar): #15151F
  - Surface elevado: #1E1E2E
  - Accent primário: #7C3AED (violeta profundo)
  - Accent hover: #9333EA
  - Texto primário: #F0EFFF
  - Texto secundário: #9898B8
  - Bordas sutis: #2A2A3E
- Tipografia: Geist (ou Inter como fallback)
- Layout: Sidebar colapsável à esquerda + área de conteúdo principal
- Animações: sutis e rápidas (150–250ms), preferir fade + slide
- Janela mínima: 1024 × 640px

## Funcionalidades do MVP (implementar nesta ordem)

### FASE 1 — Setup e Autenticação (iniciar agora)
- Tela de boas-vindas para adicionar o primeiro servidor
- CRUD completo de servidores (adicionar, editar, remover, trocar)
- Armazenar URL do servidor, nome amigável e credenciais com segurança
  via Tauri keychain plugin (tauri-plugin-stronghold ou keyring)
- Login com usuário e senha do Jellyfin (gera token de acesso)
- Sessão persistente com auto-login no próximo acesso
- Health check do servidor ao conectar
- Suporte a múltiplos usuários por servidor

### FASE 2 — Biblioteca e Navegação
- Tela Home com seções: "Continuar Assistindo", "Adicionados Recentemente", "Populares"
- Páginas separadas: Filmes, Séries, Música, Mídias Baixadas
- MediaCard com poster, título, ano, badge de qualidade (4K, HDR, etc.)
- Visualização em grade (padrão) e em lista
- Ordenação e filtros (gênero, ano, nota, ordem alfabética)
- Busca global em tempo real
- Tela de detalhe de mídia: sinopse, elenco, episódios (séries), opções de play/download

### FASE 3 — Player de Mídia
- Player fullscreen com controles personalizados
- Suporte a direct play e transcoding (detectar automaticamente)
- Seleção de faixas de legenda (embutidas + externas .srt / .ass)
- Seleção de faixa de áudio
- Controle de velocidade de reprodução (0.5x a 2x)
- Skip automático de intro/créditos (via capítulos Jellyfin)
- Sincronização de posição de reprodução com o servidor Jellyfin
- Atalhos de teclado: Espaço (play/pause), setas (seek 10s), F (fullscreen),
  M (mute), setas cima/baixo (volume), S (legendas), A (áudio)

### FASE 4 — Download Offline
- Download de mídias para reprodução offline
- Fila de downloads com progresso individual
- Escolha de diretório de armazenamento (via Tauri dialog)
- Gerenciamento: pausar, retomar, cancelar, excluir
- Página "Mídias Baixadas" com player offline

### FASE 5 — Cast
- Descoberta de dispositivos DLNA/UPnP na rede local
- Suporte a Chromecast (Google Cast)
- Controles de cast: play/pause, seek, volume, encerrar sessão

### FASE 6 — Futuro (documentar mas não implementar agora)
- Sistema de avaliação e comentários estilo Letterboxd
  (estrelas 0.5–5, review de texto, histórico pessoal)
- Integração com Overseerr: busca, descoberta e solicitação de novas mídias
- Suporte a plug-ins de terceiros

## Estrutura de Pastas
src/
├── assets/
├── components/
│ ├── ui/ # Componentes base shadcn/ui
│ ├── layout/ # Sidebar, Header, WindowControls
│ ├── media/ # MediaCard, MediaGrid, MediaDetail, EpisodeList
│ ├── player/ # VideoPlayer, PlayerControls, SubtitleMenu, AudioMenu
│ ├── server/ # ServerForm, ServerCard, ServerSwitcher
│ └── download/ # DownloadQueue, DownloadItem
├── hooks/
│ ├── useJellyfin.ts
│ ├── usePlayer.ts
│ └── useDownloads.ts
├── lib/
│ ├── jellyfin/ # Wrapper do SDK: auth, items, stream, subtitles
│ ├── store/ # Zustand stores: serverStore, authStore, playerStore, downloadStore
│ └── utils/
├── pages/
│ ├── Setup.tsx # Onboarding / primeiro servidor
│ ├── Home.tsx
│ ├── Movies.tsx
│ ├── TvShows.tsx
│ ├── Music.tsx
│ ├── Player.tsx
│ ├── Downloads.tsx
│ └── Settings.tsx
└── types/

src-tauri/
├── src/
│ ├── main.rs
│ └── commands/
│ ├── credentials.rs # Keychain CRUD
│ ├── downloads.rs # Download manager nativo
│ └── cast.rs # Descoberta DLNA
└── Cargo.toml


## Comandos Tauri a Implementar (src-tauri)
- `save_server(id, url, name)` / `get_servers()` / `delete_server(id)`
- `store_token(server_id, user_id, token)` / `get_token(server_id, user_id)` / `clear_token(server_id)`
- `start_download(url, filename, dest_path, headers)` — com evento de progresso
- `get_downloads()` / `cancel_download(id)` / `delete_download(id)`
- `discover_cast_devices()` — retorna lista de dispositivos DLNA na rede local

## Integração com API Jellyfin
Usar `@jellyfin/sdk`. APIs principais:
- `SystemApi.getSystemInfo()` — health check do servidor
- `UserApi.authenticateUserByName()` — login
- `ItemsApi.getItems()` — listar biblioteca
- `ItemsApi.getItem()` — detalhe de mídia
- `MediaInfoApi.getPlaybackInfo()` — URL de stream + perfil de transcoding
- `PlaystateApi.reportPlaybackProgress()` — sincronizar posição
- `PlaystateApi.reportPlaybackStopped()` — salvar ponto de parada
- `SubtitleApi.getSubtitle()` — baixar legenda
- `SessionApi.getSessions()` — sessões para cast

## Regras Importantes
- Credenciais NUNCA em texto plano — sempre via Tauri keychain/stronghold
- Chamadas de API sensíveis devem passar pelo backend Rust para evitar CORS
- Suportar conexões HTTP e HTTPS (com opção de ignorar certificado inválido para LANs)
- Zustand stores devem ser serializáveis para facilitar futura migração para React Native
- Detectar direct play antes de solicitar transcoding (economiza recursos do servidor)
- Tratar erros de rede com mensagens claras e opção de retry

## Tarefa Inicial
1. Inicializar o projeto Tauri v2 com React 19, TypeScript e Vite 6
2. Configurar Tailwind CSS v4 e instalar shadcn/ui com o tema dark aplicado
3. Instalar todas as dependências listadas
4. Criar a estrutura de pastas completa
5. Implementar o layout base: sidebar colapsável + área de conteúdo + roteamento
6. Aplicar o tema visual (cores, tipografia, fundo escuro)
7. Implementar a FASE 1 completa: tela de setup de servidor e fluxo de autenticação Jellyfin

Comece pela inicialização do projeto e FASE 1. Documente qualquer decisão técnica
relevante em um arquivo ARCHITECTURE.md na raiz do projeto. Qualquer dúvida me pergunte antes de tomar uma decisão. Sugestões referentes a arquitetura e a tech stack são bem vindas.
