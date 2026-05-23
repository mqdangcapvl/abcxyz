import { apiRequest } from './apiClient';
import { deleteOrder } from './foodApi';

export interface BillOrder {
  name: string;
  quantity: number;
  price: number;
  amount: number;
}

export interface BillPreview {
  success: boolean;
  tableNumber: string;
  tableCharge: number;
  foodTotal: number;
  discount: number;
  total: number;
  memberApplied: boolean;
  orders: BillOrder[];
}

export interface BillHistoryItem extends BillPreview {
  id: number;
  paidAt: string;
  memberName: string;
}

const HISTORY_KEY = 'bida_bill_history';

function getHistoryStore(): BillHistoryItem[] {
  try {
    return JSON.parse(
      localStorage.getItem(HISTORY_KEY) || '[]'
    );
  } catch {
    return [];
  }
}

function saveHistoryStore(items: BillHistoryItem[]) {
  localStorage.setItem(
    HISTORY_KEY,
    JSON.stringify(items)
  );
}

export async function previewBill(
  tableNumber: string,
  memberName: string
): Promise<BillPreview> {
  const sessions =
    await apiRequest<any[]>('/sessions?status=open');

  const session =
    sessions.find(item => item.table_name === tableNumber);

  if (!session) {
    return {
      success: false,
      tableNumber,
      tableCharge: 0,
      foodTotal: 0,
      discount: 0,
      total: 0,
      memberApplied: false,
      orders: [],
    };
  }

  const detail =
    await apiRequest<any>(`/sessions/${session.id}`);

  const rawItems =
    Array.isArray(detail.items)
      ? detail.items
      : [];

  const orders =
    rawItems.map((item: any) => ({
      name: item.product_name,
      quantity: Number(item.quantity || 0),
      price: Number(item.price || 0),
      amount: Number(item.total || 0),
    }));

  const tableCharge =
    Number(detail.session.table_total || 0);

  const foodTotal =
    orders.reduce(
      (sum: number, item: BillOrder) => sum + item.amount,
      0
    );

  const memberApplied =
    Boolean(memberName && memberName.trim());

  const discount =
    memberApplied
      ? Math.round((tableCharge + foodTotal) * 0.1)
      : 0;

  return {
    success: true,
    tableNumber,
    tableCharge,
    foodTotal,
    discount,
    total: Math.max(0, tableCharge + foodTotal - discount),
    memberApplied,
    orders,
  };
}

export async function saveBillHistory(
  bill: BillPreview,
  memberName: string
) {
  const history = getHistoryStore();

  const item: BillHistoryItem = {
    ...bill,
    id: Date.now(),
    paidAt: new Date().toISOString(),
    memberName,
  };

  saveHistoryStore([
    item,
    ...history,
  ]);

  return item;
}

export async function getBillHistory(
  tableNumber: string
): Promise<BillHistoryItem[]> {
  return getHistoryStore()
    .filter(item => item.tableNumber === tableNumber);
}

export async function clearTableOrders(
  tableNumber: string
) {
  return await deleteOrder(tableNumber);
}