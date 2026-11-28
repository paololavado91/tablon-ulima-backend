import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const scrypt = promisify(scryptCallback);
export async function cifrar(clave) {
  const sal = randomBytes(16).toString('hex');
  const resultado = await scrypt(clave, sal, 64);
  return `scrypt:${sal}:${resultado.toString('hex')}`;
}
export async function verificar(clave, guardada) {
  if (typeof clave !== 'string' || typeof guardada !== 'string') return false;
  const [tipo, sal, hash] = guardada.split(':');
  if (tipo !== 'scrypt' || !sal || !hash) return false;
  const resultado = await scrypt(clave, sal, 64);
  const esperado = Buffer.from(hash, 'hex');
  return resultado.length === esperado.length && timingSafeEqual(resultado, esperado);
}
