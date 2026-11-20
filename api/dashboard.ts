import { prisma } from '../api-lib/prisma.js';
import { getSessionFromRequest } from '../api-lib/auth.js';

const getOutstandingReimbursements = (job: any) =>
  (job.expenses || [])
    .filter((expense: any) => expense.paidBy === 'AGENT')
    .reduce((sum: number, expense: any) => {
      const reimbursed = (expense.reimbursementAllocations || []).reduce(
        (total: number, allocation: any) => total + Number(allocation.allocatedAmount),
        0,
      );
      return sum + Number(expense.amount) - reimbursed;
    }, 0);

// Viewer (reseller) projections: strip internal financial fields
// from job objects embedded in the dashboard payload.
const toViewerDashboardJob = (job: any) => {
  const totalServicePaid = (job.servicePayments || []).reduce(
    (sum: number, p: any) => sum + Number(p.amount),
    0,
  );
  return {
    id: job.id,
    jobReference: job.jobReference,
    purchaseDate: job.purchaseDate,
    status: job.status,
    pairsCount: job.pairsCount,
    purchaseIncident: job.purchaseIncident,
    shippingIncident: job.shippingIncident,
    store: job.store ? { id: job.store.id, name: job.store.name } : undefined,
    servicePayments: (job.servicePayments || []).map((p: any) => ({
      id: p.id,
      amount: p.amount,
      paymentDate: p.paymentDate,
      notes: p.notes,
    })),
    outstandingServiceFee: Number(job.agreedServiceFee ?? 0) - totalServicePaid,
    outstandingReimbursements: getOutstandingReimbursements(job),
  };
};

const toViewerJobRef = (job: any) => ({
  id: job.id,
  jobReference: job.jobReference,
  status: job.status,
});

