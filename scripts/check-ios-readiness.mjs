/**
 * Script de verificación previa a EAS Build (iOS) y despliegue OAuth (Debian 13).
 * Ejecutar con: npm run check:ios
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const checks = [];

function check(name, passed, detail, required = true) {
  checks.push({ name, passed, detail, required });
}

const appJson = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
const easJson = JSON.parse(fs.readFileSync(path.join(root, 'eas.json'), 'utf8'));
const expo = appJson.expo ?? {};

check(
  'iOS Bundle Identifier configurado',
  Boolean(expo.ios?.bundleIdentifier && expo.ios.bundleIdentifier !== 'com.example.app'),
  expo.ios?.bundleIdentifier ?? 'Falta ios.bundleIdentifier'
);

check(
  'ProMotion 120fps habilitado (CADisableMinimumFrameDurationOnPhone)',
  expo.ios?.infoPlist?.CADisableMinimumFrameDurationOnPhone === true,
  String(expo.ios?.infoPlist?.CADisableMinimumFrameDurationOnPhone)
);

check(
  'Permiso de notificaciones iOS descrito',
  Boolean(expo.ios?.infoPlist?.NSUserNotificationsUsageDescription),
  expo.ios?.infoPlist?.NSUserNotificationsUsageDescription ? 'Configurado' : 'Faltante'
);

check(
  'Icono de aplicación (assets/icon.png)',
  fs.existsSync(path.join(root, 'assets/icon.png')),
  fs.existsSync(path.join(root, 'assets/icon.png')) ? 'Presente' : 'Falta assets/icon.png'
);

check(
  'Splash personalizado (assets/splash-icon.png)',
  fs.existsSync(path.join(root, 'assets/splash-icon.png')),
  fs.existsSync(path.join(root, 'assets/splash-icon.png')) ? 'Presente' : 'Falta assets/splash-icon.png'
);

check(
  'Perfiles EAS Build (development / preview / production)',
  Boolean(easJson.build?.development && easJson.build?.preview && easJson.build?.production),
  'Perfiles listos en eas.json'
);

check(
  'EAS Project ID vinculado (eas init)',
  Boolean(expo.extra?.eas?.projectId && expo.extra.eas.projectId !== 'REPLACE_WITH_EAS_PROJECT_ID'),
  expo.extra?.eas?.projectId ?? 'Sin configurar',
  false
);

check(
  'Archivo .env local creado',
  fs.existsSync(path.join(root, '.env')),
  fs.existsSync(path.join(root, '.env'))
    ? 'Presente (recuerda no incluir NOTION_CLIENT_SECRET aquí)'
    : 'Pendiente: copiar .env.example -> .env antes de conectar Notion OAuth',
  false
);

check(
  'Proxy OAuth para Debian 13 presente',
  fs.existsSync(path.join(root, 'server/notion-oauth-proxy/src/index.ts')) &&
    fs.existsSync(path.join(root, 'server/notion-oauth-proxy/deploy/pulso-oauth.service')),
  'Listo en server/notion-oauth-proxy/'
);

console.log('\n=== PULSO — Diagnóstico de preparación iOS / EAS / Debian ===\n');
let hardFailures = 0;
for (const c of checks) {
  const badge = c.passed ? '[OK]' : c.required ? '[ERROR]' : '[PENDIENTE]';
  console.log(`${badge} ${c.name} — ${c.detail}`);
  if (!c.passed && c.required) hardFailures += 1;
}
console.log('');

if (hardFailures > 0) {
  console.error(`Faltan ${hardFailures} requisitos obligatorios antes de compilar.`);
  process.exit(1);
}
console.log('Todos los requisitos obligatorios del proyecto están listos para EAS Build.');
