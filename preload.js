const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("boothlyAPI", {
  onImagesUpdated: (callback) =>
    ipcRenderer.on("images-updated", (event, images) => callback(images)),

  requestImages: () => ipcRenderer.send("request-images"),

  generateComposite: (imagePath) =>
    ipcRenderer.invoke("generate-composite", imagePath),

  printImage: (imageUrl) =>
    ipcRenderer.invoke("print-image", imageUrl),

  openFolder: (which) =>
    ipcRenderer.invoke("open-folder", which),

  notifyAutoPrint: (enabled) =>
    ipcRenderer.send("auto-print-changed", enabled)
});

contextBridge.exposeInMainWorld("electronAPI", {
  autoPrintRequest: (callback) => {
    ipcRenderer.on("auto-print-request", (event, imagePath) => {
      callback(imagePath);
    });
  }
});
