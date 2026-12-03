import { Injectable, inject } from '@angular/core';
import { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { SwPush } from '@angular/service-worker';
import { SupabaseService } from './supabase.service.js';
import { environment } from '../../../environments/environment.js';

export interface NotificacionCine {
  id_notificacion: number;
  id_usuario: string | null;
  email_destino?: string | null;
  tipo: string;
  titulo: string;
  mensaje: string;
  datos: Record<string, unknown>;
  leida: boolean;
  creada_en: string;
}

@Injectable({ providedIn: 'root' })
export class NotificacionesService {
  private readonly supabase: SupabaseClient = inject(SupabaseService).client;
  private readonly swPush = inject(SwPush);

  async listarPropias(): Promise<NotificacionCine[]> {
    const {
      data: { user },
      error: errorAuth
    } = await this.supabase.auth.getUser();

    if (errorAuth || !user) return [];

    const { data, error } = await this.supabase
      .from('notificaciones_cine')
      .select('*')
      .eq('id_usuario', user.id)
      .order('creada_en', { ascending: false })
      .limit(100);

    if (error) {
      throw new Error(
        'No se pudieron cargar las notificaciones: ' + error.message
      );
    }

    return (data ?? []) as NotificacionCine[];
  }

  async marcarLeida(id: number): Promise<void> {
    const {
      data: { user },
      error: errorAuth
    } = await this.supabase.auth.getUser();

    if (errorAuth || !user) {
      throw new Error('Inicia sesion para acceder a tus notificaciones.');
    }

    const { error } = await this.supabase
      .from('notificaciones_cine')
      .update({ leida: true })
      .eq('id_notificacion', id)
      .eq('id_usuario', user.id);

    if (error) {
      throw new Error(
        'No se pudo marcar la notificacion: ' + error.message
      );
    }
  }

  async solicitarSuscripcion(): Promise<void> {
    if (!this.swPush.isEnabled) {
      console.warn('Las notificaciones push no estan habilitadas.');
      return;
    }

    try {
      const {data: { user }, error: errorAuth} = await this.supabase.auth.getUser();

      if (errorAuth || !user) {
        throw new Error('Inicia sesion para activar las notificaciones.');
      }

      const subscription = await this.swPush.requestSubscription({
        serverPublicKey: environment.vapidPublicKey
      });

      const datos = subscription.toJSON();

      const { error } = await this.supabase
        .from('suscripciones_push')
        .upsert(
          {
            id_usuario: user.id,
            suscripcion: datos,
            actualizada_en: new Date().toISOString()
          },
          {
            onConflict: 'id_usuario'
          }
        );

      if (error) {
        throw new Error(
          'No se pudo guardar la suscripcion push: ' + error.message
        );
      }

      console.info('Suscripcion push guardada correctamente.');
    } catch (error) {
      console.error(
        'No se pudo crear la suscripcion push:',
        error
      );
    }
  }

  async suscribir(
    alCambiar: () => void
  ): Promise<RealtimeChannel | null> {
    const { data } = await this.supabase.auth.getSession();
    const id = data.session?.user.id;

    if (!id) return null;

    return this.supabase
      .channel(`notificaciones-cine-${id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notificaciones_cine',
          filter: `id_usuario=eq.${id}`
        },
        alCambiar
      )
      .subscribe();
  }

  async desuscribir(canal: RealtimeChannel | null): Promise<void> {
    if (canal) {
      await this.supabase.removeChannel(canal);
    }
  }
}
