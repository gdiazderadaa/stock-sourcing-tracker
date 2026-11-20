import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import type { Job, Courier } from '../types';
import { Plus, Search, Filter, X } from 'lucide-react';

export default function Jobs() {
  const { isViewer } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [couriers, setCouriers] = useState<Courier[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [courierFilter, setCourierFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [minPurchaseAmount, setMinPurchaseAmount] = useState('');
  const [maxPurchaseAmount, setMaxPurchaseAmount] = useState('');
  const [minServiceFee, setMinServiceFee] = useState('');
  const [maxServiceFee, setMaxServiceFee] = useState('');
  const [hasIncidents, setHasIncidents] = useState(false);

  useEffect(() => {
    // Check for special filters from URL
    const filter = searchParams.get('filter');
    if (filter === 'outstanding_reimbursements') {
      setHasIncidents(false);
      setShowAdvancedFilters(true);
    } else if (filter === 'unpaid_service_fees') {
      setHasIncidents(false);
      setShowAdvancedFilters(true);
    } else if (filter === 'incidents') {
      setHasIncidents(true);
      setShowAdvancedFilters(true);
    }
  }, [searchParams]);

  useEffect(() => {
    loadData();
    loadCouriers();
  }, [search, statusFilter, courierFilter, startDate, endDate, minPurchaseAmount, maxPurchaseAmount, minServiceFee, maxServiceFee, hasIncidents]);

  const loadData = async () => {
    try {
      const jobsData = await api.jobs.list({
        search,
        status: statusFilter,
        courierId: courierFilter,
        startDate,
        endDate,
        minPurchaseAmount,
        maxPurchaseAmount,
        minServiceFee,
        maxServiceFee,
        hasIncidents: hasIncidents ? 'true' : undefined,
      });
      setJobs(jobsData);
    } catch (error) {
      console.error('Failed to load jobs:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadCouriers = async () => {
    try {
      const data = await api.couriers.list();
      setCouriers(data);
    } catch (error) {
      console.error('Failed to load couriers:', error);
    }
  };

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('');
    setCourierFilter('');
    setStartDate('');
    setEndDate('');
    setMinPurchaseAmount('');
    setMaxPurchaseAmount('');
    setMinServiceFee('');
    setMaxServiceFee('');
    setHasIncidents(false);
    setSearchParams({});
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this job?')) return;

    try {
      await api.jobs.delete(id);
      setJobs(jobs.filter((j) => j.id !== id));
    } catch (error) {
      console.error('Failed to delete job:', error);
      alert('Failed to delete job');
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

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Jobs</h1>
        {!isViewer && (
          <Link
            to="/jobs/new"
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            <Plus className="w-5 h-5" />
            New Job
          </Link>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type="text"
            placeholder="Search by reference or store..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>
        <div className="relative">
          <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="pl-10 pr-8 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 appearance-none"
          >
            <option value="">All Statuses</option>
            <option value="PURCHASED">Purchased</option>
            <option value="PREPARING">Preparing</option>
            <option value="PARTIALLY_SHIPPED">Partially Shipped</option>
            <option value="SHIPPED">Shipped</option>
            <option value="COMPLETED">Completed</option>
          </select>
        </div>
        <button
          onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
          className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
        >
          <Filter className="w-5 h-5" />
          Advanced Filters
        </button>
        {(search || statusFilter || courierFilter || startDate || endDate || minPurchaseAmount || maxPurchaseAmount || minServiceFee || maxServiceFee || hasIncidents) && (
          <button
            onClick={clearFilters}
            className="flex items-center gap-2 px-4 py-2 text-red-600 border border-red-300 rounded-lg hover:bg-red-50 transition-colors"
          >
            <X className="w-5 h-5" />
            Clear
          </button>
        )}
      </div>

      {/* Advanced Filters */}
      {showAdvancedFilters && (
        <div className="bg-white rounded-lg shadow p-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Courier</label>
              <select
                value={courierFilter}
                onChange={(e) => setCourierFilter(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="">All Couriers</option>
                {couriers.map((courier) => (
                  <option key={courier.id} value={courier.id}>
                    {courier.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Start Date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">End Date</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            {!isViewer && (
              <>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Min Purchase Amount (£)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={minPurchaseAmount}
                    onChange={(e) => setMinPurchaseAmount(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Max Purchase Amount (£)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={maxPurchaseAmount}
                    onChange={(e) => setMaxPurchaseAmount(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Min Service Fee (£)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={minServiceFee}
                    onChange={(e) => setMinServiceFee(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Max Service Fee (£)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={maxServiceFee}
                    onChange={(e) => setMaxServiceFee(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
              </>
            )}
            <div className="flex items-center">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={hasIncidents}
                  onChange={(e) => setHasIncidents(e.target.checked)}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="text-sm font-medium text-gray-700">Has Incidents</span>
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Jobs List */}
      {jobs.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-lg shadow">
          <p className="text-gray-600">No jobs found</p>
          <Link
            to="/jobs/new"
            className="inline-block mt-4 text-blue-600 hover:text-blue-700"
          >
            Create your first job
          </Link>
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Reference
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Store
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Date
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Pairs
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Courier
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Service Fee Paid
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Reimbursement
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {jobs.map((job) => (
                  <tr key={job.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <Link
                        to={`/jobs/${job.id}`}
                        className="font-medium text-blue-600 hover:text-blue-700"
                      >
                        {job.jobReference}
                      </Link>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                      {job.store?.name}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-gray-600">
                      {new Date(job.purchaseDate).toLocaleDateString('en-GB')}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                      {job.pairsCount}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                      {job.courier?.name || '-'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`px-2 py-1 text-xs font-medium rounded-full ${getStatusColor(
                          job.status
                        )}`}
                      >
                        {job.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                      {job.totalServicePayments !== undefined ? `£${job.totalServicePayments.toFixed(2)}` : '£0.00'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                      {job.totalReimbursements !== undefined ? `£${job.totalReimbursements.toFixed(2)}` : '£0.00'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <Link
                          to={`/jobs/${job.id}`}
                          className="text-blue-600 hover:text-blue-700"
                        >
                          View
                        </Link>
                        {!isViewer && (
                          <>
                            <Link
                              to={`/jobs/${job.id}/edit`}
                              className="text-blue-600 hover:text-blue-700"
                            >
                              Edit
                            </Link>
                            <button
                              onClick={() => handleDelete(job.id)}
                              className="text-red-600 hover:text-red-700"
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
