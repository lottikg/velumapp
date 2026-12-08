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
Opção por servidor, desligada por padrão. Vale para todas as chamadas feitas pelo Rust.
`<img>` e `<video>` não passam pelo Rust: na Fase 2 será necessário um proxy local (ou
protocolo customizado) para pôsteres e streaming. Esse proxy também evita colocar o token
na URL da mídia.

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

Erros voltam como `{ kind, message }`. O texto exibido é traduzido no frontend a partir de
`kind`; `message` é só o detalhe técnico.

## Diferenças em relação ao prompt inicial

| Prompt | Implementado | Motivo |
|---|---|---|
| `store_token`, `get_token` | Não expostos | O token não deve chegar ao JavaScript |
| `clear_token(server_id)` | `clear_token(server_id, user_id)` | Vários usuários por servidor |
| `SystemApi.getSystemInfo()` | `/System/Info/Public` no Rust | O health check ocorre antes do login |
| `UserApi.authenticateUserByName()` | Login no Rust | O token fica fora da webview |
| `main.rs` | `lib.rs` + `main.rs` mínimo | Padrão do Tauri 2, exigido para mobile |
| `ARCHITECTURE.md` na raiz | `docs/` | Documentação reunida |
| Axios nas chamadas | Axios apenas como base do SDK | Evita um segundo caminho HTTP |

No SDK 1.x, `getItem`/`getItems` estão em `LibraryApi` e os relatórios de reprodução em
`SessionApi`. Servidor mínimo: Jellyfin 10.10.

## Portabilidade (Android/iOS)

A lógica de rede e configuração está em Rust, reaproveitável pelo Tauri mobile. Falta
configurar o armazenamento de credenciais para essas plataformas: a feature padrão do
`keyring` não cobre Android nem iOS.
