import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import type { Courier, Expense, Job, Parcel } from '../types';
import { ArrowLeft, Edit, Trash2, Plus, Save, X } from 'lucide-react';

interface ShipmentBoxDraft {
  boxNumber?: number;
  trackingNumber: string;
  shippingCost: string;
  shippedAt: string;
}

interface RegistrationDraft {
  isEdit: boolean;
  shipmentDate: string;
  courierId: string;
  shippingPaidBy: '' | 'AGENT' | 'RESELLER';
  boxesToSend: string;
  maxBoxes: number;
  slots: number[];
  boxes: ShipmentBoxDraft[];
}

interface ShipmentDraft {
  shipmentDate: string;
  courierId: string;
  shipmentNotes: string;
}

const getTodayDate = () => {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${today.getFullYear()}-${month}-${day}`;
};

const getTrackingUrl = (provider: string | undefined, courierName: string | undefined, trackingNumber: string) => {
  const courier = `${provider ?? ''} ${courierName ?? ''}`.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const encodedTrackingNumber = encodeURIComponent(trackingNumber);
  if (courier.includes('ROYALMAIL')) {
    return `https://www.royalmail.com/track-your-item#/tracking-results/${encodedTrackingNumber}`;
  }
  if (courier.includes('EVRI')) {
    return `https://www.evri.com/track/parcel/${encodedTrackingNumber}`;
  }
  return undefined;
};

