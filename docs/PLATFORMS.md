# Outras plataformas: plano e organização

Decidido em 2026-12-10. Substitui o plano anterior de usar o Tauri mobile.

## Decisão

**Um app nativo por família de plataforma**, cada um em seu repositório, compartilhando o design e
as regras do projeto, não o código da interface. O objetivo é um app **leve e rápido em todas as
plataformas**, e isso pesou mais que ter uma única base de código.

| Plataforma | Tecnologia | Repositório |
|---|---|---|
| Desktop (Windows, Linux) | Tauri (Rust + React), como hoje | `velumapp` |
| **Android TV e Android celular/tablet**, um só app | Kotlin, Jetpack Compose (TV Material na TV), Media3/ExoPlayer | `velumapp-android` |
| iOS (Apple TV depois) | Swift, SwiftUI, AVPlayer | `velumapp-ios` |
| Samsung Tizen e LG webOS, uma base web | React ou Preact, CSS simples, `<video>` nativo | `velumapp-tv-web` |
| Tokens de design, marca e especificação de comportamento | JSON + documentos | `velumapp-design` |

### Por que não reaproveitar o app atual

- O Tauri não tem alvo para TV; no Android TV ele seria só uma WebView, e `hls.js` numa WebView de
  TV é pesado. O player nativo (ExoPlayer, AVPlayer) é o caminho leve.
- O Tizen e o webOS têm Chromium antigo (entre 53 e 94, conforme o ano da TV). O Tailwind v4 exige
  Chromium 111 ou mais recente, então o CSS teria que ser refeito de qualquer forma.
- TV pede outra interface: controle remoto com direcional, foco visível em tudo, textos e capas
  grandes (distância de 3 metros), sem mouse nem toque.
- Flutter e React Native reduziriam o número de bases, mas ficam mais pesados no Android TV e
  nenhum cobre Tizen e webOS oficialmente.
- Os clientes do próprio Jellyfin seguem essa divisão (Android TV em Kotlin, Swiftfin em Swift,
  Tizen e webOS em web).

### O custo aceito

São de 3 a 4 bases de código. Cada recurso novo é implementado em cada uma, por isso a ordem das
fases importa e **cada fase só começa quando a anterior estiver estável**.

## Regras que valem em toda plataforma

As mesmas do desktop; cada app as cumpre com o recurso nativo da plataforma.

1. **Credenciais**: o token nunca em texto plano e nunca em JavaScript. Android: Keystore
   (`EncryptedSharedPreferences` ou equivalente). iOS: Keychain. A senha não é guardada.
   *Exceção prevista*: nas TVs web (Tizen e webOS) não há backend nativo, então o token ficaria em
   armazenamento do navegador. Isso precisa de decisão explícita antes da fase 3 (por exemplo,
   exigir login a cada abertura ou guardar só um token de duração curta).
2. **Detectar reprodução direta antes de transcodificar**, e só transcodificar se for preciso.
3. **Erros de rede claros**, com botão de tentar de novo.
4. **HTTP e HTTPS**, com a opção de ignorar certificado inválido.
5. **Nada do endereço do servidor do desenvolvedor** em arquivos do repositório.
6. Estado serializável e interface em português e inglês.
7. Registrar o progresso de reprodução no servidor, inclusive o feito offline.

## Fases

### Fase 1: Android (TV e celular/tablet)

- [ ] Criar o repositório `velumapp-android` e o projeto (módulos abaixo)
- [ ] Login em servidor (HTTP/HTTPS), vários servidores e usuários, token no Keystore
- [ ] Biblioteca de filmes, séries e músicas, com busca
- [ ] Reprodução com Media3: direct play primeiro, transcodificação (HLS) como alternativa;
  escolha de áudio e legendas; pular abertura e créditos; progresso sincronizado
- [ ] Interface de TV (Compose para TV, controle remoto, foco) e de celular/tablet, no mesmo app
- [ ] Música com notificação de mídia e áudio em segundo plano
- [ ] Downloads para uso offline, modo offline
- [ ] Transmissão para Chromecast a partir do celular (Cast SDK de envio)
- [ ] Distribuição: APK assinado nas Releases do GitHub; Play Store depois de validar

Sugestão de estrutura do projeto (a confirmar ao iniciar):
- `:core:model`, `:core:network` (SDK `jellyfin-sdk-kotlin`), `:core:data` (repositórios, banco
  local), `:core:player` (Media3), `:core:designsystem` (tema gerado a partir dos tokens)
- `:app` com os destinos de TV e de celular; a interface se adapta pelo tipo de aparelho
- Injeção de dependências com Hilt; arquitetura MVVM com `StateFlow`

