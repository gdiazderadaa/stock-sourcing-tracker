import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import type { DashboardData } from '../types';
import { Package, Truck, CheckCircle, AlertCircle, Clock, PoundSterling, Plus } from 'lucide-react';
import MonthSelector from '../components/MonthSelector';

export default function Dashboard() {
  const navigate = useNavigate();
  const { isViewer } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);

  useEffect(() => {
    loadDashboard();
  }, [selectedMonth]);

  const loadDashboard = async () => {
    try {
      let startDate: string | undefined;
      let endDate: string | undefined;

      if (selectedMonth) {
        const year = parseInt(selectedMonth.slice(0, 4));
        const month = parseInt(selectedMonth.slice(5, 7));
        startDate = new Date(year, month - 1, 1).toISOString();
        endDate = new Date(year, month, 0, 23, 59, 59).toISOString();
      }

      const result = await api.dashboard.get({ startDate, endDate });
      setData(result);
    } catch (error: any) {
      console.error('Failed to load dashboard:', error);
      console.error('Error message:', error?.message);
      console.error('Error details:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="text-center py-12">Loading...</div>;
  }

  if (!data) {
    return <div className="text-center py-12 text-gray-600">Failed to load dashboard</div>;
  }

  const metrics = data.metrics;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <div className="flex items-center gap-2">
          <MonthSelector selectedMonth={selectedMonth} onMonthChange={setSelectedMonth} />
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
      </div>

      {/* Quick Actions */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-lg font-semibold mb-4">Quick Actions</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Link
            to="/jobs?filter=unpaid_service_fees"
            className="flex items-center gap-3 p-3 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors"
          >
            <Clock className="w-5 h-5 text-blue-600" />
            <div>
              <div className="font-medium text-blue-900">Unpaid Service Fees</div>
              <div className="text-sm text-blue-700">{data.jobsWithUnpaidServiceFees.length} jobs</div>
            </div>
          </Link>
          <Link
            to="/jobs?filter=outstanding_reimbursements"
            className="flex items-center gap-3 p-3 bg-green-50 border border-green-200 rounded-lg hover:bg-green-100 transition-colors"
          >
            <PoundSterling className="w-5 h-5 text-green-600" />
            <div>
              <div className="font-medium text-green-900">Outstanding Reimbursements</div>
              <div className="text-sm text-green-700">{data.jobsWithOutstandingReimbursements.length} jobs</div>
            </div>
          </Link>
          <Link
            to="/jobs?filter=incidents"
            className="flex items-center gap-3 p-3 bg-orange-50 border border-orange-200 rounded-lg hover:bg-orange-100 transition-colors"
          >
            <AlertCircle className="w-5 h-5 text-orange-600" />
            <div>
              <div className="font-medium text-orange-900">Jobs with Incidents</div>
              <div className="text-sm text-orange-700">{data.jobsWithIncidents.length} jobs</div>
            </div>
          </Link>
          <Link
            to="/jobs"
            className="flex items-center gap-3 p-3 bg-gray-50 border border-gray-200 rounded-lg hover:bg-gray-100 transition-colors"
          >
            <Package className="w-5 h-5 text-gray-600" />
            <div>
              <div className="font-medium text-gray-900">All Jobs</div>
              <div className="text-sm text-gray-700">{metrics.totalJobs} total</div>
            </div>
          </Link>
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <MetricCard
          label="Total Jobs"
          value={metrics.totalJobs}
          icon={Package}
        />
        <MetricCard
          label="Completed Jobs"
          value={metrics.completedJobs}
          icon={CheckCircle}
        />
        <MetricCard
          label="Total Pairs"
          value={metrics.totalPairs}
          icon={Package}
        />
        <MetricCard
          label="Total Boxes Shipped"
          value={metrics.totalBoxes}
          icon={Truck}
        />
        {!isViewer && (
          <MetricCard
            label="Service Fees Generated"
            value={`£${metrics.totalServiceFeesGenerated.toFixed(2)}`}
            icon={PoundSterling}
          />
        )}
        {!isViewer && (
          <MetricCard
            label="Service Fees Received"
            value={`£${metrics.totalServiceFeesReceived.toFixed(2)}`}
            icon={PoundSterling}
          />
        )}
        <MetricCard
          label="Outstanding Service Fees"
          value={`£${metrics.outstandingServiceFees.toFixed(2)}`}
          icon={Clock}
          highlight={metrics.outstandingServiceFees > 0}
        />
        <MetricCard
          label="Outstanding Reimbursements"
          value={`£${metrics.outstandingReimbursements.toFixed(2)}`}
          icon={Clock}
          highlight={metrics.outstandingReimbursements > 0}
        />
        {!isViewer && (
          <MetricCard
            label="Total Expenses Advanced"
            value={`£${metrics.totalExpensesAdvanced.toFixed(2)}`}
            icon={PoundSterling}
          />
        )}
      </div>

      {/* Recent Jobs */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-lg font-semibold mb-4">Recent Jobs</h2>
        {data.recentJobs.length === 0 ? (
          <p className="text-gray-500">No jobs yet</p>
        ) : (
          <div className="space-y-3">
            {data.recentJobs.map((job) => {
              const totalServicePaid = job.servicePayments?.reduce((sum, p) => sum + Number(p.amount), 0) || 0;
              const outstandingServiceFee = job.outstandingServiceFee
                ?? (Number(job.agreedServiceFee ?? 0) - totalServicePaid);
              const outstandingReimbursements = job.outstandingReimbursements ?? 0;
              const hasIncident = job.purchaseIncident || job.shippingIncident;

              return (
                <Link
                  key={job.id}
                  to={`/jobs/${job.id}`}
                  className="block p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <div className="font-medium">{job.jobReference}</div>
                        {hasIncident && (
                          <AlertCircle className="w-4 h-4 text-orange-500" />
                        )}
                      </div>
                      <div className="text-sm text-gray-600">{job.store?.name}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm text-gray-600">
                        {new Date(job.purchaseDate).toLocaleDateString('en-GB')}
                      </div>
                      {outstandingServiceFee > 0 && (
                        <div className="text-xs text-orange-600 font-medium">
                          £{outstandingServiceFee.toFixed(2)} service fee outstanding
                        </div>
                      )}
                      {outstandingReimbursements > 0 && (
                        <div className="text-xs text-green-600 font-medium">
                          £{outstandingReimbursements.toFixed(2)} reimbursements outstanding
                        </div>
                      )}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* Alerts */}
      {(data.jobsWithOutstandingReimbursements.length > 0 ||
        data.jobsWithUnpaidServiceFees.length > 0 ||
        data.jobsWithIncidents.length > 0) && (
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-orange-500" />
            Attention Required
          </h2>
          <div className="space-y-4">
            {data.jobsWithOutstandingReimbursements.length > 0 && (
              <div
                onClick={() => navigate('/jobs?filter=outstanding_reimbursements')}
                className="p-3 bg-orange-50 border border-orange-200 rounded-lg cursor-pointer hover:bg-orange-100 transition-colors"
              >
                <div className="font-medium text-orange-800">
                  {data.jobsWithOutstandingReimbursements.length} jobs with outstanding reimbursements
                </div>
                <div className="text-sm text-orange-600 mt-1">Click to view</div>
              </div>
            )}
            {data.jobsWithUnpaidServiceFees.length > 0 && (
              <div
                onClick={() => navigate('/jobs?filter=unpaid_service_fees')}
                className="p-3 bg-orange-50 border border-orange-200 rounded-lg cursor-pointer hover:bg-orange-100 transition-colors"
              >
                <div className="font-medium text-orange-800">
                  {data.jobsWithUnpaidServiceFees.length} jobs with unpaid service fees
                </div>
                <div className="text-sm text-orange-600 mt-1">Click to view</div>
              </div>
            )}
            {data.jobsWithIncidents.length > 0 && (
              <div
                onClick={() => navigate('/jobs?filter=incidents')}
                className="p-3 bg-orange-50 border border-orange-200 rounded-lg cursor-pointer hover:bg-orange-100 transition-colors"
              >
                <div className="font-medium text-orange-800">
                  {data.jobsWithIncidents.length} jobs with incidents
                </div>
                <div className="text-sm text-orange-600 mt-1">Click to view</div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function MetricCard({
  label,
  value,
  icon: Icon,
  highlight,
}: {
  label: string;
  value: string | number;
  icon: any;
  highlight?: boolean;
}) {
  return (
    <div
      className={`bg-white rounded-lg shadow p-6 ${
        highlight ? 'border-2 border-orange-500' : ''
      }`}
    >
      <div className="flex items-center gap-3 mb-2">
        <Icon className={`w-5 h-5 ${highlight ? 'text-orange-500' : 'text-gray-600'}`} />
        <span className="text-sm text-gray-600">{label}</span>
      </div>
      <div className="text-2xl font-bold text-gray-900">{value}</div>
    </div>
  );
}
