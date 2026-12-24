import { Router } from 'express';
import { HttpError } from '../auth';
import { assets } from './assets';
import { events } from './events';
import { finance } from './finance';
import { members } from './members';
import { overview } from './overview';
import { work } from './work';

export const api = Router();

api.use(members, overview, finance, events, assets, work);
api.use((_req, _res, next) => next(new HttpError(404, 'Not found')));
