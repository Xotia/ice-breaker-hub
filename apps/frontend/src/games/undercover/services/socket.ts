import { createGameConnection } from '../../../hub/gameConnection';

export const connection = createGameConnection('/undercover');
export const socket = connection.socket;
