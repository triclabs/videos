# Tric Labs Videos

Um app de TV que mostra só os vídeos dos canais do YouTube que você escolhe.
O app roda em TVs Samsung com Tizen. Ele também abre em qualquer navegador.

Site: https://triclabs.github.io/videos/

## Como funciona

- `site/` tem a página do app: `index.html`, `app.js`, `app.css` e `logo.svg`.
- `site/canais.json` tem a lista de canais e de playlists.
- `site/build.py` gera o site estático. Ele lê os vídeos mais recentes de cada canal e grava `videos.json`.
- `.github/workflows/pages.yml` executa o `build.py` duas vezes por hora e publica o site no GitHub Pages.
- `tizen/` tem o pacote da TV. O pacote é uma casca pequena que abre o site.

O app procura uma versão nova e uma lista nova a cada 10 minutos, na tela inicial. Ele não interrompe um vídeo.

A lista de vídeos atualiza sozinha. A fonte pública do YouTube entrega os 15 vídeos longos mais recentes de cada canal.

## Adicionar ou remover um canal

Edite `site/canais.json`. Cada canal tem um nome e o identificador do canal, que começa com `UC`.

```json
{ "name": "Manual do Mundo", "id": "UCKHhA5hN2UohhFDfNXB_cvQ" }
```

Uma playlist usa o campo `playlist` com o identificador que começa com `PL`. O app mostra até 100 vídeos da playlist, na sequência da playlist.

```json
{ "name": "Desenhos Bíblicos", "playlist": "PLQaV4mnfs0_CPHGWchSQGamhcPkjpUYrZ" }
```

Depois do envio para a branch `main`, o site novo fica pronto em poucos minutos. A TV não precisa de uma instalação nova.

## Controle remoto

| Tecla | Na tela inicial | Durante o vídeo |
|---|---|---|
| Setas | Movem o foco | Esquerda e direita voltam e avançam o vídeo |
| OK | Abre o vídeo | Pausa e mostra os controles |
| Voltar | Sem efeito | Fecha o vídeo |

Cada toque em esquerda ou direita move o vídeo 10 segundos. Toques rápidos em sequência movem 30 e depois 60 segundos.

Os controles têm duas partes. A barra mostra o tempo atual e o tempo total, e as setas esquerda e direita movem o vídeo nela.
Abaixo da barra ficam quatro botões: Continuar, Do começo, Legenda e Tela inicial. A seta para baixo leva o foco aos botões.
As legendas ficam desligadas até alguém ligar pelo botão. A TV guarda essa escolha.

## Celular e computador

O site também funciona em um celular, em https://triclabs.github.io/videos/. Em uma tela estreita, o layout muda:
os canais ficam em uma faixa no alto, e as listas rolam com o dedo.

- Um toque em um vídeo abre o vídeo.
- Um toque no vídeo mostra os controles.
- Um toque na barra de progresso move o vídeo para aquele ponto.
- Um toque na parte vazia dos controles continua o vídeo.

Em um celular, o navegador pode recusar um vídeo que começa com som. Neste caso, o vídeo começa sem som, e um botão ativa o som.

## Anúncios e YouTube Premium

O app não remove os anúncios do YouTube. Uma conta YouTube Premium não vê anúncios, se o player reconhecer o login.

A tela inicial tem o botão **Conta YouTube** no canto superior direito. A seta para cima, na primeira fileira, leva o foco ao botão.
O botão abre uma tela com os botões de login e de saída.
O botão mostra **Entrar no YouTube** sem login e **Conta conectada** com login. A verificação detecta o login do Google, e não o plano Premium.
O botão **Entrar no YouTube** abre a página de login do Google dentro do app. O botão **Sair da conta** remove o login.
Depois do login, o Google mostra uma página preta com um único vídeo. O Google não permite a volta automática para o app.
Feche o app com o botão Voltar segurado e abra de novo.

O teste em uma TV Samsung de 2019 confirmou o login dentro do app: o botão passou a mostrar **Conta conectada**.
Depois do login com uma conta Premium, os vídeos tocaram sem anúncios nessa TV.

Depois do login, o histórico do YouTube da conta inclui os vídeos que o app toca.

## Rodar no computador

```bash
python3 site/server.py 8765
```

Abra `http://localhost:8765`. Com `?debug` no endereço, a página mostra o diagnóstico na tela.

## Usar na TV

Existem duas formas. Comece pela primeira.

### Forma 1: pelo navegador da TV

Esta forma funciona em qualquer TV com navegador. Ela não exige um computador.

1. Abra o navegador da TV. Na Samsung, o nome do app é **Internet**.
2. Digite o endereço `triclabs.github.io/videos`.
3. Salve a página nos favoritos.

A página não vira um ícone na tela inicial da TV. Para ter o ícone e a tela cheia, use a forma 2.

### Forma 2: instalar o app em uma TV Samsung

Esta forma serve para TVs Samsung com Tizen. Você precisa de um computador na mesma rede da TV.
Os comandos abaixo são para macOS e Linux. No Windows, os caminhos das ferramentas são diferentes.

