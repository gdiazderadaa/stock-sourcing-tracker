const API_BASE = '/api';

export async function fetchAPI(endpoint: string, options?: RequestInit) {
  const url = `${API_BASE}${endpoint}`;

  // Add session token from localStorage if available
  const token = localStorage.getItem('session_token');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (options?.headers) {
    if (options.headers instanceof Headers) {
      options.headers.forEach((value, key) => {
        headers[key] = value;
      });
    } else if (Array.isArray(options.headers)) {
      options.headers.forEach(([key, value]) => {
        headers[key] = value;
      });
    } else {
      Object.assign(headers, options.headers);
    }
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  console.log(`Fetching ${url} with token:`, !!token);

  const response = await fetch(url, {
    ...options,
    headers,
  });

  console.log(`Response status: ${response.status}`);

  if (!response.ok) {
    let error;
    try {
      error = await response.json();
    } catch {
      error = { error: 'API request failed' };
    }
    console.error('API Error:', error);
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
    check: () =>
      fetchAPI('/auth?action=check'),
  },
  jobs: {
    list: (params?: {
      status?: string;
      search?: string;
      startDate?: string;
      endDate?: string;
      courierId?: string;
      minPurchaseAmount?: string;
      maxPurchaseAmount?: string;
      minServiceFee?: string;
      maxServiceFee?: string;
      hasIncidents?: string;
    }) => {
      const searchParams = new URLSearchParams();
      if (params?.status) searchParams.append('status', params.status);
      if (params?.search) searchParams.append('search', params.search);
      if (params?.startDate) searchParams.append('startDate', params.startDate);
      if (params?.endDate) searchParams.append('endDate', params.endDate);
      if (params?.courierId) searchParams.append('courierId', params.courierId);
      if (params?.minPurchaseAmount) searchParams.append('minPurchaseAmount', params.minPurchaseAmount);
      if (params?.maxPurchaseAmount) searchParams.append('maxPurchaseAmount', params.maxPurchaseAmount);
      if (params?.minServiceFee) searchParams.append('minServiceFee', params.minServiceFee);
      if (params?.maxServiceFee) searchParams.append('maxServiceFee', params.maxServiceFee);
      if (params?.hasIncidents) searchParams.append('hasIncidents', params.hasIncidents);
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
    registerShipment: (id: string, data: {
      shipmentDate?: string;
      courierId?: string;
      shippingPaidBy?: 'AGENT' | 'RESELLER';
      boxes: Array<{
        boxNumber?: number;
        trackingNumber?: string;
        shippingCost?: number | null;
        shippedAt?: string;
      }>;
    }) =>
      fetchAPI(`/jobs?id=${id}`, {
        method: 'PUT',
        body: JSON.stringify({ shipmentRegistration: data }),
      }),
    deleteParcel: (jobId: string, parcelId: string) =>
      fetchAPI(`/jobs?id=${jobId}&parcelId=${parcelId}`, {
        method: 'DELETE',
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
    update: (id: string, data: any) =>
      fetchAPI(`/stores?id=${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      fetchAPI(`/stores?id=${id}`, {
        method: 'DELETE',
      }),
  },
  couriers: {
    list: () => fetchAPI('/couriers'),
    create: (data: any) =>
      fetchAPI('/couriers', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: any) =>
      fetchAPI(`/couriers?id=${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      fetchAPI(`/couriers?id=${id}`, {
        method: 'DELETE',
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
    delete: (id: string) =>
      fetchAPI(`/expenses?id=${id}`, {
        method: 'DELETE',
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
    list: (params?: { startDate?: string; endDate?: string }) => {
      const searchParams = new URLSearchParams();
      if (params?.startDate) searchParams.append('startDate', params.startDate);
      if (params?.endDate) searchParams.append('endDate', params.endDate);
      const query = searchParams.toString();
      return fetchAPI(`/service-payments${query ? `?${query}` : ''}`);
    },
    create: (data: any) =>
      fetchAPI('/service-payments', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  },
  reimbursements: {
    list: (params?: { startDate?: string; endDate?: string }) => {
      const searchParams = new URLSearchParams();
      if (params?.startDate) searchParams.append('startDate', params.startDate);
      if (params?.endDate) searchParams.append('endDate', params.endDate);
      const query = searchParams.toString();
      return fetchAPI(`/reimbursements${query ? `?${query}` : ''}`);
    },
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
