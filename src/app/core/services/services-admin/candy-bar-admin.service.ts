import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '../supabase.service.js';
import { ActividadService } from './actividad.service.js';

export interface ProductoCandyBar {
    id_producto: number;
    nombre: string;
    descripcion: string | null;
    categoria: string;
    precio: number;
    imagen: string | null;
    stock: number;
    activo: boolean;
}

export interface ProductoCombo {
    id_producto: number;
    cantidad: number;
}

export interface ComboCandyBar {
    id_combo: number;
    nombre: string;
    descripcion: string | null;
    precio: number;
    cantidad_entradas: number;
    imagen: string | null;
    activo: boolean;
    productos: ProductoCombo[];
}

export interface DatosProducto {
    nombre: string;
    descripcion: string | null;
    categoria: string;
    precio: number;
    imagen: string | null;
    stock: number;
    activo: boolean;
}

export interface DatosCombo {
    nombre: string;
    descripcion: string | null;
    precio: number;
    cantidad_entradas: number;
    imagen: string | null;
    activo: boolean;
    productos: ProductoCombo[];
}

@Injectable({ providedIn: 'root' })
export class CandyBarAdminService {
    private readonly supabase = inject(SupabaseService).client;
    private readonly actividadService = inject(ActividadService);

    async listarProductos(): Promise<ProductoCandyBar[]> {
        const { data, error } = await this.supabase
            .from('productos')
            .select(
                'id_producto, nombre, descripcion, categoria, precio, imagen, stock, activo',
            )
            .order('nombre', { ascending: true });

        if (error) {
            throw new Error(
                'No se pudieron cargar los productos: ' + error.message,
            );
        }

        return (data ?? []) as ProductoCandyBar[];
    }

    async crearProducto(datos: DatosProducto): Promise<void> {
        this.validarProducto(datos);

        const { data, error } = await this.supabase
            .from('productos')
            .insert(datos)
            .select('id_producto, nombre')
            .single();

        if (error) {
            throw new Error(
                'No se pudo crear el producto: ' + error.message,
            );
        }

        await this.actividadService.registrar(
            'crear_producto',
            `Se creo el producto "${data.nombre}" (ID: ${data.id_producto}).`,
        );
    }

    async actualizarProducto(
        idProducto: number,
        datos: DatosProducto,
    ): Promise<void> {
        this.validarProducto(datos);

        const { data, error } = await this.supabase
            .from('productos')
            .update(datos)
            .eq('id_producto', idProducto)
            .select('id_producto, nombre')
            .maybeSingle();

        if (error) {
            throw new Error(
                'No se pudo actualizar el producto: ' + error.message,
            );
        }

        if (!data) {
            throw new Error(
                'No se encontro el producto que intentas actualizar.',
            );
        }

        await this.actividadService.registrar(
            'editar_producto',
            `Se modifico el producto "${data.nombre}" (ID: ${data.id_producto}).`,
        );
    }

    async listarCombos(): Promise<ComboCandyBar[]> {
        const { data, error } = await this.supabase
            .from('combos')
            .select(`
                id_combo,
                nombre,
                descripcion,
                precio,
                cantidad_entradas,
                imagen,
                activo,
                combo_producto (
                    id_producto,
                    cantidad
                )
            `)
            .order('nombre', { ascending: true });

        if (error) {
            throw new Error(
                'No se pudieron cargar los combos: ' + error.message,
            );
        }

        return (data ?? []).map((fila: any) => ({
            id_combo: fila.id_combo,
            nombre: fila.nombre,
            descripcion: fila.descripcion,
            precio: Number(fila.precio),
            cantidad_entradas: Number(fila.cantidad_entradas),
            imagen: fila.imagen,
            activo: fila.activo,
            productos: (fila.combo_producto ?? []).map(
                (producto: any) => ({
                    id_producto: Number(producto.id_producto),
                    cantidad: Number(producto.cantidad),
                }),
            ),
        })) as ComboCandyBar[];
    }

    async crearCombo(datos: DatosCombo): Promise<void> {
        this.validarCombo(datos);

        const { data, error } = await this.supabase
            .from('combos')
            .insert({
                nombre: datos.nombre.trim(),
                descripcion: datos.descripcion,
                precio: datos.precio,
                cantidad_entradas: datos.cantidad_entradas,
                imagen: datos.imagen,
                activo: datos.activo,
            })
            .select('id_combo, nombre')
            .single();

        if (error) {
            throw new Error(
                'No se pudo crear el combo: ' + error.message,
            );
        }

        const idCombo = Number(data.id_combo);

        try {
            await this.guardarProductosCombo(
                idCombo,
                datos.productos,
            );
        } catch (error: unknown) {
            // Intentamos revertir el combo si no se guardaron sus productos.
            const { error: errorEliminar } = await this.supabase
                .from('combos')
                .delete()
                .eq('id_combo', idCombo);

            if (errorEliminar) {
                console.error(
                    'No se pudo revertir el combo incompleto:',
                    errorEliminar.message,
                );
            }

            throw error;
        }

        await this.actividadService.registrar(
            'crear_combo',
            `Se creo el combo "${data.nombre}" (ID: ${idCombo}).`,
        );
    }

