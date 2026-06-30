/**
 * WhatsApp Sending Server using Baileys
 * ---------------------------------------------------------
 * Deploy this on Render.com (free Web Service).
 * Endpoints:
 *   GET  /            -> connection status page (🟢 Connected / 🔴 Disconnected)
 *   GET  /qr          -> QR code page (scan once with the system's WhatsApp number)
 *   POST /send        -> { "phone": "201021951562", "message": "..." , "apiKey": "..." }
 *   GET  /health       -> simple JSON health check (also used to keep Render awake)
 * ---------------------------------------------------------
 * Environment variables:
 *   API_KEY        - shared secret your PHP site must send (recommended)
 *   PORT           - provided automatically by Render
 */

const express = require('express');
const QRCode = require('qrcode');
const pino = require('pino');
const path = require('path');
const fs = require('fs');

const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} = require('@whiskeysockets/baileys');

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.API_KEY || ''; // set this on Render -> Environment
const AUTH_DIR = path.join(__dirname, 'auth_info');

let sock = null;
let currentQR = null;       // last QR string (raw) to render as image
let connectionStatus = 'disconnected'; // 'connected' | 'disconnected' | 'connecting'
let lastConnectedAt = null;

const logger = pino({ level: 'silent' });

// ---------------------------------------------------------
// Baileys connection
// ---------------------------------------------------------
async function startSock() {
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const { version } = await fetchLatestBaileysVersion();

  sock = makeWASocket({
    version,
    auth: state,
    logger,
    printQRInTerminal: false,
  });

  connectionStatus = 'connecting';

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      currentQR = qr;
      connectionStatus = 'connecting';
      console.log('New QR code generated. Visit /qr to scan it.');
    }

    if (connection === 'open') {
      connectionStatus = 'connected';
      currentQR = null;
      lastConnectedAt = new Date();
      console.log('✅ WhatsApp connected.');
    }

    if (connection === 'close') {
      connectionStatus = 'disconnected';
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
      console.log('Connection closed. Reconnecting:', shouldReconnect);
      if (shouldReconnect) {
        setTimeout(startSock, 3000);
      } else {
        // logged out -> need a fresh QR scan
        try {
          fs.rmSync(AUTH_DIR, { recursive: true, force: true });
        } catch (e) {}
        setTimeout(startSock, 1000);
      }
    }
  });
}

startSock().catch((err) => {
  console.error('Failed to start WhatsApp socket:', err);
});

// ---------------------------------------------------------
// Helpers
// ---------------------------------------------------------
function formatPhone(phone) {
  let digits = String(phone).replace(/\D+/g, '');
  if (digits.startsWith('0')) {
    digits = '2' + digits; // 01021951562 -> 201021951562 (Egypt local -> intl)
  } else if (!digits.startsWith('20') && digits.length <= 11) {
    digits = '20' + digits;
  }
  return digits + '@s.whatsapp.net';
}

function checkApiKey(req, res) {
  if (!API_KEY) return true; // no key configured -> open (not recommended for production)
  const provided = req.body?.apiKey || req.headers['x-api-key'];
  if (provided !== API_KEY) {
    res.status(401).json({ success: false, error: 'Invalid or missing API key' });
    return false;
  }
  return true;
}

// ---------------------------------------------------------
// Routes
// ---------------------------------------------------------

// Status page
app.get('/', (req, res) => {
  const isConnected = connectionStatus === 'connected';
  res.send(`<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<title>حالة اتصال واتساب</title>
<meta http-equiv="refresh" content="10">
<style>
  body{font-family:Tahoma,Arial,sans-serif;background:#0f172a;color:#e2e8f0;display:flex;align-items:center;justify-content:center;height:100vh;margin:0}
  .card{background:#1e293b;padding:40px 60px;border-radius:16px;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.4)}
  .dot{font-size:48px}
  h1{margin:10px 0 0;font-size:22px}
  p{color:#94a3b8}
  a{color:#38bdf8}
</style>
</head>
<body>
  <div class="card">
    <div class="dot">${isConnected ? '🟢' : '🔴'}</div>
    <h1>${isConnected ? 'متصل (Connected)' : 'غير متصل (Disconnected)'}</h1>
    <p>${isConnected && lastConnectedAt ? 'آخر اتصال: ' + lastConnectedAt.toLocaleString('ar-EG') : 'الرجاء مسح رمز QR للاتصال'}</p>
    ${!isConnected ? '<p><a href="/qr">اضغط هنا لمسح رمز QR</a></p>' : ''}
  </div>
</body>
</html>`);
});

// QR page
app.get('/qr', async (req, res) => {
  if (connectionStatus === 'connected') {
    return res.send(`<!DOCTYPE html><html lang="ar" dir="rtl"><body style="font-family:Tahoma;text-align:center;margin-top:80px">
      <h2>✅ الرقم متصل بالفعل</h2><p><a href="/">عرض حالة الاتصال</a></p></body></html>`);
  }
  if (!currentQR) {
    return res.send(`<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta http-equiv="refresh" content="3"></head>
      <body style="font-family:Tahoma;text-align:center;margin-top:80px">
      <h2>جارٍ تجهيز رمز QR...</h2><p>سيتم تحديث الصفحة تلقائيًا.</p></body></html>`);
  }
  const qrDataUrl = await QRCode.toDataURL(currentQR, { width: 320 });
  res.send(`<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<title>مسح رمز QR - واتساب</title>
<meta http-equiv="refresh" content="20">
<style>
  body{font-family:Tahoma,Arial,sans-serif;background:#0f172a;color:#e2e8f0;display:flex;align-items:center;justify-content:center;height:100vh;margin:0}
  .card{background:#1e293b;padding:30px 40px;border-radius:16px;text-align:center}
  img{border-radius:8px;margin:15px 0;background:#fff;padding:10px}
  ol{text-align:right;display:inline-block;color:#cbd5e1}
</style>
</head>
<body>
  <div class="card">
    <h2>امسح رمز QR من رقم واتساب النظام</h2>
    <img src="${qrDataUrl}" alt="QR Code" />
    <ol>
      <li>افتح واتساب على الهاتف</li>
      <li>الإعدادات ← الأجهزة المرتبطة</li>
      <li>ربط جهاز ← امسح هذا الرمز</li>
    </ol>
    <p>الرمز يتجدد تلقائيًا كل بضع ثوانٍ</p>
  </div>
</body>
</html>`);
});

// Health check (also handy as a keep-alive ping target)
app.get('/health', (req, res) => {
  res.json({ status: connectionStatus, time: new Date().toISOString() });
});

// Send message endpoint
app.post('/send', async (req, res) => {
  if (!checkApiKey(req, res)) return;

  const { phone, message } = req.body || {};
  if (!phone || !message) {
    return res.status(400).json({ success: false, error: 'phone and message are required' });
  }
  if (connectionStatus !== 'connected' || !sock) {
    return res.status(503).json({ success: false, error: 'WhatsApp is not connected. Visit /qr to connect.' });
  }

  try {
    const jid = formatPhone(phone);
    await sock.sendMessage(jid, { text: message });
    return res.json({ success: true, to: jid });
  } catch (err) {
    console.error('Send error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
