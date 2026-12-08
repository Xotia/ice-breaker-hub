import { createGameConnection } from '../../../hub/gameConnection';

export const connection = createGameConnection('/spyfall');
export const socket = connection.socket;
