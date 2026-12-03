export interface PropuestaPelicula {
  id_propuesta: number;
  id_usuario: string;
  titulo: string;
  descripcion: string;
  motivo: string;
  estado: 'pendiente' | 'aceptada' | 'rechazada';
  respuesta_admin: string | null;
  id_admin: string | null;
  creada_en: string;
  resuelta_en: string | null;
  usuario?: { nombre: string; apellido: string; email: string } | null;
}
