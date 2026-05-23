import { apiRequest, toBody } from './apiClient';

export async function getEmployees() {
  return await apiRequest<any[]>('/employees');
}

export async function getSalaries() {
  return await apiRequest<any[]>('/salaries');
}

export async function saveSalary(data: any) {
  return await apiRequest('/salaries', {
    method: 'POST',
    body: toBody(data),
  });
}