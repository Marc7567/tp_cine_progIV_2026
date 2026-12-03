import { Injectable, signal, inject } from '@angular/core';
import { SupabaseService } from './supabase.service.js';
import { RealtimeChannel } from '@supabase/supabase-js';
import { ButacaDisponibilidad } from '../models/butaca.interface.js';

@Injectable({
    providedIn: 'root'
})
export class ButacasService {
    private supabase = inject(SupabaseService).client;
    private butacasSignal = signal<ButacaDisponibilidad[]>([]);
    private canalRealtime: RealtimeChannel | null = null;
    private seleccionadasSignal = signal<number[]>([]);

    seleccionadas = this.seleccionadasSignal.asReadonly();

    cargando = signal(false);
    butacas = this.butacasSignal.asReadonly();

    async cargarButacasPorFuncion(idFuncion: number, idSala: number): Promise<void> {
        this.cargando.set(true);

        const { data: butacas, error: errorButacas } =
            await this.supabase
                .from('butacas')
                .select('*')
                .eq('id_sala', idSala)
                .order('fila', { ascending: true })
                .order('columna', { ascending: true });

        if (errorButacas) {
            this.butacasSignal.set([]);
            this.cargando.set(false);
            return;
        }

        const { data: butacasOcupadas, error: errorOcupadas } = await this.supabase.rpc('obtener_butacas_ocupadas', {id_funcion_param: idFuncion});

        if (errorOcupadas) {
            this.butacasSignal.set([]);
            this.cargando.set(false);
            return;
        }

        const idsButacasOcupadas = new Set(
            (butacasOcupadas || []).map((butacaOcupada: { id_butaca: number }) => butacaOcupada.id_butaca)
        );

        const butacasConDisponibilidad: ButacaDisponibilidad[] =
            (butacas || []).map((butaca) => ({
                ...butaca,
                ocupada: idsButacasOcupadas.has(butaca.id_butaca)
            }));

        this.butacasSignal.set(butacasConDisponibilidad);
        this.seleccionadasSignal.update(ids => ids.filter(id => !idsButacasOcupadas.has(id) && butacasConDisponibilidad.some(b => b.id_butaca === id)));
        this.cargando.set(false);
    }

    alternarSeleccion(idButaca: number): void {
        const butaca = this.butacasSignal().find(b => b.id_butaca === idButaca);
        
        if (!butaca || butaca.ocupada) return;
        
        this.seleccionadasSignal.update(ids => ids.includes(idButaca)
            ? ids.filter(id => id !== idButaca)
            : ids.length >= 8 ? ids : [...ids, idButaca]);
    }

    fijarSeleccion(ids: number[]): void {
        const disponibles = new Set(this.butacasSignal().filter(b => !b.ocupada).map(b => b.id_butaca));

        this.seleccionadasSignal.set([...new Set(ids)].filter(id => disponibles.has(id)).slice(0, 8));
    }

    limpiarSeleccion(): void { 
        this.seleccionadasSignal.set([]); 
    }

    ActualizacionRealTime(idFuncion: number, idSala: number): void {
        this.detenerActualizacionRealTime();

        this.canalRealtime = this.supabase
            .channel(`butacas-funcion-${idFuncion}`)
            .on('postgres_changes', 
                {event: '*', schema: 'public', table: 'entradas', filter: `id_funcion=eq.${idFuncion}`
            },
                () => {void this.cargarButacasPorFuncion(idFuncion, idSala)})
            .on('postgres_changes', {event: '*', schema: 'public', table: 'compras'},
                () => {void this.cargarButacasPorFuncion(idFuncion, idSala)})
            .on('postgres_changes', {event: '*', schema: 'public', table: 'lista_espera', filter: `id_funcion=eq.${idFuncion}`},
                () => {void this.cargarButacasPorFuncion(idFuncion, idSala)})
            .subscribe((status) => {
                if (status === 'CHANNEL_ERROR') {
                    console.error('Error: No se pudo conectar con tiempo real.');
                }
                if (status === 'TIMED_OUT') {
                    console.error('Error: La conexión con tiempo real ha expirado. Se intentará reconectar automáticamente.');
                }
            }
        );
    }

    detenerActualizacionRealTime(): void {
        if (!this.canalRealtime) {
            return;
        }

        void this.supabase.removeChannel(this.canalRealtime);
        this.canalRealtime = null;
    }
}