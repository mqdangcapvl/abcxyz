import { apiRequest, toBody } from './apiClient';

export async function getEmployees() {
  return await apiRequest<any[]>('/employees');
}

export async function addEmployee(employee: any) {
  return await apiRequest('/employees', {
    method: 'POST',
    body: toBody(employee),
  });
}

export async function deleteEmployee(id: number) {
  return await apiRequest(`/employees/${id}`, {
    method: 'DELETE',
  });
}

export async function getEmployeeAssignments() {
  return await apiRequest<any[]>('/employee-assignments');
}

export async function saveEmployeeAssignment(data: {
  employeeId: number;
  tableIds: number[];
}) {
  return await apiRequest('/employee-assignments', {
    method: 'POST',
    body: toBody(data),
  });
}

export async function clearEmployeeAssignment(employeeId: number) {
  return await apiRequest(`/employee-assignments/${employeeId}`, {
    method: 'DELETE',
  });
}