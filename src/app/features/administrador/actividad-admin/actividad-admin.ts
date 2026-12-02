import { CommonModule } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { SupabaseService } from '../../../core/services/supabase.service.js';

interface Actividad {
  id_actividad: number;
  id_usuario: string | null;
  accion: string;
  descripcion: string | null;
  fecha_hora: string;
  usuarios?: {
    nombre: string;
    apellido: string;
    email: string;
  } | null;
}

@Component({
  selector: 'app-actividad-admin',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './actividad-admin.html',
  styleUrl: './actividad-admin.css',
})
export class ActividadAdmin implements OnInit {
  private readonly supabase = inject(SupabaseService).client;

  actividades: Actividad[] = [];
  cargando = false;
  error = '';

  async ngOnInit(): Promise<void> {
    await this.cargarActividades();
  }

  async cargarActividades(): Promise<void> {
    if (this.cargando) {
      return;
    }

    this.cargando = true;
    this.error = '';

    try {
      const { data, error } = await this.supabase
        .from('actividades')
        .select(`
          id_actividad,
          id_usuario,
          accion,
          descripcion,
          fecha_hora,
          usuarios (
            nombre,
            apellido,
            email
          )
        `)
        .order('fecha_hora', { ascending: false })
        .limit(100);

      if (error) {
        throw error;
      }

      this.actividades = (data ?? []) as unknown as Actividad[];
    } catch (error) {
      console.error(
        'Error al cargar actividades:',
        error,
      );

      this.error = 'No se pudieron cargar los registros de actividad. Verifica los permisos y la conexion.';
    } finally {
      this.cargando = false;
    }
  }

  obtenerNombre(actividad: Actividad): string {
    const usuario = actividad.usuarios;

    if (usuario) {
      const nombreCompleto = `${usuario.nombre ?? ''} ${usuario.apellido ?? ''}`.trim();

      return (
        nombreCompleto ||
        usuario.email ||
        'Usuario sin nombre'
      );
    }

    return actividad.id_usuario
      ? 'Usuario no disponible'
      : 'Sistema o usuario anonimo';
  }

  obtenerAccion(accion: string): string {
    const acciones: Record<string, string> = {
      inicio_sesion: 'Inicio de sesion',
      crear_pelicula: 'Creacion de pelicula',
      editar_pelicula: 'Edicion de pelicula',
      desactivar_pelicula: 'Desactivacion de pelicula',
      crear_producto: 'Creacion de producto',
      editar_producto: 'Edicion de producto',
      crear_combo: 'Creacion de combo',
      editar_combo: 'Edicion de combo',
      cambiar_estado_combo: 'Cambio de estado de combo',
      consulta_compra: 'Consulta de compra',
      validacion_entrada: 'Validacion de entradas',
      reclamo_canje: 'Reclamo de canje',
    };

    return acciones[accion] ?? accion;
  }
}
