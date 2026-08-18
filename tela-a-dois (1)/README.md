# Tela a Dois 🖥️

Site simples para compartilhar a tela, em alta qualidade, só entre você e
um amigo. Usa WebRTC (peer-to-peer) — o vídeo da sua tela vai direto do
seu navegador para o do seu amigo, sem passar pelo servidor. O servidor
só serve para os dois se "apresentarem" no início (isso se chama
"sinalização").

Cada sala aceita no máximo **2 pessoas**.

## Como rodar na sua máquina (teste local)

Pré-requisito: [Node.js](https://nodejs.org) instalado (versão 18+).

```bash
npm install
npm start
```

Abra `http://localhost:3000` no navegador. Isso já funciona para testar
com duas abas no mesmo computador. Mas para usar com seu amigo em outra
casa/rede, você precisa colocar o site na internet (veja abaixo).

## Como usar

1. Uma pessoa clica em **"Criar sala"** e copia o link gerado.
2. Manda esse link pelo WhatsApp/Telegram/etc. para o amigo.
3. O amigo abre o link — os dois já ficam conectados.
4. Cada um pode clicar em **"Compartilhar minha tela"** quando quiser
   (os dois podem compartilhar ao mesmo tempo, cada um vê a tela do
   outro no quadro correspondente).
5. Dá para trocar a **qualidade** (720p a 4K) antes de começar a
   compartilhar.

⚠️ O compartilhamento de tela (`getDisplayMedia`) só funciona em
**contexto seguro**: `https://` ou `localhost`. Isso é uma exigência do
navegador, não uma limitação do código.

## Colocar no ar de graça (para usar com seu amigo de verdade)

A forma mais simples é usar um serviço que já roda apps Node.js com
HTTPS de graça. Duas opções boas:

### Opção 1 — Render.com
1. Crie uma conta em [render.com](https://render.com).
2. Suba esta pasta para um repositório no GitHub.
3. No Render, clique em **New → Web Service**, conecte o repositório.
4. Build command: `npm install` — Start command: `npm start`.
5. Espere o deploy terminar — você recebe uma URL tipo
   `https://tela-a-dois.onrender.com`, já com HTTPS.

### Opção 2 — Railway.app
1. Crie uma conta em [railway.app](https://railway.app).
2. **New Project → Deploy from GitHub repo**, selecione o repositório.
3. Railway detecta o `package.json` sozinho e já sobe com HTTPS.

Depois disso, é só acessar a URL pública, clicar em "Criar sala" e
mandar o link — funciona de qualquer rede, qualquer lugar.

## Sobre redes muito restritas (empresas, universidades, VPNs pesadas)

Este projeto usa apenas servidores STUN públicos do Google para ajudar
os dois navegadores a se encontrarem. Isso funciona na grande maioria
das redes domésticas. Se um dos dois estiver numa rede corporativa com
firewall muito restrito, pode ser necessário um servidor **TURN**
(retransmite o vídeo quando a conexão direta não é possível). Não é
necessário para o uso comum entre duas pessoas em casa, mas se precisar
no futuro, serviços como [Metered.ca](https://www.metered.ca/tools/openrelay/)
oferecem TURN gratuito para adicionar à lista `ICE_SERVERS` em
`public/client.js`.

## Estrutura dos arquivos

```
tela-a-dois/
├── package.json      # dependências (express, ws)
├── server.js          # servidor: arquivos estáticos + sinalização WebSocket
└── public/
    ├── index.html      # interface
    ├── style.css        # visual (tema "sala de transmissão")
    └── client.js         # lógica WebRTC (câmera/tela, negociação, qualidade)
```
