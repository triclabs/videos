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

## Rodar no computador

```bash
python3 site/server.py 8765
```

Abra `http://localhost:8765`. Com `?debug` no endereço, a página mostra o diagnóstico na tela.

## Instalar na TV Samsung

1. Ative o modo desenvolvedor na TV e informe o IP do computador.
2. Instale o Tizen Studio e crie um perfil de certificado.
3. Gere o pacote e instale:

```bash
tizen package -t wgt -s PERFIL -- tizen
sdb connect IP_DA_TV:26101
tizen install -n ARQUIVO.wgt -s IP_DA_TV:26101 -- tizen
```

O nome do arquivo `.wgt` não pode ter espaços. Renomeie o arquivo antes da instalação.

## Limites conhecidos

- O app da TV bloqueia scripts e estilos escritos dentro do HTML. Todo o código fica em `app.js` e `app.css`.
- O `config.xml` define a política de segurança que libera o player do YouTube.
- O GitHub desliga as tarefas agendadas depois de 60 dias sem atividade no repositório.
