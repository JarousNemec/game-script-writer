import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export const config = {
  // Jen lokálně – aplikace je offline nástroj pro jednoho uživatele, ne služba do sítě.
  host: '127.0.0.1',
  port: Number(process.env.GSW_PORT ?? 5170),
  projectsDir: path.resolve(process.env.GSW_PROJECTS_DIR ?? path.join(os.homedir(), 'Documents', 'GameScripts')),
  clientDist: path.resolve(here, '../../client/dist'),
  maxUploadBytes: 1024 * 1024 * 1024,
  maxProjectJsonBytes: '50mb',
};

if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) {
  throw new Error(`Invalid GSW_PORT: ${process.env.GSW_PORT}`);
}