    async actualizarCombo(
        idCombo: number,
        datos: DatosCombo,
    ): Promise<void> {
        this.validarCombo(datos);

        const { data, error } = await this.supabase
            .from('combos')
            .update({
                nombre: datos.nombre.trim(),
                descripcion: datos.descripcion,
                precio: datos.precio,
                cantidad_entradas: datos.cantidad_entradas,
                imagen: datos.imagen,
                activo: datos.activo,
            })
            .eq('id_combo', idCombo)
            .select('id_combo, nombre')
            .maybeSingle();

        if (error) {
            throw new Error(
                'No se pudo actualizar el combo: ' + error.message,
            );
        }

        if (!data) {
            throw new Error(
                'No se encontro el combo que intentas actualizar.',
            );
        }

        const { error: errorEliminar } = await this.supabase
            .from('combo_producto')
            .delete()
            .eq('id_combo', idCombo);

        if (errorEliminar) {
            throw new Error(
                'Se actualizaron los datos del combo, pero no se pudieron reemplazar sus productos: ' +
                errorEliminar.message,
            );
        }

        await this.guardarProductosCombo(
            idCombo,
            datos.productos,
        );

        await this.actividadService.registrar(
            'editar_combo',
            `Se modifico el combo "${data.nombre}" (ID: ${idCombo}).`,
        );
    }

    async cambiarEstadoCombo(
        idCombo: number,
        activo: boolean,
    ): Promise<void> {
        const { data, error } = await this.supabase
            .from('combos')
            .update({ activo })
            .eq('id_combo', idCombo)
            .select('id_combo, nombre')
            .maybeSingle();

        if (error) {
            throw new Error(
                'No se pudo cambiar el estado del combo: ' + error.message,
            );
        }

        if (!data) {
            throw new Error(
                'No se encontro el combo que intentas modificar.',
            );
        }

        await this.actividadService.registrar(
            'cambiar_estado_combo',
            `Se ${activo ? 'activo' : 'desactivo'} el combo "${data.nombre}" (ID: ${idCombo}).`,
        );
    }

    private async guardarProductosCombo(
        idCombo: number,
        productos: ProductoCombo[],
    ): Promise<void> {
        if (productos.length === 0) {
            return;
        }

        const filas = productos.map((producto) => ({
            id_combo: idCombo,
            id_producto: producto.id_producto,
            cantidad: producto.cantidad,
        }));

        const { error } = await this.supabase
            .from('combo_producto')
            .insert(filas);

        if (error) {
            throw new Error(
                'No se pudieron guardar los productos del combo: ' +
                error.message,
            );
        }
    }

    private validarProducto(datos: DatosProducto): void {
        if (!datos.nombre.trim()) {
            throw new Error(
                'El nombre del producto es obligatorio.',
            );
        }

        if (!datos.categoria.trim()) {
            throw new Error(
                'Selecciona o escribe una categoria.',
            );
        }

        if (!Number.isFinite(datos.precio) || datos.precio < 0) {
            throw new Error(
                'El precio debe ser un numero mayor o igual a cero.',
            );
        }

        if (!Number.isInteger(datos.stock) || datos.stock < 0) {
            throw new Error(
                'El stock debe ser un entero mayor o igual a cero.',
            );
        }
    }

    private validarCombo(datos: DatosCombo): void {
        if (!datos.nombre.trim()) {
            throw new Error(
                'El nombre del combo es obligatorio.',
            );
        }

        if (!Number.isFinite(datos.precio) || datos.precio < 0) {
            throw new Error(
                'El precio del combo no puede ser negativo.',
            );
        }

        if (
            !Number.isInteger(datos.cantidad_entradas) ||
            datos.cantidad_entradas < 0
        ) {
            throw new Error(
                'La cantidad de entradas debe ser un entero mayor o igual a cero.',
            );
        }

        const ids = new Set<number>();

        for (const producto of datos.productos) {
            if (
                !Number.isInteger(producto.id_producto) ||
                producto.id_producto <= 0
            ) {
                throw new Error(
                    'Hay un producto invalido en el combo.',
                );
            }

            if (
                !Number.isInteger(producto.cantidad) ||
                producto.cantidad <= 0
            ) {
                throw new Error(
                    'La cantidad de cada producto debe ser un entero mayor que cero.',
                );
            }

            if (ids.has(producto.id_producto)) {
                throw new Error(
                    'No repitas un producto en el combo; modifica su cantidad.',
                );
            }

            ids.add(producto.id_producto);
        }
    }
}
