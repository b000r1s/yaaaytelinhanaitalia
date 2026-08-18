/**
 * Tela a Dois — cliente
 *
 * Usa o padrão "perfect negotiation" do WebRTC para permitir que qualquer
 * um dos dois lados comece ou pare de compartilhar a tela a qualquer
 * momento, sem os dois lados tentarem negociar ao mesmo tempo e travarem
 * a conexão (o famoso "glare").
 */

// ---------- elementos da página ----------
const setupScreen = document.getElementById('setupScreen');
const callScreen = document.getElementById('callScreen');
const createBtn = document.getElementById('createBtn');
const linkBox = document.getElementById('linkBox');
const linkInput = document.getElementById('linkInput');
const copyBtn = document.getElementById('copyBtn');

const statusEl = document.getElementById('status');
const qualitySelect = document.getElementById('qualitySelect');
const startBtn = document.getElementById('startShareBtn');
const stopBtn = document.getElementById('stopShareBtn');
const localVideo = document.getElementById('localVideo');
const remoteVideo = document.getElementById('remoteVideo');
const localLiveTag = document.getElementById('localLiveTag');
const remoteLiveTag = document.getElementById('remoteLiveTag');
const localEmptyHint = document.getElementById('localEmptyHint');
const remoteEmptyHint = document.getElementById('remoteEmptyHint');

// ---------- estado ----------
let ws;
let pc;
let polite = false;
let makingOffer = false;
let ignoreOffer = false;
let localStream = null;
let roomId = null;

const QUALITY = {
  low:    { width: 1280, height: 720,  frameRate: 15, bitrate: 1_500_000 },
  medium: { width: 1920, height: 1080, frameRate: 30, bitrate: 4_000_000 },
  high:   { width: 1920, height: 1080, frameRate: 60, bitrate: 8_000_000 },
  ultra:  { width: 3840, height: 2160, frameRate: 30, bitrate: 12_000_000 },
};

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

// ---------- utilidades ----------

function setStatus(text) {
  statusEl.textContent = text;
}

function genRoomId() {
  return (
    Math.random().toString(36).slice(2, 8) +
    Math.random().toString(36).slice(2, 8)
  );
}

function getRoomFromUrl() {
  return new URLSearchParams(location.search).get('room');
}

// ---------- tela inicial: criar sala ----------

createBtn.addEventListener('click', () => {
  roomId = genRoomId();
  const url = `${location.origin}${location.pathname}?room=${roomId}`;
  linkInput.value = url;
  linkBox.classList.remove('hidden');
  history.replaceState(null, '', `?room=${roomId}`);
  enterCall();
});

copyBtn.addEventListener('click', async () => {
  linkInput.select();
  try {
    await navigator.clipboard.writeText(linkInput.value);
  } catch {
    document.execCommand('copy');
  }
  copyBtn.textContent = 'Copiado!';
  setTimeout(() => (copyBtn.textContent = 'Copiar'), 1500);
});

window.addEventListener('load', () => {
  const existingRoom = getRoomFromUrl();
  if (existingRoom) {
    roomId = existingRoom;
    enterCall();
  }
});

function enterCall() {
  setupScreen.classList.add('hidden');
  callScreen.classList.remove('hidden');
  setStatus('conectando ao servidor…');
  connectWS();
}

// ---------- WebSocket (sinalização) ----------

function connectWS() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${proto}://${location.host}`);

  ws.addEventListener('open', () => {
    ws.send(JSON.stringify({ type: 'join', room: roomId }));
  });

  ws.addEventListener('message', async (event) => {
    const msg = JSON.parse(event.data);

    switch (msg.type) {
      case 'joined':
        polite = msg.polite;
        setStatus('sala pronta — aguardando seu amigo…');
        setupPeerConnection();
        break;

      case 'peer-joined':
        setStatus('conectado — vocês já podem compartilhar a tela');
        break;

      case 'peer-left':
        setStatus('seu amigo saiu da chamada');
        remoteVideo.srcObject = null;
        remoteEmptyHint.classList.remove('hidden');
        remoteLiveTag.classList.add('hidden');
        break;

      case 'room-full':
        alert(
          'Essa sala já tem duas pessoas. Crie uma nova sala e mande um link novo para o seu amigo.'
        );
        break;

      case 'offer':
      case 'answer':
        await handleRemoteDescription(msg);
        break;

      case 'ice-candidate':
        try {
          if (msg.candidate) await pc.addIceCandidate(msg.candidate);
        } catch (err) {
          if (!ignoreOffer) console.error('Erro ao adicionar ICE candidate:', err);
        }
        break;
    }
  });

  ws.addEventListener('close', () => {
    setStatus('conexão com o servidor perdida — recarregue a página');
  });

  ws.addEventListener('error', () => {
    setStatus('erro de conexão com o servidor');
  });
}

