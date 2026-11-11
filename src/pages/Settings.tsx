import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { Save, Plus, Trash2, Edit2, X } from 'lucide-react';

interface Store {
  id: string;
  name: string;
  active: boolean;
}

interface Courier {
  id: string;
  name: string;
  active: boolean;
  provider: 'ROYAL_MAIL' | 'EVRI' | 'OTHER';
}

export default function SettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [formData, setFormData] = useState({
    defaultServiceFee: 10,
  });

  const [stores, setStores] = useState<Store[]>([]);
  const [couriers, setCouriers] = useState<Courier[]>([]);

  const [newStore, setNewStore] = useState({ name: '' });
  const [newCourier, setNewCourier] = useState({ name: '', provider: 'OTHER' as Courier['provider'] });

  const [editingStore, setEditingStore] = useState<Store | null>(null);
  const [editingCourier, setEditingCourier] = useState<Courier | null>(null);

  useEffect(() => {
    loadSettings();
    loadStores();
    loadCouriers();
  }, []);

  const loadSettings = async () => {
    try {
      const data = await api.settings.get();
      setFormData({
        defaultServiceFee: Number(data.defaultServiceFee),
      });
    } catch (error) {
      console.error('Failed to load settings:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadStores = async () => {
    try {
      const data = await api.stores.list();
      setStores(data);
    } catch (error) {
      console.error('Failed to load stores:', error);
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

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    try {
      await api.settings.update(formData);
      alert('Settings saved successfully');
      loadSettings();
    } catch (error) {
      console.error('Failed to save settings:', error);
      alert('Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleAddStore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStore.name) return;

    try {
      await api.stores.create(newStore);
      setNewStore({ name: '' });
      loadStores();
    } catch (error) {
      console.error('Failed to add store:', error);
      alert('Failed to add store');
    }
  };

  const handleEditStore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStore || !editingStore.name) return;

    try {
      await api.stores.update(editingStore.id, { name: editingStore.name });
      setEditingStore(null);
      loadStores();
    } catch (error) {
      console.error('Failed to update store:', error);
      alert('Failed to update store');
    }
  };

  const handleDeleteStore = async (id: string) => {
    if (!confirm('Are you sure you want to delete this store?')) return;

    try {
      await api.stores.delete(id);
      loadStores();
    } catch (error) {
      console.error('Failed to delete store:', error);
      alert('Failed to delete store');
    }
  };

  const handleAddCourier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCourier.name) return;

    try {
      await api.couriers.create(newCourier);
      setNewCourier({ name: '', provider: 'OTHER' });
      loadCouriers();
    } catch (error) {
      console.error('Failed to add courier:', error);
      alert('Failed to add courier');
    }
  };

  const handleEditCourier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCourier || !editingCourier.name) return;

    try {
      await api.couriers.update(editingCourier.id, {
        name: editingCourier.name,
        provider: editingCourier.provider,
      });
      setEditingCourier(null);
      loadCouriers();
    } catch (error) {
      console.error('Failed to update courier:', error);
      alert('Failed to update courier');
    }
  };

  const handleDeleteCourier = async (id: string) => {
    if (!confirm('Are you sure you want to delete this courier?')) return;

    try {
      await api.couriers.delete(id);
      loadCouriers();
    } catch (error) {
      console.error('Failed to delete courier:', error);
      alert('Failed to delete courier');
    }
  };

  if (loading) {
    return <div className="text-center py-12">Loading...</div>;
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Settings</h1>

      {/* General Settings */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-lg font-semibold mb-4">General Settings</h2>
        <form onSubmit={handleSaveSettings} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Default Service Fee (£)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={formData.defaultServiceFee}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  defaultServiceFee: Number(e.target.value),
                })
              }
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
            <p className="text-sm text-gray-500 mt-1">
              This will be used as the default for new jobs. Historical jobs retain their original fee.
            </p>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Save className="w-5 h-5" />
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </form>
      </div>

      {/* Preferred Stores */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-lg font-semibold mb-4">Preferred Stores</h2>

        {/* Add new store */}
        <form onSubmit={handleAddStore} className="mb-6 space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              required
              placeholder="Store name"
              value={newStore.name}
              onChange={(e) =>
                setNewStore({ ...newStore, name: e.target.value })
              }
              className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
            <button
              type="submit"
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add
            </button>
          </div>
        </form>

        {/* List of stores */}
        <div className="space-y-2">
          {stores.map((store) => (
            <div key={store.id} className="flex items-center gap-2 p-3 bg-gray-50 rounded-lg">
              {editingStore?.id === store.id ? (
                <form onSubmit={handleEditStore} className="flex-1 flex gap-2">
                  <input
                    type="text"
                    required
                    value={editingStore.name}
                    onChange={(e) =>
                      setEditingStore({ ...editingStore, name: e.target.value })
                    }
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                  <button
                    type="submit"
                    className="px-3 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
                  >
                    <Save className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingStore(null)}
                    className="px-3 py-2 bg-gray-400 text-white rounded-lg hover:bg-gray-500 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </form>
              ) : (
                <>
                  <span className="flex-1">{store.name}</span>
                  <button
                    onClick={() => setEditingStore(store)}
                    className="p-2 text-gray-600 hover:text-blue-600 transition-colors"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDeleteStore(store.id)}
                    className="p-2 text-gray-600 hover:text-red-600 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          ))}
          {stores.length === 0 && (
            <p className="text-sm text-gray-500 text-center py-4">No stores added yet</p>
          )}
        </div>
      </div>

      {/* Preferred Couriers */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-lg font-semibold mb-4">Preferred Couriers</h2>

        {/* Add new courier */}
        <form onSubmit={handleAddCourier} className="mb-6 space-y-4">
          <div className="flex gap-2">
            <input
              type="text"
              required
              placeholder="Courier name"
              value={newCourier.name}
              onChange={(e) =>
                setNewCourier({ ...newCourier, name: e.target.value })
              }
              className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
            <select
              value={newCourier.provider}
              onChange={(e) => setNewCourier({ ...newCourier, provider: e.target.value as Courier['provider'] })}
              className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="ROYAL_MAIL">Royal Mail</option>
              <option value="EVRI">Evri</option>
              <option value="OTHER">Other</option>
            </select>
            <button
              type="submit"
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add
            </button>
          </div>
        </form>

        {/* List of couriers */}
        <div className="space-y-2">
          {couriers.map((courier) => (
            <div key={courier.id} className="flex items-center gap-2 p-3 bg-gray-50 rounded-lg">
              {editingCourier?.id === courier.id ? (
                <form onSubmit={handleEditCourier} className="flex-1 flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    required
                    value={editingCourier.name}
                    onChange={(e) =>
                      setEditingCourier({ ...editingCourier, name: e.target.value })
                    }
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                  <select
                    value={editingCourier.provider}
                    onChange={(e) => setEditingCourier({ ...editingCourier, provider: e.target.value as Courier['provider'] })}
                    className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="ROYAL_MAIL">Royal Mail</option>
                    <option value="EVRI">Evri</option>
                    <option value="OTHER">Other</option>
                  </select>
                  <button
                    type="submit"
                    className="px-3 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
                  >
                    <Save className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingCourier(null)}
                    className="px-3 py-2 bg-gray-400 text-white rounded-lg hover:bg-gray-500 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </form>
              ) : (
                <>
                  <span className="flex-1">{courier.name}</span>
                  <span className="text-sm text-gray-500">
                    {courier.provider === 'ROYAL_MAIL' ? 'Royal Mail' : courier.provider === 'EVRI' ? 'Evri' : 'Other'}
                  </span>
                  <button
                    onClick={() => setEditingCourier(courier)}
                    className="p-2 text-gray-600 hover:text-blue-600 transition-colors"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDeleteCourier(courier.id)}
                    className="p-2 text-gray-600 hover:text-red-600 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          ))}
          {couriers.length === 0 && (
            <p className="text-sm text-gray-500 text-center py-4">No couriers added yet</p>
          )}
        </div>
      </div>
    </div>
  );
}
