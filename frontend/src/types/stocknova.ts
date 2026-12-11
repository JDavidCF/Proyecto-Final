export type UserRole = 'ADMINISTRADOR' | 'EMPLEADO' | 'CLIENTE';

export type OrderStatus =
  | 'PENDIENTE'
  | 'CONFIRMADO'
  | 'RECHAZADO'
  | 'CANCELADO';

export type MovementType = 'ENTRADA' | 'SALIDA' | 'AJUSTE';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  phone: string | null;
  company: string | null;
  taxId: string | null;
  language: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  supplier: string;
  available: boolean;
  featured: boolean;
  imageUrl: string | null;
  discountPercentage: number;
  availabilityLevel: 'DISPONIBLE' | 'POCAS_UNIDADES' | 'AGOTADO';
  description: string | null;
  galleryImages: string[];
  specifications: Record<string, string>;
  presentation: string | null;
  warranty: string | null;
}

export interface SaleItem {
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface Sale {
  id: string;
  code: string;
  sellerId: string | null;
  items: SaleItem[];
  total: number;
  createdAt: string;
}

export interface InventoryMovement {
  id: string;
  productId: string;
  productName: string;
  type: MovementType;
  quantity: number;
  previousStock: number;
  newStock: number;
  userId: string;
  createdAt: string;
}

export interface OrderItem {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
}

export interface Order {
  id: string;
  code: string;
  clientId: string;
  status: OrderStatus;
  items: OrderItem[];
  total: number;
  deliveryAddress: string | null;
  createdAt: string;
  events: OrderEvent[];
}

export interface OrderEvent {
  id: string;
  actorId: string | null;
  previousStatus: string | null;
  status: string;
  note: string | null;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  severity: 'info' | 'success' | 'warning' | 'critical';
  type: string;
  referenceType: string | null;
  referenceId: string | null;
  createdAt: string;
  readAt: string | null;
  resolvedAt: string | null;
}

export interface CustomerAddress {
  id: string;
  alias: string;
  address: string;
  city: string;
  instructions: string | null;
  default: boolean;
}

export interface QuoteLine {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  proposedUnitPrice: number | null;
}

export interface Quote {
  id: string;
  clientId: string;
  status: 'ENVIADA' | 'EN_REVISION' | 'RESPONDIDA' | 'ACEPTADA' | 'RECHAZADA' | 'VENCIDA';
  observations: string | null;
  response: string | null;
  proposedTotal: number | null;
  expiresAt: string | null;
  createdAt: string;
  respondedAt: string | null;
  items: QuoteLine[];
}

export interface SupportRequest {
  id: string;
  clientId: string;
  subject: string;
  message: string;
  response: string | null;
  status: 'ABIERTA' | 'RESPONDIDA' | 'CERRADA';
  createdAt: string;
  updatedAt: string;
}

export interface StatsSummary {
  totalRetailValue: number;
  totalUnits: number;
  totalProducts: number;
  lowStockCount: number;
  outOfStockCount: number;
  totalRevenue: number;
  salesCount: number;
  pendingOrdersCount: number;
  revenueByDate: Array<{ date: string; revenue: number; orders: number }>;
  topProducts: Array<{ productId: string; name: string; sku: string; unitsSold: number; revenue: number }>;
  categoryDistribution: Array<{ category: string; value: number; count: number }>;
  lowStockProducts: Product[];
}
