import { apiRequest, toBody } from './apiClient';

function getTableType(name: string) {
  const upperName = String(name || '').toUpperCase().trim();

  if (upperName.startsWith('VIP-')) {
    return 'VIP';
  }

  if (upperName.startsWith('A-')) {
    return 'NORMAL_A';
  }

  if (upperName.startsWith('B-')) {
    return 'NORMAL_B';
  }

  return 'NORMAL_A';
}

function getDurationMinutes(startTime?: string) {
  if (!startTime) {
    return 0;
  }

  const started = new Date(startTime).getTime();

  if (!Number.isFinite(started)) {
    return 0;
  }

  return Math.max(
    0,
    Math.floor((Date.now() - started) / 60000)
  );
}

export async function getTables() {
  const [tables, sessions] = await Promise.all([
    apiRequest<any[]>('/tables'),
    apiRequest<any[]>('/sessions?status=open'),
  ]);

  return tables.map((table) => {
    const openSession = sessions.find(
      session => session.table_id === table.id
    );

    return {
      id: table.id,
      number: table.name,
      name: table.name,
      type: getTableType(table.name),
      status:
        table.status === 'playing'
          ? 'occupied'
          : 'available',
      duration: getDurationMinutes(openSession?.start_time),
      pricePerHour: Number(table.hourly_rate || 0),
      sessionId: openSession?.id || null,
    };
  });
}

export async function startTable(id: number) {
  return await apiRequest('/sessions/start', {
    method: 'POST',
    body: toBody({
      table_id: id,
    }),
  });
}

export async function endTable(id: number) {
  const sessions =
    await apiRequest<any[]>('/sessions?status=open');

  const session =
    sessions.find(item => item.table_id === id);

  if (!session) {
    throw new Error('Khong tim thay phien choi dang mo cho ban nay');
  }

  return await apiRequest(`/sessions/${session.id}/close`, {
    method: 'POST',
    body: toBody({
      discount: 0,
    }),
  });
}