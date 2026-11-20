export interface User {
  id: string;
  email: string;
}

export interface Store {
  id: string;
  name: string;
  active: boolean;
}

export interface Courier {
  id: string;
  name: string;
  active: boolean;
  provider: 'ROYAL_MAIL' | 'EVRI' | 'OTHER';
}

export interface Parcel {
  id: string;
  jobId: string;
  boxNumber: number;
  trackingNumber?: string;
  shippingCost?: number;
  trackingStatus?: string;
  trackingUpdatedAt?: string;
  shippedAt?: string;
}

export interface Expense {
  id: string;
  jobId: string;
  expenseType: 'PURCHASE' | 'SHIPPING';
  amount: number;
  paidBy: 'AGENT' | 'RESELLER';
  paymentDate?: string;
  reimbursementStatus: 'NOT_REQUIRED' | 'PENDING' | 'PARTIALLY_REIMBURSED' | 'FULLY_REIMBURSED';
  outstandingAmount?: number;
  createdAt: string;
  updatedAt: string;
  reimbursementAllocations?: ReimbursementAllocation[];
}

export interface GiftCard {
  id: string;
  jobId: string;
  amountReceived: number;
  amountUsed: number;
  receivedDate: string;
  notes?: string;
  createdAt: string;
}

export interface ServicePayment {
  id: string;
  jobId: string;
  amount: number;
  paymentDate: string;
  notes?: string;
  createdAt: string;
  job?: {
    id: string;
    jobReference: string;
    store?: {
      id: string;
      name: string;
    };
  };
}

export interface ReimbursementAllocation {
  id: string;
  reimbursementId: string;
  expenseId: string;
  allocatedAmount: number;
  createdAt: string;
  reimbursement?: Reimbursement;
  expense?: {
    id: string;
    expenseType: string;
    amount: number;
    job: {
      jobReference: string;
    };
  };
}

export interface Reimbursement {
  id: string;
  totalAmount: number;
  paymentDate: string;
  paymentMethod?: string;
  reference?: string;
  notes?: string;
  createdAt: string;
  allocations?: ReimbursementAllocation[];
}

export type JobStatus = 'PURCHASED' | 'PREPARING' | 'PARTIALLY_SHIPPED' | 'SHIPPED' | 'COMPLETED';

export interface Job {
  id: string;
  jobReference: string;
  purchaseDate: string;
  storeId: string;
  pairsCount: number;
  purchaseAmount?: number;
  purchasePaidBy?: 'AGENT' | 'RESELLER';
  purchaseIncident: boolean;
  purchaseIncidentNotes?: string;
  preparationDate?: string;
  boxesCount?: number;
  shipmentDate?: string;
  courierId?: string;
  shippingCost?: number;
  shippingCostIsPartial?: boolean;
  pricedBoxesCount?: number;
  shippedBoxesCount?: number;
  expectedBoxes?: number;
  shippingPaidBy?: 'AGENT' | 'RESELLER';
  shippingIncident: boolean;
  shippingIncidentNotes?: string;
  shipmentNotes?: string;
  status: JobStatus;
  agreedServiceFee: number;
  generalNotes?: string;
  createdAt: string;
  updatedAt: string;
  store?: Store;
  courier?: Courier;
  parcels?: Parcel[];
  expenses?: Expense[];
  giftCards?: GiftCard[];
  servicePayments?: ServicePayment[];
  totalServicePayments?: number;
  totalReimbursements?: number;
  outstandingServiceFee?: number;
  outstandingReimbursements?: number;
}

export interface Settings {
  id: string;
  defaultServiceFee: number;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardMetrics {
  totalJobs: number;
  completedJobs: number;
  totalPairs: number;
  totalBoxes: number;
  totalServiceFeesGenerated: number;
  totalServiceFeesReceived: number;
  outstandingServiceFees: number;
  outstandingReimbursements: number;
  totalExpensesAdvanced: number;
  totalReimbursementsReceived: number;
}

export interface DashboardData {
  metrics: DashboardMetrics;
  recentJobs: Job[];
  jobsWithOutstandingReimbursements: Job[];
  jobsWithUnpaidServiceFees: Job[];
  jobsWithIncidents: Job[];
  monthlyActivity: any[];
}
