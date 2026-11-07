const API_BASE = '/api';

export async function fetchAPI(endpoint: string, options?: RequestInit) {
  const url = `${API_BASE}${endpoint}`;
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'API request failed');
  }

  return response.json();
}

export const api = {
  auth: {
    login: (email: string, password: string) =>
      fetchAPI('/auth', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }),
    logout: () =>
      fetchAPI('/auth?action=logout', {
        method: 'POST',
      }),
  },
  jobs: {
    list: (params?: { status?: string; search?: string; startDate?: string; endDate?: string }) => {
      const searchParams = new URLSearchParams();
      if (params?.status) searchParams.append('status', params.status);
      if (params?.search) searchParams.append('search', params.search);
      if (params?.startDate) searchParams.append('startDate', params.startDate);
      if (params?.endDate) searchParams.append('endDate', params.endDate);
      const query = searchParams.toString();
      return fetchAPI(`/jobs${query ? `?${query}` : ''}`);
    },
    get: (id: string) => fetchAPI(`/jobs?id=${id}`),
    create: (data: any) =>
      fetchAPI('/jobs', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: any) =>
      fetchAPI(`/jobs?id=${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      fetchAPI(`/jobs?id=${id}`, {
        method: 'DELETE',
      }),
  },
  stores: {
    list: () => fetchAPI('/stores'),
    create: (data: any) =>
      fetchAPI('/stores', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  },
  couriers: {
    list: () => fetchAPI('/couriers'),
    create: (data: any) =>
      fetchAPI('/couriers', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  },
  expenses: {
    create: (data: any) =>
      fetchAPI('/expenses', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: any) =>
      fetchAPI(`/expenses?id=${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
  },
  giftCards: {
    create: (data: any) =>
      fetchAPI('/gift-cards', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  },
  servicePayments: {
    create: (data: any) =>
      fetchAPI('/service-payments', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  },
  reimbursements: {
    list: () => fetchAPI('/reimbursements'),
    create: (data: any) =>
      fetchAPI('/reimbursements', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  },
  settings: {
    get: () => fetchAPI('/settings'),
    update: (data: any) =>
      fetchAPI('/settings', {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
  },
  dashboard: {
    get: (params?: { startDate?: string; endDate?: string }) => {
      const searchParams = new URLSearchParams();
      if (params?.startDate) searchParams.append('startDate', params.startDate);
      if (params?.endDate) searchParams.append('endDate', params.endDate);
      const query = searchParams.toString();
      return fetchAPI(`/dashboard${query ? `?${query}` : ''}`);
    },
  },
};
