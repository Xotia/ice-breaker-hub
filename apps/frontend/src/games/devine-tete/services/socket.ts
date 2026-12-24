import { createGameConnection } from "../../../hub/gameConnection";

export const connection = createGameConnection("/devine-tete");
export const socket = connection.socket;
