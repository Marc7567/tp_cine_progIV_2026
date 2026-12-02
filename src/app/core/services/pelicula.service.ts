import { Injectable, signal, computed, inject, DestroyRef } from '@angular/core';
import { SupabaseService } from './supabase.service.js';
import { ActividadService } from './services-admin/actividad.service.js';
import { pelicula, PeliculaMasVendida } from '../models/pelicula.interface.js';
import { RealtimeChannel } from '@supabase/supabase-js';

interface PeliculaConGenerosFila {
    id_pelicula: number;
    titulo: string;
    imagen: string | null;
    sinopsis: string | null;
    duracion_minutos: number;
    fecha_estreno: string;
    edad_minima: number;
    disponible_principal: boolean;
    activa: boolean;
    pelicula_genero: {
        generos: {
            id_genero: number;
            nombre: string;
        } | null;
    }[] | null;
}

@Injectable({
    providedIn: 'root'
})
export class PeliculaService {
    private supabase = inject(SupabaseService).client;
    private actividadService = inject(ActividadService);
    private destroyRef = inject(DestroyRef);

    private peliculasSignal = signal<pelicula[]>([]);

    cargando = signal(false);
    peliculas = computed(() => this.peliculasSignal());

    private channel!: RealtimeChannel;

    constructor() {
        void this.recargarPeliculas();

        this.channel = this.iniciarRealtime();

        // Limpiamos la suscripcion cuando el servicio se destruye.
        this.destroyRef.onDestroy(() => {
            void this.supabase.removeChannel(this.channel);
        });
    }

    // Cargar peliculas desde Supabase.
    async recargarPeliculas(): Promise<void> {
        this.cargando.set(true);

        try {
            const { data, error } = await this.supabase
                .from('peliculas')
                .select('*, pelicula_genero(generos(id_genero,nombre))')
                .order('titulo', { ascending: true });

            if (error) {
                console.error(
                    'Error al cargar peliculas:',
                    error.message
                );
                return;
            }

            const filas = (data ?? []) as unknown as PeliculaConGenerosFila[];

            const peliculas: pelicula[] = filas.map((fila) => ({
                id_pelicula: fila.id_pelicula,
                titulo: fila.titulo,
                imagen: fila.imagen,
                sinopsis: fila.sinopsis,
                duracion_minutos: fila.duracion_minutos,
                fecha_estreno: fila.fecha_estreno,
                edad_minima: fila.edad_minima,
                disponible_principal: fila.disponible_principal,
                activa: fila.activa,
                generos: (fila.pelicula_genero ?? [])
                    .map((relacion) => relacion.generos?.nombre)
                    .filter(
                        (nombre): nombre is string =>
                            nombre !== undefined
                    )
            }));

            this.peliculasSignal.set(peliculas);
        } finally {
            this.cargando.set(false);
        }
    }

