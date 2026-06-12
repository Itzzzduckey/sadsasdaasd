const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3001;
const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');
const API_KEY = process.env.API_KEY || 'changeme123';

if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));

function auth(req, res, next) {
    const key = req.headers['x-api-key'];
    if (key !== API_KEY) return res.status(401).json({ error: 'Unauthorized' });
    next();
}

// POST /api/upload — C# tool calls this
app.post('/api/upload', auth, (req, res) => {
    const { base, size, offsets, sdk_hpp } = req.body;
    if (!offsets) return res.status(400).json({ error: 'Missing offsets' });

    const now = new Date();
    const dump = {
        id: Date.now(),
        timestamp: now.toISOString(),
        base: base || null,
        size: size || null,
        offsets,
        sdk_hpp: sdk_hpp || null,
    };

    const file = path.join(UPLOADS_DIR, `dump_${dump.id}.json`);
    fs.writeFileSync(file, JSON.stringify(dump, null, 2));

    // also update latest.json
    fs.writeFileSync(path.join(UPLOADS_DIR, 'latest.json'), JSON.stringify(dump, null, 2));

    console.log(`[${now.toISOString()}] New dump uploaded — ${Object.keys(offsets).length} offsets`);
    res.json({ ok: true, id: dump.id });
});

// GET /api/latest
app.get('/api/latest', (req, res) => {
    const f = path.join(UPLOADS_DIR, 'latest.json');
    if (!fs.existsSync(f)) return res.json(null);
    res.json(JSON.parse(fs.readFileSync(f, 'utf8')));
});

// GET /api/history?limit=20
app.get('/api/history', (req, res) => {
    const limit = Math.min(parseInt(req.query.limit) || 20, 100);
    const files = fs.readdirSync(UPLOADS_DIR)
        .filter(f => f.startsWith('dump_') && f.endsWith('.json'))
        .sort((a, b) => b.localeCompare(a))
        .slice(0, limit);

    const history = files.map(f => {
        const d = JSON.parse(fs.readFileSync(path.join(UPLOADS_DIR, f), 'utf8'));
        return { id: d.id, timestamp: d.timestamp, count: Object.keys(d.offsets).length, base: d.base };
    });
    res.json(history);
});

// GET /api/dump/:id
app.get('/api/dump/:id', (req, res) => {
    const f = path.join(UPLOADS_DIR, `dump_${req.params.id}.json`);
    if (!fs.existsSync(f)) return res.status(404).json({ error: 'Not found' });
    res.json(JSON.parse(fs.readFileSync(f, 'utf8')));
});

app.listen(PORT, () => console.log(`BloodStrike API running on :${PORT}`));
