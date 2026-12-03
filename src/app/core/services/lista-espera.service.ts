import { Injectable, inject } from '@angular/core';
import { RealtimeChannel } from '@supabase/supabase-js';
import { SupabaseService } from './supabase.service.js';

export interface EntradaListaEspera {
  id_espera: number;
  id_funcion: number;
  id_usuario: string;
  estado: 'esperando' | 'ofrecida' | 'comprada' | 'expirada' | 'cancelada';
  id_butaca: number | null;
  creada_en: string;
  ofrecida_en: string | null;
  vence_en: string | null;
  resuelta_en: string | null;
  posicion?: number;
  usuarios?: { nombre: string; apellido: string; email: string } | null;
  funciones?: { fecha: string; hora_inicio: string; peliculas?: { titulo: string } | null } | null;
}

@Injectable({ providedIn: 'root' })
export class ListaEsperaService {
  private readonly supabase = inject(SupabaseService).client;

  async unirse(idFuncion: number): Promise<{ id_espera: number; posicion: number; estado: string }> {
    const { data, error } = await this.supabase.rpc(
      'solicitar_lista_espera', 
      { p_id_funcion: idFuncion }
    );
    
    if (error) throw new Error(this.errorAmigable(error.message));
    
    const fila = Array.isArray(data) ? data[0] : data;
    
    return fila as { 
      id_espera: number; posicion: number; estado: string 
    };
  }

  async cancelar(idEspera: number): Promise<void> {
    const { data, error } = await this.supabase.rpc(
      'cancelar_lista_espera', 
      { p_id_espera: idEspera }
    );

    if (error || data !== true) throw new Error(error?.message ?? 'No se pudo cancelar la inscripcion a la lista.');
  }

  async consultarPosicion(idFuncion: number): Promise<EntradaListaEspera | null> {
    const { data, error } = await this.supabase.rpc(
      'obtener_posicion_lista_espera', 
      { p_id_funcion: idFuncion }
    );

    if (error) throw new Error('No se pudo consultar tu posicion: ' + error.message);
    
    const fila = Array.isArray(data) ? data[0] : data;

    return (fila as EntradaListaEspera | undefined) ?? null;
  }


  async listarPropias(): Promise<EntradaListaEspera[]> {
    const { data: { user }, error: authError } = await this.supabase.auth.getUser();
    
    if (authError || !user) return [];
    
    const { data, error } = await this.supabase
      .from('lista_espera')
      .select('*, funciones(fecha, hora_inicio, peliculas(titulo))')
      .eq('id_usuario', user.id)
      .in('estado', ['esperando', 'ofrecida'])
      .order('creada_en', { ascending: true });

    if (error) throw new Error('No se pudo cargar tu lista de espera: ' + error.message);

    const entradas = (data ?? []) as unknown as EntradaListaEspera[];
    const conPosiciones = await Promise.all(entradas.map(async entrada => {

      try {
        const posicion = await this.consultarPosicion(entrada.id_funcion);

        return posicion?.id_espera === entrada.id_espera ? posicion : entrada;

      } catch {
        return entrada;
      }
    })
  );

    return conPosiciones;
  }

  async listarAdministracion(): Promise<EntradaListaEspera[]> {
    const { data, error } = await this.supabase
      .from('lista_espera')
      .select('*, usuarios(nombre, apellido, email), funciones(fecha, hora_inicio, peliculas(titulo))')
      .in('estado', ['esperando', 'ofrecida'])
      .order('creada_en', { ascending: true });
    
      if (error) throw new Error('No se pudo cargar la lista de espera: ' + error.message);
    
      return (data ?? []) as unknown as EntradaListaEspera[];
  }

  suscribirFuncion(idFuncion: number, alCambiar: () => void): RealtimeChannel {
    return this.supabase
      .channel(`lista-espera-funcion-${idFuncion}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'lista_espera', filter: `id_funcion=eq.${idFuncion}` }, alCambiar)
      .subscribe();
  }

  async quitarSuscripcion(canal: RealtimeChannel): Promise<void> {
    await this.supabase.removeChannel(canal);
  }

  private errorAmigable(mensaje: string): string {
    if (mensaje.includes('Todavia hay butacas disponibles')) {
      return 'Todavia hay butacas disponibles; podes continuar con la compra normal.';
    }
    
    if (mensaje.includes('duplicate key') || mensaje.includes('ux_lista_espera')) {
      return 'Ya estas anotado en la lista de espera para esta funcion.';
    }

    if (mensaje.toLowerCase().includes('inicia sesion')) {
      return 'Inicia sesion para entrar a la lista de espera.';
    }
    return mensaje || 'No se pudo realizar la operacion de lista de espera.';
  }
}
