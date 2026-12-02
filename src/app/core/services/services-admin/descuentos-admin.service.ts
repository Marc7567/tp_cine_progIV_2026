import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '../supabase.service.js';

export interface ConfiguracionDescuento {
    id_configuracion: number;
    porcentaje_primera_compra: number;
    actualizado_en: string;
}

export interface CuponAdmin {
    id_cupon: number;
    codigo: string;
    porcentaje_descuento: number;
    edad_minima: number;
    fecha_inicio: string | null;
    fecha_fin: string | null;
    activo: boolean;
}

export interface RecompensaAdmin {
    id_recompensa: number;
    nombre: string;
    descripcion: string | null;
    tipo: string;
    valor: number | null;
    costo_puntos: number;
    activa: boolean;
}

export interface PreventaAdmin {
    id_preventa: number;
    id_pelicula: number;
    fecha_inicio: string;
    fecha_fin: string;
    precio_especial: number;
    habilitada: boolean;
}

@Injectable({ providedIn: 'root' })
export class DescuentosAdminService {
    private readonly supabase = inject(SupabaseService).client;

    async obtenerConfiguracion(): Promise<ConfiguracionDescuento> {
        const { data, error } = await this.supabase
            .from('configuracion_descuentos')
            .select('*')
            .limit(1)
            .single();

        if (error) {
            throw new Error('No se pudo cargar la configuracion: ' + error.message);
        }

        return data as ConfiguracionDescuento;
    }

    async guardarDescuentoPrimeraCompra(porcentaje: number): Promise<void> {
        this.validarPorcentaje(porcentaje);

        const configuracion = await this.obtenerConfiguracion();

        const { error } = await this.supabase
            .from('configuracion_descuentos')
            .update({
                porcentaje_primera_compra: porcentaje,
                actualizado_en: new Date().toISOString()
            })
            .eq('id_configuracion', configuracion.id_configuracion);

        if (error) {
            throw new Error('No se pudo guardar el descuento: ' + error.message);
        }
    }

    async listarCupones(): Promise<CuponAdmin[]> {
        const { data, error } = await this.supabase
            .from('cupones')
            .select('*')
            .order('id_cupon', { ascending: false });

        if (error) {
            throw new Error('No se pudieron cargar los cupones: ' + error.message);
        }

        return (data ?? []) as CuponAdmin[];
    }

    async crearCupon(datos: Omit<CuponAdmin, 'id_cupon'>): Promise<void> {
        this.validarCupon(datos);

        const { error } = await this.supabase.from('cupones').insert({
            ...datos,
            codigo: datos.codigo.trim().toUpperCase()
        });

        if (error) {
            throw new Error('No se pudo crear el cupon: ' + error.message);
        }
    }

    async actualizarCupon(
        id: number,
        datos: Omit<CuponAdmin, 'id_cupon'>
    ): Promise<void> {
        this.validarCupon(datos);

        const { error } = await this.supabase
            .from('cupones')
            .update({
                ...datos,
                codigo: datos.codigo.trim().toUpperCase()
            })
            .eq('id_cupon', id);

        if (error) {
            throw new Error('No se pudo actualizar el cupon: ' + error.message);
        }
    }

    async listarRecompensas(): Promise<RecompensaAdmin[]> {
        const { data, error } = await this.supabase
            .from('recompensas')
            .select('*')
            .order('costo_puntos', { ascending: true });

        if (error) {
            throw new Error('No se pudieron cargar las recompensas: ' + error.message);
        }

        return (data ?? []) as RecompensaAdmin[];
    }

    async crearRecompensa(
        datos: Omit<RecompensaAdmin, 'id_recompensa'>
    ): Promise<void> {
        this.validarRecompensa(datos);

        const { error } = await this.supabase
            .from('recompensas')
            .insert(datos);

        if (error) {
            throw new Error('No se pudo crear la recompensa: ' + error.message);
        }
    }

    async actualizarRecompensa(
        id: number,
        datos: Omit<RecompensaAdmin, 'id_recompensa'>
    ): Promise<void> {
        this.validarRecompensa(datos);

        const { error } = await this.supabase
            .from('recompensas')
            .update(datos)
            .eq('id_recompensa', id);

        if (error) {
            throw new Error('No se pudo actualizar la recompensa: ' + error.message);
        }
    }

    async listarPreventas(): Promise<PreventaAdmin[]> {
        const { data, error } = await this.supabase
            .from('preventas')
            .select('*')
            .order('fecha_inicio', { ascending: false });

        if (error) {
            throw new Error('No se pudieron cargar las preventas: ' + error.message);
        }

        return (data ?? []) as PreventaAdmin[];
    }

    async crearPreventa(
        datos: Omit<PreventaAdmin, 'id_preventa'>
    ): Promise<void> {
        this.validarPreventa(datos);

        const { error } = await this.supabase
            .from('preventas')
            .insert(datos);

        if (error) {
            throw new Error('No se pudo crear la preventa: ' + error.message);
        }
    }

    async actualizarPreventa(
        id: number,
        datos: Omit<PreventaAdmin, 'id_preventa'>
    ): Promise<void> {
        this.validarPreventa(datos);

        const { error } = await this.supabase
            .from('preventas')
            .update(datos)
            .eq('id_preventa', id);

        if (error) {
            throw new Error('No se pudo actualizar la preventa: ' + error.message);
        }
    }

    private validarPorcentaje(porcentaje: number): void {
        if (!Number.isFinite(porcentaje) || porcentaje < 0 || porcentaje > 100) {
            throw new Error('El porcentaje debe estar entre 0 y 100.');
        }
    }

    private validarCupon(datos: Omit<CuponAdmin, 'id_cupon'>): void {
        if (!datos.codigo.trim()) {
            throw new Error('El codigo del cupon es obligatorio.');
        }

        this.validarPorcentaje(Number(datos.porcentaje_descuento));

        if (!Number.isInteger(datos.edad_minima) || datos.edad_minima < 0) {
            throw new Error('La edad minima debe ser un entero no negativo.');
        }

        if (
            datos.fecha_inicio &&
            datos.fecha_fin &&
            datos.fecha_fin < datos.fecha_inicio
        ) {
            throw new Error('La fecha de fin no puede ser anterior a la fecha de inicio.');
        }
    }

    private validarRecompensa(
        datos: Omit<RecompensaAdmin, 'id_recompensa'>
    ): void {
        if (!datos.nombre.trim() || !datos.tipo.trim()) {
            throw new Error('El nombre y el tipo de recompensa son obligatorios.');
        }

        if (!Number.isInteger(datos.costo_puntos) || datos.costo_puntos < 0) {
            throw new Error('El costo en puntos debe ser un entero no negativo.');
        }

        if (
            datos.valor !== null &&
            (!Number.isFinite(Number(datos.valor)) || Number(datos.valor) < 0)
        ) {
            throw new Error('El valor de la recompensa no puede ser negativo.');
        }
    }

    private validarPreventa(datos: Omit<PreventaAdmin, 'id_preventa'>): void {
        if (!Number.isInteger(datos.id_pelicula) || datos.id_pelicula <= 0) {
            throw new Error('Selecciona una pelicula valida.');
        }

        if (!datos.fecha_inicio || !datos.fecha_fin) {
            throw new Error('Completa las fechas de la preventa.');
        }

        if (datos.fecha_fin < datos.fecha_inicio) {
            throw new Error('La fecha de fin no puede ser anterior al inicio.');
        }

        if (
            !Number.isFinite(datos.precio_especial) ||
            datos.precio_especial < 0
        ) {
            throw new Error('El precio especial no puede ser negativo.');
        }
    }
}
