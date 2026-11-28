// Valid ID file preview
const validIdInput = document.getElementById("validId");
const idPreview = document.getElementById("idPreview");
const uploadText = document.getElementById("uploadText");
let currentIdUrl = null;

validIdInput.addEventListener("change", function () {
  const file = this.files[0];
  if (file) {
    if (currentIdUrl) {
      URL.revokeObjectURL(currentIdUrl);
    }
    currentIdUrl = URL.createObjectURL(file);
    uploadText.textContent = file.name;
    idPreview.src = currentIdUrl;
    idPreview.style.display = "block";
  }
});

// Live camera capture
const video = document.getElementById("cameraStream");
const canvas = document.getElementById("selfieCanvas");
const selfiePreview = document.getElementById("selfiePreview");
const cameraStatus = document.getElementById("cameraStatus");
const startCameraBtn = document.getElementById("startCameraBtn");
const captureBtn = document.getElementById("captureBtn");
const retakeBtn = document.getElementById("retakeBtn");

let stream = null;
let selfieTaken = false;

function stopCamera() {
  if (stream) {
    stream.getTracks().forEach(track => track.stop());
    stream = null;
  }
  video.srcObject = null;
}

async function startCamera() {
  stopCamera();
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } });
    video.srcObject = stream;
    video.style.display = "block";
    selfiePreview.style.display = "none";
    startCameraBtn.style.display = "none";
    retakeBtn.style.display = "none";
    captureBtn.style.display = "inline-block";
    cameraStatus.textContent = "Position your face in the frame and click Capture Photo.";
  } catch (err) {
    cameraStatus.textContent = "Camera access denied or unavailable. Please allow camera permissions.";
  }
}

startCameraBtn.addEventListener("click", startCamera);

captureBtn.addEventListener("click", function () {
  if (!video.videoWidth || !video.videoHeight) {
    cameraStatus.textContent = "Camera is still loading—please wait a moment and try again.";
    return;
  }

  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;

  const ctx = canvas.getContext("2d");
  ctx.save();
  // Flip canvas horizontally to match the mirrored selfie view
  ctx.translate(canvas.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  ctx.restore();

  selfiePreview.src = canvas.toDataURL("image/png");
  selfiePreview.style.display = "block";
  video.style.display = "none";
  captureBtn.style.display = "none";
  retakeBtn.style.display = "inline-block";
  cameraStatus.textContent = "Selfie captured successfully.";
  selfieTaken = true;
  stopCamera();
});

retakeBtn.addEventListener("click", function () {
  selfieTaken = false;
  startCamera();
});

window.addEventListener("pagehide", stopCamera);

// Require valid ID and selfie before submitting
document.getElementById("registerForm").addEventListener("submit", function (e) {
  if (!validIdInput.files || validIdInput.files.length === 0) {
    e.preventDefault();
    alert("Please attach a photo of your Valid ID before registering.");
    return;
  }

  if (!selfieTaken) {
    e.preventDefault();
    alert("Please take a live selfie photo before registering.");
  }
});