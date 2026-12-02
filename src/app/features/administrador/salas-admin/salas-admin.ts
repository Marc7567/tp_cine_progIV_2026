import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButacaAdmin, Sala, SalasAdminService } from '../../../core/services/services-admin/salas-admin.service';

@Component({
    selector: 'app-salas-admin',
    standalone: true,
    imports: [CommonModule, FormsModule],
    templateUrl: './salas-admin.html',
    styleUrl: './salas-admin.css'
})
export class SalasAdmin implements OnInit {
    private readonly salasService = inject(SalasAdminService);

    salas: Sala[] = [];
    butacas: ButacaAdmin[] = [];

    salaSeleccionada: Sala | null = null;

    numero = 1;
    nombre = '';
    capacidad = 100;

    filtroTipo: 'todas' | 'normal' | 'accesible' | 'vip' = 'todas';

    cargando = false;
    guardando = false;
    error = '';
    mensaje = '';

    ngOnInit(): void {
        void this.cargarSalas();
    }

    async cargarSalas(): Promise<void> {
        this.cargando = true;
        this.error = '';

        try {
            this.salas = await this.salasService.listarSalas();

            if (this.salaSeleccionada) {
                const actualizada = this.salas.find(
                    sala => sala.id_sala === this.salaSeleccionada?.id_sala
                );

                if (actualizada) {
                    this.salaSeleccionada = actualizada;
                    await this.seleccionarSala(actualizada);
                } else {
                    this.salaSeleccionada = null;
                    this.butacas = [];
                }
            }
        } catch (error: unknown) {
            this.error = this.obtenerMensajeError(error);
        } finally {
            this.cargando = false;
        }
    }

    async crearSala(): Promise<void> {
        this.error = '';
        this.mensaje = '';

        if (!Number.isInteger(Number(this.numero)) || Number(this.numero) <= 0) {
            this.error = 'El numero de sala debe ser un entero mayor que cero.';
            return;
        }

        if (
            !Number.isInteger(Number(this.capacidad)) ||
            Number(this.capacidad) <= 0
        ) {
            this.error = 'La capacidad debe ser un entero mayor que cero.';
            return;
        }

        this.guardando = true;

        try {
            const idSala = await this.salasService.crearSala({
                numero: Number(this.numero),
                nombre: this.nombre.trim(),
                capacidad: Number(this.capacidad)
            });

            this.mensaje = `La sala ${this.numero} se creo correctamente con sus butacas.`;
            this.numero = Math.max(1, ...this.salas.map(sala => sala.numero)) + 1;
            this.nombre = '';
            this.capacidad = 100;

            await this.cargarSalas();

            const salaCreada = this.salas.find(
                sala => sala.id_sala === idSala
            );

            if (salaCreada) {
                await this.seleccionarSala(salaCreada);
            }
        } catch (error: unknown) {
            this.error = this.obtenerMensajeError(error);
        } finally {
            this.guardando = false;
        }
    }

    async seleccionarSala(sala: Sala): Promise<void> {
        this.salaSeleccionada = sala;
        this.filtroTipo = 'todas';
        this.error = '';
        this.mensaje = '';
        this.cargando = true;

        try {
            this.butacas = await this.salasService.listarButacas(sala.id_sala);
        } catch (error: unknown) {
            this.butacas = [];
            this.error = this.obtenerMensajeError(error);
        } finally {
            this.cargando = false;
        }
    }

    get butacasFiltradas(): ButacaAdmin[] {
        if (this.filtroTipo === 'todas') {
            return this.butacas;
        }

        return this.butacas.filter(
            butaca => butaca.tipo === this.filtroTipo
        );
    }

    contarButacas(tipo: 'normal' | 'accesible' | 'vip'): number {
        return this.butacas.filter(butaca => butaca.tipo === tipo).length;
    }

    async cambiarTipoButaca(
        butaca: ButacaAdmin,
        tipo: 'normal' | 'accesible' | 'vip'
    ): Promise<void> {
        this.error = '';
        this.mensaje = '';

        const precioAnterior = Number(butaca.precio_extra) || 0;
        const precioNuevo = tipo === 'normal' ? 0 : precioAnterior;

        try {
            await this.salasService.actualizarButaca(
                butaca,
                tipo,
                precioNuevo
            );

            this.butacas = this.butacas.map(actual =>
                actual.id_butaca === butaca.id_butaca
                    ? { ...actual, tipo, precio_extra: precioNuevo }
                    : actual
            );

            this.mensaje = `La butaca ${butaca.fila}${butaca.columna} se actualizo correctamente.`;
        } catch (error: unknown) {
            this.error = this.obtenerMensajeError(error);
        }
    }

    async cambiarPrecioExtra(
        butaca: ButacaAdmin,
        valor: string | number
    ): Promise<void> {
        this.error = '';
        this.mensaje = '';

        const precio = Number(valor);

        if (!Number.isFinite(precio) || precio < 0) {
            this.error = 'El precio adicional debe ser un numero igual o mayor que cero.';
            await this.seleccionarSala(this.salaSeleccionada!);
            return;
        }

        if (butaca.tipo === 'normal' && precio !== 0) {
            this.error = 'Las butacas normales no pueden tener precio adicional.';
            await this.seleccionarSala(this.salaSeleccionada!);
            return;
        }

        try {
            await this.salasService.actualizarButaca(
                butaca,
                butaca.tipo,
                precio
            );

            this.butacas = this.butacas.map(actual =>
                actual.id_butaca === butaca.id_butaca
                    ? { ...actual, precio_extra: precio }
                    : actual
            );

            this.mensaje = `El precio adicional de ${butaca.fila}${butaca.columna} se actualizo.`;
        } catch (error: unknown) {
            this.error = this.obtenerMensajeError(error);
            if (this.salaSeleccionada) {
                await this.seleccionarSala(this.salaSeleccionada);
            }
        }
    }

    private obtenerMensajeError(error: unknown): string {
        return error instanceof Error
            ? error.message
            : 'Ocurrio un error inesperado.';
    }
}