// ---------- WebRTC (perfect negotiation) ----------

function setupPeerConnection() {
  pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

  pc.onicecandidate = ({ candidate }) => {
    if (candidate) {
      ws.send(JSON.stringify({ type: 'ice-candidate', candidate }));
    }
  };

  pc.ontrack = (event) => {
    remoteVideo.srcObject = event.streams[0];
    remoteEmptyHint.classList.add('hidden');
    remoteLiveTag.classList.remove('hidden');

    // se a pessoa do outro lado parar de compartilhar, a track dispara "ended"
    event.track.addEventListener('ended', () => {
      remoteEmptyHint.classList.remove('hidden');
      remoteLiveTag.classList.add('hidden');
    });
  };

  pc.onnegotiationneeded = async () => {
    try {
      makingOffer = true;
      await pc.setLocalDescription();
      ws.send(JSON.stringify({ type: 'offer', description: pc.localDescription }));
    } catch (err) {
      console.error('Erro na negociação:', err);
    } finally {
      makingOffer = false;
    }
  };

  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'connected') {
      setStatus('chamada conectada');
    } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
      setStatus('conexão instável — tente recarregar a página');
    }
  };
}

async function handleRemoteDescription(msg) {
  const description = msg.description;
  const offerCollision =
    description.type === 'offer' && (makingOffer || pc.signalingState !== 'stable');

  ignoreOffer = !polite && offerCollision;
  if (ignoreOffer) return;

  await pc.setRemoteDescription(description);

  if (description.type === 'offer') {
    await pc.setLocalDescription();
    ws.send(JSON.stringify({ type: 'answer', description: pc.localDescription }));
  }
}

// ---------- compartilhamento de tela ----------

startBtn.addEventListener('click', startShare);
stopBtn.addEventListener('click', stopShare);

async function startShare() {
  if (!pc) {
    alert('Ainda conectando à sala, espere um segundo e tente de novo.');
    return;
  }

  const q = QUALITY[qualitySelect.value];

  try {
    localStream = await navigator.mediaDevices.getDisplayMedia({
      video: {
        width: { ideal: q.width },
        height: { ideal: q.height },
        frameRate: { ideal: q.frameRate },
      },
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
  } catch (err) {
    // usuário cancelou a seleção de tela, ou o navegador bloqueou
    console.warn('Compartilhamento cancelado:', err);
    return;
  }

  localVideo.srcObject = localStream;
  localEmptyHint.classList.add('hidden');
  localLiveTag.classList.remove('hidden');
  startBtn.disabled = true;
  stopBtn.disabled = false;
  qualitySelect.disabled = true;

  for (const track of localStream.getTracks()) {
    const sender = pc.addTrack(track, localStream);

    if (track.kind === 'video') {
      const params = sender.getParameters();
      if (!params.encodings) params.encodings = [{}];
      params.encodings[0].maxBitrate = q.bitrate;
      params.encodings[0].maxFramerate = q.frameRate;
      try {
        await sender.setParameters(params);
      } catch (err) {
        console.warn('Não foi possível ajustar o bitrate:', err);
      }
    }

    // se o usuário clicar em "Parar de compartilhar" na barra do navegador
    track.addEventListener('ended', () => stopShare());
  }
}

function stopShare() {
  if (!localStream) return;

  localStream.getTracks().forEach((track) => {
    track.stop();
    const sender = pc.getSenders().find((s) => s.track === track);
    if (sender) pc.removeTrack(sender);
  });

  localStream = null;
  localVideo.srcObject = null;
  localEmptyHint.classList.remove('hidden');
  localLiveTag.classList.add('hidden');
  startBtn.disabled = false;
  stopBtn.disabled = true;
  qualitySelect.disabled = false;
}