export default async function handler(req: any, res: any) {
  console.log('Dashboard request received');
  console.log('Method:', req.method);
  console.log('Query:', req.query);

  const user = await getSessionFromRequest(req);
  console.log('User from session:', user);
  if (!user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    console.log('Fetching dashboard data...');
    console.log('DATABASE_URL set:', !!process.env.DATABASE_URL);
    const { startDate, endDate } = req.query;

    const dateFilter: any = {};
    if (startDate || endDate) {
      dateFilter.purchaseDate = {};
      if (startDate) dateFilter.purchaseDate.gte = new Date(startDate);
      if (endDate) dateFilter.purchaseDate.lte = new Date(endDate);
    }

    // Get all jobs with related data
    const jobs = await prisma.job.findMany({
      where: dateFilter,
      include: {
        expenses: {
          include: {
            reimbursementAllocations: true,
          },
        },
        servicePayments: true,
      },
    });

    console.log('Jobs fetched:', jobs.length);

    // Calculate metrics
    const totalJobs = jobs.length;
    const completedJobs = jobs.filter(j => j.status === 'COMPLETED').length;
    const totalPairs = jobs.reduce((sum, j) => sum + j.pairsCount, 0);
    const totalBoxes = jobs
      .filter(j => j.boxesCount !== null && j.boxesCount !== undefined)
      .reduce((sum, j) => sum + (j.boxesCount || 0), 0);

    // Service fees
    const totalServiceFeesGenerated = jobs.reduce(
      (sum, j) => sum + Number(j.agreedServiceFee),
      0
    );

    const totalServiceFeesReceived = jobs.reduce((sum, job) => {
      return sum + job.servicePayments.reduce((s, p) => s + Number(p.amount), 0);
    }, 0);

    const outstandingServiceFees = totalServiceFeesGenerated - totalServiceFeesReceived;

    // Expenses and reimbursements
    let totalExpensesAdvanced = 0;
    let totalReimbursementsReceived = 0;
    let outstandingReimbursements = 0;

    for (const job of jobs) {
      for (const expense of job.expenses) {
        // Only count agent-funded expenses
        if (expense.paidBy === 'AGENT') {
          const expenseAmount = Number(expense.amount);
          const alreadyReimbursed = expense.reimbursementAllocations.reduce(
            (sum, a) => sum + Number(a.allocatedAmount),
            0
          );

          totalExpensesAdvanced += expenseAmount;
          totalReimbursementsReceived += alreadyReimbursed;
          outstandingReimbursements += (expenseAmount - alreadyReimbursed);
        }
      }
    }

    // Recent jobs
    const recentJobs = await prisma.job.findMany({
      take: 5,
      orderBy: { purchaseDate: 'desc' },
      include: {
        store: true,
        servicePayments: true,
        expenses: {
          include: {
            reimbursementAllocations: true,
          },
        },
      },
    });
    const recentJobsWithBalances = recentJobs.map((job) => ({
      ...job,
      outstandingReimbursements: getOutstandingReimbursements(job),
    }));

    // Jobs with outstanding reimbursements
    const jobsWithOutstandingReimbursements = jobs.filter(job => {
      return job.expenses.some(expense => {
        if (expense.paidBy !== 'AGENT') return false;
        const alreadyReimbursed = expense.reimbursementAllocations.reduce(
          (sum, a) => sum + Number(a.allocatedAmount),
          0
        );
        return Number(expense.amount) - alreadyReimbursed > 0.01;
      });
    });

    // Jobs with unpaid service fees
    const jobsWithUnpaidServiceFees = jobs.filter(job => {
      const totalPaid = job.servicePayments.reduce(
        (sum, p) => sum + Number(p.amount),
        0
      );
      return Number(job.agreedServiceFee) - totalPaid > 0.01;
    });

    // Jobs with incidents
    const jobsWithIncidents = jobs.filter(
      job => job.purchaseIncident || job.shippingIncident
    );

    // Monthly activity summary - calculated programmatically
    const twelveMonthsAgo = new Date();
    twelveMonthsAgo.setMonth(twelveMonthsAgo.getMonth() - 12);

    const jobsLast12Months = await prisma.job.findMany({
      where: {
        purchaseDate: {
          gte: twelveMonthsAgo,
        },
      },
      select: {
        purchaseDate: true,
        pairsCount: true,
      },
    });

    const monthlyActivityMap = new Map<string, { job_count: number; total_pairs: number }>();

    for (const job of jobsLast12Months) {
      const monthKey = new Date(job.purchaseDate);
      monthKey.setDate(1); // Set to first day of month
      monthKey.setHours(0, 0, 0, 0);
      const monthString = monthKey.toISOString();

      if (!monthlyActivityMap.has(monthString)) {
        monthlyActivityMap.set(monthString, { job_count: 0, total_pairs: 0 });
      }

      const monthData = monthlyActivityMap.get(monthString)!;
      monthData.job_count += 1;
      monthData.total_pairs += job.pairsCount;
    }

    const monthlyActivity = Array.from(monthlyActivityMap.entries())
      .map(([month, data]) => ({
        month,
        job_count: data.job_count,
        total_pairs: data.total_pairs,
      }))
      .sort((a, b) => new Date(b.month).getTime() - new Date(a.month).getTime());

    console.log('Dashboard data calculated successfully');

    const isViewer = user.role === 'viewer';

    res.status(200).json({
      metrics: {
        totalJobs,
        completedJobs,
        totalPairs,
        totalBoxes,
        totalServiceFeesGenerated: isViewer ? 0 : totalServiceFeesGenerated,
        totalServiceFeesReceived: isViewer ? 0 : totalServiceFeesReceived,
        outstandingServiceFees,
        outstandingReimbursements,
        totalExpensesAdvanced: isViewer ? 0 : totalExpensesAdvanced,
        totalReimbursementsReceived,
      },
      recentJobs: isViewer
        ? recentJobsWithBalances.map(toViewerDashboardJob)
        : recentJobsWithBalances,
      jobsWithOutstandingReimbursements: isViewer
        ? jobsWithOutstandingReimbursements.map(toViewerJobRef)
        : jobsWithOutstandingReimbursements,
      jobsWithUnpaidServiceFees: isViewer
        ? jobsWithUnpaidServiceFees.map(toViewerJobRef)
        : jobsWithUnpaidServiceFees,
      jobsWithIncidents: isViewer
        ? jobsWithIncidents.map(toViewerJobRef)
        : jobsWithIncidents,
      monthlyActivity,
    });
  } catch (error) {
    console.error('Get dashboard error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}
