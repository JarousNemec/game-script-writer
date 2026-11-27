import { createApp } from './app.ts';
import { config } from './config.ts';
import { ensureProjectsDir } from './storage.ts';

await ensureProjectsDir();

createApp().listen(config.port, config.host, (error) => {
  if (error) {
    console.error(`Cannot start server on ${config.host}:${config.port}:`, error.message);
    process.exit(1);
  }
  console.log(`Game Script Writer server: http://${config.host}:${config.port}`);
  console.log(`Projects folder: ${config.projectsDir}`);
});
