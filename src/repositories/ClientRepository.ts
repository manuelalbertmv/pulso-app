import { DatabaseAdapter } from '../database';
import {
  Client,
  ClientStatus,
  ClientWithStats,
  CreateClientInput,
  UpdateClientInput,
} from '../models';
import { isOverdue } from '../utils/date';
import { generateId } from '../utils/id';

interface ClientRow {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  notes: string;
  status: ClientStatus;
  created_at: string;
  updated_at: string;
}

interface ClientActivityRow {
  client_id: string;
  title: string;
  status: string;
  due_date: string | null;
  scheduled_time: string | null;
}

function mapRow(row: ClientRow): Client {
  return {
    id: row.id,
    name: row.name,
    company: row.company,
    email: row.email,
    phone: row.phone,
    notes: row.notes,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class ClientRepository {
  constructor(private readonly db: DatabaseAdapter) {}

  async findAll(): Promise<Client[]> {
    const rows = await this.db.getAllAsync<ClientRow>(
      'SELECT * FROM clients ORDER BY name ASC'
    );
    return rows.map(mapRow);
  }

  async findAllWithStats(now: Date = new Date()): Promise<ClientWithStats[]> {
    const clients = await this.findAll();
    const activities = await this.db.getAllAsync<ClientActivityRow>(
      `SELECT client_id, title, status, due_date, scheduled_time
       FROM activities
       WHERE deleted_at IS NULL AND client_id IS NOT NULL`
    );

    return clients.map((client) => {
      const linked = activities.filter((a) => a.client_id === client.id);
      const completedCount = linked.filter((a) => a.status === 'completed').length;
      const pending = linked
        .filter((a) => a.status !== 'completed' && a.status !== 'cancelled')
        .sort((a, b) =>
          (a.due_date ?? '9999-12-31').localeCompare(b.due_date ?? '9999-12-31')
        );
      const overdueCount = pending.filter((a) =>
        isOverdue(a.due_date, a.status, now, a.scheduled_time)
      ).length;

      return {
        ...client,
        pendingCount: pending.length,
        completedCount,
        overdueCount,
        nextActionTitle: pending[0]?.title ?? null,
        nextActionDate: pending[0]?.due_date ?? null,
      };
    });
  }

  async findById(id: string): Promise<Client | null> {
    const row = await this.db.getFirstAsync<ClientRow>(
      'SELECT * FROM clients WHERE id = ?',
      [id]
    );
    return row ? mapRow(row) : null;
  }

  async create(input: CreateClientInput): Promise<Client> {
    const now = new Date().toISOString();
    const id = input.id ?? generateId('cli');

    await this.db.runAsync(
      `INSERT INTO clients
        (id, name, company, email, phone, notes, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.name.trim(),
        input.company?.trim() ?? '',
        input.email?.trim() ?? '',
        input.phone?.trim() ?? '',
        input.notes?.trim() ?? '',
        input.status ?? 'active',
        now,
        now,
      ]
    );

    const created = await this.findById(id);
    if (!created) throw new Error('No se pudo crear el cliente.');
    return created;
  }

  async update(id: string, input: UpdateClientInput): Promise<Client> {
    const existing = await this.findById(id);
    if (!existing) throw new Error(`Cliente no encontrado: ${id}`);

    const now = new Date().toISOString();
    await this.db.runAsync(
      `UPDATE clients SET
        name = ?, company = ?, email = ?, phone = ?, notes = ?, status = ?, updated_at = ?
      WHERE id = ?`,
      [
        input.name !== undefined ? input.name.trim() : existing.name,
        input.company !== undefined ? input.company.trim() : existing.company,
        input.email !== undefined ? input.email.trim() : existing.email,
        input.phone !== undefined ? input.phone.trim() : existing.phone,
        input.notes !== undefined ? input.notes.trim() : existing.notes,
        input.status ?? existing.status,
        now,
        id,
      ]
    );

    const updated = await this.findById(id);
    if (!updated) throw new Error('No se pudo actualizar el cliente.');
    return updated;
  }

  async delete(id: string): Promise<void> {
    await this.db.runAsync('DELETE FROM clients WHERE id = ?', [id]);
  }

  async upsertFromBackup(client: Client): Promise<void> {
    await this.db.runAsync(
      `INSERT OR REPLACE INTO clients
        (id, name, company, email, phone, notes, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        client.id,
        client.name,
        client.company,
        client.email,
        client.phone,
        client.notes,
        client.status,
        client.createdAt,
        client.updatedAt,
      ]
    );
  }
}
