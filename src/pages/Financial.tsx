import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { Reimbursement, Job, Expense } from '../types';
import { Plus, PoundSterling } from 'lucide-react';

export default function Financial() {
  const [reimbursements, setReimbursements] = useState<Reimbursement[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddReimbursement, setShowAddReimbursement] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [reimbursementsData, jobsData] = await Promise.all([
        api.reimbursements.list(),
        api.jobs.list(),
      ]);
      setReimbursements(reimbursementsData);
      setJobs(jobsData);
    } catch (error) {
      console.error('Failed to load financial data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAddReimbursement = async (e: React.FormEvent) => {
    e.preventDefault();
    const form = e.target as HTMLFormElement;
    const formData = new FormData(form);

    const totalAmount = Number(formData.get('totalAmount'));
    const paymentDate = formData.get('paymentDate') as string;
    const paymentMethod = formData.get('paymentMethod') as string;
    const reference = formData.get('reference') as string;
    const notes = formData.get('notes') as string;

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

    if (outstandingExpenses.length === 0) {
      alert('No outstanding expenses to reimburse');
      return;
    }

    // Simple allocation dialog - in production, this should be a proper UI
    const allocationsText = prompt(
      'Enter allocations as "expenseId:amount" pairs, separated by commas\n\nAvailable expenses:\n' +
        outstandingExpenses
          .map(
            (e) =>
              `${e.expense.id}: ${e.job.jobReference} - £${e.outstanding.toFixed(2)}`
          )
          .join('\n')
    );

    if (!allocationsText) return;

    const allocations = allocationsText.split(',').map((part) => {
      const [expenseId, amount] = part.trim().split(':');
      return { expenseId, allocatedAmount: Number(amount) };
    });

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
      loadData();
    } catch (error) {
      console.error('Failed to create reimbursement:', error);
      alert('Failed to create reimbursement');
    }
  };

  if (loading) {
    return <div className="text-center py-12">Loading...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Financial Management</h1>
        <button
          onClick={() => setShowAddReimbursement(true)}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
        >
          <Plus className="w-5 h-5" />
          Record Reimbursement
        </button>
      </div>

      {/* Add Reimbursement Modal */}
      {showAddReimbursement && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl p-6 max-w-lg w-full mx-4">
            <h2 className="text-lg font-semibold mb-4">Record Reimbursement</h2>
            <form onSubmit={handleAddReimbursement} className="space-y-4">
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
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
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
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Notes
                </label>
                <textarea
                  name="notes"
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setShowAddReimbursement(false)}
                  className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Next: Allocate
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reimbursements List */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-lg font-semibold mb-4">Reimbursement History</h2>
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
                          <span>
                            {allocation.expense?.job?.jobReference} - {allocation.expense?.expenseType}
                          </span>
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
