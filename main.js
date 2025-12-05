const { app, BrowserWindow, ipcMain, shell } = require("electron");
const path = require("path");
const chokidar = require("chokidar");
const fs = require("fs");
const os = require("os");
const sharp = require("sharp");

let mainWindow;
let autoPrintEnabled = false;
let lastPrintedName = null;

// Canvas sizes
const LANDSCAPE_WIDTH = 1800;
const LANDSCAPE_HEIGHT = 1200;
const PORTRAIT_WIDTH = 1200;
const PORTRAIT_HEIGHT = 1800;

// Folders
const WATCH_FOLDER = path.join(process.env.HOME, "Boothly", "incoming");
const OVERLAY_FOLDER = path.join(process.env.HOME, "Boothly", "overlay");
const PROCESSED_FOLDER = path.join(process.env.HOME, "Boothly", "processed");

const OVERLAY_LANDSCAPE_PATH = path.join(OVERLAY_FOLDER, "overlay_landscape.png");
const OVERLAY_PORTRAIT_PATH = path.join(OVERLAY_FOLDER, "overlay_portrait.png");

const TEMP_FOLDER = path.join(os.tmpdir(), "boothly");

// Sort newest → oldest
function getImageFiles() {
  if (!fs.existsSync(WATCH_FOLDER)) return [];

  return fs.readdirSync(WATCH_FOLDER)
    .filter(f => f.toLowerCase().match(/\.(jpg|jpeg|png)$/))
    .map(name => {
      const full = path.join(WATCH_FOLDER, name);
      const stats = fs.statSync(full);
      return {
        name,
        path: full,
        url: `file://${full}`,
        time: stats.ctimeMs
      };
    })
    .sort((a, b) => b.time - a.time);
}

// Ensure FTP file finished uploading
function waitForFileStable(file, callback) {
  let last = -1;
  const check = () => {
    fs.stat(file, (err, s) => {
      if (err) return callback();
      if (s.size === last) return callback();
      last = s.size;
      setTimeout(check, 200);
    });
  };
  check();
}

// Generate composite image (orientation aware)
async function generateComposite(imagePath) {
  try {
    await fs.promises.mkdir(TEMP_FOLDER, { recursive: true });

    const baseName = path.basename(imagePath);
    const output = path.join(TEMP_FOLDER, `preview-${baseName}`);

    // Read EXIF orientation FIRST
    const raw = sharp(imagePath);
    const metadata = await raw.metadata();

    const orientation = metadata.orientation || 1;
    const exifIsPortrait = orientation === 6 || orientation === 8;

    const dimIsPortrait = metadata.height > metadata.width;

    const isPortrait = exifIsPortrait || dimIsPortrait;

    // Auto rotate image properly
    const rotated = raw.rotate();

    // Select canvas
    const canvasWidth = isPortrait ? PORTRAIT_WIDTH : LANDSCAPE_WIDTH;
    const canvasHeight = isPortrait ? PORTRAIT_HEIGHT : LANDSCAPE_HEIGHT;

    const overlayPath = isPortrait
      ? OVERLAY_PORTRAIT_PATH
      : OVERLAY_LANDSCAPE_PATH;

    const baseBuffer = await rotated
      .resize(canvasWidth, canvasHeight, { fit: "cover", position: "center" })
      .toBuffer();

    let final = sharp(baseBuffer);

    if (fs.existsSync(overlayPath)) {
      final = final.composite([{ input: overlayPath, gravity: "center" }]);
    }

    await final.jpeg({ quality: 95 }).toFile(output);

    return `file://${output}`;
  } catch (err) {
    console.error("Composite error:", err);
    return null;
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1300,
    height: 850,
    webPreferences: { preload: path.join(__dirname, "preload.js") }
  });

  mainWindow.loadFile("index.html");

  mainWindow.webContents.on("did-finish-load", () => {
    mainWindow.webContents.send("images-updated", getImageFiles());
  });

  // Watch FTP incoming folder
  const watcher = chokidar.watch(WATCH_FOLDER, { ignoreInitial: false });

  watcher.on("add", filePath => {
    waitForFileStable(filePath, () => {
      const list = getImageFiles();

      mainWindow.webContents.send("images-updated", list);

      // Auto-print newest image ONCE
      if (autoPrintEnabled && list.length > 0) {
        const newest = list[0];
        if (newest.name !== lastPrintedName) {
          lastPrintedName = newest.name;
          mainWindow.webContents.send("auto-print-request", newest.path);
        }
      }
    });
  });

  watcher.on("unlink", () => {
    mainWindow.webContents.send("images-updated", getImageFiles());
  });

  ipcMain.on("request-images", evt => {
    evt.sender.send("images-updated", getImageFiles());
  });

  ipcMain.handle("generate-composite", async (evt, imagePath) => {
    return await generateComposite(imagePath);
  });

  ipcMain.handle("print-image", async (evt, imagePath) => {
    if (!mainWindow) return;
    mainWindow.webContents.print({
      silent: true,
      printBackground: true,
      dpi: { horizontal: 300, vertical: 300 }
    });
  });

  ipcMain.on("auto-print-changed", (evt, enabled) => {
    autoPrintEnabled = enabled;
  });

  ipcMain.handle("open-folder", (evt, which) => {
    const map = {
      incoming: WATCH_FOLDER,
      overlay: OVERLAY_FOLDER,
      processed: PROCESSED_FOLDER
    };
    if (map[which]) shell.openPath(map[which]);
  });
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
