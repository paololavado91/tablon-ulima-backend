import RepositoryBase from './RepositoryBase.js';
import { User, Recovery } from '../db/models/index.js';
export const usuarios = new RepositoryBase(User);
export const recuperaciones = new RepositoryBase(Recovery);
export function bloquearCuentas(ids, transaction) {
  return User.findAll({
    where: { id: [...new Set(ids)] },
    order: [['id', 'ASC']],
    transaction,
    lock: transaction.LOCK.UPDATE,
  });
}
