// Exécuté après « npx cap add android » : ajoute sonnerie d'appel, permissions, icônes.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.cwd());
const app = path.join(root, 'android/app');
const main = path.join(app, 'src/main');
const base = JSON.parse(fs.readFileSync(path.join(root, 'capacitor.config.json'), 'utf8')).server.url;

// 1. Java
const pkg = path.join(main, 'java/com/lifetime/app');
fs.mkdirSync(pkg, { recursive: true });
for (const f of ['MainActivity.java', 'LifetimeMessagingService.java', 'CallActionReceiver.java']) {
  fs.writeFileSync(path.join(pkg, f), fs.readFileSync(path.join(root, 'native', f), 'utf8').replace('__BASE_URL__', base));
}
fs.mkdirSync(path.join(main, 'res/drawable'), { recursive: true });
fs.copyFileSync(path.join(root, 'native/ic_stat.xml'), path.join(main, 'res/drawable/ic_stat.xml'));

// 2. Manifeste
const mp = path.join(main, 'AndroidManifest.xml');
let m = fs.readFileSync(mp, 'utf8');
const perms = ['POST_NOTIFICATIONS', 'USE_FULL_SCREEN_INTENT', 'WAKE_LOCK', 'VIBRATE', 'RECORD_AUDIO', 'CAMERA', 'MODIFY_AUDIO_SETTINGS'];
const add = perms.filter(p => !m.includes(`android.permission.${p}"`)).map(p => `    <uses-permission android:name="android.permission.${p}" />`).join('\n');
m = m.replace('<application', add + '\n\n    <application');
m = m.replace(/<activity([^>]*android:name="[^"]*MainActivity")/, '<activity android:showWhenLocked="true" android:turnScreenOn="true"$1');
const comps = `
        <service android:name=".LifetimeMessagingService" android:exported="false">
            <intent-filter android:priority="100">
                <action android:name="com.google.firebase.MESSAGING_EVENT" />
            </intent-filter>
        </service>
        <receiver android:name=".CallActionReceiver" android:exported="false" />
`;
m = m.replace('</application>', comps + '    </application>');
fs.writeFileSync(mp, m);

// 3. Dépendance Firebase Messaging (le service natif l'utilise directement)
const gp = path.join(app, 'build.gradle');
let g = fs.readFileSync(gp, 'utf8');
if (!g.includes('firebase-messaging')) g = g.replace(/dependencies\s*\{/, "dependencies {\n    implementation 'com.google.firebase:firebase-messaging:23.4.1'");
fs.writeFileSync(gp, g);

// 4. Icônes : logo Lifetime sur toutes les densités, sans icône adaptative
const icon = path.resolve(root, '../frontend/icons/icon-192.png');
const res = path.join(main, 'res');
for (const d of fs.readdirSync(res)) {
  if (d.startsWith('mipmap-anydpi')) fs.rmSync(path.join(res, d), { recursive: true, force: true });
  else if (d.startsWith('mipmap-')) for (const n of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png']) fs.copyFileSync(icon, path.join(res, d, n));
}
console.log('Android patché pour', base);
