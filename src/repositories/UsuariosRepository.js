import RepositoryBase from './RepositoryBase.js';
import { User, Recovery } from '../db/models/index.js';
export const usuarios = new RepositoryBase(User);
export const recuperaciones = new RepositoryBase(Recovery);
