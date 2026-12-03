const { app, BrowserWindow, ipcMain, shell, dialog } = require('electron');
const path = require('path');
const { spawn } = require('child_process');

let mainWindow = null;
let serverProc = null;

function startLocalServer() {
  const serverEntry = path.join(__dirname, '..', 'server.ts');
  serverProc = spawn(
    process.platform === 'win32' ? 'npx.cmd' : 'npx',
    ['tsx', serverEntry],
    {
      cwd: path.join(__dirname, '..'),
      env: { ...process.env, NODE_ENV: app.isPackaged ? 'production' : 'development' },
      stdio: 'inherit',
    }
  );
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1366,
    minHeight: 768,
    backgroundColor: '#0D111B',
    title: 'TONYHOAIVU STUDIO',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  setTimeout(() => {
    mainWindow.loadURL('http://127.0.0.1:3000');
  }, 1400);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

ipcMain.handle('studio:openFolder', async (_event, folderPath) => {
  if (typeof folderPath === 'string' && folderPath.length > 0) {
    await shell.openPath(folderPath);
  }
});

ipcMain.handle('studio:pickDirectory', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
  });
  return result.canceled ? null : result.filePaths[0];
});

app.whenReady().then(() => {
  startLocalServer();
  createWindow();
});

app.on('window-all-closed', () => {
  if (serverProc) {
    serverProc.kill();
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
