const thumbsDiv = document.getElementById("thumbs");
const previewImg = document.getElementById("previewImage");
const noImageMessage = document.getElementById("noImageMessage");
const statusBar = document.getElementById("statusBar");

const printButton = document.getElementById("printButton");
const autoPrintToggle = document.getElementById("autoPrintToggle");

let currentSelectedName = null;
let currentComposite = null;
let images = [];
let autoPrint = false;

// ------------------ UI RENDER ------------------
function renderThumbnails() {
  thumbsDiv.innerHTML = "";

  if (images.length === 0) {
    previewImg.style.display = "none";
    noImageMessage.style.display = "block";
    return;
  }

  images.forEach((img) => {
    const div = document.createElement("div");
    div.className = "thumb";
    if (img.name === currentSelectedName) div.classList.add("selected");

    const imageEl = document.createElement("img");
    imageEl.src = img.url;

    div.appendChild(imageEl);

    // Click to preview
    div.addEventListener("click", async () => {
      currentSelectedName = img.name;
      await showPreview(img);
      renderThumbnails();
    });

    thumbsDiv.appendChild(div);
  });
}

// ------------------ PREVIEW ------------------
async function showPreview(img) {
  if (!img) return;

  statusBar.textContent = "Generating preview…";
  currentComposite = await window.boothlyAPI.generateComposite(img.path);

  previewImg.src = currentComposite;
  previewImg.style.display = "block";
  noImageMessage.style.display = "none";

  statusBar.textContent = "Preview ready.";
}

// ------------------ RECEIVING NEW IMAGES ------------------
window.boothlyAPI.onImagesUpdated(async (newImages) => {
  images = newImages;

  if (images.length > 0) {
    currentSelectedName = images[0].name;
    await showPreview(images[0]);
  }

  renderThumbnails();
});

// ------------------ PRINT BUTTON ------------------
printButton.addEventListener("click", () => {
  if (!currentComposite) return;
  window.boothlyAPI.printImage(currentComposite);
});

// ------------------ AUTO PRINT TOGGLE ------------------
autoPrintToggle.addEventListener("click", () => {
  autoPrint = !autoPrint;

  autoPrintToggle.style.background = autoPrint ? "#c8f7d3" : "#eee";
  autoPrintToggle.innerText = autoPrint
    ? "🔄 Auto Print: ON"
    : "🔄 Auto Print: OFF";

  window.boothlyAPI.notifyAutoPrint(autoPrint);
});

// ------------------ AUTO PRINT EVENT ------------------
window.electronAPI.autoPrintRequest(async (imagePath) => {
  const composite = await window.boothlyAPI.generateComposite(imagePath);
  currentComposite = composite;
  window.boothlyAPI.printImage(composite);
});
