# Privacidade / Privacy

[Português](#português) · [English](#english)

## Português

O Velum é um cliente para o **seu** servidor Jellyfin. Ele **não coleta, não envia e não vende**
dados sobre você ou sobre o que você assiste, e não tem telemetria, análise de uso nem relatório
automático de erros. Não existe conta do Velum nem servidor do Velum.

### Com quem o app se comunica

| Destino | Quando | O que vai |
|---|---|---|
| **Seus servidores Jellyfin**, os que você adicionou | Sempre que você usa o app | Usuário e senha no login (a senha não é guardada), pedidos de biblioteca e de mídia, progresso de reprodução, e o nome e um identificador aleatório desta instalação, como todo cliente Jellyfin faz. O que o servidor registra depende dele, não do Velum |
| **GitHub** (`github.com/lottikg/velumapp`) | Ao abrir o app | Uma consulta ao arquivo `latest.json` da última versão. O GitHub vê o endereço IP e o que seu próprio navegador revelaria numa consulta comum. O app só atualiza com a sua confirmação, e só instala arquivos assinados |
| **Chromecast / Google TV** na sua rede local | Quando você transmite | O vídeo ou a música passa pelo seu computador, por um servidor local temporário, para a TV. O endereço e o token do servidor não saem do computador |
| **GitHub Pages e Google**, pela TV | Quando a TV abre o receptor do Velum (música e tela de espera) | É a **TV** quem busca a página do receptor em `lottikg.github.io/velumapp` e a biblioteca do Google Cast em `gstatic.com`. Essas empresas veem o pedido da TV, como em qualquer receptor do Chromecast. Filmes usam o receptor do Google |

Nada disso passa por um servidor do Velum.

### O que fica no seu computador

- **Credenciais:** o token de acesso fica no cofre do sistema (Windows ou Linux) e nunca é
  entregue à interface do app. A senha não é guardada.
- **Configurações:** `config.json`, na pasta de configuração do app, com a lista de servidores
  (sem segredos), as preferências e o identificador aleatório da instalação.
- **Downloads:** os arquivos e a lista de downloads, na pasta que você escolheu ou na do app.
  Cada usuário vê apenas os próprios.

Remover um servidor ou usuário apaga o token do cofre, e o app pergunta se os downloads dele
também devem ser apagados. Desinstalar o app não apaga o `config.json` nem os downloads
automaticamente.

### Dados de terceiros

O conteúdo da sua biblioteca (títulos, capas, elenco) vem do seu servidor, que por sua vez pode
buscá-lo em serviços de metadados. Isso é configurado no Jellyfin, não no Velum.

### Mudanças

Mudanças nesta política entram no histórico do repositório. Dúvidas ou pedidos:
[issues do GitHub](https://github.com/lottikg/velumapp/issues).

## English

Velum is a client for **your own** Jellyfin server. It does **not collect, send or sell** data
about you or what you watch, and has no telemetry, usage analytics or automatic crash reports.
There is no Velum account and no Velum server.

### Who the app talks to

| Destination | When | What is sent |
|---|---|---|
| **Your Jellyfin servers**, the ones you add | Whenever you use the app | Username and password at sign-in (the password is not stored), library and media requests, playback progress, and a name and a random identifier of this installation, like every Jellyfin client. What the server logs is up to the server, not Velum |
| **GitHub** (`github.com/lottikg/velumapp`) | When the app opens | A request for the latest version's `latest.json`. GitHub sees the IP address and what a browser would reveal in an ordinary request. The app updates only with your confirmation, and only installs signed files |
| **Chromecast / Google TV** on your local network | When you cast | Video or music goes through your computer, over a temporary local server, to the TV. The server's address and token never leave the computer |
| **GitHub Pages and Google**, through the TV | When the TV opens Velum's receiver (music and the waiting screen) | The **TV** fetches the receiver page from `lottikg.github.io/velumapp` and the Cast library from `gstatic.com`. Those companies see the TV's request, as with any Chromecast receiver. Films use Google's receiver |

None of this goes through a Velum server.

### What stays on your computer

- **Credentials:** the access token lives in the operating system's credential store and is never
  handed to the app's interface. The password is not stored.
- **Settings:** `config.json` in the app's configuration folder, with the server list (no
  secrets), preferences and the installation's random identifier.
- **Downloads:** the files and the download list, in the folder you chose or the app's own. Each
  user only sees their own.

Removing a server or user deletes the token from the credential store, and the app asks whether
to delete that user's downloads too. Uninstalling does not automatically delete `config.json` or
the downloads.

### Third-party data

Your library's content (titles, covers, cast) comes from your server, which may in turn fetch it
from metadata services. That is configured in Jellyfin, not in Velum.

### Changes

Changes to this policy are recorded in the repository history. Questions or requests:
[GitHub issues](https://github.com/lottikg/velumapp/issues).
