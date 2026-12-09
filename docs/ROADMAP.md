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

## Fase 5: cast (em andamento)

- [x] Protótipo Google Cast: descobrir e transmitir
- [ ] Controle remoto: pausar, avançar/voltar, volume e encerrar (a validar)
- [ ] Escolha de áudio e legendas (a validar)
- [ ] Player local bloqueado enquanto conectado à TV (a validar)
- [ ] Salvar o progresso no Jellyfin (a validar)
- [ ] Transmitir a partir do player (a validar)
- [ ] Sincronia das legendas: ajuste manual (a validar); descobrir a causa do atraso

Adiado: **DLNA/UPnP**, por não haver aparelho para validar.

## Fase 6: futuro
Ver [BUSINESS.md](BUSINESS.md).

## Pendências gerais
- [ ] Ícone próprio (hoje são os ícones padrão do Tauri)
- [ ] Barra de título: nativa hoje; decidir se haverá `WindowControls` customizado
- [x] CI com build para Windows e Linux
- [ ] Dividir o bundle JavaScript (o Vite avisa que passa de 500 kB)
