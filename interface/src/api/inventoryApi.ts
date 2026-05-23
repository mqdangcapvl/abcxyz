import { apiRequest, toBody } from './apiClient';

function normalizeName(name: string) {
  return String(name || '').trim().toLowerCase();
}

function mapProductToInventory(item: any) {
  return {
    id: item.id,
    name: item.name,
    category: item.category || 'Food & Beverage',
    quantity: Number(item.stock || 0),
    unit: item.unit || 'item',
    minStock: Number(item.min_stock || 0),
    price: Number(item.price || 0),
  };
}

export async function getInventory() {
  const products =
    await apiRequest<any[]>('/products');

  return products.map(mapProductToInventory);
}

export async function addInventoryItem(item: any) {
  const products =
    await apiRequest<any[]>('/products');

  const existingProduct =
    products.find(
      product =>
        normalizeName(product.name) === normalizeName(item.name)
    );

  if (existingProduct) {
    return await apiRequest(`/products/${existingProduct.id}`, {
      method: 'PUT',
      body: toBody({
        name: existingProduct.name,
        category: item.category || existingProduct.category || 'Food & Beverage',
        price: Number(item.price || existingProduct.price || 0),
        stock:
          Number(existingProduct.stock || 0) +
          Number(item.quantity || 0),
        unit: item.unit || existingProduct.unit || 'item',
        min_stock: Number(item.minStock || existingProduct.min_stock || 0),
        active: 1,
      }),
    });
  }

  return await apiRequest('/products', {
    method: 'POST',
    body: toBody({
      name: item.name,
      category: item.category || 'Food & Beverage',
      price: Number(item.price || 0),
      stock: Number(item.quantity || 0),
      unit: item.unit || 'item',
      min_stock: Number(item.minStock || 0),
      active: 1,
    }),
  });
}