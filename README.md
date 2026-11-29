# Medal para Ulanzi Studio

Plugin para o **Ulanzi Studio** (Ulanzi Deck D200 e compatíveis) que controla o **Medal.tv** e mostra o estado ao vivo nos botões: REC piscando com o tempo de gravação, pronto, sem jogo, offline.

## Botões

| Botão | O que faz | Estados |
|---|---|---|
| **Clip** | Salva um clip dos últimos momentos (duração configurável) | pronto · salvando… · ✓ salvo · ✗ motivo do erro · apagado sem jogo |
| **Gravação longa** | Inicia/para a gravação longa | GRAVAR · **REC piscando + timer** |
| **Marcador** | Marca um momento na gravação longa | aceso só enquanto grava |
| **Print** | Tira um screenshot do jogo | pronto · ✓ · ✗ |
| **Status** | Mostra o estado do Medal e o jogo atual | PRONTO · GRAVANDO · SEM JOGO · OFFLINE |
| **Abrir Medal** | Abre o Medal / traz para frente | — |

## Requisitos

- Windows 10/11
- Medal desktop instalado e aberto
- Ulanzi Studio 2.1.4 ou mais novo

## Instalação

1. Baixe este repositório (botão **Code → Download ZIP**) ou clone.
2. Copie a pasta `com.ulanzi.medal.ulanziPlugin` para:
   ```
   %APPDATA%\Ulanzi\UlanziDeck\Plugins\
   ```
   (se baixou o ZIP, a pasta precisa ter exatamente esse nome)
3. Feche o Ulanzi Studio pela bandeja do Windows e abra de novo.
4. Arraste os botões da categoria **Medal** para o seu deck.

## Como funciona

O app desktop do Medal abre um servidor local para controladores em `ws://127.0.0.1:12680` (JSON-RPC 2.0), o mesmo usado pelo plugin oficial do Medal para Stream Deck. O plugin conecta nele, recebe notificações de status sempre que algo muda (gravação ligada, jogo detectado, etc.) e envia os comandos de clip, print, gravação e marcador.

Observações:
- O Medal aceita **um controlador por vez**. Se o app do Stream Deck com o plugin do Medal estiver aberto, os dois vão disputar a conexão.
- Se os botões ficarem em **MEDAL OFFLINE** com o Medal aberto, veja o arquivo `medal-plugin.log` dentro da pasta do plugin.

## Desenvolvimento

- `plugin/app.js` — serviço principal (eventos do Ulanzi e desenho dos botões)
- `plugin/medal.js` — cliente do servidor do Medal
- `plugin/icons.js` — ícones gerados em SVG
- `property-inspector/` — tela de configuração do Clip

Teste sem o Medal nem o Ulanzi reais (precisa de Node.js):
```
node dev/mock.mjs
```
Sobe um Medal e um Ulanzi falsos em outras portas, aperta todos os botões e salva os SVGs de cada etapa em `dev/shots/`.

Depois de mudar o código, reinicie o Ulanzi Studio para carregar a nova versão.

## Créditos

- `plugin/ulanzi-api/` e `libs/` são cópias do [UlanziDeck Plugin SDK](https://github.com/UlanziTechnology/UlanziDeckPlugin-SDK), licenciado sob Apache 2.0 (licença incluída nessas pastas).
- [ws](https://github.com/websockets/ws) (MIT).

Projeto não oficial, sem vínculo com Medal ou Ulanzi.
