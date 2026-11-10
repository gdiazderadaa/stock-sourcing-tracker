import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { Reimbursement } from '../types';
import type { Job } from '../types';
import type { Expense } from '../types';
import type { ReimbursementAllocation } from '../types';
import type { ServicePayment } from '../types';
import { Plus } from 'lucide-react';
import MonthSelector from '../components/MonthSelector';

export default function Financial() {
  const [reimbursements, setReimbursements] = useState<Reimbursement[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [servicePayments, setServicePayments] = useState<ServicePayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddReimbursement, setShowAddReimbursement] = useState(false);
  const [showAddServicePayment, setShowAddServicePayment] = useState(false);
  const [selectedExpenses, setSelectedExpenses] = useState<Set<string>>(new Set());
  const [allocationAmounts, setAllocationAmounts] = useState<Record<string, number>>({});
  const [selectedExpenseAllocation, setSelectedExpenseAllocation] = useState<ReimbursementAllocation | null>(null);
  const [selectedJobsForPayment, setSelectedJobsForPayment] = useState<Set<string>>(new Set());
  const [paymentJobAmounts, setPaymentJobAmounts] = useState<Record<string, number>>({});
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const [reimbursementTotal, setReimbursementTotal] = useState<number>(0);

  useEffect(() => {
    loadData();
  }, [selectedMonth]);

  const loadData = async () => {
    try {
      let startDate: string | undefined;
      let endDate: string | undefined;

      if (selectedMonth) {
        const year = parseInt(selectedMonth.slice(0, 4));
        const month = parseInt(selectedMonth.slice(5, 7));
        startDate = new Date(year, month - 1, 1).toISOString();
        endDate = new Date(year, month, 0, 23, 59, 59).toISOString();
      }

      const [reimbursementsData, jobsData, servicePaymentsData] = await Promise.all([
        api.reimbursements.list({ startDate, endDate }),
        api.jobs.list({ startDate, endDate }),
        api.servicePayments.list({ startDate, endDate }),
      ]);
      setReimbursements(reimbursementsData);
      setJobs(jobsData);
      setServicePayments(servicePaymentsData);
    } catch (error) {
      console.error('Failed to load financial data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleExpenseSelection = (expenseId: string, outstanding: number) => {
    setSelectedExpenses((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(expenseId)) {
        newSet.delete(expenseId);
        setAllocationAmounts((prev) => {
          const newAmounts = { ...prev };
          delete newAmounts[expenseId];
          const total = Object.values(newAmounts).reduce((sum, a) => sum + a, 0);
          setReimbursementTotal(total);
          return newAmounts;
        });
      } else {
        newSet.add(expenseId);
        setAllocationAmounts((prev) => {
          const newAmounts = { ...prev, [expenseId]: outstanding };
          const total = Object.values(newAmounts).reduce((sum, a) => sum + a, 0);
          setReimbursementTotal(total);
          return newAmounts;
        });
      }
      return newSet;
    });
  };

  const handleAllocationAmountChange = (expenseId: string, amount: number) => {
    setAllocationAmounts((prev) => {
      const newAmounts = { ...prev, [expenseId]: amount };
      const total = Object.values(newAmounts).reduce((sum, a) => sum + a, 0);
      setReimbursementTotal(total);
      return newAmounts;
    });
  };

  const getTotalAllocated = () => {
    return Object.values(allocationAmounts).reduce((sum, amount) => sum + amount, 0);
  };

  const getTotalOutstanding = () => {
    let total = 0;
    for (const job of jobs) {
      if (job.expenses) {
        for (const expense of job.expenses) {
          if (expense.paidBy === 'AGENT') {
            const alreadyReimbursed = expense.reimbursementAllocations?.reduce(
              (s, a) => s + Number(a.allocatedAmount),
              0
            ) || 0;
            const outstanding = Number(expense.amount) - alreadyReimbursed;
            if (outstanding > 0) {
              total += outstanding;
            }
          }
        }
      }
    }
    return total;
  };

  const handleReimburseAll = () => {
    const newSelectedExpenses = new Set<string>();
    const newAllocationAmounts: Record<string, number> = {};
    let total = 0;

    for (const job of jobs) {
      if (job.expenses) {
        for (const expense of job.expenses) {
          if (expense.paidBy === 'AGENT') {
            const alreadyReimbursed = expense.reimbursementAllocations?.reduce(
              (s, a) => s + Number(a.allocatedAmount),
              0
            ) || 0;
            const outstanding = Number(expense.amount) - alreadyReimbursed;
            if (outstanding > 0.01) {
              newSelectedExpenses.add(expense.id);
              newAllocationAmounts[expense.id] = outstanding;
              total += outstanding;
            }
          }
        }
      }
    }

    setSelectedExpenses(newSelectedExpenses);
    setAllocationAmounts(newAllocationAmounts);
    setReimbursementTotal(total);
  };

  const handleConfirmReimbursement = async (e: React.FormEvent) => {
    e.preventDefault();
    const form = e.target as HTMLFormElement;
    const formData = new FormData(form);

    const totalAmount = reimbursementTotal || getTotalAllocated();
    const paymentDate = formData.get('paymentDate') as string;
    const paymentMethod = formData.get('paymentMethod') as string;
    const reference = formData.get('reference') as string;
    const notes = formData.get('notes') as string;

    const allocations = Array.from(selectedExpenses).map((expenseId) => ({
      expenseId,
      allocatedAmount: allocationAmounts[expenseId] || 0,
    }));

    try {
      await api.reimbursements.create({
        totalAmount,
        paymentDate,
        paymentMethod,
        reference,
        notes,
        allocations,
      });
      setShowAddReimbursement(false);
      setSelectedExpenses(new Set());
      setAllocationAmounts({});
      setReimbursementTotal(0);
      loadData();
    } catch (error) {
      console.error('Failed to create reimbursement:', error);
      alert('Failed to create reimbursement');
    }
  };

  const handleJobSelection = (jobId: string, outstanding: number) => {
    setSelectedJobsForPayment((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(jobId)) {
        newSet.delete(jobId);
        setPaymentJobAmounts((prev) => {
          const newAmounts = { ...prev };
          delete newAmounts[jobId];
          return newAmounts;
        });
      } else {
        newSet.add(jobId);
        setPaymentJobAmounts((prev) => ({
          ...prev,
          [jobId]: outstanding,
        }));
      }
      return newSet;
    });
  };

  const handlePaymentJobAmountChange = (jobId: string, amount: number) => {
    setPaymentJobAmounts((prev) => ({
      ...prev,
      [jobId]: amount,
    }));
  };

  const getTotalPaymentAmount = () => {
    return Object.values(paymentJobAmounts).reduce((sum, amount) => sum + amount, 0);
  };

  const handleConfirmServicePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const form = e.target as HTMLFormElement;
    const formData = new FormData(form);

    const paymentDate = formData.get('paymentDate') as string;
    const notes = formData.get('notes') as string;

    if (selectedJobsForPayment.size === 0) {
      alert('Please select at least one job');
      return;
    }

    try {
      for (const jobId of selectedJobsForPayment) {
        await api.servicePayments.create({
          jobId,
          amount: paymentJobAmounts[jobId] || 0,
          paymentDate,
          notes: notes || undefined,
        });
      }
      setShowAddServicePayment(false);
      setSelectedJobsForPayment(new Set());
      setPaymentJobAmounts({});
      loadData();
    } catch (error) {
      console.error('Failed to create service payment:', error);
      alert('Failed to create service payment');
    }
  };

  if (loading) {
    return <div className="text-center py-12">Loading...</div>;
  }

  // Calculate summary metrics
  const totalServiceFeesGenerated = jobs.reduce((sum, job) => sum + Number(job.agreedServiceFee), 0);
  const totalServiceFeesReceived = servicePayments.reduce((sum, payment) => sum + Number(payment.amount), 0);
  const outstandingServiceFees = totalServiceFeesGenerated - totalServiceFeesReceived;

  let totalExpensesAdvanced = 0;
  let totalReimbursementsReceived = 0;
  let outstandingReimbursements = 0;

  for (const job of jobs) {
    if (job.expenses) {
      for (const expense of job.expenses) {
        if (expense.paidBy === 'AGENT') {
          const expenseAmount = Number(expense.amount);
          const alreadyReimbursed = expense.reimbursementAllocations?.reduce(
            (sum, a) => sum + Number(a.allocatedAmount),
            0
          ) || 0;

          totalExpensesAdvanced += expenseAmount;
          totalReimbursementsReceived += alreadyReimbursed;
          outstandingReimbursements += (expenseAmount - alreadyReimbursed);
        }
      }
    }
  }

  // Get all agent-funded expenses with outstanding balances
  const outstandingExpenses: Array<{ id: string; job: Job; expense: Expense; outstanding: number }> = [];

  for (const job of jobs) {
    if (job.expenses) {
      for (const expense of job.expenses) {
        if (expense.paidBy === 'AGENT') {
          const alreadyReimbursed = expense.reimbursementAllocations?.reduce(
            (sum, a) => sum + Number(a.allocatedAmount),
            0
          ) || 0;
          const outstanding = Number(expense.amount) - alreadyReimbursed;
          if (outstanding > 0.01) {
            outstandingExpenses.push({
              id: expense.id,
              job,
              expense,
              outstanding,
            });
          }
        }
      }
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Financial Management</h1>
        <MonthSelector selectedMonth={selectedMonth} onMonthChange={setSelectedMonth} />
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-lg shadow p-6">
          <div className="text-sm text-gray-600">Service Fees Generated</div>
          <div className="text-2xl font-bold text-blue-600">£{totalServiceFeesGenerated.toFixed(2)}</div>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <div className="text-sm text-gray-600">Service Fees Received</div>
          <div className="text-2xl font-bold text-green-600">£{totalServiceFeesReceived.toFixed(2)}</div>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <div className="text-sm text-gray-600">Outstanding Service Fees</div>
          <div className={`text-2xl font-bold ${outstandingServiceFees > 0 ? 'text-orange-600' : 'text-green-600'}`}>
            £{outstandingServiceFees.toFixed(2)}
          </div>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <div className="text-sm text-gray-600">Expenses Advanced</div>
          <div className="text-2xl font-bold text-red-600">£{totalExpensesAdvanced.toFixed(2)}</div>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <div className="text-sm text-gray-600">Reimbursements Received</div>
          <div className="text-2xl font-bold text-green-600">£{totalReimbursementsReceived.toFixed(2)}</div>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <div className="text-sm text-gray-600">Outstanding Reimbursements</div>
          <div className={`text-2xl font-bold ${outstandingReimbursements > 0 ? 'text-orange-600' : 'text-green-600'}`}>
            £{outstandingReimbursements.toFixed(2)}
          </div>
        </div>
      </div>

      {/* Service Payments Section */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Service Fee Payments</h2>
          <button
            onClick={() => setShowAddServicePayment(true)}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            <Plus className="w-5 h-5" />
            Record Payment
          </button>
        </div>
        {servicePayments.length === 0 ? (
          <p className="text-gray-500">No service payments recorded</p>
        ) : (
          <div className="space-y-4">
            {servicePayments.map((payment) => (
              <div
                key={payment.id}
                className="p-4 bg-gray-50 rounded-lg"
              >
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <div className="font-medium text-lg">
                      £{Number(payment.amount).toFixed(2)}
                    </div>
                    <div className="text-sm text-gray-600">
                      {payment.job?.jobReference || 'Unknown Job'} - {payment.job?.store?.name || ''}
                    </div>
                    <div className="text-sm text-gray-600">
                      {new Date(payment.paymentDate).toLocaleDateString('en-GB')}
                    </div>
                  </div>
                </div>
                {payment.notes && (
                  <div className="mt-2 text-sm text-gray-600">{payment.notes}</div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Reimbursements Section */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Expense Reimbursements</h2>
          <button
            onClick={() => setShowAddReimbursement(true)}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            <Plus className="w-5 h-5" />
            Record Reimbursement
          </button>
        </div>

      {/* Add Service Payment Modal */}
      {showAddServicePayment && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl p-6 max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-semibold mb-4">Record Service Fee Payment</h2>
            <form onSubmit={handleConfirmServicePayment} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Payment Date
                </label>
                <input
                  type="date"
                  name="paymentDate"
                  required
                  defaultValue={new Date().toISOString().split('T')[0]}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Notes (optional)
                </label>
                <textarea
                  name="notes"
                  rows={2}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              <div className="border-t pt-4">
                <h3 className="text-md font-semibold mb-3">Select Jobs to Pay</h3>
                {jobs.length === 0 ? (
                  <p className="text-gray-500">No jobs available</p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {jobs.map((job) => {
                      const totalPaid = job.servicePayments?.reduce((sum, p) => sum + Number(p.amount), 0) || 0;
                      const outstanding = Number(job.agreedServiceFee) - totalPaid;
                      if (outstanding <= 0.01) return null;

                      return (
                        <div
                          key={job.id}
                          className={`p-3 border rounded-lg ${
                            selectedJobsForPayment.has(job.id) ? 'border-blue-500 bg-blue-50' : 'border-gray-200'
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <input
                              type="checkbox"
                              checked={selectedJobsForPayment.has(job.id)}
                              onChange={() => handleJobSelection(job.id, outstanding)}
                              className="mt-1 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                            />
                            <div className="flex-1">
                              <div className="font-medium text-sm">
                                {job.jobReference} - {job.store?.name}
                              </div>
                              <div className="text-xs text-gray-600">
                                Outstanding: £{outstanding.toFixed(2)}
                              </div>
                              {selectedJobsForPayment.has(job.id) && (
                                <div className="mt-2">
                                  <label className="block text-xs font-medium text-gray-700 mb-1">
                                    Payment Amount (£)
                                  </label>
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    max={outstanding}
                                    value={paymentJobAmounts[job.id] || outstanding}
                                    onChange={(e) =>
                                      handlePaymentJobAmountChange(job.id, Number(e.target.value))
                                    }
                                    className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                  />
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                {selectedJobsForPayment.size > 0 && (
                  <div className="mt-3 p-3 bg-gray-50 rounded-lg">
                    <div className="flex justify-between text-sm">
                      <span className="font-medium">Total Payment:</span>
                      <span className="font-bold">£{getTotalPaymentAmount().toFixed(2)}</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddServicePayment(false);
                    setSelectedJobsForPayment(new Set());
                    setPaymentJobAmounts({});
                  }}
                  className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={selectedJobsForPayment.size === 0}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Record Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Reimbursement Modal */}
      {showAddReimbursement && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl p-6 max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-semibold mb-4">Record Reimbursement</h2>
            <form onSubmit={handleConfirmReimbursement} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Total Amount (£)
                  </label>
                  <input
                    type="number"
                    name="totalAmount"
                    step="0.01"
                    min="0"
                    required
                    value={reimbursementTotal || getTotalAllocated() || ''}
                    onChange={(e) => setReimbursementTotal(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Total outstanding: £{getTotalOutstanding().toFixed(2)}
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Payment Date
                  </label>
                  <input
                    type="date"
                    name="paymentDate"
                    required
                    defaultValue={new Date().toISOString().split('T')[0]}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Payment Method
                  </label>
                  <input
                    type="text"
                    name="paymentMethod"
                    placeholder="e.g., Bank Transfer"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Reference
                  </label>
                  <input
                    type="text"
                    name="reference"
                    placeholder="e.g., Transfer reference"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Notes
                </label>
                <textarea
                  name="notes"
                  rows={2}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              <div className="border-t pt-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-md font-semibold">Select Expenses to Reimburse</h3>
                  <button
                    type="button"
                    onClick={handleReimburseAll}
                    className="text-sm text-blue-600 hover:text-blue-700 font-medium"
                  >
                    Reimburse All Outstanding
                  </button>
                </div>
                {outstandingExpenses.length === 0 ? (
                  <p className="text-gray-500">No outstanding expenses to reimburse</p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {outstandingExpenses.map((item) => (
                      <div
                        key={item.id}
                        className={`p-3 border rounded-lg ${
                          selectedExpenses.has(item.id) ? 'border-blue-500 bg-blue-50' : 'border-gray-200'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <input
                            type="checkbox"
                            checked={selectedExpenses.has(item.id)}
                            onChange={() => handleExpenseSelection(item.id, item.outstanding)}
                            className="mt-1 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                          />
                          <div className="flex-1">
                            <div className="font-medium text-sm">
                              {item.job.jobReference} - {item.expense.expenseType}
                            </div>
                            <div className="text-xs text-gray-600">
                              Outstanding: £{item.outstanding.toFixed(2)}
                            </div>
                            {selectedExpenses.has(item.id) && (
                              <div className="mt-2">
                                <label className="block text-xs font-medium text-gray-700 mb-1">
                                  Allocation Amount (£)
                                </label>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  max={item.outstanding}
                                  value={allocationAmounts[item.id] || item.outstanding}
                                  onChange={(e) =>
                                    handleAllocationAmountChange(item.id, Number(e.target.value))
                                  }
                                  className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                />
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {selectedExpenses.size > 0 && (
                  <div className="mt-3 p-3 bg-gray-50 rounded-lg">
                    <div className="flex justify-between text-sm">
                      <span className="font-medium">Total Allocated:</span>
                      <span className="font-bold">£{getTotalAllocated().toFixed(2)}</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddReimbursement(false);
                    setSelectedExpenses(new Set());
                    setAllocationAmounts({});
                    setReimbursementTotal(0);
                  }}
                  className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={selectedExpenses.size === 0}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Record Reimbursement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Expense Detail Modal */}
      {selectedExpenseAllocation && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl p-6 max-w-md w-full mx-4">
            <h2 className="text-lg font-semibold mb-4">Expense Details</h2>
            {selectedExpenseAllocation.expense ? (
              <div className="space-y-3">
                <div>
                  <div className="text-sm text-gray-600">Job Reference</div>
                  <div className="font-medium">{selectedExpenseAllocation.expense.job.jobReference}</div>
                </div>
                <div>
                  <div className="text-sm text-gray-600">Expense Type</div>
                  <div className="font-medium">{selectedExpenseAllocation.expense.expenseType}</div>
                </div>
                <div>
                  <div className="text-sm text-gray-600">Total Amount</div>
                  <div className="font-medium">£{Number(selectedExpenseAllocation.expense.amount).toFixed(2)}</div>
                </div>
                <div>
                  <div className="text-sm text-gray-600">Allocated to this Reimbursement</div>
                  <div className="font-medium text-blue-600">£{Number(selectedExpenseAllocation.allocatedAmount).toFixed(2)}</div>
                </div>
              </div>
            ) : (
              <p className="text-gray-500">Expense details not available</p>
            )}
            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setSelectedExpenseAllocation(null)}
                className="px-4 py-2 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

        {reimbursements.length === 0 ? (
          <p className="text-gray-500">No reimbursements recorded</p>
        ) : (
          <div className="space-y-4">
            {reimbursements.map((reimbursement) => (
              <div
                key={reimbursement.id}
                className="p-4 bg-gray-50 rounded-lg"
              >
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <div className="font-medium text-lg">
                      £{Number(reimbursement.totalAmount).toFixed(2)}
                    </div>
                    <div className="text-sm text-gray-600">
                      {new Date(reimbursement.paymentDate).toLocaleDateString('en-GB')}
                    </div>
                  </div>
                  <div className="text-right">
                    {reimbursement.paymentMethod && (
                      <div className="text-sm text-gray-600">{reimbursement.paymentMethod}</div>
                    )}
                    {reimbursement.reference && (
                      <div className="text-sm text-gray-600">{reimbursement.reference}</div>
                    )}
                  </div>
                </div>
                {reimbursement.allocations && reimbursement.allocations.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-gray-200">
                    <div className="text-sm font-medium mb-2">Allocations:</div>
                    <div className="space-y-1">
                      {reimbursement.allocations.map((allocation) => (
                        <div
                          key={allocation.id}
                          className="text-sm text-gray-600 flex justify-between"
                        >
                          <button
                            onClick={() => setSelectedExpenseAllocation(allocation)}
                            className="text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
                          >
                            {allocation.expense
                              ? `${allocation.expense.job.jobReference} - ${allocation.expense.expenseType}`
                              : allocation.expenseId}
                          </button>
                          <span>£{Number(allocation.allocatedAmount).toFixed(2)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {reimbursement.notes && (
                  <div className="mt-2 text-sm text-gray-600">{reimbursement.notes}</div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
