const camera = document.getElementById("camera");
const canvas = document.getElementById("analysisCanvas");
const captionBox = document.getElementById("captionBox");
const teleprompterBox = document.getElementById("teleprompterBox");
const serverStatus = document.getElementById("serverStatus");
const brightnessChip = document.getElementById("brightnessChip");
const motionChip = document.getElementById("motionChip");
const timeChip = document.getElementById("timeChip");
const transcriptOutput = document.getElementById("transcriptOutput");
const teleprompterInput = document.getElementById("teleprompterInput");
const navInput = document.getElementById("navInput");
const translateInput = document.getElementById("translateInput");
const navText = document.getElementById("navText");
const translateText = document.getElementById("translateText");
const noteTitleInput = document.getElementById("noteTitleInput");
const captureList = document.getElementById("captureList");
const noteList = document.getElementById("noteList");

const startCameraBtn = document.getElementById("startCameraBtn");
const toggleMicBtn = document.getElementById("toggleMicBtn");
const captureBtn = document.getElementById("captureBtn");
const saveNoteBtn = document.getElementById("saveNoteBtn");
const loadFilesBtn = document.getElementById("loadFilesBtn");

let mediaStream = null;
let recognition = null;
let recognizing = false;
let lastFrame = null;
let scrollIndex = 0;

function setCaption(text) {
  captionBox.textContent = text || "语音转写待启动";
}

async function fetchJson(url, options = {}) {
  const res = await fetch(url, options);
  if (!res.ok) {
    throw new Error(`${res.status} ${res.statusText}`);
  }
  return res.json();
}

async function updateServerStatus() {
  try {
    const data = await fetchJson("/api/status");
    serverStatus.textContent = "online";
    serverStatus.style.color = "#7cffb2";
    serverStatus.style.borderColor = "rgba(124,255,178,0.35)";
    renderFiles(captureList, data.captures, "data/captures");
    renderFiles(noteList, data.notes, "data/notes");
  } catch (err) {
    serverStatus.textContent = "offline";
    serverStatus.style.color = "#ff8d8d";
    serverStatus.style.borderColor = "rgba(255,141,141,0.35)";
  }
}

function renderFiles(node, files, basePath) {
  node.innerHTML = "";
  if (!files.length) {
    const li = document.createElement("li");
    li.textContent = "暂无文件";
    node.appendChild(li);
    return;
  }
  files.slice(0, 12).forEach((name) => {
    const li = document.createElement("li");
    const link = document.createElement("a");
    link.href = `/${basePath}/${name}`;
    link.textContent = name;
    link.target = "_blank";
    link.rel = "noreferrer";
    link.style.color = "#ecf7ff";
    li.appendChild(link);
    node.appendChild(li);
  });
}

async function startCamera() {
  if (mediaStream) {
    return;
  }
  mediaStream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: "environment" },
    audio: false,
  });
  camera.srcObject = mediaStream;
  await camera.play();
  startAnalysisLoop();
}

function frameStats(imageData) {
  const data = imageData.data;
  let sum = 0;
  let diff = 0;
  for (let i = 0; i < data.length; i += 4) {
    const gray = (data[i] + data[i + 1] + data[i + 2]) / 3;
    sum += gray;
    if (lastFrame) {
      diff += Math.abs(gray - lastFrame[i / 4]);
    }
  }
  const pixels = data.length / 4;
  const avg = sum / pixels;
  const motion = lastFrame ? diff / pixels : 0;
  lastFrame = new Float32Array(pixels);
  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    lastFrame[p] = (data[i] + data[i + 1] + data[i + 2]) / 3;
  }
  return { avg, motion };
}

function brightnessLabel(avg) {
  if (avg < 65) return "Light Low";
  if (avg < 140) return "Light Mid";
  return "Light High";
}

function motionLabel(motion) {
  if (motion < 4) return "Motion Stable";
  if (motion < 12) return "Motion Mild";
  return "Motion Active";
}

function startAnalysisLoop() {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });

  function tick() {
    if (camera.readyState >= 2) {
      canvas.width = 240;
      canvas.height = 180;
      ctx.drawImage(camera, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const { avg, motion } = frameStats(imageData);
      brightnessChip.textContent = brightnessLabel(avg);
      motionChip.textContent = motionLabel(motion);
    }
    requestAnimationFrame(tick);
  }

  tick();
}

