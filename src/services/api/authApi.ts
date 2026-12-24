import { request } from './httpClient';

export interface AuthUser {
  id: string;
  username: string;
  role: 'receptionist' | 'doctor';
  name: string;
  doctorId?: string | null;
}

export interface LoginResponse {
  success: boolean;
  token: string;
  user: AuthUser;
}

export const authApi = {
  login: async (username: string, password: string, force: boolean = false): Promise<LoginResponse> => {
    return request<LoginResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password, force })
    });
  },

  heartbeat: async (): Promise<{ success: boolean }> => {
    return request<{ success: boolean }>('/api/auth/heartbeat', {
      method: 'POST'
    });
  },

  me: async (): Promise<{ success: boolean; user: AuthUser }> => {
    return request<{ success: boolean; user: AuthUser }>('/api/auth/me', {
      method: 'GET'
    });
  },

  logout: async (): Promise<{ success: boolean }> => {
    return request<{ success: boolean }>('/api/auth/logout', {
      method: 'POST'
    });
  }
};
