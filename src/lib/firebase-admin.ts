import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import * as fs from 'fs';
import * as path from 'path';

const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
let firebaseConfig: any = { projectId: '' };

try {
  if (fs.existsSync(configPath)) {
    firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  }
} catch (error) {
  console.warn("Could not read firebase-applet-config.json:", error);
}

// With FIREBASE_AUTH_EMULATOR_HOST set, firebase-admin accepts UNSIGNED emulator tokens, so anyone could
// sign in as anyone. That is only acceptable for local development (npm run dev:emulator).
if (process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  if (process.env.NODE_ENV === 'production') {
    console.error('[auth] FIREBASE_AUTH_EMULATOR_HOST is ignored in production; verifying real Firebase tokens.');
    delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
  } else {
    console.warn(`[auth] LOCAL AUTH EMULATOR MODE (${process.env.FIREBASE_AUTH_EMULATOR_HOST}): emulator tokens are trusted. Never use this outside your laptop.`);
  }
}

if (!getApps().length) {
  initializeApp({
    projectId: firebaseConfig.projectId,
  });
}

export const adminAuth = getAuth();
