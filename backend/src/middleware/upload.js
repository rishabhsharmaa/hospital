'use strict';
const path = require('path');
const multer = require('multer');

const ALLOWED = new Set(['image/png', 'image/jpeg', 'image/webp', 'application/pdf']);

const storage = multer.diskStorage({
  destination: path.join(__dirname, '..', '..', 'uploads'),
  filename: (req, file, cb) => {
    const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}-${safe}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (ALLOWED.has(file.mimetype)) return cb(null, true);
    const err = new Error('Only PNG, JPEG, WEBP images or PDF files are allowed');
    err.status = 400;
    err.code = 'INVALID_FILE_TYPE';
    return cb(err);
  },
});

module.exports = upload;
