import { apiRequest } from './apiClient';
import { getTables } from './tablesApi';
import { getInventory } from './inventoryApi';
import { getFoods, getOrders } from './foodApi';
import { getEmployees } from './employeeApi';

export async function getDashboardData() {
  const [
    tables,
    employees,
    inventory,
    foods,
    orders,
  ] = await Promise.all([
    getTables(),
    getEmployees().catch(() => []),
    getInventory(),
    getFoods(),
    getOrders(),
  ]);

  await apiRequest('/dashboard/summary').catch(() => null);

  return {
    tables,
    employees,
    inventory,
    foods,
    orders,
  };
}