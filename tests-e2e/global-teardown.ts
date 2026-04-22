import { execSync } from 'node:child_process';

export default async function globalTeardown(): Promise<void> {
  try {
    execSync('docker compose down -v', { stdio: 'inherit' });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn('[e2e teardown] docker compose down failed:', (err as Error).message);
  }
}
