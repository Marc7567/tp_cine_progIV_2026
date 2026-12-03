import { CommonModule } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { SupabaseService } from '../../../core/services/supabase.service.js';
import { ActividadService } from '../../../core/services/services-admin/actividad.service.js';

interface CuponAdmin { id_cupon: number; codigo: string; porcentaje_descuento: number; edad_minima: number; fecha_inicio: string | null; fecha_fin: string | null; activo: boolean; }
@Component({
  selector: 'app-cupones-admin', standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './cupones-admin.html', styleUrl: './cupones-admin.css'
})
export class CuponesAdmin implements OnInit {
  private readonly supabase = inject(SupabaseService).client;
  private readonly actividad = inject(ActividadService);

  cupones: CuponAdmin[] = [];
  codigo = '';

  porcentaje = 10;
  edadMinima = 50;

  fechaInicio = '';
  fechaFin = '';

  cargando = false;
  guardando = false;

  error = '';
  mensaje = '';

  async ngOnInit(): Promise<void> { 
    await this.cargar(); 
  }

  async cargar(): Promise<void> {
    this.cargando = true; this.error = '';

    const { data, error } = await this.supabase
      .from('cupones')
      .select('*')
      .order('codigo');

    if (error) {
      this.error = 'No se pudieron cargar los cupones: ' + error.message;
    } else {
      this.cupones = (data ?? []) as CuponAdmin[];
    }

    this.cargando = false;
  }

  async crear(): Promise<void> {
    this.error = ''; this.mensaje = '';

    const codigo = this.codigo.trim().toUpperCase();
    
    if (!/^[A-Z0-9_-]{4,30}$/.test(codigo)) { 
      this.error = 'El codigo debe tener entre 4 y 30 caracteres'; 
      return; 
    }

    if (!Number.isFinite(Number(this.porcentaje)) || this.porcentaje <= 0 || this.porcentaje > 100) { 
      this.error = 'El descuento debe estar entre 1 y 100 %.'; 
      return; 
    }

    if (!Number.isInteger(Number(this.edadMinima)) || this.edadMinima < 0 || this.edadMinima > 120) { 
      this.error = 'La edad minima no es valida.'; 
      return; 
    }
    
    if (this.fechaInicio && this.fechaFin && this.fechaFin < this.fechaInicio) { 
      this.error = 'La fecha de fin debe ser igual o posterior al inicio.'; 
      return; 
    }

    this.guardando = true;
    
    try {
      const { error } = await this.supabase
        .from('cupones')
        .insert({
          codigo, 
          porcentaje_descuento: Number(this.porcentaje), 
          edad_minima: Number(this.edadMinima),
          fecha_inicio: this.fechaInicio || null, 
          fecha_fin: this.fechaFin || null, 
          activo: true,
        });

      if (error) {
        throw new Error(error.message);
      }

      await this.actividad
        .registrar('crear_cupon', 
          `Cupon ${codigo} creado con descuento del ${this.porcentaje}%.`
        );

      this.codigo = ''; 
      this.porcentaje = 10;
      this.edadMinima = 50; 
      
      this.fechaInicio = ''; 
      this.fechaFin = '';
      
      this.mensaje = 'Cupon creado.'; 

      await this.cargar();
    } catch (error) { 
      this.error = error instanceof Error ? 'No se pudo crear el cupon: ' + error.message : 'No se pudo crear el cupon.'; 
    }
    finally { 
      this.guardando = false; 
    }
  }

  async cambiarEstado(cupon: CuponAdmin): Promise<void> {
    this.error = ''; 
    this.mensaje = '';

    const { error } = await this.supabase
      .from('cupones')
      .update({ activo: !cupon.activo })
      .eq('id_cupon', cupon.id_cupon);
      
    if (error) { 
      this.error = 'No se pudo actualizar el cupon: ' + error.message; 
      return; 
    }

    await this.actividad
      .registrar(cupon.activo ? 'desactivar_cupon' : 'activar_cupon', 
        `Cupon ${cupon.codigo} actualizado.`
      );

    this.mensaje = `Cupon ${cupon.codigo} ${cupon.activo ? 'desactivado' : 'activado'}.`; 
    
    await this.cargar();
  }
}
