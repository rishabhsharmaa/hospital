'use strict';
const express = require('express');
const upload = require('../middleware/upload');
const { requireAuth, fail } = require('../middleware/http');

const router = express.Router();

// POST /api/uploads  (multipart field "file": PNG/JPEG/WEBP/PDF, max 5 MB)
router.post('/', requireAuth, upload.single('file'), (req, res) => {
  if (!req.file) return fail(res, 400, 'NO_FILE', 'Attach a file as multipart field "file"');
  return res.status(201).json({
    url: `/uploads/${req.file.filename}`,
    path: `/uploads/${req.file.filename}`,
    originalName: req.file.originalname,
    size: req.file.size,
  });
});

module.exports = router;
