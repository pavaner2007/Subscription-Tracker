import axios, { AxiosError } from 'axios';
import type { ProblemDetail } from '../types/api';

export const TOKEN_STORAGE_KEY = 'subtrack_token';
export const USER_STORAGE_KEY = 'subtrack_user';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ProblemDetail>) => {
    const status = error.response?.status;
    const requestUrl = error.config?.url || '';
    const isAuthEndpoint = requestUrl.includes('/auth/login') || requestUrl.includes('/auth/register');

    if (status === 401 && !isAuthEndpoint) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(USER_STORAGE_KEY);
      window.dispatchEvent(new Event('subtrack:unauthorized'));
      if (window.location.pathname !== '/login' && window.location.pathname !== '/register') {
        window.location.replace('/login');
      }
    }
    return Promise.reject(error);
  }
);

export interface ParsedApiError {
  message: string;
  fieldErrors: Record<string, string>;
}

export function parseApiError(error: unknown, fallback = 'Something went wrong. Please try again.'): ParsedApiError {
  if (axios.isAxiosError<ProblemDetail>(error)) {
    const data = error.response?.data;
    if (data && typeof data === 'object') {
      const fieldErrors = data.errors && typeof data.errors === 'object' ? data.errors : {};
      const firstFieldMsg = Object.values(fieldErrors)[0];
      const message = data.detail || firstFieldMsg || data.title || fallback;
      return { message, fieldErrors };
    }
    if (error.message === 'Network Error') {
      return {
        message: 'Unable to reach the backend server at ' + API_BASE_URL + '. Make sure Spring Boot is running.',
        fieldErrors: {},
      };
    }
  }
  return { message: fallback, fieldErrors: {} };
}