    // Escuchar cambios en la tabla peliculas.
    private iniciarRealtime(): RealtimeChannel {
        return this.supabase
            .channel('peliculas-realtime')
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'peliculas'
                },
                () => {
                    void this.recargarPeliculas();
                }
            )
            .subscribe();
    }
 
    // Obtener las tres peliculas mas vendidas.
    async obtener3PelisMasVendidas(): Promise<PeliculaMasVendida[]> {
        const { data, error } = await this.supabase
            .from('entradas')
            .select('id_funcion, funciones!inner(id_pelicula)');

        if (error) {
            console.error(
                'Error al obtener peliculas mas vendidas:',
                error.message
            );

            return [];
        }

        const cantidades = new Map<number, number>();

        for (const entrada of data ?? []) {
            const funcion = Array.isArray(entrada.funciones)
                ? entrada.funciones[0]
                : entrada.funciones;

            if (!funcion) {
                continue;
            }

            const idPelicula = funcion.id_pelicula;

            cantidades.set(
                idPelicula,
                (cantidades.get(idPelicula) ?? 0) + 1
            );
        }

        return Array.from(cantidades.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3)
            .map(([id_pelicula, cantidad_vendida]) => ({
                id_pelicula,
                cantidad_vendida
            }));
    }

    // Obtener una pelicula por ID.
    getPeliculaById(id: number) {
        return computed(() =>
            this.peliculasSignal().find(
                pelicula => pelicula.id_pelicula === id
            )
        );
    }

    // Obtener los generos disponibles.
    async obtenerGeneros(): Promise<{ id_genero: number; nombre: string }[]> {
        const { data, error } = await this.supabase
            .from('generos')
            .select('id_genero, nombre')
            .order('nombre', { ascending: true });

        if (error) {
            console.error(
                'Error al obtener generos:',
                error.message
            );

            throw new Error('No se pudieron cargar los generos.');
        }

        return (data ?? []) as {
            id_genero: number;
            nombre: string;
        }[];
    }

    // Crear una pelicula y asociar sus generos.
    async crearPelicula(
        datos: Omit<pelicula, 'id_pelicula' | 'generos'>,
        generosIds: number[]
    ): Promise<void> {
        const { data, error } = await this.supabase
            .from('peliculas')
            .insert(datos)
            .select('id_pelicula')
            .single();

        if (error || !data) {
            throw new Error(
                error?.message ?? 'No se pudo crear la pelicula.'
            );
        }

        const relaciones = generosIds.map((id_genero) => ({
            id_pelicula: data.id_pelicula,
            id_genero
        }));

        if (relaciones.length > 0) {
            const { error: errorGeneros } = await this.supabase
                .from('pelicula_genero')
                .insert(relaciones);

            if (errorGeneros) {
                // Evitamos dejar una pelicula incompleta si fallan
                // sus asociaciones de generos.
                const { error: errorRollback } = await this.supabase
                    .from('peliculas')
                    .delete()
                    .eq('id_pelicula', data.id_pelicula);

                if (errorRollback) {
                    console.error(
                        'No se pudo eliminar la pelicula incompleta:',
                        errorRollback.message
                    );
                }

                throw new Error(
                    'La pelicula no se pudo asociar a sus generos: ' +
                    errorGeneros.message
                );
            }
        }

        // Registrar solo despues de completar la creacion.
        await this.actividadService.registrar(
            'crear_pelicula',
            `Se creo la pelicula "${datos.titulo}" (ID: ${data.id_pelicula}).`
        );

        await this.recargarPeliculas();
    }

    // Editar una pelicula existente y actualizar sus generos.
    async actualizarPelicula(
        id: number,
        datos: Omit<pelicula, 'id_pelicula' | 'generos'>,
        generosIds: number[]
    ): Promise<void> {
        const { error } = await this.supabase
            .from('peliculas')
            .update(datos)
            .eq('id_pelicula', id);

        if (error) {
            throw new Error(
                'No se pudo actualizar la pelicula: ' + error.message
            );
        }

        const { error: errorEliminar } = await this.supabase
            .from('pelicula_genero')
            .delete()
            .eq('id_pelicula', id);

        if (errorEliminar) {
            throw new Error(
                'No se pudieron actualizar los generos: ' +
                errorEliminar.message
            );
        }

        const relaciones = generosIds.map((id_genero) => ({
            id_pelicula: id,
            id_genero
        }));

        if (relaciones.length > 0) {
            const { error: errorGeneros } = await this.supabase
                .from('pelicula_genero')
                .insert(relaciones);

            if (errorGeneros) {
                throw new Error(
                    'No se pudieron guardar los generos: ' +
                    errorGeneros.message
                );
            }
        }

        // Registrar solo despues de actualizar la pelicula y sus generos.
        await this.actividadService.registrar(
            'editar_pelicula',
            `Se modifico la pelicula "${datos.titulo}" (ID: ${id}).`
        );

        await this.recargarPeliculas();
    }

    // Baja logica: conserva la pelicula y sus relaciones.
    async desactivarPelicula(id: number): Promise<void> {
        const { data, error } = await this.supabase
            .from('peliculas')
            .update({
                activa: false,
                disponible_principal: false
            })
            .eq('id_pelicula', id)
            .select('id_pelicula, titulo')
            .maybeSingle();

        if (error) {
            throw new Error('No se pudo desactivar la pelicula: ' + error.message);
        }

        if (!data) {
            throw new Error('No se encontro la pelicula para desactivarla.');
        }

        // Registrar solo si Supabase confirmo la actualizacion.
        await this.actividadService.registrar(
            'desactivar_pelicula',
            `Se desactivo la pelicula "${data.titulo}" (ID: ${id}).`
        );

        await this.recargarPeliculas();
    }
}