export default function JobDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isViewer } = useAuth();

  const [job, setJob] = useState<Job | null>(null);
  const [loading, setLoading] = useState(true);
  const [couriers, setCouriers] = useState<Courier[]>([]);
  const [showShipmentEditor, setShowShipmentEditor] = useState(false);
  const [savingShipment, setSavingShipment] = useState(false);
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [savingRegistration, setSavingRegistration] = useState(false);
  const [registrationDraft, setRegistrationDraft] = useState<RegistrationDraft>({
    isEdit: false,
    shipmentDate: getTodayDate(),
    courierId: '',
    shippingPaidBy: '',
    boxesToSend: '1',
    maxBoxes: 0,
    slots: [],
    boxes: [],
  });
  const [shipmentDraft, setShipmentDraft] = useState<ShipmentDraft>({
    shipmentDate: getTodayDate(),
    courierId: '',
    shipmentNotes: '',
  });
  const [showAddPayment, setShowAddPayment] = useState(false);
  const [showAddReimbursement, setShowAddReimbursement] = useState(false);
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [expenseType, setExpenseType] = useState<'PURCHASE' | 'SHIPPING'>('PURCHASE');
  const [selectedExpenses, setSelectedExpenses] = useState<Set<string>>(new Set());
  const [allocationAmounts, setAllocationAmounts] = useState<Record<string, number>>({});
  const [reimbursementTotal, setReimbursementTotal] = useState<number>(0);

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

  const openShipmentEditor = async () => {
    if (!job) return;
    try {
      const courierOptions = await api.couriers.list();
      setCouriers(courierOptions);
      setShipmentDraft({
        shipmentDate: job.shipmentDate
          ? new Date(job.shipmentDate).toISOString().split('T')[0]
          : getTodayDate(),
        courierId: job.courierId || '',
        shipmentNotes: job.shipmentNotes || '',
      });
      setShowShipmentEditor(true);
    } catch (error) {
      console.error('Failed to load couriers:', error);
      alert('Unable to load couriers. Please try again.');
    }
  };

  const handleSaveShipment = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!job) return;
    setSavingShipment(true);
    try {
      const updatedJob = await api.jobs.update(job.id, {
        shipmentDate: shipmentDraft.shipmentDate,
        courierId: shipmentDraft.courierId,
        shipmentNotes: shipmentDraft.shipmentNotes.trim(),
      });
      setJob(updatedJob);
      setShowShipmentEditor(false);
    } catch (error) {
      console.error('Failed to save shipment:', error);
      alert('Unable to save shipment details. Please try again.');
    } finally {
      setSavingShipment(false);
    }
  };

  const openRegisterModal = async (editParcel?: Parcel) => {
    if (!job) return;
    try {
      const courierOptions = await api.couriers.list();
      setCouriers(courierOptions);
      const baseDraft = {
        shipmentDate: job.shipmentDate
          ? new Date(job.shipmentDate).toISOString().split('T')[0]
          : getTodayDate(),
        courierId: job.courierId || '',
        shippingPaidBy: (job.shippingPaidBy || 'AGENT') as '' | 'AGENT' | 'RESELLER',
      };

      if (editParcel) {
        setRegistrationDraft({
          ...baseDraft,
          isEdit: true,
          boxesToSend: '1',
          maxBoxes: 1,
          slots: [editParcel.boxNumber],
          boxes: [{
            boxNumber: editParcel.boxNumber,
            trackingNumber: editParcel.trackingNumber || '',
            shippingCost: editParcel.shippingCost?.toString() || '',
            shippedAt: editParcel.shippedAt
              ? new Date(editParcel.shippedAt).toISOString().split('T')[0]
              : getTodayDate(),
          }],
        });
      } else {
        const parcels = job.parcels || [];
        const expected = job.expectedBoxes
          ?? job.boxesCount
          ?? Math.max(0, ...parcels.map((parcel) => parcel.boxNumber));
        const pendingByBox = new Map(
          parcels.filter((parcel) => !parcel.shippedAt).map((parcel) => [parcel.boxNumber, parcel]),
        );
        const freeSlots = Array.from({ length: expected }, (_, index) => index + 1)
          .filter((boxNumber) => !parcels.some((parcel) => parcel.boxNumber === boxNumber && parcel.shippedAt));
        const maxBoxes = freeSlots.length;
        const initialCount = Math.min(1, maxBoxes);
        setRegistrationDraft({
          ...baseDraft,
          isEdit: false,
          boxesToSend: String(initialCount),
          maxBoxes,
          slots: freeSlots,
          boxes: freeSlots.slice(0, initialCount).map((boxNumber) => {
            const parcel = pendingByBox.get(boxNumber);
            return {
              boxNumber,
              trackingNumber: parcel?.trackingNumber || '',
              shippingCost: parcel?.shippingCost?.toString() || '',
              shippedAt: '',
            };
          }),
        });
      }
      setShowRegisterModal(true);
    } catch (error) {
      console.error('Failed to load couriers:', error);
      alert('Unable to load couriers. Please try again.');
    }
  };

  const handleBoxesToSendChange = (value: string) => {
    const count = Math.max(0, Math.min(Number(value) || 0, registrationDraft.maxBoxes));
    const pendingByBox = new Map(
      (job?.parcels || []).filter((parcel) => !parcel.shippedAt).map((parcel) => [parcel.boxNumber, parcel]),
    );
    setRegistrationDraft((current) => ({
      ...current,
      boxesToSend: value,
      boxes: Array.from({ length: count }, (_, index) => current.boxes[index] || {
        boxNumber: current.slots[index],
        trackingNumber: pendingByBox.get(current.slots[index])?.trackingNumber || '',
        shippingCost: pendingByBox.get(current.slots[index])?.shippingCost?.toString() || '',
        shippedAt: '',
      }),
    }));
  };

  const updateRegistrationBox = (index: number, field: keyof ShipmentBoxDraft, value: string) => {
    setRegistrationDraft((current) => ({
      ...current,
      boxes: current.boxes.map((box, boxIndex) =>
        boxIndex === index ? { ...box, [field]: value } : box,
      ),
    }));
  };

  const handleRegisterShipment = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!job || registrationDraft.boxes.length === 0) return;
    setSavingRegistration(true);
    try {
      const updatedJob = await api.jobs.registerShipment(job.id, {
        shipmentDate: registrationDraft.shipmentDate || undefined,
        courierId: registrationDraft.courierId || undefined,
        shippingPaidBy: registrationDraft.shippingPaidBy || undefined,
        boxes: registrationDraft.boxes.map((box) => ({
          boxNumber: box.boxNumber,
          trackingNumber: box.trackingNumber.trim(),
          shippingCost: box.shippingCost === '' ? null : Number(box.shippingCost),
          shippedAt: box.shippedAt || undefined,
        })),
      });
      setJob(updatedJob);
      setShowRegisterModal(false);
    } catch (error) {
      console.error('Failed to register shipment:', error);
      alert(error instanceof Error ? error.message : 'Unable to register the shipment. Please try again.');
    } finally {
      setSavingRegistration(false);
    }
  };

  const handleDeleteParcel = async (parcel: Parcel) => {
    if (!job) return;
    if (!window.confirm(`Delete Box ${parcel.boxNumber} and undo its shipment registration?`)) return;

    try {
      const updatedJob = await api.jobs.deleteParcel(job.id, parcel.id);
      setJob(updatedJob);
    } catch (error) {
      console.error('Failed to delete box:', error);
      alert(error instanceof Error ? error.message : 'Unable to delete this box. Please try again.');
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

  const handleAddExpense = (type: 'PURCHASE' | 'SHIPPING') => {
    setExpenseType(type);
    setShowAddExpense(true);
  };

  const handleConfirmAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!job) return;

    const form = e.target as HTMLFormElement;
    const formData = new FormData(form);
    const amount = Number(formData.get('amount'));
    const paidBy = formData.get('paidBy') as string;
    const paymentDate = formData.get('paymentDate') as string;

    if (!paidBy || !['AGENT', 'RESELLER'].includes(paidBy)) {
      alert('Invalid payment method');
      return;
    }

    try {
      await api.expenses.create({
        jobId: job.id,
        expenseType: expenseType,
        amount,
        paidBy: paidBy as any,
        paymentDate,
        reimbursementStatus: paidBy === 'AGENT' ? 'PENDING' : 'NOT_REQUIRED',
      });
      setShowAddExpense(false);
      loadJob(job.id);
    } catch (error) {
      console.error('Failed to add expense:', error);
      alert('Failed to add expense');
    }
  };

  const canDeleteExpense = (expense: Expense) =>
    !expense.reimbursementAllocations || expense.reimbursementAllocations.length === 0;

  const handleDeleteExpense = async (expenseId: string) => {
    if (!job) return;
    if (!window.confirm('Delete this expense?')) return;

    try {
      await api.expenses.delete(expenseId);
      loadJob(job.id);
    } catch (error) {
      console.error('Failed to delete expense:', error);
      alert(error instanceof Error ? error.message : 'Failed to delete expense');
    }
  };

  const handleAddServicePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!job) return;

    const form = e.target as HTMLFormElement;
    const formData = new FormData(form);
    const amount = Number(formData.get('amount'));
    const paymentDate = formData.get('paymentDate') as string;
    const notes = formData.get('notes') as string;

    try {
      await api.servicePayments.create({
        jobId: job.id,
        amount,
        paymentDate,
        notes: notes || undefined,
      });
      setShowAddPayment(false);
      loadJob(job.id);
    } catch (error) {
      console.error('Failed to add payment:', error);
      alert('Failed to add payment');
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
    if (!job?.expenses) return 0;
    return job.expenses
      .filter((e) => e.paidBy === 'AGENT')
      .reduce((sum, expense) => {
        const alreadyReimbursed = expense.reimbursementAllocations?.reduce(
          (s, a) => s + Number(a.allocatedAmount),
          0
        ) || 0;
        const outstanding = Number(expense.amount) - alreadyReimbursed;
        return sum + (outstanding > 0 ? outstanding : 0);
      }, 0);
  };

  const handleReimburseAll = () => {
    if (!job?.expenses) return;

    const newSelectedExpenses = new Set<string>();
    const newAllocationAmounts: Record<string, number> = {};
    let total = 0;

    job.expenses
      .filter((e) => e.paidBy === 'AGENT')
      .forEach((expense) => {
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
      });

    setSelectedExpenses(newSelectedExpenses);
    setAllocationAmounts(newAllocationAmounts);
    setReimbursementTotal(total);
  };

  const handleConfirmReimbursement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!job) return;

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
      loadJob(job.id);
    } catch (error) {
      console.error('Failed to create reimbursement:', error);
      alert('Failed to create reimbursement');
    }
  };

  const getStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      PURCHASED: 'bg-blue-100 text-blue-800',
      PREPARING: 'bg-yellow-100 text-yellow-800',
      PARTIALLY_SHIPPED: 'bg-orange-100 text-orange-800',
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
  const outstandingServiceFee = job.outstandingServiceFee
    ?? (Number(job.agreedServiceFee ?? 0) - totalServicePaid);
  const boxCount = Math.max(
    job.boxesCount || 0,
    ...(job.parcels?.map((parcel) => parcel.boxNumber) || []),
  );
  const parcelByBoxNumber = new Map((job.parcels || []).map((parcel) => [parcel.boxNumber, parcel]));
  const registeredBoxesCount = job.parcels?.filter((parcel) => parcel.shippedAt).length || 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate('/jobs')}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex flex-wrap items-center gap-3">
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
        {!isViewer && (
          <div className="flex w-full gap-2 sm:w-auto">
            <Link
              to={`/jobs/${job.id}/edit`}
              className="flex flex-1 items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors sm:flex-none"
            >
              <Edit className="w-4 h-4" />
              Edit
            </Link>
            <button
              onClick={handleDelete}
              className="flex flex-1 items-center justify-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors sm:flex-none"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
          </div>
        )}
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
        <div className="min-w-0 bg-white rounded-lg shadow p-4 sm:p-6">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-lg font-semibold">Shipping Details</h2>
            {!isViewer && (
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                <button
                  type="button"
                  onClick={() => openRegisterModal()}
                  disabled={boxCount === 0 || registeredBoxesCount >= boxCount}
                  className="w-full rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                >
                  Register shipment
                </button>
                <button
                  type="button"
                  onClick={openShipmentEditor}
                  className="w-full rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 sm:w-auto"
                >
                  {job.shipmentDate || job.courierId ? 'Edit shipment details' : 'Set shipment details'}
                </button>
              </div>
            )}
          </div>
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
              <span className="text-sm text-gray-600">Shipping Cost Total:</span>
              <div className="font-medium">
                {job.shippingCost != null ? `£${Number(job.shippingCost).toFixed(2)}` : 'Not provided'}
                {job.shippingCostIsPartial && <span className="ml-2 text-sm font-normal text-amber-700">Partial</span>}
              </div>
            </div>
            {job.shippingPaidBy && (
              <div>
                <span className="text-sm text-gray-600">Paid By:</span>
                <div className="font-medium">{job.shippingPaidBy}</div>
              </div>
            )}
          </div>
          {boxCount > 0 ? (
            <div className="mt-5 border-t border-gray-100 pt-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-gray-800">Boxes</h3>
                <span className="text-sm text-gray-600">
                  {registeredBoxesCount} of {boxCount} registered as sent
                </span>
              </div>
              <div className="divide-y divide-gray-100">
                {Array.from({ length: boxCount }, (_, index) => index + 1).map((boxNumber) => {
                  const parcel = parcelByBoxNumber.get(boxNumber);
                  const trackingUrl = parcel?.trackingNumber
                    ? getTrackingUrl(job.courier?.provider, job.courier?.name, parcel.trackingNumber)
                    : undefined;

                  return (
                    <div
                      key={parcel?.id || boxNumber}
                      className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-medium">Box {boxNumber}</span>
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          parcel?.shippedAt ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'
                        }`}>
                          {parcel?.shippedAt
                            ? `Sent on ${new Date(parcel.shippedAt).toLocaleDateString('en-GB')}`
                            : 'Not sent'}
                        </span>
                      </div>
                      {parcel?.shippedAt && (
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                          {parcel.trackingNumber && (
                            trackingUrl ? (
                              <a href={trackingUrl} target="_blank" rel="noreferrer" className="font-medium text-blue-700 underline hover:text-blue-900">
                                {parcel.trackingNumber}
                              </a>
                            ) : (
                              <span className="text-gray-700">{parcel.trackingNumber}</span>
                            )
                          )}
                          {parcel.shippingCost != null && (
                            <span className="text-gray-700">£{Number(parcel.shippingCost).toFixed(2)}</span>
                          )}
                          {!isViewer && (
                            <>
                              <button
                                type="button"
                                onClick={() => openRegisterModal(parcel)}
                                className="font-medium text-blue-700 underline hover:text-blue-900"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteParcel(parcel)}
                                className="inline-flex items-center gap-1 font-medium text-red-600 hover:text-red-800"
                                title={`Delete Box ${boxNumber}`}
                              >
                                <Trash2 className="h-4 w-4" />
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="mt-5 border-t border-gray-100 pt-4 text-sm text-gray-600">
              Set the number of boxes in the job details before registering shipments.
            </p>
          )}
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
          {!job.shipmentDate && !job.courierId && boxCount === 0 && (
            <p className="text-sm text-gray-600">Add shipment information when the job has been dispatched.</p>
          )}
        </div>

      {/* Expenses */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-semibold">Expenses</h2>
          {!isViewer && (
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
              <button
                onClick={() => handleAddExpense('PURCHASE')}
                className="flex w-full items-center justify-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm sm:w-auto"
              >
                <Plus className="w-4 h-4" />
                Add Purchase
              </button>
              <button
                onClick={() => handleAddExpense('SHIPPING')}
                className="flex w-full items-center justify-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm sm:w-auto"
              >
                <Plus className="w-4 h-4" />
                Add Shipping
              </button>
              <button
                onClick={() => setShowAddReimbursement(true)}
                className="flex w-full items-center justify-center gap-2 px-3 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors text-sm sm:w-auto"
              >
                <Plus className="w-4 h-4" />
                Record Reimbursement
              </button>
            </div>
          )}
        </div>

        {purchaseExpense && (
          <div className="p-4 bg-gray-50 rounded-lg mb-3">
            <div className="flex justify-between items-center">
              <div>
                <div className="font-medium">Purchase Expense</div>
                {purchaseExpense.paidBy && (
                  <div className="text-sm text-gray-600">
                    Paid by: {purchaseExpense.paidBy}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-3">
                {!isViewer && (
                  <button
                    onClick={() => handleDeleteExpense(purchaseExpense.id)}
                    disabled={!canDeleteExpense(purchaseExpense)}
                    title={canDeleteExpense(purchaseExpense) ? 'Delete expense' : 'Cannot delete: reimbursement recorded'}
                    className="p-1.5 text-gray-400 hover:text-red-600 transition-colors disabled:opacity-40 disabled:hover:text-gray-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <div className="text-right">
                  <div className="font-medium">£{Number(purchaseExpense.amount).toFixed(2)}</div>
                  <div className="text-sm text-gray-600">
                    {purchaseExpense.reimbursementStatus.replace('_', ' ')}
                  </div>
                  {isViewer && purchaseExpense.outstandingAmount != null && purchaseExpense.outstandingAmount > 0 && (
                    <div className="text-sm text-orange-600">
                      Outstanding: £{purchaseExpense.outstandingAmount.toFixed(2)}
                    </div>
                  )}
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
                {shippingExpense.paidBy && (
                  <div className="text-sm text-gray-600">
                    Paid by: {shippingExpense.paidBy}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-3">
                {!isViewer && (
                  <button
                    onClick={() => handleDeleteExpense(shippingExpense.id)}
                    disabled={!canDeleteExpense(shippingExpense)}
                    title={canDeleteExpense(shippingExpense) ? 'Delete expense' : 'Cannot delete: reimbursement recorded'}
                    className="p-1.5 text-gray-400 hover:text-red-600 transition-colors disabled:opacity-40 disabled:hover:text-gray-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <div className="text-right">
                  <div className="font-medium">£{Number(shippingExpense.amount).toFixed(2)}</div>
                  <div className="text-sm text-gray-600">
                    {shippingExpense.reimbursementStatus.replace('_', ' ')}
                  </div>
                  {isViewer && shippingExpense.outstandingAmount != null && shippingExpense.outstandingAmount > 0 && (
                    <div className="text-sm text-orange-600">
                      Outstanding: £{shippingExpense.outstandingAmount.toFixed(2)}
                    </div>
                  )}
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
          {!isViewer && (
            <button
              onClick={() => setShowAddPayment(true)}
              className="flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm"
            >
              <Plus className="w-4 h-4" />
              Record Payment
            </button>
          )}
        </div>

        <div className={`grid grid-cols-1 gap-4 ${isViewer ? 'md:grid-cols-2' : 'md:grid-cols-3'}`}>
          {!isViewer && (
            <div className="p-4 bg-gray-50 rounded-lg">
              <div className="text-sm text-gray-600">Agreed Fee</div>
              <div className="text-xl font-bold">£{Number(job.agreedServiceFee).toFixed(2)}</div>
            </div>
          )}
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

      {/* Add Payment Modal */}
      {showAddPayment && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl p-6 max-w-md w-full mx-4">
            <h2 className="text-lg font-semibold mb-4">Record Service Fee Payment</h2>
            <form onSubmit={handleAddServicePayment} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Payment Amount (£)
                </label>
                <input
                  type="number"
                  name="amount"
                  step="0.01"
                  min="0"
                  required
                  placeholder="Enter amount"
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
                  Notes (optional)
                </label>
                <textarea
                  name="notes"
                  rows={2}
                  placeholder="Payment reference or notes..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setShowAddPayment(false)}
                  className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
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
                {(!job?.expenses || job.expenses.filter(e => e.paidBy === 'AGENT').length === 0) ? (
                  <p className="text-gray-500">No agent-paid expenses to reimburse</p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {job.expenses
                      .filter((e) => e.paidBy === 'AGENT')
                      .map((expense) => {
                        const alreadyReimbursed = expense.reimbursementAllocations?.reduce(
                          (sum, a) => sum + Number(a.allocatedAmount),
                          0
                        ) || 0;
                        const outstanding = Number(expense.amount) - alreadyReimbursed;
                        if (outstanding <= 0.01) return null;

                        return (
                          <div
                            key={expense.id}
                            className={`p-3 border rounded-lg ${
                              selectedExpenses.has(expense.id) ? 'border-blue-500 bg-blue-50' : 'border-gray-200'
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <input
                                type="checkbox"
                                checked={selectedExpenses.has(expense.id)}
                                onChange={() => handleExpenseSelection(expense.id, outstanding)}
                                className="mt-1 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                              />
                              <div className="flex-1">
                                <div className="font-medium text-sm">
                                  {expense.expenseType}
                                </div>
                                <div className="text-xs text-gray-600">
                                  Outstanding: £{outstanding.toFixed(2)}
                                </div>
                                {selectedExpenses.has(expense.id) && (
                                  <div className="mt-2">
                                    <label className="block text-xs font-medium text-gray-700 mb-1">
                                      Allocation Amount (£)
                                    </label>
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      max={outstanding}
                                      value={allocationAmounts[expense.id] || outstanding}
                                      onChange={(e) =>
                                        handleAllocationAmountChange(expense.id, Number(e.target.value))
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
                  className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Record Reimbursement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Expense Modal */}
      {showAddExpense && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl p-6 max-w-md w-full mx-4">
            <h2 className="text-lg font-semibold mb-4">
              Add {expenseType === 'PURCHASE' ? 'Purchase' : 'Shipping'} Expense
            </h2>
            <form onSubmit={handleConfirmAddExpense} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Amount (£)
                </label>
                <input
                  type="number"
                  name="amount"
                  step="0.01"
                  min="0"
                  required
                  placeholder="Enter amount"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Paid By
                </label>
                <select
                  name="paidBy"
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">Select payment method</option>
                  <option value="AGENT">Agent (You)</option>
                  <option value="RESELLER">Reseller</option>
                </select>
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
              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setShowAddExpense(false)}
                  className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Add Expense
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {showShipmentEditor && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
          <div className="max-h-[95vh] w-full max-w-2xl overflow-y-auto rounded-t-xl bg-white shadow-xl sm:max-h-[90vh] sm:rounded-xl">
            <form onSubmit={handleSaveShipment} className="space-y-5 p-4 sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold text-gray-900">Shipping details</h2>
                  <p className="mt-1 text-sm text-gray-600">
                    Set the shared courier and date here. Register each box separately below; the job is marked as shipped only when every box is registered.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowShipmentEditor(false)}
                  aria-label="Close shipment form"
                  className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="min-w-0">
                  <label className="mb-1 block text-sm font-medium text-gray-700">Shipment date *</label>
                  <input
                    type="date"
                    required
                    value={shipmentDraft.shipmentDate}
                    onChange={(event) => setShipmentDraft({ ...shipmentDraft, shipmentDate: event.target.value })}
                    className="w-full min-w-0 rounded-lg border border-gray-300 px-3 py-2 focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="min-w-0">
                  <label className="mb-1 block text-sm font-medium text-gray-700">Courier *</label>
                  <select
                    required
                    value={shipmentDraft.courierId}
                    onChange={(event) => setShipmentDraft({ ...shipmentDraft, courierId: event.target.value })}
                    className="w-full min-w-0 rounded-lg border border-gray-300 px-3 py-2 focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Select a courier</option>
                    {couriers.map((courier) => (
                      <option key={courier.id} value={courier.id}>{courier.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="min-w-0">
                <label className="mb-1 block text-sm font-medium text-gray-700">Shipment notes</label>
                <textarea
                  rows={2}
                  value={shipmentDraft.shipmentNotes}
                  onChange={(event) => setShipmentDraft({ ...shipmentDraft, shipmentNotes: event.target.value })}
                  className="w-full min-w-0 rounded-lg border border-gray-300 px-3 py-2 focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex flex-col-reverse gap-3 border-t border-gray-100 pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setShowShipmentEditor(false)}
                  className="w-full rounded-lg border border-gray-300 px-4 py-2 hover:bg-gray-50 sm:w-auto"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingShipment}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                >
                  <Save className="h-4 w-4" />
                  {savingShipment ? 'Saving...' : 'Save shipping details'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Register Shipment Modal */}
      {showRegisterModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
          <div className="max-h-[95vh] w-full max-w-2xl overflow-y-auto rounded-t-xl bg-white shadow-xl sm:max-h-[90vh] sm:rounded-xl">
            <form onSubmit={handleRegisterShipment} className="space-y-5 p-4 sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold text-gray-900">
                    {registrationDraft.isEdit && registrationDraft.boxes[0]?.boxNumber
                      ? `Edit box ${registrationDraft.boxes[0].boxNumber} shipment`
                      : 'Register shipment'}
                  </h2>
                  <p className="mt-1 text-sm text-gray-600">
                    Choose how many boxes are being sent and fill in the tracking number, cost (leave empty for prepaid labels) and send date for each one.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRegisterModal(false)}
                  aria-label="Close shipment form"
                  className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="min-w-0">
                  <label className="mb-1 block text-sm font-medium text-gray-700">Shipment date</label>
                  <input
                    type="date"
                    value={registrationDraft.shipmentDate}
                    onChange={(event) => setRegistrationDraft({ ...registrationDraft, shipmentDate: event.target.value })}
                    className="w-full min-w-0 rounded-lg border border-gray-300 px-3 py-2 focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="min-w-0">
                  <label className="mb-1 block text-sm font-medium text-gray-700">Courier *</label>
                  <select
                    required
                    value={registrationDraft.courierId}
                    onChange={(event) => setRegistrationDraft({ ...registrationDraft, courierId: event.target.value })}
                    className="w-full min-w-0 rounded-lg border border-gray-300 px-3 py-2 focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Select a courier</option>
                    {couriers.map((courier) => (
                      <option key={courier.id} value={courier.id}>{courier.name}</option>
                    ))}
                  </select>
                </div>
                <div className="min-w-0">
                  <label className="mb-1 block text-sm font-medium text-gray-700">Shipping paid by</label>
                  <select
                    value={registrationDraft.shippingPaidBy}
                    onChange={(event) => setRegistrationDraft({ ...registrationDraft, shippingPaidBy: event.target.value as RegistrationDraft['shippingPaidBy'] })}
                    className="w-full min-w-0 rounded-lg border border-gray-300 px-3 py-2 focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Not set</option>
                    <option value="AGENT">Agent (You)</option>
                    <option value="RESELLER">Reseller</option>
                  </select>
                </div>
              </div>

              {registrationDraft.maxBoxes > 1 && (
                <div className="max-w-xs">
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Boxes to send (max {registrationDraft.maxBoxes})
                  </label>
                  <input
                    type="number"
                    min="1"
                    max={registrationDraft.maxBoxes}
                    required
                    value={registrationDraft.boxesToSend}
                    onChange={(event) => handleBoxesToSendChange(event.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              )}

              <div className="space-y-4">
                {registrationDraft.boxes.map((box, index) => (
                  <div key={box.boxNumber ?? index} className="rounded-lg border border-gray-200 p-4">
                    <div className="mb-3 font-medium text-gray-800">
                      Box {box.boxNumber ?? registrationDraft.slots[index] ?? index + 1}
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="min-w-0">
                        <label className="mb-1 block text-sm text-gray-600">Tracking number</label>
                        <input
                          type="text"
                          value={box.trackingNumber}
                          onChange={(event) => updateRegistrationBox(index, 'trackingNumber', event.target.value)}
                          className="w-full min-w-0 rounded-lg border border-gray-300 px-3 py-2 focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div className="min-w-0">
                        <label className="mb-1 block text-sm text-gray-600">Shipping cost (£)</label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={box.shippingCost}
                          onChange={(event) => updateRegistrationBox(index, 'shippingCost', event.target.value)}
                          placeholder="Prepaid"
                          className="w-full min-w-0 rounded-lg border border-gray-300 px-3 py-2 focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div className="min-w-0">
                        <label className="mb-1 block text-sm text-gray-600">Sent on</label>
                        <input
                          type="date"
                          value={box.shippedAt}
                          onChange={(event) => updateRegistrationBox(index, 'shippedAt', event.target.value)}
                          className="w-full min-w-0 rounded-lg border border-gray-300 px-3 py-2 focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-col-reverse gap-3 border-t border-gray-100 pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setShowRegisterModal(false)}
                  className="w-full rounded-lg border border-gray-300 px-4 py-2 hover:bg-gray-50 sm:w-auto"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingRegistration || registrationDraft.boxes.length === 0}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-green-600 px-4 py-2 text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                >
                  <Save className="h-4 w-4" />
                  {savingRegistration
                    ? 'Saving...'
                    : registrationDraft.isEdit
                      ? 'Save box shipment'
                      : `Register ${registrationDraft.boxes.length} box${registrationDraft.boxes.length === 1 ? '' : 'es'}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
