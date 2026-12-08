# Roadmap

## Fase 1: setup e autenticação (concluída)
- [x] Layout com sidebar colapsável, roteamento, tema e i18n
- [x] Adicionar, editar, remover e trocar servidores
- [x] Tokens no chaveiro do sistema, auto-login, vários usuários por servidor
- [x] Health check
- [x] Validação manual no Windows 11 com um servidor real

## Fase 2: biblioteca e navegação (implementada, falta validar no Windows 11)
- [x] Home com "Continuar Assistindo" e "Adicionados Recentemente"
- [x] Filmes, Séries e Música (álbuns, artistas e faixas)
- [x] Selos de qualidade, grade e lista, ordenação e filtros
- [x] Busca global
- [x] Detalhe com sinopse, elenco e episódios
- [x] Imagens via Rust
- [ ] Validação manual no Windows 11 com um servidor real

"Populares" foi retirada do escopo. Reproduzir e baixar aparecem desativados até as Fases
3 e 4. A página "Mídias Baixadas" faz parte da Fase 4.

## Fase 3: player
- **Maior risco do projeto.** WebKitGTK tem suporte irregular a codecs e HLS. Avaliar mpv
  como player principal no desktop, atrás de uma interface comum com o player web.
  Fazer um protótipo antes de começar a fase.
- Pular intro/créditos: preferir a API de Media Segments a capítulos.

## Fase 4: download offline
`src-tauri/src/commands/downloads.rs` está reservado. Requisições em streaming, sem o
timeout total usado hoje nas chamadas de API.

## Fase 5: cast
`src-tauri/src/commands/cast.rs` está reservado. O SDK web do Google Cast não deve
funcionar na webview; prever implementação em Rust.

## Fase 6: futuro
Ver [BUSINESS.md](BUSINESS.md).

## Pendências gerais
- [ ] Ícone próprio (hoje são os ícones padrão do Tauri)
- [ ] Barra de título: nativa hoje; decidir se haverá `WindowControls` customizado
- [x] CI com build para Windows e Linux
- [ ] Dividir o bundle JavaScript (o Vite avisa que passa de 500 kB)
