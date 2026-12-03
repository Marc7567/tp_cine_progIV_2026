import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '../supabase.service.js';

export interface PeliculaFuncionAdmin {
    id_pelicula: number;
    titulo: string;
    activa: boolean;
}

export interface SalaFuncionAdmin {
    id_sala: number;
    numero: number;
    nombre: string | null;
    capacidad: number;
    activa: boolean;
}

export interface FuncionAdmin {
    id_funcion: number;
    id_pelicula: number;
    id_sala: number;
    fecha: string;
    hora_inicio: string;
    hora_fin: string;
    modalidad: '2D' | '3D' | '4D' | '5D';
    idioma: 'español' | 'subtitulado';
    precio_base: number;
    precio_preventa: number | null;
    activa: boolean;
}

export type DatosFuncionAdmin = Omit<FuncionAdmin, 'id_funcion'>;

@Injectable({ providedIn: 'root' })
export class FuncionesAdminService {
    private readonly supabase = inject(SupabaseService).client;

    async listarFunciones(): Promise<FuncionAdmin[]> {
        const { data, error } = await this.supabase
            .from('funciones')
            .select('*')
            .order('fecha', { ascending: false })
            .order('hora_inicio', { ascending: true });

        if (error) {
            throw new Error('No se pudieron cargar las funciones: ' + error.message);
        }

        return (data ?? []) as FuncionAdmin[];
    }

    async listarPeliculas(): Promise<PeliculaFuncionAdmin[]> {
        const { data, error } = await this.supabase
            .from('peliculas')
            .select('id_pelicula, titulo, activa')
            .eq('activa', true)
            .order('titulo', { ascending: true });

        if (error) {
            throw new Error('No se pudieron cargar las peliculas: ' + error.message);
        }

        return (data ?? []) as PeliculaFuncionAdmin[];
    }

    async listarSalas(): Promise<SalaFuncionAdmin[]> {
        const { data, error } = await this.supabase
            .from('salas')
            .select('id_sala, numero, nombre, capacidad, activa')
            .order('numero', { ascending: true });

        if (error) {
            throw new Error('No se pudieron cargar las salas: ' + error.message);
        }

        return (data ?? []) as SalaFuncionAdmin[];
    }

    async crearFuncion(datos: DatosFuncionAdmin): Promise<void> {
        this.validarDatos(datos);

        const { data, error } = await this.supabase.rpc('crear_funcion_disponible', {
            p_id_pelicula: datos.id_pelicula,
            p_fecha: datos.fecha,
            p_hora_inicio: datos.hora_inicio,
            p_hora_fin: datos.hora_fin,
            p_modalidad: datos.modalidad,
            p_idioma: datos.idioma,
            p_precio_base: datos.precio_base,
            p_precio_preventa: datos.precio_preventa,
            p_activa: datos.activa,
            p_id_sala_preferida: Number(datos.id_sala) > 0 ? Number(datos.id_sala) : null,
        });

        if (error) {
            throw new Error('No se pudo crear la funcion: ' + error.message);
        }
        if (data === null || data === undefined) {
            throw new Error('La base de datos no devolvio el identificador de la funcion creada.');
        }
    }

    async actualizarFuncion(
        idFuncion: number,
        datos: DatosFuncionAdmin
    ): Promise<void> {
        this.validarDatos(datos);

        const { data, error } = await this.supabase.rpc('actualizar_funcion_disponible', {
            p_id_funcion: idFuncion,
            p_id_pelicula: datos.id_pelicula,
            p_fecha: datos.fecha,
            p_hora_inicio: datos.hora_inicio,
            p_hora_fin: datos.hora_fin,
            p_modalidad: datos.modalidad,
            p_idioma: datos.idioma,
            p_precio_base: datos.precio_base,
            p_precio_preventa: datos.precio_preventa,
            p_activa: datos.activa,
            p_id_sala_preferida: Number(datos.id_sala) > 0 ? Number(datos.id_sala) : null,
        });

        if (error) {
            throw new Error('No se pudo actualizar la funcion: ' + error.message);
        }
        if (data === null || data === undefined) {
            throw new Error('La base de datos no devolvio la sala asignada a la funcion actualizada.');
        }
    }

    async desactivarFuncion(idFuncion: number): Promise<void> {
        const { data: entradas, error: errorEntradas } = await this.supabase
            .from('entradas')
            .select('id_entrada')
            .eq('id_funcion', idFuncion)
            .limit(1);

        if (errorEntradas) {
            throw new Error('No se pudo comprobar si la funcion tiene entradas.');
        }

        if (entradas && entradas.length > 0) {
            throw new Error(
                'La funcion tiene entradas asociadas. No se puede desactivar desde esta pantalla.'
            );
        }

        const { error } = await this.supabase
            .from('funciones')
            .update({ activa: false })
            .eq('id_funcion', idFuncion);

        if (error) {
            throw new Error('No se pudo desactivar la funcion: ' + error.message);
        }
    }

    private validarDatos(datos: DatosFuncionAdmin): void {
        if (!Number.isInteger(Number(datos.id_pelicula)) || datos.id_pelicula <= 0) {
            throw new Error('Selecciona una pelicula valida.');
        }

        if (!Number.isInteger(Number(datos.id_sala)) || datos.id_sala < 0) {
            throw new Error('La sala seleccionada no es valida.');
        }

        if (!datos.fecha) {
            throw new Error('Selecciona la fecha de la funcion.');
        }

        if (!datos.hora_inicio || !datos.hora_fin) {
            throw new Error('Completa el horario de inicio y finalizacion.');
        }

        if (datos.hora_fin <= datos.hora_inicio) {
            throw new Error('La hora de finalizacion debe ser posterior al inicio.');
        }

        if (!['2D', '3D', '4D', '5D'].includes(datos.modalidad)) {
            throw new Error('Selecciona una modalidad valida.');
        }

        if (!['español', 'subtitulado'].includes(datos.idioma)) {
            throw new Error('Selecciona un idioma valido.');
        }

        if (!Number.isFinite(Number(datos.precio_base)) || datos.precio_base < 0) {
            throw new Error('El precio base no puede ser negativo.');
        }

        if (
            datos.precio_preventa !== null &&
            (!Number.isFinite(Number(datos.precio_preventa)) ||
                datos.precio_preventa < 0)
        ) {
            throw new Error('El precio de preventa no puede ser negativo.');
        }
    }

    private async validarSalaActiva(idSala: number): Promise<void> {
        const { data: sala, error } = await this.supabase
            .from('salas')
            .select('id_sala, activa')
            .eq('id_sala', idSala)
            .maybeSingle();

        if (error) {
            throw new Error('No se pudo comprobar el estado de la sala: ' + error.message);
        }
        if (!sala) {
            throw new Error('La sala seleccionada no existe.');
        }
        if (!sala.activa) {
            throw new Error('No se pueden crear funciones en una sala desactivada.');
        }
    }
}
