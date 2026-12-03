import { Injectable, inject } from '@angular/core';
import { SupabaseService } from './supabase.service.js';
import { PropuestaPelicula } from '../models/propuesta-pelicula.interface.js';

@Injectable({ providedIn: 'root' })
export class PropuestasPeliculaService {
  private readonly supabase = inject(SupabaseService).client;

  async crear(datos: { titulo: string; descripcion: string; motivo: string }): Promise<PropuestaPelicula> {
    const { data: { user }, error: errorAuth } = await this.supabase.auth.getUser();

    if (errorAuth || !user) throw new Error('Inicia sesion para proponer una pelicula.');

    const { data, error } = await this.supabase
      .from('propuestas_pelicula')
      .insert({
        id_usuario: user.id,
        titulo: datos.titulo.trim(),
        descripcion: datos.descripcion.trim(),
        motivo: datos.motivo.trim()
      })
      .select('*')
      .single();

    if (error) {
      if (error.code === '23505') throw new Error('Ya tenes una propuesta pendiente.');
      
      throw new Error('No se pudo enviar la propuesta: ' + error.message);
    }
    return data as PropuestaPelicula;
  }

  async listarPropias(): Promise<PropuestaPelicula[]> {
    const { data, error } = await this.supabase
      .from('propuestas_pelicula')
      .select('*')
      .order('creada_en', { ascending: false });

    if (error) throw new Error('No se pudieron cargar tus propuestas: ' + error.message);

    return (data ?? []) as PropuestaPelicula[];
  }

  async listarPendientes(): Promise<PropuestaPelicula[]> {
    const { data, error } = await this.supabase
      .from('propuestas_pelicula')
      .select('*, usuarios(nombre, apellido, email)')
      .eq('estado', 'pendiente')
      .order('creada_en', { ascending: true });

    if (error) throw new Error('No se pudieron cargar las propuestas: ' + error.message);
    
    return (data ?? []) as unknown as PropuestaPelicula[];
  }

  async resolver(id: number, estado: 'aceptada' | 'rechazada', respuesta = ''): Promise<PropuestaPelicula> {
    const { data, error } = await this.supabase
    .rpc('resolver_propuesta_pelicula', {
      p_id_propuesta: id,
      p_estado: estado,
      p_respuesta: respuesta.trim() || null
    });

    if (error) throw new Error('No se pudo resolver la propuesta: ' + error.message);
    
    return data as PropuestaPelicula;
  }
}
