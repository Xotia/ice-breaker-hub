import { createGameConnection } from "../../../hub/gameConnection";

export const connection = createGameConnection("/fauxculte");
export const socket = connection.socket;
