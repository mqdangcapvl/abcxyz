import { apiRequest, toBody } from './apiClient';

function mapCustomerToMember(item: any) {
  return {
    id: item.id,
    name: item.name,
    phoneNumber: item.phone || '',
    citizenId: item.note || '',
    joinDate: item.created_at,
    status: 'active',
  };
}

export async function getMembers() {
  const customers =
    await apiRequest<any[]>('/customers');

  return customers.map(mapCustomerToMember);
}

export async function addMember(member: any) {
  return await apiRequest('/customers', {
    method: 'POST',
    body: toBody({
      name: member.name,
      phone: member.phoneNumber,
      note: member.citizenId,
    }),
  });
}

export async function deleteMember(id: number) {
  return await apiRequest(`/customers/${id}`, {
    method: 'DELETE',
  });
}