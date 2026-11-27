// Tenká vrstva nad REST API serveru.
import type { Asset, Project, ProjectSummary } from '../../shared/src/index.ts';

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Is it running (npm run dev)?');
  }
  if (!response.ok) {
    let message = `${response.status} ${response.statusText}`;
    try {
      const body = (await response.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // tělo není JSON, necháme stavový text
    }
    throw new ApiError(response.status, message);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export const api = {
  listProjects: () => request<ProjectSummary[]>('/api/projects'),
  getProject: (id: string) => request<Project>(`/api/projects/${encodeURIComponent(id)}`),
  createProject: (project: Project) => request<Project>('/api/projects', json('POST', project)),
  saveProject: (project: Project) =>
    request<{ revision: number; updatedAt: string }>(`/api/projects/${encodeURIComponent(project.id)}`, json('PUT', project)),
  uploadAssets: (projectId: string, files: File[]) => {
    const form = new FormData();
    for (const file of files) form.append('files', file);
    return request<Asset[]>(`/api/projects/${encodeURIComponent(projectId)}/assets`, { method: 'POST', body: form });
  },
  deleteAssetFile: (projectId: string, fileName: string) =>
    request<void>(`/api/projects/${encodeURIComponent(projectId)}/assets/${encodeURIComponent(fileName)}`, {
      method: 'DELETE',
    }),
};

export function assetUrl(projectId: string, asset: Pick<Asset, 'fileName'>): string {
  return `/api/projects/${encodeURIComponent(projectId)}/assets/${encodeURIComponent(asset.fileName)}`;
}