Aparelhos de teste: emuladores do Android Studio (incluindo o de Android TV), Galaxy Tab S9 FE+
(tablet), Poco X3 NFC (celular) e a **TCL Google TV** (TV de verdade).

### Fase 2: iOS

- [ ] Mesmo escopo da fase 1, em SwiftUI e AVPlayer; token no Keychain
- [ ] Pré-requisito: um Mac (a definir); regras da App Store e conta de desenvolvedor
- [ ] Apple TV pode aproveitar a base SwiftUI

### Fase 3: TVs web (Tizen e LG webOS)

- [ ] Decidir a regra do token (ver acima) e o alvo de Chromium mais antigo suportado
- [ ] Uma base web com CSS simples (sem recursos modernos que o Chromium antigo não tem),
  navegação espacial por controle remoto e `<video>` nativo (AVPlay no Tizen, se necessário)
- [ ] Empacotamento: `.wgt` (Tizen Studio) e `.ipk` (webOS CLI); publicação pelas lojas de cada
  fabricante tem revisão própria

É a fase de menor retorno e a de motor mais antigo, por isso fica por último.

## Organização no GitHub

- **Um repositório por app**, porque a toolchain (Gradle, Xcode, Tauri) e o fluxo de release
  (assinatura, lojas) são diferentes. O `velumapp` **não** deve ser renomeado: o atualizador do
  desktop aponta para `github.com/lottikg/velumapp/releases/latest/download/latest.json`.
- Nomes consistentes: `velumapp` (desktop), `velumapp-android`, `velumapp-ios`,
  `velumapp-tv-web`, `velumapp-design`.
- **Versões independentes** por app (semver e tags `vX.Y.Z` em cada repositório). Quando um
  recurso existir em mais de um app, o texto da release cita isso.
- **Um GitHub Project** (quadro) único, com issues de todos os repositórios e rótulos por
  plataforma (`android`, `ios`, `tv-web`, `desktop`, `design`), para acompanhar a paridade.
- Uma **organização** do GitHub (por exemplo `velumapp`) pode vir depois, quando houver mais de
  dois repositórios ou colaboradores. A transferência mantém os links por redirecionamento, mas
  convém conferir o endpoint do atualizador antes.
- Cada repositório tem as mesmas convenções: ramo `dev/...` por etapa, PR para a `main`, CI só em
  PR, licença GPL-3.0 e a mesma estrutura de `docs/` (`ARCHITECTURE`, `ROADMAP`, `RELEASE`).

## Organização local

Cada repositório é uma pasta própria, lado a lado (sem mover o atual):

```
~/workspace/velum            # velumapp (desktop), como está
~/workspace/velum-design     # velumapp-design
```

O app Android deve ficar **no disco do Windows** (por exemplo `C:\dev\velum-android`), como já se
faz com o desktop: o Android Studio, o emulador e o `adb` rodam no Windows, e o Gradle é lento
pelo caminho `\\wsl$`. O iOS exige um Mac, então ficará em outra máquina.

## Repositório de design (`velumapp-design`)

**Vale a pena, mas só quando o segundo app começar.** Hoje as cores e a tipografia estão no CSS do
desktop; extrair antes disso é trabalho sem uso. O que ele conteria:

- **Tokens de design** em uma fonte única (formato JSON de design tokens): cores, tipografia,
  espaçamento, raios, sombras e tempos de animação, nos temas claro e escuro.
- **Saídas geradas por plataforma** (com Style Dictionary): variáveis CSS (desktop e TV web),
  objetos de cor e tipografia em Kotlin (Compose), assets e cores em Swift.
- **Marca**: o logo (o "V" do Velum), ícones, ícone adaptativo e banner do Android TV, imagens da
  loja, e os assets do receptor do Chromecast.
- **Especificação de comportamento**: o que cada tela faz, estados vazios e de erro, textos
  (i18n pt-BR e en em um único arquivo-fonte) e as regras da seção acima.

O que ele **não** conteria: uma biblioteca de componentes. Os componentes são nativos em cada
plataforma; compartilhá-los de forma geral custaria o desempenho que escolhemos.

Cada app consome as saídas geradas (cópia versionada ou submódulo do Git) e o CI do design checa
que os arquivos gerados estão atualizados.

## Decisões em aberto

- [ ] Regra do token nas TVs web (exceção ou outro desenho)
- [ ] Mac para o iOS
- [ ] Versão mínima do Android (a TV costuma pedir API 21+; celulares, a definir) e do iOS
- [ ] Distribuição: Play Store (taxa única de cadastro) ou só APK nas Releases
- [ ] Criar ou não uma organização no GitHub