function initSpeechRecognition() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    setCaption("当前浏览器不支持语音转写");
    toggleMicBtn.disabled = true;
    return;
  }
  recognition = new SpeechRecognition();
  recognition.lang = "zh-CN";
  recognition.continuous = true;
  recognition.interimResults = true;

  recognition.onresult = (event) => {
    let interim = "";
    let finalText = "";
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const result = event.results[i];
      const text = result[0].transcript.trim();
      if (result.isFinal) {
        finalText += text + "\n";
        handleVoiceCommand(text);
      } else {
        interim += text;
      }
    }

    const transcript = [transcriptOutput.value.trim(), finalText.trim()].filter(Boolean).join("\n");
    if (finalText.trim()) {
      transcriptOutput.value = transcript + "\n";
      transcriptOutput.scrollTop = transcriptOutput.scrollHeight;
    }
    setCaption(interim || finalText.trim() || "监听中...");
  };

  recognition.onerror = (event) => {
    setCaption(`语音错误: ${event.error}`);
  };

  recognition.onend = () => {
    if (recognizing) {
      recognition.start();
    }
  };
}

function handleVoiceCommand(text) {
  const lower = text.toLowerCase();
  if (lower.includes("拍照")) {
    saveCapture();
    return;
  }
  if (lower.includes("保存笔记")) {
    saveNote();
    return;
  }
  if (lower.includes("导航到")) {
    const destination = text.split("导航到")[1]?.trim();
    if (destination) {
      navInput.value = destination;
      navText.textContent = destination;
    }
  }
}

function toggleMic() {
  if (!recognition) {
    return;
  }
  recognizing = !recognizing;
  toggleMicBtn.textContent = recognizing ? "停止转写" : "启动转写";
  if (recognizing) {
    recognition.start();
    setCaption("开始语音转写");
  } else {
    recognition.stop();
    setCaption("语音转写已停止");
  }
}

async function saveCapture() {
  if (!camera.videoWidth || !camera.videoHeight) {
    setCaption("摄像头未就绪");
    return;
  }
  const shot = document.createElement("canvas");
  shot.width = camera.videoWidth;
  shot.height = camera.videoHeight;
  shot.getContext("2d").drawImage(camera, 0, 0);
  const image = shot.toDataURL("image/png");
  const label = navInput.value || "capture";
  const data = await fetchJson("/api/capture", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image, label }),
  });
  setCaption(`拍照已保存: ${data.file}`);
  updateServerStatus();
}

async function saveNote() {
  const note = [
    `时间: ${new Date().toLocaleString()}`,
    `导航: ${navInput.value}`,
    `短语板: ${translateInput.value}`,
    "",
    transcriptOutput.value.trim(),
  ].join("\n");

  const data = await fetchJson("/api/note", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ note, title: noteTitleInput.value || "field-session" }),
  });
  setCaption(`笔记已保存: ${data.file}`);
  updateServerStatus();
}

function tickClock() {
  const now = new Date();
  timeChip.textContent = now.toLocaleTimeString();
}

function tickTeleprompter() {
  const words = teleprompterInput.value.trim().split(/\s+/).filter(Boolean);
  if (!words.length) {
    teleprompterBox.textContent = "提词器待机";
    return;
  }

  const chunkSize = 14;
  const chunks = [];
  for (let i = 0; i < words.length; i += chunkSize) {
    chunks.push(words.slice(i, i + chunkSize).join(" "));
  }
  teleprompterBox.textContent = chunks[scrollIndex % chunks.length];
  scrollIndex += 1;
}

function wireInputs() {
  teleprompterInput.addEventListener("input", () => {
    scrollIndex = 0;
    tickTeleprompter();
  });
  navInput.addEventListener("input", () => {
    navText.textContent = navInput.value || "未设置目的地";
  });
  translateInput.addEventListener("input", () => {
    translateText.textContent = translateInput.value || "短语板为空";
  });
}

startCameraBtn.addEventListener("click", async () => {
  try {
    await startCamera();
    setCaption("摄像头已启动");
  } catch (err) {
    setCaption(`摄像头启动失败: ${err.message}`);
  }
});

toggleMicBtn.addEventListener("click", toggleMic);
captureBtn.addEventListener("click", saveCapture);
saveNoteBtn.addEventListener("click", saveNote);
loadFilesBtn.addEventListener("click", updateServerStatus);

initSpeechRecognition();
wireInputs();
tickClock();
tickTeleprompter();
navText.textContent = navInput.value;
translateText.textContent = translateInput.value;
updateServerStatus();

setInterval(tickClock, 1000);
setInterval(tickTeleprompter, 2600);
