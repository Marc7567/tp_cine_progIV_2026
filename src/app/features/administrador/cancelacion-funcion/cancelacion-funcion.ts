import { CommonModule } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FuncionAdmin, FuncionesAdminService } from '../../../core/services/services-admin/funciones-admin.service.js';
import { SupabaseService } from '../../../core/services/supabase.service.js';
import { ActividadService } from '../../../core/services/services-admin/actividad.service.js';

@Component({
  selector: 'app-cancelacion-funcion', 
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './cancelacion-funcion.html', 
  styleUrl: './cancelacion-funcion.css'
})
export class CancelacionFuncion implements OnInit {
  private readonly funcionesService = inject(FuncionesAdminService);
  private readonly supabase = inject(SupabaseService).client;
  private readonly actividadService = inject(ActividadService);
  
  funciones = signal<FuncionAdmin[]>([]);
  seleccionada = signal<FuncionAdmin | null>(null);
  cargando = signal(false);
  cancelando = signal(false);
  error = signal('');
  mensaje = signal('');
  confirmacion = signal(false);
  resultado = signal<{ id_funcion: number; compras_canceladas: number; credito_total: number } | null>(null);

  async ngOnInit(): Promise<void> { 
    await this.cargar(); 
  }
  
  async cargar(): Promise<void> {
    this.cargando.set(true); this.error.set('');

    try {
      const funciones = await this.funcionesService.listarFunciones();

      const hoy = new Date();
      
      this.funciones.set(funciones.filter(f => f.activa && new Date(`${f.fecha}T${f.hora_inicio}`) > hoy));
    } catch (error) { 
      this.error.set(error instanceof Error ? error.message : 'No se pudieron cargar las funciones.'); 
    }
    finally { 
      this.cargando.set(false); 
    }
  }

  seleccionar(f: FuncionAdmin): void { 
    this.seleccionada.set(f); 
    this.confirmacion.set(false); 
    this.resultado.set(null); 
    this.mensaje.set(''); 
    this.error.set(''); 
  }

  cancelarSeleccion(): void { 
    this.confirmacion.set(false); 
  }

  async confirmarCancelacion(): Promise<void> {
    const funcion = this.seleccionada();

    if (!funcion || this.cancelando()) return;
    
    this.cancelando.set(true); 
    this.error.set(''); 
    this.mensaje.set('');
    
    try {
      const { data, error } = await this.supabase
        .rpc('cancelar_funcion_completa', 
          { p_id_funcion: funcion.id_funcion }
        );

      if (error) {
        throw new Error(error.message);
      }

      const fila = Array.isArray(data) ? data[0] : data;

      if (!fila) { 
        throw new Error('La base de datos no devolvio el resultado de la cancelacion.'); 
      }

      this.resultado.set({ 
        id_funcion: Number(fila.id_funcion), 
        compras_canceladas: Number(fila.compras_canceladas), 
        credito_total: Number(fila.credito_total) }
      );
      this.mensaje.set('La funcion se cancelo. Las compras fueron acreditadas y se generaron avisos de reubicacion.');
      
      await this.actividadService
        .registrar('cancelar_funcion_completa', 
          `Funcion ${funcion.id_funcion} cancelada. Compras afectadas: ${Number(fila.compras_canceladas)}. Credito total acreditado: $${Number(fila.credito_total)}.`
        );

      this.seleccionada.set(null); this.confirmacion.set(false); await this.cargar();

    } catch (error) { 
      this.error.set(error instanceof Error ? error.message : 'No se pudo cancelar la funcion.'); 
    }
    finally { 
      this.cancelando.set(false); 
    }
  }

  nombrePelicula(id: number): string { 
    return this.funciones().find(
      f => f.id_funcion === id)?.id_pelicula ? 
      `Pelicula #${this.funciones()
        .find(f => f.id_funcion === id)?.id_pelicula}` : `Funcion #${id}`; 
  }
}
