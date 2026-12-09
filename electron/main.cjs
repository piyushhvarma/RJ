const { app, BrowserWindow, session, dialog } = require('electron');
const { autoUpdater } = require('electron-updater');
const { spawn, execSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const BACKEND_PORT = 5000;
const FRONTEND_PORT = 3001;

let mainWindow = null;
let backendProc = null;
let frontendProc = null;
let isQuitting = false;
let backendLog = '';

function getBundleRoot() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'app-bundle');
  }
  return path.join(__dirname, '..');
}

/**
 * The installer ships no settings and no ledgers. Each PC gets its own .env in
 * %APPDATA% on first run, with a JWT secret generated on that machine. Backup
 * (R2) settings and XYZ pairing are added to that file by the owner.
 */
function ensureUserEnv(userEnvPath) {
  if (fs.existsSync(userEnvPath)) return;
  fs.mkdirSync(path.dirname(userEnvPath), { recursive: true });
  const lines = [
    '# Created on first run. Private to this PC: never copy it into the installer or git.',
    `JWT_SECRET="${crypto.randomBytes(48).toString('hex')}"`,
    'JWT_EXPIRES_IN="8h"',
    '',
  ];
  fs.writeFileSync(userEnvPath, lines.join('\n'), { encoding: 'utf8', mode: 0o600, flag: 'wx' });
}

function loadEnvFile(envPath) {
  const vars = {};
  if (!fs.existsSync(envPath)) return vars;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    vars[key] = val;
  }
  return vars;
}

function findPairedPendriveMount(expectedVolumeId) {
  if (!expectedVolumeId) return null;
  for (let code = 68; code <= 90; code += 1) {
    const driveLetter = String.fromCharCode(code);
    const mountDir = `${driveLetter}:\\RadhikaERP\\xyz`;
    const markerPath = path.join(mountDir, '.xyz-volume');
    try {
      if (fs.existsSync(markerPath) && fs.readFileSync(markerPath, 'utf8').trim() === expectedVolumeId.trim()) {
        return mountDir.replace(/\\/g, '/');
      }
    } catch {
      // Ignore unreadable or disconnected drives
    }
  }
  return null;
}

function prepareRuntimePaths() {
  const bundleRoot = getBundleRoot();
  const backendDir = path.join(bundleRoot, 'backend');
  const frontendDir = path.join(bundleRoot, 'frontend');

  if (!app.isPackaged) {
    const envVars = loadEnvFile(path.join(backendDir, '.env'));
    const detectedMount = findPairedPendriveMount(envVars.XYZ_VOLUME_ID);
    if (detectedMount) envVars.PENDRIVE_MOUNT_DIR = detectedMount;
    return { backendDir, frontendDir, dataCwd: backendDir, envVars };
  }

  const userDataDir = app.getPath('userData');
  fs.mkdirSync(path.join(userDataDir, 'data'), { recursive: true });

  const userEnvPath = path.join(userDataDir, '.env');
  ensureUserEnv(userEnvPath);
  const envVars = loadEnvFile(userEnvPath);
  const detectedMount = findPairedPendriveMount(envVars.XYZ_VOLUME_ID);
  if (detectedMount) {
    envVars.PENDRIVE_MOUNT_DIR = detectedMount;
  }
  const book1Path = path.join(userDataDir, 'data', 'book1_pakka.db').replace(/\\/g, '/');
  const book2Path = path.join(userDataDir, 'data', 'book2_kaccha.db').replace(/\\/g, '/');
  envVars.DATABASE_URL = envVars.DATABASE_URL || `file:${book1Path}`;
  envVars.BOOK1_DATABASE_URL = envVars.BOOK1_DATABASE_URL || `file:${book1Path}`;
  envVars.BOOK2_DATABASE_URL = envVars.BOOK2_DATABASE_URL || `file:${book2Path}`;

  return { backendDir, frontendDir, dataCwd: userDataDir, envVars };
}

function waitForHttp(url, timeoutMs = 45000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      if (isQuitting) return reject(new Error('App quitting'));
      const req = http.get(url, (res) => {
        res.resume();
        resolve();
      });
      req.on('error', () => {
        if (Date.now() - start > timeoutMs) {
          reject(new Error(`Timed out waiting for ${url}`));
        } else {
          setTimeout(check, 400);
        }
      });
      req.setTimeout(1500, () => req.destroy());
    };
    check();
  });
}

function killProcTree(proc) {
  if (!proc || !proc.pid) return;
  try {
    if (process.platform === 'win32') {
      execSync(`taskkill /pid ${proc.pid} /T /F`, { stdio: 'ignore' });
    } else {
      proc.kill('SIGTERM');
    }
  } catch {
    // Ignore if already exited
  }
}

