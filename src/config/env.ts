export const REMOTE_HOST =
  import.meta.env.VITE_REMOTE_HOST || 'https://server.yambi.net';

export const REMOTE_HOST_WS =
  import.meta.env.VITE_REMOTE_HOST_WS || 'wss://server.yambi.net';

export const SMS_API_ID = import.meta.env.VITE_SMS_API_ID || '';
export const SMS_API_PASSWORD = import.meta.env.VITE_SMS_API_PASSWORD || '';

export const SQLITE_DB_NAME = 'assemble.db';
export const SQLITE_DB_URL = `sqlite:${SQLITE_DB_NAME}`;

export const APP_NAME = 'Yambi';
export const APP_VERSION = '0.1.0';
