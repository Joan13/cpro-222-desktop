import axios from 'axios';
import { REMOTE_HOST } from '../config/env';

export const apiClient = axios.create({
  baseURL: REMOTE_HOST,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    return Promise.reject(error);
  }
);

export default apiClient;
