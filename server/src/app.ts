import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { ProjectFormatError, newId, projectSchema, type Asset } from '../../shared/src/index.ts';
import { config } from './config.ts';
import {
  HttpError,
  assertProjectId,
  assetsDir,
  createProject,
  listProjects,
  readProject,
  saveProject,
  trashAsset,
} from './storage.ts';

const ASSET_FILE_PATTERN = /^[a-z0-9]{12}(?:\.[a-z0-9]{1,8})?$/;
const ALLOWED_MIME = /^(image|video|audio)\//;

function safeExtension(originalName: string): string {
  const ext = path.extname(originalName).toLowerCase();
  return /^\.[a-z0-9]{1,8}$/.test(ext) ? ext : '';
}

function parseProjectBody(body: unknown) {
  const result = projectSchema.safeParse(body);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new HttpError(400, `Invalid project data at "${issue?.path.join('.')}": ${issue?.message}`);
  }
  return result.data;
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, _file, done) => {
      try {
        const dir = assetsDir(String(req.params.id));
        fs.mkdirSync(dir, { recursive: true });
        done(null, dir);
      } catch (error) {
        done(error as Error, '');
      }
    },
    filename: (_req, file, done) => done(null, `${newId()}${safeExtension(file.originalname)}`),
  }),
  limits: { fileSize: config.maxUploadBytes, files: 20 },
  fileFilter: (_req, file, done) => {
    if (ALLOWED_MIME.test(file.mimetype)) done(null, true);
    else done(new HttpError(415, `Unsupported file type "${file.mimetype}". Use images, videos or audio.`));
  },
});

export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  const api = express.Router();
  api.use(express.json({ limit: config.maxProjectJsonBytes }));

  api.get('/projects', async (_req, res) => {
    res.json(await listProjects());
  });

  api.post('/projects', async (req, res) => {
    const project = await createProject(parseProjectBody(req.body));
    res.status(201).json(project);
  });

  api.get('/projects/:id', async (req, res) => {
    res.json(await readProject(req.params.id));
  });

  api.put('/projects/:id', async (req, res) => {
    const saved = await saveProject(req.params.id, parseProjectBody(req.body));
    res.json({ revision: saved.revision, updatedAt: saved.meta.updatedAt });
  });

  api.post(
    '/projects/:id/assets',
    (req, _res, next) => {
      assertProjectId(String(req.params.id));
      next();
    },
    upload.array('files'),
    (req, res) => {
      const files = (req.files as Express.Multer.File[] | undefined) ?? [];
      const now = new Date().toISOString();
      const assets: Asset[] = files.map((file) => ({
        id: path.parse(file.filename).name,
        fileName: file.filename,
        originalName: file.originalname,
        mime: file.mimetype,
        size: file.size,
        uploadedAt: now,
      }));
      res.status(201).json(assets);
    },
  );

  api.get('/projects/:id/assets/:file', (req, res, next) => {
    const { file } = req.params;
    if (!ASSET_FILE_PATTERN.test(file)) throw new HttpError(400, 'Invalid file name.');
    // sendFile umí i Range požadavky, takže se videa dají přetáčet.
    res.sendFile(file, { root: assetsDir(req.params.id), dotfiles: 'deny' }, (error) => {
      if (error && !res.headersSent) next(new HttpError(404, 'File not found.'));
    });
  });

  api.delete('/projects/:id/assets/:file', async (req, res) => {
    const { file } = req.params;
    if (!ASSET_FILE_PATTERN.test(file)) throw new HttpError(400, 'Invalid file name.');
    await trashAsset(req.params.id, file);
    res.status(204).end();
  });

  api.use((_req, res) => {
    res.status(404).json({ error: 'Not found.' });
  });

  app.use('/api', api);

  // Po `npm run build` servíruje server i hotového klienta, stačí pak jeden proces.
  if (fs.existsSync(config.clientDist)) {
    app.use(express.static(config.clientDist));
    app.get('/{*path}', (_req, res) => {
      res.sendFile(path.join(config.clientDist, 'index.html'));
    });
  }

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const { status, message } = describeError(error);
    if (status >= 500) console.error(error);
    res.status(status).json({ error: message });
  });

  return app;
}

function describeError(error: unknown): { status: number; message: string } {
  if (error instanceof HttpError) return { status: error.status, message: error.message };
  if (error instanceof ProjectFormatError) return { status: 422, message: error.message };
  // Chyby body-parseru (špatný JSON v požadavku, příliš velké tělo) nesou vlastní status.
  const parserStatus = (error as { status?: unknown; expose?: unknown }).status;
  if (typeof parserStatus === 'number' && (error as { expose?: unknown }).expose === true) {
    return { status: parserStatus, message: (error as Error).message };
  }
  if (error instanceof SyntaxError) return { status: 422, message: 'Project file is not valid JSON.' };
  if (error instanceof multer.MulterError) {
    const message = error.code === 'LIMIT_FILE_SIZE' ? 'File is too large (max 1 GB).' : error.message;
    return { status: 413, message };
  }
  return { status: 500, message: 'Unexpected server error. See the server console.' };
}
