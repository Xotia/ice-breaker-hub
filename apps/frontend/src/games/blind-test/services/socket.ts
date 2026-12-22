import { createGameConnection } from '../../../hub/gameConnection';

export const connection = createGameConnection('/blind-test');
export const socket = connection.socket;
