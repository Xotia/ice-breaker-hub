import { createGameConnection } from '../../../hub/gameConnection';

export const connection = createGameConnection('/rank-king');
export const socket = connection.socket;
