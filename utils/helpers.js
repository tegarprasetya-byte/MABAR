const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const uploadsDir = path.join(__dirname, '..', 'uploads');

const newId = (prefix) => `${prefix}-${Date.now()}${crypto.randomInt(100, 1000)}`;

function makeThumb(bg, emoji) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="220" viewBox="0 0 300 220">
    <rect width="300" height="220" fill="${bg}"/>
    <text x="50%" y="54%" font-size="82" text-anchor="middle" dominant-baseline="middle">${emoji}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function makeAvatar(bg, initials) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">
    <rect width="100" height="100" fill="${bg}"/>
    <text x="50%" y="54%" font-family="Inter, sans-serif" font-size="36" font-weight="700" fill="#FFFFFF" text-anchor="middle" dominant-baseline="middle">${initials}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function initialsOf(name) {
  const clean = String(name || '?').replace(/[^\p{L}\s]/gu, '').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

const PALETTE = ['#0F6B66', '#7C5C48', '#1E5F5B', '#C48A78', '#8E4A5C', '#3B5238', '#5D738A', '#B45309'];
function colorFor(name) {
  let sum = 0;
  for (const ch of String(name)) sum += ch.codePointAt(0);
  return PALETTE[sum % PALETTE.length];
}

const avatarFor = (name) => makeAvatar(colorFor(name), initialsOf(name));
const rupiah = (n) => 'Rp' + Number(n).toLocaleString('id-ID');

// Hapus file upload (hanya di dalam folder /uploads)
function removeUploadedFile(webPath) {
  if (!webPath || !String(webPath).startsWith('/uploads/')) return;
  const full = path.join(uploadsDir, path.basename(webPath));
  if (full.startsWith(uploadsDir) && fs.existsSync(full)) {
    try { fs.unlinkSync(full); } catch (e) { /* abaikan */ }
  }
}

function removeReqFiles(req) {
  const files = [];
  if (req.file) files.push(req.file);
  if (Array.isArray(req.files)) files.push(...req.files);
  files.forEach((f) => removeUploadedFile(`/uploads/${f.filename}`));
}

module.exports = {
  newId, makeThumb, makeAvatar, avatarFor, initialsOf, colorFor, rupiah,
  removeUploadedFile, removeReqFiles
};
