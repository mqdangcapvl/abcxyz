import { apiRequest, toBody } from './apiClient';

function mapProductToFood(item: any) {
  return {
    id: item.id,
    name: item.name,
    category: item.category || 'Food & Beverage',
    price: Number(item.price || 0),
    quantity: Number(item.stock || 0),
  };
}

export async function getFoods() {
  const products =
    await apiRequest<any[]>('/products');

  return products
    .filter(item => item.active !== 0)
    .map(mapProductToFood);
}

export async function getOrders() {
  const sessions =
    await apiRequest<any[]>('/sessions?status=open');

  const result: any[] = [];

  for (const session of sessions) {
    const detail =
      await apiRequest<any>(`/sessions/${session.id}`);

    const items =
      Array.isArray(detail.items)
        ? detail.items
        : [];

    for (const item of items) {
      result.push({
        id: item.id,
        sessionId: session.id,
        tableNumber: session.table_name,
        name: item.product_name,
        quantity: Number(item.quantity || 0),
        price: Number(item.price || 0),
      });
    }
  }

  return result;
}

export async function addFoodOrder(order: any) {
  const sessions =
    await apiRequest<any[]>('/sessions?status=open');

  const session =
    sessions.find(item => item.table_name === order.tableNumber);

  if (!session) {
    throw new Error('Ban nay chua co phien choi dang mo');
  }

  const products =
    await apiRequest<any[]>('/products');

  const product =
    products.find(item => item.name === order.name);

  if (!product) {
    throw new Error('Khong tim thay san pham');
  }

  return await apiRequest(`/sessions/${session.id}/items`, {
    method: 'POST',
    body: toBody({
      product_id: product.id,
      quantity: Number(order.quantity || 1),
    }),
  });
}

export async function markOrderDone(tableNumber: string) {
  return {
    success: true,
    tableNumber,
  };
}

export async function deleteOrder(tableNumber: string) {
  const sessions =
    await apiRequest<any[]>('/sessions?status=open');

  const session =
    sessions.find(item => item.table_name === tableNumber);

  if (!session) {
    return { success: true };
  }

  const detail =
    await apiRequest<any>(`/sessions/${session.id}`);

  const items =
    Array.isArray(detail.items)
      ? detail.items
      : [];

  for (const item of items) {
    await apiRequest(`/sessions/${session.id}/items/${item.id}`, {
      method: 'DELETE',
    });
  }

  return { success: true };
}