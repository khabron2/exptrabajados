import express, { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import fs from 'fs';
import multer from 'multer';
import cors from 'cors';

const app = express();
const PORT = 3000;

// Extend Express Request type for Multer
interface MulterRequest extends Request {
  files: any[];
}

// Ensure directories exist
const DATA_DIR = path.join(process.cwd(), 'data');
const IMAGES_DIR = path.join(process.cwd(), 'public', 'Imagenes');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);
if (!fs.existsSync(IMAGES_DIR)) fs.mkdirSync(IMAGES_DIR, { recursive: true });

const EXPEDIENTES_FILE = path.join(DATA_DIR, 'expedientes.json');
const USUARIOS_FILE = path.join(DATA_DIR, 'usuarios.json');

// Initial data if files don't exist
if (!fs.existsSync(EXPEDIENTES_FILE)) fs.writeFileSync(EXPEDIENTES_FILE, JSON.stringify([]));
if (!fs.existsSync(USUARIOS_FILE)) {
  fs.writeFileSync(USUARIOS_FILE, JSON.stringify([
    { usuario: 'admin', contrasena: 'admin123', rol: 'admin' },
    { usuario: 'tiana', contrasena: 'tiana123', rol: 'agenda' },
    { usuario: 'ivan', contrasena: 'ivan123', rol: 'agenda' }
  ]));
}

app.use(cors());
app.use(express.json());
app.use('/Imagenes', express.static(IMAGES_DIR));

// Multer config for image uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, IMAGES_DIR);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});
const upload = multer({ storage });

// API Routes
app.get('/api/expedientes', (req, res) => {
  const data = JSON.parse(fs.readFileSync(EXPEDIENTES_FILE, 'utf-8'));
  res.json(data);
});

app.post('/api/expedientes', upload.array('documentos', 2), (req: Request, res: Response) => {
  const expedientes = JSON.parse(fs.readFileSync(EXPEDIENTES_FILE, 'utf-8'));
  const files = (req as any).files as any[];
  
  const newExpediente = {
    ...JSON.parse(req.body.data),
    id: expedientes.length + 1,
    documentos: files.map(f => `/Imagenes/${f.filename}`),
    movimientos: [{
      estado: 'Ingresado',
      fecha: new Date().toISOString(),
      usuario: 'Sistema'
    }]
  };
  
  expedientes.push(newExpediente);
  fs.writeFileSync(EXPEDIENTES_FILE, JSON.stringify(expedientes, null, 2));
  res.status(201).json(newExpediente);
});

app.put('/api/expedientes/:id', (req, res) => {
  const expedientes = JSON.parse(fs.readFileSync(EXPEDIENTES_FILE, 'utf-8'));
  const index = expedientes.findIndex((e: any) => e.id === parseInt(req.params.id));
  
  if (index !== -1) {
    expedientes[index] = { ...expedientes[index], ...req.body };
    fs.writeFileSync(EXPEDIENTES_FILE, JSON.stringify(expedientes, null, 2));
    res.json(expedientes[index]);
  } else {
    res.status(404).json({ error: 'Expediente no encontrado' });
  }
});

app.post('/api/login', (req, res) => {
  const { usuario, contrasena } = req.body;
  const usuarios = JSON.parse(fs.readFileSync(USUARIOS_FILE, 'utf-8'));
  const user = usuarios.find((u: any) => u.usuario === usuario && u.contrasena === contrasena);
  
  if (user) {
    res.json({ success: true, user: { usuario: user.usuario, rol: user.rol } });
  } else {
    res.status(401).json({ success: false, message: 'Credenciales inválidas' });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Servidor corriendo en http://localhost:${PORT}`);
  });
}

startServer();
