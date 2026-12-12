import express from 'express';
import path from 'path';
import fs from 'fs';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import Settings from '../models/Settings.js';
import { createBackup, listBackups, restoreBackup, restoreFromData, pruneOldBackups, BACKUPS_DIR } from '../backupManager.js';

const router = express.Router();

const DEFAULT_BACKUP_SETTINGS = {
  schedule: 'daily', // 'daily', 'weekly', 'disabled'
  cloudWebhookUrl: '',
  autoCloudUpload: false,
  lastRun: new Date().toISOString()
};

export const getPersistedBackupSettings = async () => {
  try {
    const doc = await Settings.findOne({ key: 'backupSettings' });
    if (doc && doc.value) return { ...DEFAULT_BACKUP_SETTINGS, ...doc.value };
  } catch (e) {
    console.error('Failed to load backup settings from DB:', e.message);
  }
  return DEFAULT_BACKUP_SETTINGS;
};

export const savePersistedBackupSettings = async (settings) => {
  const updated = await Settings.findOneAndUpdate(
    { key: 'backupSettings' },
    { key: 'backupSettings', value: settings },
    { upsert: true, new: true }
  );
  return updated.value;
};

/**
 * SSRF Protection: Validate target webhook URL against loopback, private ranges, CGNAT, IPv6 local, and metadata IPs
 */
export const isSafeWebhookUrl = (urlString) => {
  try {
    if (!urlString || typeof urlString !== 'string') return false;
    const parsed = new URL(urlString);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;

    const rawHost = parsed.hostname.toLowerCase();
    const hostname = rawHost.startsWith('[') && rawHost.endsWith(']') ? rawHost.slice(1, -1) : rawHost;

    if (
      hostname === 'localhost' ||
      hostname === 'ip6-localhost' ||
      hostname === 'ip6-loopback' ||
      hostname.endsWith('.localhost') ||
      hostname.endsWith('.internal') ||
      hostname.endsWith('.local')
    ) {
      return false;
    }

    // Block integer/hex/octal obfuscated IPv4 hostnames (e.g. 2130706433 or 0x7f000001)
    if (/^\d+$/.test(hostname) || /^0x[0-9a-f]+$/i.test(hostname)) {
      return false;
    }

    // Check dotted IPv4 (including octal/hex octets)
    const ipv4Match = hostname.match(/^([^.]+)\.([^.]+)\.([^.]+)\.([^.]+)$/);
    if (ipv4Match && ipv4Match.slice(1).every(p => /^(0x[0-9a-f]+|0[0-7]*|\d+)$/i.test(p))) {
      const octets = ipv4Match.slice(1).map(p => (p.startsWith('0x') ? parseInt(p, 16) : (p.startsWith('0') && p.length > 1 ? parseInt(p, 8) : Number(p))));
      if (octets.some(o => Number.isNaN(o) || o < 0 || o > 255)) return false;
      const [o1, o2] = octets;
      if (o1 === 0) return false; // 0.0.0.0/8
      if (o1 === 10) return false; // 10.0.0.0/8
      if (o1 === 127) return false; // 127.0.0.0/8 loopback
      if (o1 === 100 && o2 >= 64 && o2 <= 127) return false; // 100.64.0.0/10 CGNAT
      if (o1 === 169 && o2 === 254) return false; // 169.254.0.0/16 link-local / cloud metadata
      if (o1 === 172 && o2 >= 16 && o2 <= 31) return false; // 172.16.0.0/12
      if (o1 === 192 && o2 === 168) return false; // 192.168.0.0/16
      if (o1 >= 224) return false; // multicast / reserved
    }

    // Check IPv6 loopback, link-local, unique-local, IPv4-mapped addresses
    if (hostname.includes(':')) {
      const norm = hostname.toLowerCase();
      if (
        norm === '::' ||
        norm === '::1' ||
        norm.startsWith('::ffff:') ||
        norm.startsWith('fe80:') ||
        norm.startsWith('fc') ||
        norm.startsWith('fd')
      ) {
        return false;
      }
    }

    return true;
  } catch (e) {
    return false;
  }
};

