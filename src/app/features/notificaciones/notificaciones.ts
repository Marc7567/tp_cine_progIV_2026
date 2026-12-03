import { CommonModule, DatePipe } from '@angular/common';
import { Component, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { RealtimeChannel } from '@supabase/supabase-js';
import { NotificacionCine, NotificacionesService } from '../../core/services/notificaciones.service.js';

@Component({
  selector: 'app-notificaciones', 
  standalone: true,
  imports: [CommonModule, DatePipe, RouterLink],
  templateUrl: './notificaciones.html', 
  styleUrl: './notificaciones.css'
})
export class Notificaciones implements OnInit, OnDestroy {
  private readonly servicio = inject(NotificacionesService);
  private readonly router = inject(Router);
  private canal: RealtimeChannel | null = null;
  
  notificaciones = signal<NotificacionCine[]>([]);
  cargando = signal(false);
  guardando = signal<number | null>(null);
  error = signal('');
  mensaje = signal('');

  async ngOnInit(): Promise<void> {
    await this.cargar();
    this.canal = await this.servicio.suscribir(() => { 
      void this.cargar(); 
    });
  }

  async ngOnDestroy(): Promise<void> { 
    await this.servicio.desuscribir(this.canal); 
  }

  async cargar(): Promise<void> {
    this.cargando.set(true); this.error.set('');
    
    try { 
      this.notificaciones.set(await this.servicio.listarPropias()); 
    }
    catch (error) { 
      this.error.set(error instanceof Error ? 
        error.message : 'No se pudieron cargar las notificaciones.'
      ); 
    }
    finally { 
      this.cargando.set(false); 
    }
  }

  async marcarLeida(n: NotificacionCine): Promise<void> {
    if (n.leida || this.guardando() !== null) return;
    
    this.guardando.set(n.id_notificacion); this.error.set('');

    try { 
      await this.servicio.marcarLeida(n.id_notificacion); 
      this.notificaciones.update(
        lista => lista.map(
          item => item.id_notificacion === n.id_notificacion 
          ? { ...item, leida: true } : item)
        ); 
      }
    catch (error) { 
      this.error.set(error instanceof Error ? 
        error.message : 'No se pudo actualizar la notificacion.'
      ); 
    }
    finally { 
      this.guardando.set(null); 
    }
  }
  
  async activarPush(): Promise<void> {
    this.error.set(''); this.mensaje.set('');

    try { 
      await this.servicio.solicitarSuscripcion(); 
      this.mensaje.set('Las notificaciones quedaron activadas para este navegador.'); 
    }
    catch (error) { 
      this.error.set(error instanceof Error ? 
        error.message : 'No se pudieron activar las notificaciones push.'
      ); 
    }
  }
  
  abrirPelicula(n: NotificacionCine): void {
    const id = Number(n.datos?.['id_pelicula']);
    
    if (Number.isSafeInteger(id) && id > 0) void this.router.navigate(['/pelicula', id]);
  }

  tienePelicula(n: NotificacionCine): boolean { return Number(n.datos?.['id_pelicula']) > 0; }
  
  vencimiento(n: NotificacionCine): string { return String(n.datos?.['vence_en'] ?? ''); }
}
