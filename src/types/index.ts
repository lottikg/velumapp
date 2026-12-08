export interface SavedUser {
  id: string;
  name: string;
  hasSession: boolean;
}

export interface Server {
  id: string;
  name: string;
  url: string;
  allowInvalidCerts: boolean;
  users: SavedUser[];
  activeUserId: string | null;
}

export interface ServersState {
  servers: Server[];
  activeServerId: string | null;
}

export interface ServerInput {
  id?: string;
  name: string;
  url: string;
  allowInvalidCerts: boolean;
}

export interface ServerInfo {
  url: string;
  serverName: string;
  version: string;
}