// GET /api/backups - List backups & current settings
router.get('/', async (req, res, next) => {
  try {
    const [list, settings] = await Promise.all([
      listBackups(),
      getPersistedBackupSettings()
    ]);

    res.json({
      settings,
      backups: list.map(item => ({
        filename: item.filename,
        sizeBytes: item.sizeBytes,
        createdAt: item.createdAt
      }))
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/backups/create - Trigger instant backup creation
router.post('/create', async (req, res, next) => {
  try {
    const filePath = await createBackup();
    await pruneOldBackups(30);
    const fileName = path.basename(filePath);
    const settings = await getPersistedBackupSettings();

    // If cloud webhook configured and auto sync enabled
    if (settings.autoCloudUpload && settings.cloudWebhookUrl) {
      if (!isSafeWebhookUrl(settings.cloudWebhookUrl)) {
        console.warn('⚠️ Cloud webhook blocked due to invalid/unsafe URL:', settings.cloudWebhookUrl);
      } else {
        try {
          const payload = JSON.parse(fs.readFileSync(filePath, 'utf8'));
          await fetch(settings.cloudWebhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            redirect: 'error',
            signal: AbortSignal.timeout(10000)
          });
        } catch (err) {
          console.error('Cloud webhook backup upload failed:', err.message);
        }
      }
    }

    settings.lastRun = new Date().toISOString();
    await savePersistedBackupSettings(settings);

    res.json({ message: 'Backup created successfully', filename: fileName, createdAt: settings.lastRun });
  } catch (error) {
    next(error);
  }
});

// GET /api/backups/download/:filename - Download backup file
router.get('/download/:filename', (req, res, next) => {
  try {
    const filename = req.params.filename;
    // Sanitize filename to prevent directory traversal
    const safeFilename = path.basename(filename);
    const filePath = path.join(BACKUPS_DIR, safeFilename);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ message: 'Backup file not found' });
    }

    res.download(filePath, safeFilename);
  } catch (error) {
    next(error);
  }
});

// POST /api/backups/restore - Restore from uploaded json body or filename (requires confirmPassword)
router.post('/restore', async (req, res, next) => {
  try {
    const { filename, backupPayload, confirmPassword } = req.body;

    if (!confirmPassword || typeof confirmPassword !== 'string') {
      return res.status(403).json({ message: 'Administrative password confirmation is required to restore database.' });
    }

    const userWithPassword = await User.findById(req.user._id);
    if (!userWithPassword) {
      return res.status(401).json({ message: 'Authenticated user not found.' });
    }

    const isPasswordValid = await bcrypt.compare(confirmPassword, userWithPassword.password);
    if (!isPasswordValid) {
      return res.status(403).json({ message: 'Incorrect administrator password. Database restore aborted.' });
    }

    if (backupPayload) {
      const counts = await restoreFromData(backupPayload);
      return res.json({ message: 'Database restored successfully from uploaded data payload', counts });
    }

    if (filename && typeof filename === 'string') {
      const safeFilename = path.basename(filename);
      if (!safeFilename.endsWith('.json')) {
        return res.status(400).json({ message: 'Backup filename must be a .json file' });
      }
      const filePath = path.join(BACKUPS_DIR, safeFilename);
      await restoreBackup(filePath);
      return res.json({ message: `Database restored successfully from ${safeFilename}` });
    }

    res.status(400).json({ message: 'Either filename or backupPayload must be provided' });
  } catch (error) {
    next(error);
  }
});

// POST /api/backups/settings - Save settings
router.post('/settings', async (req, res, next) => {
  try {
    const { schedule, cloudWebhookUrl, autoCloudUpload } = req.body;
    const current = await getPersistedBackupSettings();

    if (schedule !== undefined) current.schedule = schedule;
    if (cloudWebhookUrl !== undefined) {
      if (cloudWebhookUrl && !isSafeWebhookUrl(cloudWebhookUrl)) {
        return res.status(400).json({ message: 'Invalid or forbidden webhook URL (must be public HTTP/HTTPS URL)' });
      }
      current.cloudWebhookUrl = cloudWebhookUrl;
    }
    if (autoCloudUpload !== undefined) current.autoCloudUpload = autoCloudUpload;

    const saved = await savePersistedBackupSettings(current);
    res.json({ message: 'Backup settings updated successfully', settings: saved });
  } catch (error) {
    next(error);
  }
});

export default router;

