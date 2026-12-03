import axios from 'axios';
import toast from 'react-hot-toast';
import i18n from '../i18n';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('sharekaro_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  config.headers['X-Language'] = localStorage.getItem('sharekaro_language') || 'en';
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401 && error.config?.headers?.Authorization) {
      localStorage.removeItem('sharekaro_token');
      localStorage.removeItem('sharekaro_user');
      window.dispatchEvent(new Event('sharekaro:logout'));
    }
    const config = error.config;
    const isColdStart = !error.response || [502, 503, 504].includes(error.response.status);
    const isSensitiveWrite = config?.method === 'post' && (/\/auth\/(register|verify-otp|reset-password)|\/payments\//).test(config.url || '');
    if (config && isColdStart && !isSensitiveWrite && !config.__sharekaroRetried) {
      config.__sharekaroRetried = true;
      toast(i18n.t('common.waking'), { id: 'sharekaro-cold-start' });
      await new Promise((resolve) => window.setTimeout(resolve, 1800));
      return api.request(config);
    }
    return Promise.reject(error);
  },
);

export const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

export function errorKey(error) {
  return error?.response?.data?.code || 'SERVER_ERROR';
}