function startServers() {
  const { backendDir, frontendDir, dataCwd, envVars } = prepareRuntimePaths();

  const backendEntry = path.join(backendDir, 'dist', 'main.js');
  const nextBin = path.join(frontendDir, 'node_modules', 'next', 'dist', 'bin', 'next');

  backendProc = spawn(process.execPath, [backendEntry], {
    cwd: dataCwd,
    env: {
      ...process.env,
      ...envVars,
      ELECTRON_RUN_AS_NODE: '1',
      NODE_ENV: 'production',
      PORT: String(BACKEND_PORT),
      CORS_ORIGINS: `http://localhost:${FRONTEND_PORT},http://127.0.0.1:${FRONTEND_PORT}`,
    },
    stdio: 'pipe',
    windowsHide: true,
  });

  frontendProc = spawn(process.execPath, [nextBin, 'start', '-p', String(FRONTEND_PORT)], {
    cwd: frontendDir,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      NODE_ENV: 'production',
      BACKEND_INTERNAL_URL: `http://127.0.0.1:${BACKEND_PORT}`,
    },
    stdio: 'pipe',
    windowsHide: true,
  });

  const keepLog = (d) => { backendLog = (backendLog + d).slice(-4000); };
  backendProc.stdout.on('data', keepLog);
  backendProc.stderr.on('data', (d) => { keepLog(d); process.stderr.write(`[backend] ${d}`); });
  backendProc.on('exit', (code) => {
    if (isQuitting || code === 0) return;
    // Surface the reason, e.g. a ledger that still needs converting to paise.
    const reason = backendLog.match(/(Ledger .+|New ledger .+|Error: .+)/)?.[0] ?? backendLog.slice(-800);
    dialog.showErrorBox('Radhika Jewellers ERP could not open the ledger', reason.trim());
    app.quit();
  });
  frontendProc.stderr.on('data', (d) => process.stderr.write(`[frontend] ${d}`));
}

function createSplashHtml() {
  const iconPath = path.join(__dirname, 'assets', 'icon.png');
  let logoTag = '';
  if (fs.existsSync(iconPath)) {
    const b64 = fs.readFileSync(iconPath).toString('base64');
    logoTag = `<img src="data:image/png;base64,${b64}" alt="Radhika Jewellers" style="width:84px;height:84px;object-fit:contain;margin:0 auto 12px;display:block;" />`;
  }
  const html = `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Radhika Jewellers ERP</title>
<style>
  body { margin:0; font-family: system-ui, -apple-system, sans-serif; background:#f8fafc; color:#0f172a;
         display:flex; align-items:center; justify-content:center; height:100vh; }
  .card { background:#fff; border:1px solid #e2e8f0; border-radius:16px; padding:32px 44px; text-align:center;
          box-shadow: 0 10px 25px rgba(15,23,42,0.06); }
  .title { font-size:20px; font-weight:700; margin:0 0 6px; }
  .sub { font-size:13px; color:#64748b; margin:0; }
  .bar { margin:18px auto 0; width:180px; height:4px; background:#fef3c7; border-radius:99px; overflow:hidden; }
  .bar > div { width:45%; height:100%; background:#d97706; border-radius:99px; animation: slide 1.1s infinite ease-in-out; }
  @keyframes slide { 0%{transform:translateX(-100%)} 100%{transform:translateX(260%)} }
</style></head>
<body><div class="card">
  ${logoTag}
  <p class="title">Radhika Jewellers ERP</p>
  <p class="sub">Starting local vault &amp; ledger services…</p>
  <div class="bar"><div></div></div>
</div></body></html>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

async function createWindow() {
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    if (permission === 'media' || permission === 'camera' || permission === 'clipboard-read') {
      callback(true);
    } else {
      callback(false);
    }
  });

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 880,
    minWidth: 1080,
    minHeight: 700,
    title: 'Radhika Jewellers — Gold Loan ERP',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    const popup = new BrowserWindow({
      width: 980,
      height: 760,
      autoHideMenuBar: true,
      title: 'Document Viewer — Radhika Jewellers ERP',
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    popup.loadURL(url);
    return { action: 'deny' };
  });

  await mainWindow.loadURL(createSplashHtml());

  try {
    startServers();
    await waitForHttp(`http://127.0.0.1:${BACKEND_PORT}/auth/me`);
  } catch (err) {
    // /auth/me may return 401/404, waitForHttp resolves on any HTTP response;
    // only network ECONNREFUSED triggers retry/timeout.
    if (!String(err).includes('Timed out')) {
      // ignore
    }
  }

  try {
    await waitForHttp(`http://127.0.0.1:${FRONTEND_PORT}`);
    if (mainWindow && !mainWindow.isDestroyed()) {
      await mainWindow.loadURL(`http://localhost:${FRONTEND_PORT}`);
      setupAutoUpdater();
    }
  } catch (err) {
    dialog.showErrorBox(
      'Startup Error',
      `Could not start Radhika Jewellers ERP servers.\n\n${err.message}`,
    );
    app.quit();
  }
}

function setupAutoUpdater() {
  if (!app.isPackaged) return;

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('error', () => {
    // Offline or GitHub unreachable — fail silently so counter work is uninterrupted
  });

  autoUpdater.on('update-downloaded', (info) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    dialog
      .showMessageBox(mainWindow, {
        type: 'info',
        title: 'Update Ready',
        message: `Radhika Jewellers ERP v${info.version} has been downloaded.`,
        detail: 'Restart now to install the update, or choose Later to install automatically when you close the app.',
        buttons: ['Restart Now', 'Later'],
        defaultId: 0,
      })
      .then(({ response }) => {
        if (response === 0) {
          autoUpdater.quitAndInstall();
        }
      });
  });

  autoUpdater.checkForUpdatesAndNotify().catch(() => {});
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(createWindow);
}

app.on('before-quit', () => {
  isQuitting = true;
  killProcTree(frontendProc);
  killProcTree(backendProc);
});

app.on('window-all-closed', () => {
  app.quit();
});
