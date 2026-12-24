export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string) || '';

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
  };
}


let activeRequestsCount = 0;
const networkListeners = new Set<(count: number) => void>();

export function subscribeNetworkActivity(cb: (count: number) => void) {
  networkListeners.add(cb);
  cb(activeRequestsCount);
  return () => {
    networkListeners.delete(cb);
  };
}

function notifyNetworkListeners() {
  networkListeners.forEach(cb => {
    try {
      cb(activeRequestsCount);
    } catch (_) {}
  });
}

// Track in-flight GET requests to prevent duplicate concurrent network calls during React StrictMode mount cycles
const inFlightGetRequests = new Map<string, Promise<any>>();

export async function request<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const method = (options?.method || 'GET').toUpperCase();
  const url = `${API_BASE_URL}${endpoint}`;

  // If an identical GET request is currently pending, share its promise instead of creating duplicate network traffic
  if (method === 'GET' && inFlightGetRequests.has(url)) {
    return inFlightGetRequests.get(url)! as Promise<T>;
  }

  const executeRequest = async (): Promise<T> => {
    activeRequestsCount++;
    notifyNetworkListeners();
    const headers: Record<string, string> = {
      'Accept': 'application/json',
      ...(options?.headers as Record<string, string>)
    };

    const token = typeof window !== 'undefined' ? localStorage.getItem('clinic_auth_token') : null;
    if (token && !headers['Authorization']) {
      headers['Authorization'] = `Bearer ${token}`;
      headers['x-session-token'] = token;
    }

    if (options?.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    const response = await fetch(url, {
      ...options,
      credentials: 'include',
      headers
    });

    let body: any = null;
    try {
      body = await response.json();
    } catch (_) {
      // response body was empty or not json
    }

    if (!response.ok || (body && body.success === false)) {
      const rawError = body?.error;
      const errorMsg =
        typeof rawError === 'string'
          ? rawError
          : typeof rawError?.message === 'string'
            ? rawError.message
            : typeof rawError?.error === 'string'
              ? rawError.error
              : `خطای سرور (${response.status})`;
      
      if (response.status === 401 && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('clinic:unauthorized'));
      }
      const err: any = new Error(errorMsg);
      err.status = response.status;
      err.body = body;
      throw err;
    }

    try {
      return (body?.data !== undefined ? body.data : body) as T;
    } finally {
      activeRequestsCount--;
      notifyNetworkListeners();
    }
  };

  if (method === 'GET') {
    const promise = executeRequest().finally(() => {
      inFlightGetRequests.delete(url);
    });
    inFlightGetRequests.set(url, promise);
    return promise;
  }

  return executeRequest();
}

