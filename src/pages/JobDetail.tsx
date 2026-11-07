import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { api } from '../lib/api';
import type { Job } from '../types';
import { ArrowLeft, Edit, Trash2, Plus } from 'lucide-react';

export default function JobDetail() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [job, setJob] = useState<Job | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (id) loadJob(id);
  }, [id]);

  const loadJob = async (jobId: string) => {
    try {
      const data = await api.jobs.get(jobId);
      setJob(data);
    } catch (error) {
      console.error('Failed to load job:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm('Are you sure you want to delete this job?')) return;
    if (!id) return;

    try {
      await api.jobs.delete(id);
      navigate('/jobs');
    } catch (error) {
      console.error('Failed to delete job:', error);
      alert('Failed to delete job');
    }
  };

  const handleAddExpense = async (type: 'PURCHASE' | 'SHIPPING') => {
    if (!job) return;

    const amount = prompt(`Enter ${type.toLowerCase()} amount (£):`);
    if (!amount) return;

    const paidBy = prompt('Paid by (AGENT/RESELLER):', 'AGENT');
    if (!paidBy || !['AGENT', 'RESELLER'].includes(paidBy)) {
      alert('Invalid payment method');
      return;
    }

    try {
      await api.expenses.create({
        jobId: job.id,
        expenseType: type,
        amount: Number(amount),
        paidBy: paidBy as any,
        paymentDate: new Date().toISOString().split('T')[0],
        reimbursementStatus: paidBy === 'AGENT' ? 'PENDING' : 'NOT_REQUIRED',
      });
      loadJob(job.id);
    } catch (error) {
      console.error('Failed to add expense:', error);
      alert('Failed to add expense');
    }
  };

  const handleAddServicePayment = async () => {
    if (!job) return;

    const amount = prompt('Enter payment amount (£):');
    if (!amount) return;

    try {
      await api.servicePayments.create({
        jobId: job.id,
        amount: Number(amount),
        paymentDate: new Date().toISOString().split('T')[0],
      });
      loadJob(job.id);
    } catch (error) {
      console.error('Failed to add payment:', error);
      alert('Failed to add payment');
    }
  };

  const getStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      PURCHASED: 'bg-blue-100 text-blue-800',
      PREPARING: 'bg-yellow-100 text-yellow-800',
      READY_TO_SHIP: 'bg-purple-100 text-purple-800',
      SHIPPED: 'bg-green-100 text-green-800',
      COMPLETED: 'bg-gray-100 text-gray-800',
    };
    return colors[status] || 'bg-gray-100 text-gray-800';
  };

  if (loading) {
    return <div className="text-center py-12">Loading...</div>;
  }

  if (!job) {
    return <div className="text-center py-12 text-gray-600">Job not found</div>;
  }

  const purchaseExpense = job.expenses?.find(e => e.expenseType === 'PURCHASE');
  const shippingExpense = job.expenses?.find(e => e.expenseType === 'SHIPPING');
  const totalServicePaid = job.servicePayments?.reduce((sum, p) => sum + Number(p.amount), 0) || 0;
  const outstandingServiceFee = Number(job.agreedServiceFee) - totalServicePaid;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate('/jobs')}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{job.jobReference}</h1>
            <span
              className={`px-2 py-1 text-xs font-medium rounded-full ${getStatusColor(
                job.status
              )}`}
            >
              {job.status.replace('_', ' ')}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to={`/jobs/${job.id}/edit`}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            <Edit className="w-4 h-4" />
            Edit
          </Link>
          <button
            onClick={handleDelete}
            className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            Delete
          </button>
        </div>
      </div>

      {/* Purchase Details */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-lg font-semibold mb-4">Purchase Details</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <span className="text-sm text-gray-600">Store:</span>
            <div className="font-medium">{job.store?.name}</div>
          </div>
          <div>
            <span className="text-sm text-gray-600">Date:</span>
            <div className="font-medium">
              {new Date(job.purchaseDate).toLocaleDateString('en-GB')}
            </div>
          </div>
          <div>
            <span className="text-sm text-gray-600">Pairs:</span>
            <div className="font-medium">{job.pairsCount}</div>
          </div>
          {job.purchaseAmount && (
            <div>
              <span className="text-sm text-gray-600">Purchase Amount:</span>
              <div className="font-medium">£{Number(job.purchaseAmount).toFixed(2)}</div>
            </div>
          )}
          {job.purchasePaidBy && (
            <div>
              <span className="text-sm text-gray-600">Paid By:</span>
              <div className="font-medium">{job.purchasePaidBy}</div>
            </div>
          )}
        </div>
        {job.purchaseIncident && (
          <div className="mt-4 p-3 bg-orange-50 border border-orange-200 rounded-lg">
            <div className="font-medium text-orange-800">Purchase Incident</div>
            <div className="text-sm text-orange-700">{job.purchaseIncidentNotes}</div>
          </div>
        )}
      </div>

      {/* Preparation Details */}
      {(job.preparationDate || job.boxesCount) && (
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-lg font-semibold mb-4">Preparation Details</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <span className="text-sm text-gray-600">Date:</span>
              <div className="font-medium">
                {job.preparationDate
                  ? new Date(job.preparationDate).toLocaleDateString('en-GB')
                  : '-'}
              </div>
            </div>
            <div>
              <span className="text-sm text-gray-600">Boxes:</span>
              <div className="font-medium">{job.boxesCount || '-'}</div>
            </div>
          </div>
        </div>
      )}

      {/* Shipping Details */}
      {(job.shipmentDate || job.courierId) && (
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-lg font-semibold mb-4">Shipping Details</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <span className="text-sm text-gray-600">Date:</span>
              <div className="font-medium">
                {job.shipmentDate
                  ? new Date(job.shipmentDate).toLocaleDateString('en-GB')
                  : '-'}
              </div>
            </div>
            <div>
              <span className="text-sm text-gray-600">Courier:</span>
              <div className="font-medium">{job.courier?.name || '-'}</div>
            </div>
            <div>
              <span className="text-sm text-gray-600">Tracking:</span>
              <div className="font-medium">{job.trackingNumber || '-'}</div>
            </div>
            <div>
              <span className="text-sm text-gray-600">Cost:</span>
              <div className="font-medium">
                {job.shippingCost ? `£${Number(job.shippingCost).toFixed(2)}` : '-'}
              </div>
            </div>
            {job.shippingPaidBy && (
              <div>
                <span className="text-sm text-gray-600">Paid By:</span>
                <div className="font-medium">{job.shippingPaidBy}</div>
              </div>
            )}
          </div>
          {job.shippingIncident && (
            <div className="mt-4 p-3 bg-orange-50 border border-orange-200 rounded-lg">
              <div className="font-medium text-orange-800">Shipping Incident</div>
              <div className="text-sm text-orange-700">{job.shippingIncidentNotes}</div>
            </div>
          )}
          {job.shipmentNotes && (
            <div className="mt-4">
              <span className="text-sm text-gray-600">Notes:</span>
              <div className="text-sm">{job.shipmentNotes}</div>
            </div>
          )}
        </div>
      )}

      {/* Expenses */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Expenses</h2>
          <div className="flex gap-2">
            <button
              onClick={() => handleAddExpense('PURCHASE')}
              className="flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm"
            >
              <Plus className="w-4 h-4" />
              Add Purchase
            </button>
            <button
              onClick={() => handleAddExpense('SHIPPING')}
              className="flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm"
            >
              <Plus className="w-4 h-4" />
              Add Shipping
            </button>
          </div>
        </div>

        {purchaseExpense && (
          <div className="p-4 bg-gray-50 rounded-lg mb-3">
            <div className="flex justify-between items-center">
              <div>
                <div className="font-medium">Purchase Expense</div>
                <div className="text-sm text-gray-600">
                  Paid by: {purchaseExpense.paidBy}
                </div>
              </div>
              <div className="text-right">
                <div className="font-medium">£{Number(purchaseExpense.amount).toFixed(2)}</div>
                <div className="text-sm text-gray-600">
                  {purchaseExpense.reimbursementStatus.replace('_', ' ')}
                </div>
              </div>
            </div>
          </div>
        )}

        {shippingExpense && (
          <div className="p-4 bg-gray-50 rounded-lg">
            <div className="flex justify-between items-center">
              <div>
                <div className="font-medium">Shipping Expense</div>
                <div className="text-sm text-gray-600">
                  Paid by: {shippingExpense.paidBy}
                </div>
              </div>
              <div className="text-right">
                <div className="font-medium">£{Number(shippingExpense.amount).toFixed(2)}</div>
                <div className="text-sm text-gray-600">
                  {shippingExpense.reimbursementStatus.replace('_', ' ')}
                </div>
              </div>
            </div>
          </div>
        )}

        {!purchaseExpense && !shippingExpense && (
          <p className="text-gray-500">No expenses recorded</p>
        )}
      </div>

      {/* Service Fee */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Service Fee</h2>
          <button
            onClick={handleAddServicePayment}
            className="flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm"
          >
            <Plus className="w-4 h-4" />
            Add Payment
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 bg-gray-50 rounded-lg">
            <div className="text-sm text-gray-600">Agreed Fee</div>
            <div className="text-xl font-bold">£{Number(job.agreedServiceFee).toFixed(2)}</div>
          </div>
          <div className="p-4 bg-gray-50 rounded-lg">
            <div className="text-sm text-gray-600">Received</div>
            <div className="text-xl font-bold">£{totalServicePaid.toFixed(2)}</div>
          </div>
          <div
            className={`p-4 rounded-lg ${
              outstandingServiceFee > 0 ? 'bg-orange-50' : 'bg-green-50'
            }`}
          >
            <div className="text-sm text-gray-600">Outstanding</div>
            <div className="text-xl font-bold">£{outstandingServiceFee.toFixed(2)}</div>
          </div>
        </div>

        {job.servicePayments && job.servicePayments.length > 0 && (
          <div className="mt-4">
            <h3 className="font-medium mb-2">Payment History</h3>
            <div className="space-y-2">
              {job.servicePayments.map((payment) => (
                <div
                  key={payment.id}
                  className="flex justify-between p-3 bg-gray-50 rounded-lg"
                >
                  <div>
                    <div className="font-medium">£{Number(payment.amount).toFixed(2)}</div>
                    <div className="text-sm text-gray-600">
                      {new Date(payment.paymentDate).toLocaleDateString('en-GB')}
                    </div>
                  </div>
                  {payment.notes && (
                    <div className="text-sm text-gray-600">{payment.notes}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Notes */}
      {job.generalNotes && (
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-lg font-semibold mb-4">Notes</h2>
          <p className="text-gray-700">{job.generalNotes}</p>
        </div>
      )}
    </div>
  );
}
