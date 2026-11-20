import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import type { JobStatus, Parcel, Store } from '../types';
import type { Courier } from '../types';
import { ArrowLeft, Save } from 'lucide-react';

interface ParcelDraft {
  trackingNumber: string;
  shippingCost: string;
}

export default function JobForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = !!id;

  const [stores, setStores] = useState<Store[]>([]);
  const [couriers, setCouriers] = useState<Courier[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [formData, setFormData] = useState({
    purchaseDate: new Date().toISOString().split('T')[0],
    storeId: '',
    pairsCount: 1,
    purchaseAmount: '',
    purchasePaidBy: '' as 'AGENT' | 'RESELLER' | '',
    purchaseIncident: false,
    purchaseIncidentNotes: '',
    preparationDate: '',
    boxesCount: '',
    shipmentDate: '',
    courierId: '',
    parcels: [] as ParcelDraft[],
    legacyShippingCost: '',
    shippingPaidBy: '' as 'AGENT' | 'RESELLER' | '',
    shippingIncident: false,
    shippingIncidentNotes: '',
    shipmentNotes: '',
    status: 'PURCHASED' as JobStatus,
    agreedServiceFee: 10,
    generalNotes: '',
  });

  useEffect(() => {
    loadData();
  }, [id]);

  const loadData = async () => {
    try {
      const [storesData, couriersData] = await Promise.all([
        api.stores.list(),
        api.couriers.list(),
      ]);

      setStores(storesData);
      setCouriers(couriersData);

      if (isEdit && id) {
        const jobData = await api.jobs.get(id);
        setFormData({
          purchaseDate: new Date(jobData.purchaseDate).toISOString().split('T')[0],
          storeId: jobData.storeId,
          pairsCount: jobData.pairsCount,
          purchaseAmount: jobData.purchaseAmount?.toString() || '',
          purchasePaidBy: jobData.purchasePaidBy || '',
          purchaseIncident: jobData.purchaseIncident,
          purchaseIncidentNotes: jobData.purchaseIncidentNotes || '',
          preparationDate: jobData.preparationDate
            ? new Date(jobData.preparationDate).toISOString().split('T')[0]
            : '',
          boxesCount: jobData.boxesCount?.toString() || '',
          shipmentDate: jobData.shipmentDate
            ? new Date(jobData.shipmentDate).toISOString().split('T')[0]
            : '',
          courierId: jobData.courierId || '',
          parcels: jobData.parcels?.length
            ? jobData.parcels.map((parcel: Parcel) => ({
                trackingNumber: parcel.trackingNumber || '',
                shippingCost: parcel.shippingCost?.toString() || '',
              }))
            : Array.from({ length: jobData.boxesCount || 0 }, () => ({ trackingNumber: '', shippingCost: '' })),
          legacyShippingCost: jobData.shippingCost?.toString() || '',
          shippingPaidBy: jobData.shippingPaidBy || '',
          shippingIncident: jobData.shippingIncident,
          shippingIncidentNotes: jobData.shippingIncidentNotes || '',
          shipmentNotes: jobData.shipmentNotes || '',
          status: jobData.status,
          agreedServiceFee: Number(jobData.agreedServiceFee),
          generalNotes: jobData.generalNotes || '',
        });
      } else {
        const settingsData = await api.settings.get();
        setFormData((prev) => ({
          ...prev,
          agreedServiceFee: Number(settingsData.defaultServiceFee),
        }));
      }
    } catch (error) {
      console.error('Failed to load data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    try {
      const data: any = {
        purchaseDate: formData.purchaseDate,
        storeId: formData.storeId,
        pairsCount: Number(formData.pairsCount),
        purchaseAmount: formData.purchaseAmount ? Number(formData.purchaseAmount) : undefined,
        purchaseIncident: formData.purchaseIncident,
        purchaseIncidentNotes: formData.purchaseIncidentNotes || undefined,
        boxesCount: formData.boxesCount ? Number(formData.boxesCount) : undefined,
        parcels: formData.parcels.map((parcel, index) => ({
          boxNumber: index + 1,
          trackingNumber: parcel.trackingNumber || undefined,
          shippingCost: parcel.shippingCost !== '' ? Number(parcel.shippingCost) : undefined,
        })),
        shippingIncident: formData.shippingIncident,
        shippingIncidentNotes: formData.shippingIncidentNotes || undefined,
        shipmentNotes: formData.shipmentNotes || undefined,
        status: formData.status,
        agreedServiceFee: Number(formData.agreedServiceFee),
        generalNotes: formData.generalNotes || undefined,
      };

      // Only include optional fields if they have values
      if (formData.purchasePaidBy) {
        data.purchasePaidBy = formData.purchasePaidBy;
      }
      if (formData.preparationDate) {
        data.preparationDate = formData.preparationDate;
      }
      if (formData.shipmentDate) {
        data.shipmentDate = formData.shipmentDate;
      }
      if (formData.courierId) {
        data.courierId = formData.courierId;
      }
      if (formData.shippingPaidBy) {
        data.shippingPaidBy = formData.shippingPaidBy;
      }

      if (isEdit && id) {
        await api.jobs.update(id, data);
      } else {
        await api.jobs.create(data);
      }

      navigate('/jobs');
    } catch (error) {
      console.error('Failed to save job:', error);
      alert('Failed to save job');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="text-center py-12">Loading...</div>;
  }

  const pricedParcels = formData.parcels.filter((parcel) => parcel.shippingCost !== '');
  const enteredShippingTotal = pricedParcels.reduce((total, parcel) => total + Number(parcel.shippingCost), 0);
  const displayedShippingTotal = pricedParcels.length
    ? enteredShippingTotal
    : formData.legacyShippingCost !== ''
      ? Number(formData.legacyShippingCost)
      : undefined;
  const shippingTotalIsPartial = pricedParcels.length > 0 && pricedParcels.length < formData.parcels.length;

  return (
    <div className="w-full min-w-0 space-y-6">
      <div className="flex items-center gap-4">
        <button
          onClick={() => navigate('/jobs')}
          className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-2xl font-bold text-gray-900">
          {isEdit ? 'Edit Job' : 'New Job'}
        </h1>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Purchase Details */}
        <section className="min-w-0 bg-white rounded-lg shadow p-4 sm:p-6">
          <h2 className="text-lg font-semibold mb-4">Purchase Details</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Purchase Date *
              </label>
              <input
                type="date"
                required
                value={formData.purchaseDate}
                onChange={(e) =>
                  setFormData({ ...formData, purchaseDate: e.target.value })
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Store *
              </label>
              <select
                required
                value={formData.storeId}
                onChange={(e) =>
                  setFormData({ ...formData, storeId: e.target.value })
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="">Select a store</option>
                {stores.map((store) => (
                  <option key={store.id} value={store.id}>
                    {store.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Number of Pairs *
              </label>
              <input
                type="number"
                required
                min="1"
                value={formData.pairsCount}
                onChange={(e) =>
                  setFormData({ ...formData, pairsCount: Number(e.target.value) })
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Purchase Amount (£)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={formData.purchaseAmount}
                onChange={(e) =>
                  setFormData({ ...formData, purchaseAmount: e.target.value })
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Paid By
              </label>
              <select
                value={formData.purchasePaidBy}
                onChange={(e) =>
                  setFormData({ ...formData, purchasePaidBy: e.target.value as any })
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="">Select payment method</option>
                <option value="AGENT">Agent (You)</option>
                <option value="RESELLER">Reseller</option>
              </select>
            </div>
          </div>
          <div className="mt-4">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={formData.purchaseIncident}
                onChange={(e) =>
                  setFormData({ ...formData, purchaseIncident: e.target.checked })
                }
                className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="text-sm font-medium text-gray-700">
                Purchase Incident
              </span>
            </label>
            {formData.purchaseIncident && (
              <textarea
                value={formData.purchaseIncidentNotes}
                onChange={(e) =>
                  setFormData({ ...formData, purchaseIncidentNotes: e.target.value })
                }
                placeholder="Describe the incident..."
                rows={3}
                className="mt-2 w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            )}
          </div>
        </section>

        {/* Preparation Details */}
        <section className="min-w-0 bg-white rounded-lg shadow p-4 sm:p-6">
          <h2 className="text-lg font-semibold mb-4">Preparation Details</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Preparation Date
              </label>
              <input
                type="date"
                value={formData.preparationDate}
                onChange={(e) =>
                  setFormData({ ...formData, preparationDate: e.target.value })
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Number of Boxes
              </label>
              <input
                type="number"
                min="1"
                value={formData.boxesCount}
                onChange={(e) => {
                  const boxesCount = e.target.value;
                  const count = Number(boxesCount) || 0;
                  setFormData((current) => ({
                    ...current,
                    boxesCount,
                    parcels: Array.from({ length: count }, (_, index) =>
                      current.parcels[index] || { trackingNumber: '', shippingCost: '' },
                    ),
                  }));
                }}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>
        </section>

        {/* Shipping Details */}
        <section className="min-w-0 bg-white rounded-lg shadow p-4 sm:p-6">
          <h2 className="text-lg font-semibold mb-4">Shipping Details</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Shipment Date
              </label>
              <input
                type="date"
                value={formData.shipmentDate}
                onChange={(e) =>
                  setFormData({ ...formData, shipmentDate: e.target.value })
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Courier
              </label>
              <select
                value={formData.courierId}
                onChange={(e) =>
                  setFormData({ ...formData, courierId: e.target.value })
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="">Select a courier</option>
                {couriers.map((courier) => (
                  <option key={courier.id} value={courier.id}>
                    {courier.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Shipping Paid By
              </label>
              <select
                value={formData.shippingPaidBy}
                onChange={(e) =>
                  setFormData({ ...formData, shippingPaidBy: e.target.value as any })
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="">Select payment method</option>
                <option value="AGENT">Agent (You)</option>
                <option value="RESELLER">Reseller</option>
              </select>
            </div>
          </div>
          {formData.parcels.length > 0 && (
            <div className="mt-6 space-y-3">
              <h3 className="text-sm font-semibold text-gray-800">Boxes</h3>
              {formData.parcels.map((parcel, index) => (
                <div key={index} className="grid grid-cols-1 md:grid-cols-[1fr_180px] gap-3 items-end border-t border-gray-100 pt-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1 md:min-h-10">
                      Box {index + 1} Tracking Number
                    </label>
                    <input
                      type="text"
                      value={parcel.trackingNumber}
                      onChange={(e) => setFormData((current) => ({
                        ...current,
                        parcels: current.parcels.map((item, itemIndex) =>
                          itemIndex === index ? { ...item, trackingNumber: e.target.value } : item,
                        ),
                      }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1 md:min-h-10">
                      Box {index + 1} Shipping Cost (£)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={parcel.shippingCost}
                      onChange={(e) => setFormData((current) => ({
                        ...current,
                        parcels: current.parcels.map((item, itemIndex) =>
                          itemIndex === index ? { ...item, shippingCost: e.target.value } : item,
                        ),
                      }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="mt-4 border-t border-gray-100 pt-4">
            <span className="block text-sm font-medium text-gray-700">Shipping Cost Total</span>
            <span className="font-semibold text-gray-900">
              {displayedShippingTotal === undefined ? 'Not provided' : `£${displayedShippingTotal.toFixed(2)}`}
              {shippingTotalIsPartial && <span className="ml-2 text-sm font-normal text-amber-700">Partial</span>}
            </span>
          </div>
          <div className="mt-4">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={formData.shippingIncident}
                onChange={(e) =>
                  setFormData({ ...formData, shippingIncident: e.target.checked })
                }
                className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="text-sm font-medium text-gray-700">
                Shipping Incident
              </span>
            </label>
            {formData.shippingIncident && (
              <textarea
                value={formData.shippingIncidentNotes}
                onChange={(e) =>
                  setFormData({ ...formData, shippingIncidentNotes: e.target.value })
                }
                placeholder="Describe the incident..."
                rows={3}
                className="mt-2 w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            )}
          </div>
          <div className="mt-4">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Shipment Notes
            </label>
            <textarea
              value={formData.shipmentNotes}
              onChange={(e) =>
                setFormData({ ...formData, shipmentNotes: e.target.value })
              }
              placeholder="Additional shipping notes..."
              rows={2}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
        </section>

        {/* Status and Service Fee */}
        <section className="min-w-0 bg-white rounded-lg shadow p-4 sm:p-6">
          <h2 className="text-lg font-semibold mb-4">Status & Service Fee</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Status
              </label>
              <select
                value={formData.status}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    status: e.target.value as any,
                  })
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="PURCHASED">Purchased</option>
                <option value="PREPARING">Preparing</option>
                {formData.status === 'SHIPPED' && (
                  <option value="SHIPPED" disabled>Shipped (set by shipment action)</option>
                )}
                <option value="COMPLETED">Completed</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Agreed Service Fee (£)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={formData.agreedServiceFee}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    agreedServiceFee: Number(e.target.value),
                  })
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>
          <div className="mt-4">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              General Notes
            </label>
            <textarea
              value={formData.generalNotes}
              onChange={(e) =>
                setFormData({ ...formData, generalNotes: e.target.value })
              }
              placeholder="Additional notes..."
              rows={3}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
        </section>

        {/* Submit Button */}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="submit"
            disabled={saving}
            className="flex w-full items-center justify-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed sm:w-auto"
          >
            <Save className="w-5 h-5" />
            {saving ? 'Saving...' : isEdit ? 'Update Job' : 'Create Job'}
          </button>
        </div>
      </form>
    </div>
  );
}
