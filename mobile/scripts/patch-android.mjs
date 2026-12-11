import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mobileDir = path.resolve(__dirname, '..');
const androidDir = path.join(mobileDir, 'android');

if (!fs.existsSync(androidDir)) {
  console.error('[patch-android] mobile/android does not exist. Run "npx cap add android" first.');
  process.exit(1);
}

// Enable LAN HTTP cleartext relay in AndroidManifest.xml (Android 9+)
const manifestPath = path.join(androidDir, 'app', 'src', 'main', 'AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  const xml = fs.readFileSync(manifestPath, 'utf-8');
  if (!xml.includes('android:usesCleartextTraffic')) {
    const patched = xml.replace(
      '<application',
      '<application android:usesCleartextTraffic="true"'
    );
    fs.writeFileSync(manifestPath, patched, 'utf-8');
  }
}

console.log('[patch-android] Enabled LAN cleartext relay in AndroidManifest.xml.');
