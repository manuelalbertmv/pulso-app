/**
 * Generador de identificadores únicos compatible con React Native y Node.js
 * sin requerir acceso de red ni dependencias pesadas.
 */
export function generateId(prefix?: string): string {
  const randomPart = () =>
    Math.floor((1 + Math.random()) * 0x10000)
      .toString(16)
      .substring(1);

  const uuid = `${randomPart()}${randomPart()}-${randomPart()}-4${randomPart().slice(1)}-${(
    8 + Math.floor(Math.random() * 4)
  ).toString(16)}${randomPart().slice(1)}-${randomPart()}${randomPart()}${randomPart()}`;

  return prefix ? `${prefix}_${uuid}` : uuid;
}
