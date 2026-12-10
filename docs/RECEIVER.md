# Receptor do Chromecast

O Velum tem um receptor próprio: a página da pasta `receiver/`, que roda na TV. Ela mostra a
**tela de espera** com a identidade do Velum quando você conecta, a **tela de música** (capa, título,
artista, álbum, progresso) e usa o player padrão do Google, nas cores do app, para filmes e séries.

Sem o receptor registrado, o app usa o player genérico do Google (`CC1AD845`), como antes. Se o
receptor do Velum não puder ser aberto (por exemplo, a TV ainda não foi cadastrada), o app tenta o
genérico sozinho.

## Como funciona

- `receiver/` são arquivos estáticos (HTML, CSS e JavaScript). Não há segredo nenhum neles.
- O workflow `.github/workflows/receiver.yml` publica a pasta no GitHub Pages.
- No Cast Developer Console, o aplicativo aponta para essa URL e recebe um **Application ID**.
- O app abre esse ID (`VELUM_RECEIVER` em `src-tauri/src/cast/session.rs`).
- O receptor decide a tela pelos metadados da mídia: tipo 3 (música) mostra a tela de música;
  qualquer outro, o player de vídeo.

Para ver as telas no computador, abra `receiver/index.html` no navegador, com
`?view=idle`, `?view=music` (aceita `&title=`, `&artist=`, `&album=`, `&cover=`, `&paused=1`) ou
`?view=video`.

## Registrar (uma vez)

1. **GitHub Pages.** No repositório: *Settings → Pages → Build and deployment → Source:
   GitHub Actions*. Depois, o workflow *Receiver* publica a pasta quando `receiver/` muda na `main`.
   Para testar antes do merge: *Settings → Environments → github-pages → Deployment branches*,
   permitir a branch de trabalho e rodar o workflow manualmente (*Actions → Receiver → Run workflow*).
   A URL fica `https://<usuário>.github.io/<repositório>/`.
2. **Conta de desenvolvedor.** Em <https://cast.google.com/publish>, entrar com uma conta Google e
   pagar a taxa única de US$ 5.
3. **Aplicativo.** *Add new application → Custom receiver*: nome *Velum*, URL do receptor = a URL
   do Pages. Salvar e copiar o **Application ID**.
4. **Aparelho de teste.** *Add new device*: número de série do Chromecast (na etiqueta, ou no app
   Google Home → configurações do aparelho → informações) e uma descrição. Aguardar até 15 minutos e
   **reiniciar o Chromecast**. Enquanto o aplicativo não for publicado, só os aparelhos cadastrados
   o abrem; os outros caem no player genérico.
5. **Application ID no app.** Colocar o ID em `VELUM_RECEIVER` e gerar uma nova versão.
6. **Publicar** (no console, quando o receptor estiver bom): libera o receptor para todos os
   aparelhos, sem custo adicional. O Google pode pedir uma política de privacidade e revisar.

## Cuidados

- O receptor é uma página **HTTPS** que carrega mídia e capa por **HTTP**, de um endereço da rede
  local (o relay do app). Os receptores costumam permitir isso, mas deve ser conferido no aparelho.
  Se a capa não carregar, a tela mostra um fundo no lugar.
- Cada mudança no receptor vale assim que o Pages publica; o Chromecast pode guardar a página em
  cache, então vale reiniciá-lo ao testar.
- **Filmes não passam por este receptor.** No Chromecast de 2ª geração o `cast-media-player` ficou em
  buffering com tela preta (segmentos HLS baixando, sem erro no console). O app usa o receptor
  genérico do Google para filmes e este só para música e a tela de espera. O bloco `#video` e o
  tratamento de `video` em `receiver.js` ficam como estão, para uma nova tentativa no futuro.
