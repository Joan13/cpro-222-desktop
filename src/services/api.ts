import axios from 'axios';
import { remote_host } from '../config/Constants';

export const apiClient = axios.create({
  baseURL: remote_host,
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
