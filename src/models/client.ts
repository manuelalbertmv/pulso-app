export type ClientStatus = 'active' | 'paused' | 'archived';

export interface Client {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  notes: string;
  status: ClientStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ClientWithStats extends Client {
  pendingCount: number;
  completedCount: number;
  overdueCount: number;
  nextActionTitle: string | null;
  nextActionDate: string | null;
}

export interface CreateClientInput {
  id?: string;
  name: string;
  company?: string;
  email?: string;
  phone?: string;
  notes?: string;
  status?: ClientStatus;
}

export interface UpdateClientInput {
  name?: string;
  company?: string;
  email?: string;
  phone?: string;
  notes?: string;
  status?: ClientStatus;
}

export const CLIENT_STATUS_LABELS: Record<ClientStatus, string> = {
  active: 'Activo',
  paused: 'En pausa',
  archived: 'Archivado',
};
