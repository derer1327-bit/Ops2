import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {getApps, initializeApp} from 'firebase-admin/app';
import {getAuth, type Auth} from 'firebase-admin/auth';

function loadFirebaseProjectId(): string | undefined {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(__dirname, '../../firebase-applet-config.json'),
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
  ];
  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as {projectId?: string};
      if (parsed.projectId) return parsed.projectId;
    }
  }
  return process.env.FIREBASE_PROJECT_ID;
}

export function getAdminAuth(): Auth {
  if (!getApps().length) {
    const projectId = loadFirebaseProjectId();
    initializeApp(projectId ? {projectId} : undefined);
  }
  return getAuth();
}

export const adminAuth = getAdminAuth();

