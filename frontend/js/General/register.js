const SUPABASE_URL =
  "https://dfjxxxlsbiadfecuihkp.supabase.co";

const SUPABASE_KEY =
  "sb_publishable_SESD11pG9VTeZNtf9jKevw_MdjUpG9K";

const { createClient } = supabase;

const client = createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

console.log("Supabase Client:", client);

// Toggle password visibility without affecting registration.
const passwordInput = document.getElementById("password");
const passwordToggle = document.getElementById("togglePassword");

passwordToggle.addEventListener("click", function () {
  const isPasswordHidden = passwordInput.type === "password";
  passwordInput.type = isPasswordHidden ? "text" : "password";
  passwordToggle.textContent = isPasswordHidden ? "Hide" : "Show";
  passwordToggle.setAttribute("aria-label", isPasswordHidden ? "Hide password" : "Show password");
  passwordToggle.setAttribute("aria-pressed", String(isPasswordHidden));
});

const privacyConsent = document.getElementById("privacyConsent");
const privacyConsentError = document.getElementById("privacyConsentError");
const privacyNotice = document.getElementById("privacyNotice");
const privacySummaryLink = document.getElementById("privacySummaryLink");
const privacyFooterLink = document.getElementById("privacyFooterLink");

function openPrivacyNotice(event) {
  event.preventDefault();
  privacyNotice.showModal();
}

privacySummaryLink.addEventListener("click", openPrivacyNotice);
privacyFooterLink.addEventListener("click", openPrivacyNotice);
document.getElementById("closePrivacyNotice").addEventListener("click", function () {
  privacyNotice.close();
});
document.getElementById("dismissPrivacyNotice").addEventListener("click", function () {
  privacyNotice.close();
});
privacyNotice.addEventListener("click", function (event) {
  if (event.target === privacyNotice) {
    privacyNotice.close();
  }
});

privacyConsent.addEventListener("invalid", function () {
  privacyConsentError.hidden = false;
  privacyConsent.setAttribute("aria-invalid", "true");
});
privacyConsent.addEventListener("change", function () {
  if (privacyConsent.checked) {
    privacyConsentError.hidden = true;
    privacyConsent.removeAttribute("aria-invalid");
  }
});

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
let selfieBlob = null;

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

  canvas.toBlob(function (blob) {
    if (!blob) {
      cameraStatus.textContent = "Could not capture the photo. Please try again.";
      return;
    }
    selfieBlob = blob;
    selfieTaken = true;
    selfiePreview.src = URL.createObjectURL(blob);
    selfiePreview.style.display = "block";
    video.style.display = "none";
    captureBtn.style.display = "none";
    retakeBtn.style.display = "inline-block";
    cameraStatus.textContent = "Selfie captured successfully.";
    stopCamera();
  }, "image/jpeg", 0.9);
});

retakeBtn.addEventListener("click", function () {
  selfieTaken = false;
  selfieBlob = null;
  startCamera();
});

window.addEventListener("pagehide", stopCamera);

// Require valid ID and selfie before submitting
document.getElementById("registerForm").addEventListener("submit", async function (e) {
  e.preventDefault();
  if (!privacyConsent.checked) {
    privacyConsentError.hidden = false;
    privacyConsent.setAttribute("aria-invalid", "true");
    privacyConsent.focus();
    return;
  }

  const registerButton = this.querySelector('button[type="submit"]');
  if (registerButton.disabled) {
    return;
  }
  registerButton.disabled = true;

  try {
    if (!validIdInput.files || validIdInput.files.length === 0) {
      alert("Please attach a photo of your Valid ID before registering.");
      return;
    }

    if (!selfieTaken || !selfieBlob) {
      alert("Please take a live selfie photo before registering.");
      return;
    }

    const email =
      document.getElementById("email").value;

    const password =
      document.getElementById("password").value;

    const { data, error } =
      await client.auth.signUp({
        email,
        password
      });
    if (error) {
      console.error(error);
      alert(error.message);
      return;
    }

    console.log("SIGNUP DATA FULL:", JSON.stringify(data, null, 2));
    console.log("USER CREATED:", data.user);

    const userId = data.user.id;
    const idFile = validIdInput.files[0];
    const extension = idFile.name.includes(".")
      ? idFile.name.split(".").pop().toLowerCase()
      : "";
    const safeExtension = /^[a-z0-9]{1,10}$/.test(extension) ? extension : "jpg";
    const idFileName = `${userId}-id-${Date.now()}.${safeExtension}`;

    const { data: uploadData, error: uploadError } =
      await client.storage
        .from("resident-ids")
        .upload(
          idFileName,
          idFile
        );

    console.log("ID UPLOAD DATA:", uploadData);
    console.log("ID UPLOAD ERROR:", uploadError);

    if (uploadError) {
      alert(uploadError.message);
      return;
    }

    const selfieFileName = `${userId}-selfie-${Date.now()}.jpg`;

    const { data: selfieData, error: selfieError } =
      await client.storage
        .from("resident-live-photos")
        .upload(selfieFileName, selfieBlob, { contentType: "image/jpeg" });

    console.log("SELFIE UPLOAD DATA:", selfieData);
    console.log("SELFIE UPLOAD ERROR:", selfieError);

    if (selfieError) {
      alert(selfieError.message);
      return;
    }
    const { error: profileError } =
      await client
        .from("profiles")
        .insert([
          {
            id: userId,
            role: "resident",
            account_status: "pending",
            is_active: true
          }
        ]);

    console.log("USER ID:", userId);
    if (profileError) {
      console.error("PROFILE ERROR FULL:", profileError);
      alert(profileError.message);
      return;
    }
    const fullName =
      document.getElementById("fullname").value;

    const address =
      document.getElementById("address").value;

    const { error: residentError } =
      await client
        .from("resident_profiles")
        .insert([
          {
            id: userId,
            full_name: fullName,
            barangay_address: address,
            id_photo_url: idFileName,
            live_photo_url: selfieFileName
          }
        ]);

    if (residentError) {
      console.error("RESIDENT ERROR FULL:", residentError);
      alert(residentError.message);
      return;
    }

    alert(
      "Registration submitted successfully. Please wait for admin approval."
    );
    window.location.href = "login.html";
  } finally {
    registerButton.disabled = false;
  }
});