O teste desta instalação ocorreu em uma TV de 2019 (Tizen 5.0), com um Mac.
Uma TV mais nova pode exigir um certificado da Samsung. Veja a seção de problemas.

#### Passo 1: ative o modo desenvolvedor na TV

1. Descubra o IP do computador. No macOS, o comando é `ipconfig getifaddr en0`.
2. Na TV, abra a tela **Apps**.
3. Digite `12345` no controle. Em um controle sem números, aperte o botão **123** e escolha os números na tela.
4. Mude **Developer mode** para **On**.
5. No campo **Host PC IP**, informe o IP do computador.
6. Escolha **OK**.
7. Reinicie a TV: segure o botão de ligar até o logo da Samsung aparecer.

Se a TV pedir um PIN, o PIN padrão é `0000`.

#### Passo 2: instale o Tizen Studio no computador

1. Abra https://download.tizen.org/sdk/Installer/tizen-studio_6.1/
2. Baixe o arquivo `web-cli` do seu sistema. O arquivo tem cerca de 280 MB.
3. Execute o instalador. Ele pede o aceite da licença do Tizen Studio.

```bash
chmod +x web-cli_Tizen_Studio_6.1_macos-64.bin
```

```bash
./web-cli_Tizen_Studio_6.1_macos-64.bin --accept-license ~/tizen-studio
```

Depois da instalação, as duas ferramentas ficam nestes caminhos:

- `~/tizen-studio/tools/sdb`
- `~/tizen-studio/tools/ide/bin/tizen`

#### Passo 3: crie um certificado

O certificado assina o pacote do app. Troque `SENHA` por uma senha sua.

```bash
~/tizen-studio/tools/ide/bin/tizen certificate -a TricLabs -p SENHA -c BR -n "Tric Labs Videos" -f triclabs
```

```bash
~/tizen-studio/tools/ide/bin/tizen security-profiles add -n TricLabs -a ~/tizen-studio-data/keystore/author/triclabs.p12 -p SENHA
```

#### Passo 4: gere o pacote

Baixe este repositório e entre na pasta dele. Depois gere o pacote:

```bash
~/tizen-studio/tools/ide/bin/tizen package -t wgt -s TricLabs -- tizen
```

O comando cria o arquivo `tizen/Tric Labs Videos.wgt`. A instalação falha com espaços no nome do arquivo. Mude o nome:

```bash
mv "tizen/Tric Labs Videos.wgt" tizen/TricLabsVideos.wgt
```

#### Passo 5: instale na TV

Troque `IP_DA_TV` pelo IP da TV. A TV mostra o IP em **Configurações > Geral > Rede > Status da rede**.

```bash
~/tizen-studio/tools/sdb connect IP_DA_TV:26101
```

```bash
~/tizen-studio/tools/ide/bin/tizen install -n TricLabsVideos.wgt -s IP_DA_TV:26101 -- tizen
```

```bash
~/tizen-studio/tools/ide/bin/tizen run -p TricLabsTv.Videos -s IP_DA_TV:26101
```

O app abre na TV e o ícone **Tric Labs Videos** aparece na tela Apps.

Depois da instalação, a TV não precisa mais do computador. O app abre o site direto da internet,
e as mudanças do site chegam à TV sem uma instalação nova.

#### Problemas comuns

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| `failed to connect` no `sdb connect` | O IP do computador não está salvo na TV, ou a TV não reiniciou | Repita o passo 1 e reinicie a TV |
| `sdb` conectava e parou | A ferramenta perdeu a conexão | Execute `sdb kill-server` e conecte de novo |
| `Failed to install` sem explicação | O nome do arquivo `.wgt` tem espaços ou acentos | Mude o nome do arquivo |
| `Failed to install` com erro de certificado | A TV exige um certificado da Samsung | Instale o Tizen Studio completo e crie o certificado com a sua conta Samsung, no Certificate Manager |
| O app mostra uma tela preta | A TV está sem internet | Confira a rede da TV |
| A TV abre o navegador durante um vídeo | O pacote é de uma versão antiga | Gere o pacote de novo com este repositório e reinstale |
| O app sumiu da TV | Uma atualização do sistema da TV removeu o app | Repita o passo 5 |
| Uma mudança do site não aparece | O app procura uma versão nova a cada 10 minutos | Espere na tela inicial, ou feche o app e abra de novo |

Para remover o app, abra **Apps > Configurações** na TV, escolha o app e selecione **Excluir**.

#### Outras marcas

O pacote da pasta `tizen` só serve para TVs Samsung. Em uma TV de outra marca, use a forma 1.

## Limites conhecidos

- O app da TV bloqueia scripts e estilos escritos dentro do HTML. Todo o código fica em `app.js` e `app.css`.
- O `config.xml` define a política de segurança que libera o player do YouTube.
- O GitHub desliga as tarefas agendadas depois de 60 dias sem atividade no repositório.
- O app não remove os anúncios do YouTube. Uma conta YouTube Premium com login no app remove os anúncios.
- O app instalado em modo desenvolvedor pode sumir depois de uma atualização do sistema da TV.
