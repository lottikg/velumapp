# Desenvolvimento

## Windows 11

1. [Microsoft C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/),
   com a carga "Desenvolvimento para desktop com C++".
2. WebView2 (já vem no Windows 11).
3. Rust, via <https://rustup.rs> (versão 1.88 ou mais recente).
4. Bun, via <https://bun.sh>.

Use um clone ou cópia **no disco do Windows** (não pelo caminho `\\wsl$`).

A biblioteca de TLS (`aws-lc-sys`) exige o [NASM](https://www.nasm.us/) no `PATH`, ou a
variável abaixo para usar os objetos pré-compilados que ela traz:

```powershell
$env:AWS_LC_SYS_PREBUILT_NASM = "1"
bun install
bun run tauri dev     # desenvolvimento
bun run tauri build   # gera o instalador em src-tauri\target\release\bundle
```

## Linux (Fedora)

```bash
sudo dnf install webkit2gtk4.1-devel openssl-devel curl wget file \
  libappindicator-gtk3-devel librsvg2-devel libxdo-devel dbus-devel
sudo dnf group install c-development
```

Para salvar tokens é preciso um serviço Secret Service ativo (GNOME Keyring ou KWallet).
No WSL ele normalmente não está disponível.

## Verificações

```bash
bun run test          # testes do frontend
bun run build         # checagem de tipos e build
cd src-tauri
cargo test            # testes do backend
cargo clippy --all-targets -- -D warnings
```

Health check contra um servidor real:

```bash
VELUM_TEST_SERVER=https://seu.servidor cargo test probes_a_real -- --ignored --nocapture
```

## Branches e CI

- Cada fase é desenvolvida em uma branch própria (`dev/phase-N`) e chega à `main` por
  pull request.
- `.github/workflows/ci.yml` roda em Linux e Windows **apenas em pull requests para a
  `main`** (e manualmente, pela aba **Actions**). Commits e pushes fora disso não o disparam.
- Com o pull request em rascunho (*draft*) o CI não roda. Depois de aberto, cada novo push
  nele roda o CI de novo.
- Cada execução gera os instaladores (`.deb`, `.rpm`, AppImage e NSIS), disponíveis como
  artefatos por 14 dias. Eles não são assinados, então o Windows pode exibir o aviso do
  SmartScreen.

## Onde ficam os dados

`config.json` fica no diretório de configuração do app (`net.lottikg.velum`):
`%APPDATA%` no Windows e `~/.config` no Linux.

## Convenções

- Código e comentários em inglês; documentação em português.
- Todo texto visível passa por `t()`, com a chave em `en.json` e `pt-BR.json`.
- Componentes shadcn: `bunx shadcn@latest add <nome>`.

## Roteiro de validação da Fase 1

1. Adicionar o servidor e testar a conexão.
2. Errar a senha e depois entrar.
3. Fechar e abrir o app: deve entrar sozinho.
4. Conferir o token no Gerenciador de Credenciais do Windows.
5. Adicionar um segundo usuário e alternar entre os dois.
6. Desligar a rede, abrir o app e usar "Tentar novamente".
7. Editar o nome do servidor, trocar o idioma, sair e remover o servidor.

## Roteiro de validação da Fase 2

1. Home: as duas seções mostram pôsteres, e "Continuar Assistindo" mostra o progresso.
2. Filmes: rolar até o fim; conferir os selos 4K/HDR em itens que você conhece.
3. Combinar ordenação e filtros; alternar entre grade e lista.
4. Abrir um item, voltar e conferir se a posição foi mantida.
5. Séries: trocar de temporada e abrir um episódio.
6. Música: abrir um álbum e um artista.
7. Busca (`Ctrl+K`): buscar um filme, uma série e um artista.

## Roteiro de validação da Fase 3

O botão **i** mostra como o vídeo está sendo reproduzido (`DirectPlay`, `DirectStream` ou
`Transcode`).

1. Reproduzir filmes e episódios; avançar para pontos distantes.
2. Legendas: acentos e sincronia. Áudio: trocar a faixa no meio, mantendo a posição.
3. Progresso: assistir alguns minutos, sair e conferir "Continuar Assistindo" no Velum e em
   outro client. Terminar um vídeo e conferir se fica marcado como assistido.
4. Controles e atalhos: Espaço, ←/→, ↑/↓, M, F, Esc, S, A e duplo clique.
5. Tela cheia no monitor principal; sair do player deve voltar à janela normal.
6. Velocidade de 0,5× a 2×.
7. Abertura/créditos, em um episódio que o servidor tenha marcado.
   Aparência das legendas (menu de legendas ou Configurações): tamanhos e cores, em janela e
   em tela cheia; a legenda sobe quando os controles aparecem; a escolha persiste ao reabrir.
8. Conferir no painel do Jellyfin que a transcodificação para ao sair do player.
9. Repetir com a **versão instalada** (`bun run tauri build`), pois a origem da página muda
   em relação ao `tauri dev`.

## Roteiro de validação da Fase 4

1. Em Configurações, conferir e trocar a pasta de downloads.
2. Baixar um filme com o áudio padrão (deve ser "Original") e o mesmo ou outro filme com o
   outro áudio (deve ser "Convertido").
3. Pausar, retomar e fechar o app no meio de um download de cada tipo; ao reabrir, deve
   continuar de onde parou.
4. Baixar uma temporada e conferir a ordem e a fila.
5. **Desconectar a rede**, abrir o app e usar "Ver mídias baixadas". Reproduzir um original e um
   convertido: áudio escolhido, legendas, avançar para pontos distantes.
6. Assistir alguns minutos offline, reconectar e conferir a posição em outro client.
7. Excluir e cancelar downloads; conferir os arquivos na pasta.
8. Conferir no painel do Jellyfin que a transcodificação encerra após um download convertido.
9. Com downloads, esquecer um usuário e remover um servidor: testar "Manter", "Apagar" e
   "Cancelar".

## Validação do cast (Fase 5)

Na primeira transmissão, o Windows deve pedir para liberar o Velum no firewall: permitir em
**redes privadas**. A rede do Windows precisa estar como "Privada", e VPNs podem atrapalhar a
descoberta.

1. Conectar pelo ícone de cast no topo (ou **Transmitir** na página do título).
2. Conectado, o botão vira "Reproduzir em ..." e nada deve tocar no computador.
3. No controle remoto: pausar, ±10 s, arrastar a barra, volume e mudo.
4. Ligar, trocar e desligar a legenda; conferir a **sincronia**, num filme que toque direto e
   em outro que precise de conversão. Mudar a aparência.
5. Trocar o áudio: o filme deve continuar do mesmo ponto, mantendo a legenda.
6. "Continuar navegando": o mini controle deve ficar embaixo.
7. Parar no meio e desconectar; a posição deve aparecer em "Continuar assistindo".
8. Se falhar, anotar o texto entre parênteses abaixo do título.
9. No player do computador, clicar no ícone de cast: deve continuar na TV do mesmo ponto, com
   o mesmo áudio e legenda.
10. Em **Sincronia da legenda**, usar − para adiantar até acertar (passos de 0,2 s; o botão
    ao lado zera). Anotar o valor e se aparece
    "Arquivo original" ou "Convertido pelo servidor".

## Validação do protótipo de música

1. Abrir um álbum: cada faixa mostra formato (FLAC/MP3) e qualidade.
2. Clicar numa faixa FLAC e numa MP3; conferir o som, a posição e o volume.
3. Deixar uma faixa terminar: a próxima deve tocar sozinha.
4. Navegar pelo app: a música continua.
5. Abrir um filme: a música pausa.
6. Conectado ao Chromecast, clicar numa faixa: o app pede para desconectar.

### Fila, aleatório e repetição

1. No menu ⋮ de uma faixa: "Tocar em seguida" e "Adicionar à fila".
2. Abrir a fila (ícone na barra): pular para um item, remover e limpar o restante.
3. Aleatório pelo botão do álbum e pelo da barra; desligar deve restaurar a ordem.
4. Repetição: desligada, a fila e a faixa.
5. Na página de um artista: "Reproduzir" e "Aleatório".

### Teclas de mídia

1. Com música tocando e o Velum em segundo plano: play/pausa, anterior e próxima do teclado.
2. Abrir o painel de mídia do Windows (ícone de volume na barra de tarefas): título, artista,
   capa e botões.
3. Abrir um filme e apertar play/pausa: a música não deve voltar.
4. Repetir com o app instalado (`tauri build`), onde o nome exibido pelo Windows pode diferir.

### Registro das reproduções

1. Tocar uma faixa até o fim e, em outra, pular no meio.
2. No Jellyfin (painel do servidor, *Atividade*/*Dispositivos*, ou o histórico de reprodução do
   usuário), conferir se as faixas aparecem e se a contagem aumentou.
3. Durante a reprodução, o painel do servidor deve mostrar o Velum tocando a faixa atual.

### Música no Chromecast

1. Conectar à TV e tocar uma faixa (MP3 e FLAC): capa, título e artista na TV; o PC fica mudo.
2. Pausar, retomar, mover a posição e mudar o volume pela barra; pausar pelo controle da TV.
3. Deixar uma faixa acabar: a próxima deve começar sozinha. Testar aleatório e repetição.
4. Desconectar no meio da faixa: ela continua no PC.
5. Com um filme na TV, tocar música: deve pedir confirmação.
6. Conferir o histórico do Jellyfin.

### Playlists (ver e tocar)

1. Música → aba *Playlists*: só as de música aparecem, não as de filmes.
2. Abrir uma: as faixas seguem a ordem da playlist, com formato e duração.
3. Tocar uma faixa, *Reproduzir* e *Aleatório*; com a TV conectada também.

### Playlists (edição)

Use uma playlist de teste: estes passos alteram o servidor.
1. *Nova playlist* em Música → Playlists: abre a página dela, vazia.
2. No ⋮ de uma faixa de um álbum, *Adicionar à playlist*: escolher a playlist e criar outra.
3. Na playlist: subir, descer e remover uma faixa; conferir a ordem no Jellyfin.
4. Renomear; apagar (confirma e as músicas continuam na biblioteca).
5. Confirmar que a playlist criada no Velum aparece como privada no Jellyfin.

### Playlists em bloco

1. Em um álbum, *Adicionar à playlist*: todas as faixas entram, na ordem do álbum.
2. Na página de um artista: o mesmo, com todas as faixas dele.
3. Com música tocando, abrir a fila e *Salvar a fila em playlist*: escolher uma existente ou
   criar. Faixas repetidas na fila entram uma vez só.

Adicionar uma faixa que já está na playlist (direto ou por um álbum) não duplica: o aviso diz
quantas já estavam lá.

Um álbum que o servidor montou juntando arquivos de álbuns diferentes (por exemplo, MP3 de um e
FLAC de outro) aparece separado por título, pelo nome do álbum gravado em cada arquivo. Álbuns de
vários discos mostram *Disco 1*, *Disco 2*. Na playlist vale a ordem dela.

### Música offline

1. Em uma faixa (⋮), um álbum, uma playlist ou um artista: *Baixar*. Vários pedem confirmação,
   com o espaço estimado. Conferir as pastas `artista/álbum/faixa` no disco, com `audio.mp3` ou
   `audio.flac` e `poster.jpg`.
2. *Mídias Baixadas* → *Músicas*: tocar uma faixa baixada; a fila segue as baixadas.
3. Desligar a rede (ou parar o servidor): o app abre a tela offline, onde as músicas tocam, com
   a barra, o controle de mídia do sistema e a capa.
4. Apagar uma música: os arquivos saem; as pastas vazias também.

### Gerenciar músicas baixadas

1. *Mídias Baixadas* → *Músicas*: o título mostra o espaço total; cada álbum mostra capa, artista,
   número de músicas e tamanho.
2. *Reproduzir* e *Aleatório* do álbum; clicar numa faixa toca o álbum a partir dela.
3. Lixeira de uma faixa: apaga só ela. Lixeira do álbum: confirma e apaga todas as faixas dele;
   as pastas vazias saem do disco.

### Reproduções offline

1. Com o servidor parado ou a rede desligada, ouvir uma música baixada além da metade.
2. Ouvir outra só até o começo: não deve contar.
3. Ligar a rede/servidor e abrir o app: no Jellyfin a contagem da primeira sobe em 1 e a data da
   última reprodução é a de quando foi ouvida; a segunda não muda.
4. Repetir a primeira duas vezes offline: sobe 2.

### Modo offline

1. Configurações → *Conexão* → *Modo offline*: o app reabre na tela de downloads, com a barra de
   música. Conferir no servidor (ou com ele parado) que nada é pedido.
2. Tocar músicas e vídeos baixados. Com uma TV conectada, ela é desconectada ao ligar o modo.
3. Fechar e abrir o app: continua offline.
4. *Voltar a ficar online*: volta à Home, e as músicas ouvidas offline são contadas no servidor.

### Catálogo atualizado sozinho

1. Com o app aberto em *Filmes* (ou *Música*), colocar um arquivo novo na pasta da biblioteca e
   fazer o Jellyfin varrê-la (ou esperar o monitoramento em tempo real). O item novo deve aparecer
   sem fechar o app, alguns segundos depois de o Jellyfin terminar.
2. Com um filme em reprodução, adicionar conteúdo: ao voltar para a lista, ele já está lá.
3. Deixar o app minimizado por mais de 30 s e voltar: as listas se atualizam.
4. Parar e iniciar o Jellyfin: o app volta a ouvir sozinho.

## Capturas de tela para a documentação

`scripts/frame-screenshot.py` coloca a captura em um cartão com a mesma margem nos quatro lados,
degradê nas cores do Velum, cantos arredondados e sombra suave, para que todas tenham o mesmo
visual.

1. Com o Velum no tema escuro e a janela em ~1280×800, capture a **janela** no Recortes do
   Windows 11 (`Win+Shift+S`, modo janela), que mantém os cantos arredondados como transparência.
2. Instale o Pillow uma vez: `pip install pillow`.
3. Rode `python scripts/frame-screenshot.py janela.png -o docs/screenshots/inicio.webp`.

Opções: `--margin` (fração da largura, padrão 0,06), `--radius` (para capturas de cantos retos),
`--no-shadow` e `--width` (largura final). Antes de publicar, confira se a imagem não mostra o
endereço do servidor nem dados pessoais.
