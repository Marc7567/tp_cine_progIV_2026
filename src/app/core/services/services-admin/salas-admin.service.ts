import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '../supabase.service.js';

export interface Sala {
    id_sala: number;
    numero: number;
    nombre: string | null;
    capacidad: number;
    activa: boolean;
}

export interface ButacaAdmin {
    id_butaca: number;
    id_sala: number;
    fila: string;
    columna: number;
    tipo: 'normal' | 'accesible' | 'vip';
    precio_extra: number;
}

export interface NuevaSala {
    numero: number;
    nombre: string;
    capacidad: number;
}

@Injectable({
    providedIn: 'root'
})
export class SalasAdminService {
    private readonly supabase = inject(SupabaseService).client;

    async obtenerPrecioVip(): Promise<number> {
        const { data, error } = await this.supabase
            .from('configuracion_cine')
            .select('valor_numerico')
            .eq('clave', 'precio_vip')
            .maybeSingle();

        if (error) {
            throw new Error('No se pudo consultar el precio VIP: ' + error.message);
        }

        return Number(data?.valor_numerico ?? 1500);
    }

    async guardarPrecioVip(precio: number): Promise<void> {
        if (!Number.isFinite(precio) || precio < 0) throw new Error('El precio VIP debe ser un numero mayor o igual que cero.');
        
        const { error } = await this.supabase
            .rpc('configurar_precio_vip', { p_precio: precio });
        
        if (error) {
            throw new Error('No se pudo actualizar el precio VIP: ' + error.message);
        }
    }

    async listarSalas(): Promise<Sala[]> {
        const { data, error } = await this.supabase
            .from('salas')
            .select('id_sala, numero, nombre, capacidad, activa')
            .order('numero', { ascending: true });

        if (error) {
            throw new Error('No se pudieron cargar las salas: ' + error.message);
        }

        return (data ?? []) as Sala[];
    }

    async crearSala(datos: NuevaSala): Promise<number> {
        const numero = Number(datos.numero);
        const capacidad = Number(datos.capacidad);
        const nombre = datos.nombre.trim();

        if (!Number.isInteger(numero) || numero <= 0) {
            throw new Error('El numero de sala debe ser mayor que cero.');
        }

        if (!Number.isInteger(capacidad) || capacidad <= 0) {
            throw new Error('La capacidad debe ser un numero entero mayor que cero.');
        }

        const { data, error } = await this.supabase.rpc(
            'crear_sala_con_butacas',
            {
                p_numero: numero,
                p_nombre: nombre || null,
                p_capacidad: capacidad
            }
        );

        if (error) {
            throw new Error('No se pudo crear la sala: ' + error.message);
        }

        if (data === null || data === undefined) {
            throw new Error('La sala se creo, pero no se recibio su identificador.');
        }

        return Number(data);
    }

    async listarButacas(idSala: number): Promise<ButacaAdmin[]> {
        const { data, error } = await this.supabase
            .from('butacas')
            .select('id_butaca, id_sala, fila, columna, tipo, precio_extra')
            .eq('id_sala', idSala)
            .order('fila', { ascending: true })
            .order('columna', { ascending: true });

        if (error) {
            throw new Error('No se pudieron cargar las butacas: ' + error.message);
        }

        return (data ?? []) as ButacaAdmin[];
    }

    async actualizarButaca(
        butaca: ButacaAdmin,
        tipo: ButacaAdmin['tipo'],
        precioExtra: number
    ): Promise<void> {
        if (!['normal', 'accesible', 'vip'].includes(tipo)) {
            throw new Error('El tipo de butaca no es valido.');
        }

        if (!Number.isFinite(precioExtra) || precioExtra < 0) {
            throw new Error('El precio adicional no puede ser negativo.');
        }

        if (tipo === 'normal' && precioExtra !== 0) {
            throw new Error('Las butacas normales no pueden tener precio adicional.');
        }

        const { data: entradas, error: errorEntradas } = await this.supabase
            .from('entradas')
            .select('id_entrada')
            .eq('id_butaca', butaca.id_butaca)
            .limit(1);

        if (errorEntradas) {
            throw new Error('No se pudo comprobar si la butaca tiene entradas.');
        }

        if (entradas && entradas.length > 0) {
            throw new Error('No se puede modificar una butaca que ya tiene entradas asociadas.');
        }

        const { error } = await this.supabase
            .from('butacas')
            .update({
                tipo,
                precio_extra: precioExtra
            })
            .eq('id_butaca', butaca.id_butaca)
            .eq('id_sala', butaca.id_sala);

        if (error) {
            throw new Error('No se pudo actualizar la butaca: ' + error.message);
        }
    }


    async actualizarSala(
        idSala: number,
        numero: number,
        nombre: string
    ): Promise<void> {
        if (!Number.isInteger(Number(numero)) || Number(numero) <= 0) {
            throw new Error('El numero de sala debe ser un entero mayor que cero.');
        }

        const { error } = await this.supabase.rpc('actualizar_sala', {
            p_id_sala: idSala,
            p_numero: Number(numero),
            p_nombre: nombre.trim() || null
        });

        if (error) {
            throw new Error('No se pudo actualizar la sala: ' + error.message);
        }
    }

    async cambiarEstadoSala(
        idSala: number,
        activa: boolean
    ): Promise<void> {
        const { error } = await this.supabase
            .from('salas')
            .update({ activa })
            .eq('id_sala', idSala);

        if (error) {
            throw new Error(
                `No se pudo ${activa ? 'activar' : 'desactivar'} la sala: ` +
                error.message
            );
        }
    }

}
