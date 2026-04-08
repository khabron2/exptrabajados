export interface Movimiento {
  estado: string;
  fecha: string;
  usuario: string;
  observaciones?: string;
}

export interface Expediente {
  id: number;
  numeroExpediente: string;
  fecha: string;
  nombreCompleto: string;
  dniCuil: string;
  telefono: string;
  correo: string;
  barrio: string;
  calle: string;
  numeracion: string;
  entreCalle1: string;
  entreCalle2: string;
  tipo: 'Producto' | 'Servicio';
  caracteristicas: string;
  empresa1: string;
  empresa2?: string;
  empresa3?: string;
  empresa4?: string;
  resumen: string;
  peticiones: string;
  documentos: string[];
  fechaAudiencia?: string;
  horaAudiencia?: string;
  movimientos: Movimiento[];
  observaciones?: string;
}

export interface Usuario {
  usuario: string;
  rol: 'admin' | 'agenda';
}
