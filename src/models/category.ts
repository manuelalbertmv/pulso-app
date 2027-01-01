export interface Category {
  id: string;
  name: string;
  color: string;
  icon: string;
  description: string;
  sortOrder: number;
  isSystem: boolean;
  notionPageId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryWithStats extends Category {
  pendingCount: number;
  completedCount: number;
  overdueCount: number;
  totalCount: number;
}

export interface CreateCategoryInput {
  id?: string;
  name: string;
  color: string;
  icon: string;
  description?: string;
  sortOrder?: number;
  isSystem?: boolean;
  notionPageId?: string | null;
}

export interface UpdateCategoryInput {
  name?: string;
  color?: string;
  icon?: string;
  description?: string;
  sortOrder?: number;
  notionPageId?: string | null;
}

export const DEFAULT_CATEGORIES: ReadonlyArray<CreateCategoryInput> = [
  {
    id: 'cat-empresa',
    name: 'Empresa',
    color: '#8B5CF6',
    icon: 'briefcase-outline',
    description: 'Operación, dirección, entregables y gestión corporativa',
    sortOrder: 0,
    isSystem: true,
  },
  {
    id: 'cat-clientes',
    name: 'Clientes',
    color: '#A855F7',
    icon: 'people-outline',
    description: 'Seguimiento comercial, entregas y reuniones con clientes',
    sortOrder: 1,
    isSystem: true,
  },
  {
    id: 'cat-universidad',
    name: 'Universidad',
    color: '#60A5FA',
    icon: 'school-outline',
    description: 'Clases, exámenes, investigaciones y entregas académicas',
    sortOrder: 2,
    isSystem: true,
  },
  {
    id: 'cat-hogar',
    name: 'Hogar',
    color: '#34D399',
    icon: 'home-outline',
    description: 'Mantenimiento, compras, finanzas y responsabilidades del hogar',
    sortOrder: 3,
    isSystem: true,
  },
  {
    id: 'cat-proyectos',
    name: 'Proyectos personales',
    color: '#C4A7FF',
    icon: 'rocket-outline',
    description: 'Iniciativas propias, productos digitales y aprendizaje continuo',
    sortOrder: 4,
    isSystem: true,
  },
  {
    id: 'cat-comandos',
    name: 'Comandos técnicos',
    color: '#F59E0B',
    icon: 'terminal-outline',
    description: 'Scripts, administración de servidores, despliegues y tareas técnicas',
    sortOrder: 5,
    isSystem: true,
  },
  {
    id: 'cat-otros',
    name: 'Otros',
    color: '#A5A0B0',
    icon: 'layers-outline',
    description: 'Actividades generales y recordatorios sin categoría específica',
    sortOrder: 6,
    isSystem: true,
  },
];
