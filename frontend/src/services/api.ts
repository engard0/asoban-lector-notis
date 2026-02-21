import axios from 'axios';

const API_BASE = process.env.REACT_APP_API_URL || 'http://localhost:3001/api';

const api = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
});

// Attach token
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('accessToken');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle 401
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401) {
      const refreshToken = localStorage.getItem('refreshToken');
      if (refreshToken) {
        try {
          const res = await axios.post(`${API_BASE}/auth/refresh`, { refreshToken });
          localStorage.setItem('accessToken', res.data.data.accessToken);
          localStorage.setItem('refreshToken', res.data.data.refreshToken);
          error.config.headers.Authorization = `Bearer ${res.data.data.accessToken}`;
          return api(error.config);
        } catch {
          localStorage.clear();
          window.location.href = '/login';
        }
      } else {
        localStorage.clear();
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

// Auth
export const authApi = {
  login: (email: string, password: string) => api.post('/auth/login', { email, password }),
  me: () => api.get('/auth/me'),
  refresh: (refreshToken: string) => api.post('/auth/refresh', { refreshToken }),
};

// Departments
export const departmentsApi = {
  list: () => api.get('/departments'),
  get: (id: string) => api.get(`/departments/${id}`),
};

// Notifications
export const notificationsApi = {
  list: (params?: Record<string, any>) => api.get('/notifications', { params }),
  get: (id: string) => api.get(`/notifications/${id}`),
  update: (id: string, data: any) => api.put(`/notifications/${id}`, data),
  review: (id: string, data: any) => api.post(`/notifications/${id}/review`, data),
  assignCase: (id: string, caseFileId: string) => api.post(`/notifications/${id}/assign-case`, { caseFileId }),
  getAttachments: (id: string) => api.get(`/notifications/${id}/attachments`),
};

// Tasks
export const tasksApi = {
  list: (params?: Record<string, any>) => api.get('/tasks', { params }),
  get: (id: string) => api.get(`/tasks/${id}`),
  create: (data: any) => api.post('/tasks', data),
  update: (id: string, data: any) => api.put(`/tasks/${id}`, data),
  delete: (id: string) => api.delete(`/tasks/${id}`),
  complete: (id: string) => api.post(`/tasks/${id}/complete`),
};

// Cases
export const casesApi = {
  list: (params?: Record<string, any>) => api.get('/cases', { params }),
  get: (id: string) => api.get(`/cases/${id}`),
  getNotifications: (id: string) => api.get(`/cases/${id}/notifications`),
  getTasks: (id: string) => api.get(`/cases/${id}/tasks`),
};

// Admin
export const adminApi = {
  saveImapConfig: (data: any) => api.post('/admin/imap-config', data),
  saveSheetConfig: (data: any) => api.post('/admin/sheet-config', data),
  saveDriveConfig: (data: any) => api.post('/admin/drive-config', data),
  listUsers: () => api.get('/admin/users'),
  createUser: (data: any) => api.post('/admin/users', data),
  syncCases: (departmentId: string) => api.post(`/admin/sync-cases/${departmentId}`),
};

export default api;
